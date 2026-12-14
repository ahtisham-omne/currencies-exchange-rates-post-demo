import { mulberry32 } from './seededRandom';
import { mockInvoices } from './mockInvoices';
import { paymentMethodsForVendor } from './mockVendors';
import { formatPaymentId } from '@/app/lib/invoiceIds';
import { resolveRegistryVendor } from './mockVendors';
import { BASE_CURRENCY, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney } from '@/app/currency/money';
import { currencyForVendorName } from '@/app/currency/invoiceFx';
import { stampPaymentRate } from '@/app/currency/paymentFx';
import { buildPaymentGlFx, canPayFrom, canPayFromInRun, defaultPayFromCurrency, paymentRateOf } from '@/app/currency/paymentRules';
import { localTodayIso } from '@/app/lib/dueBucket';
import { toBase } from '@/app/currency/rates';
import type { RateType } from '@/app/currency/rates';

// Seeded so the listing renders the same 100 payments on every reload —
// mirrors mockInvoices' approach. Bump the seed if a future schema change
// needs a fresh dataset.
const rand = mulberry32(0x9A43E28);
// Separate stream for the audit fields (Last Updated By/On) so adding
// them doesn't shift the main sequence and reshuffle the whole dataset.
const auditRand = mulberry32(0x0A0D17);
// Dedicated stream deciding whether a paid/reversed payment was
// SCHEDULED first (feedback 7/22/26) — its own seed so the timeline
// flag doesn't reshuffle the rest of the dataset.
const schedRand = mulberry32(0x5C4EDD);

// PRD — Vendor Payments (with Prepayments).
// Two transaction types under one module:
//   Payment    — settles open vendor invoices. GL: Dr A/P, Cr Bank.
//   Prepayment — an advance before/without an invoice, optionally tied
//                to a PO. GL: Dr Prepayment (OCA), Cr Bank. A/P untouched
//                until applied (Dr A/P, Cr Prepayment).

export type PaymentType = 'Payment' | 'Prepayment';

// Payment lifecycle:    Scheduled → Paid, with Cancelled (stopped before
// sending) and Reversed (completed then returned, e.g. bounced transfer) as side exits.
// (No approval step; no failed/returned state.) "Partially Paid" is an invoice
// state, not a payment state.
// Prepayment lifecycle: Unapplied → Partially applied → Fully applied → (Cancelled)
// Refunded was retired as a status (design feedback 7/16/26).
export const PAYMENT_STATUSES = [
  'Scheduled',
  'Paid',
  'Reversed',
  'Cancelled',
] as const;
export const PREPAYMENT_STATUSES = [
  'Unapplied',
  'Partially Applied',
  'Fully Applied',
  'Cancelled',
] as const;

/* ── Two-axis payment state (Eli review 7/15/26) ─────────────────────
 * Status and application-of-funds are orthogonal: a scheduled payment
 * can be unapplied. Both axes derive from the record. */

/** Status axis — payments carry it directly; a prepayment's money has
 *  gone out, so it reads Paid unless it was Cancelled. */
export function paymentStatusAxis(p: Payment): string {
  if (p.type === 'Prepayment') {
    if (p.status === 'Cancelled') return p.status;
    return 'Paid';
  }
  return p.status;
}

/** Application-of-funds axis, derived from the applied amount. */
export function paymentApplicationAxis(p: Payment): string {
  if (p.appliedAmount <= 0.004) return 'Unapplied';
  if (p.appliedAmount >= p.amount - 0.004) return 'Fully Applied';
  return 'Partially Applied';
}

export interface AppliedInvoiceRef {
  invoiceNumber: string;
  amount: number;
}

/** Vendor credit consumed by this payment, by source prepayment — the
 *  bridge the 9/20/26 reviews found missing: it keeps the credit line in
 *  the saved journal and lets a reversal restore the source's balance. */
export interface AppliedCreditRef {
  sourcePaymentId: string;
  sourcePaymentNumber: string;
  amount: number;
}

/** How each covered invoice was settled: cash vs credit. Lets the
 *  invoice's Payments tab show the true split and lets a reversal
 *  reopen EVERY covered invoice, not just the one it started from. */
export interface PerInvoiceSplit {
  invoiceNumber: string;
  cash: number;
  credit: number;
}

/** GL snapshot from the shared posting rule (lib/glPosting.ts). */
export interface PaymentGlEntry {
  accountCode: string;
  accountName: string;
  description?: string;
  debit?: number;
  credit?: number;
  /** A foreign payment's line (Currency & Exchange Rates): debit / credit
   *  are base; this is the line in the invoices' currency, at `rate`. */
  currency?: string;
  foreignAmount?: number;
  rate?: number;
}

export interface Payment {
  id: string;
  paymentNumber: string;
  type: PaymentType;
  vendor: string;
  /** Date the payment was issued (yyyy-mm-dd) — the true payment date used for
   *  bank-statement matching, even when posted to a later open period. */
  paymentDate: string;
  /** Date the record was created — drives the insights range filter. */
  createdDate: string;
  paymentMethod: string;
  bankAccount: string;
  apAccount: string;
  amount: number;
  /** Invoices this payment settled / this prepayment has been applied to. */
  appliedInvoices: AppliedInvoiceRef[];
  appliedAmount: number;
  /** Prepayments: the advance still sitting unapplied (the OCA balance). */
  unappliedAmount: number;
  /** Prepayment-only: optional PO association for later auto-apply. */
  linkedPO?: string;
  /** Prepayment-only: pre-invoice this advance is anchored to (when recorded
   *  "against a pre-invoice"). Empty for on-account advances. */
  preInvoiceId?: string;
  /** Vendor credit from a vendor return (Mahreen, 7 Dec 2026, pointer 12): the
   *  return's number (RMA-01006). It sits with the advances as available
   *  credit, labelled by the return, in its own currency at the rate on the
   *  day it was credited (`exchangeRate`, `rateDate`), so applying it shows
   *  the same currency gain or loss as an advance. Not a payment: the
   *  Payments list leaves it out. */
  sourceReturnId?: string;
  /** Prepayment-only: when linked to a pre-invoice, suggest this advance on the
   *  payment once that pre-invoice converts to a real invoice. Defaults to true. */
  autoApply?: boolean;
  /** What the vendor receives (Currency & Exchange Rates): always the
   *  currency of the invoices it settles, and `amount` is in it. The
   *  pay-from account is in this currency or the base currency. */
  currency: string;
  /** Retired: a payment that went out in the base currency carried the
   *  invoices' currency here. Payments are always in the invoices' currency
   *  now; older records still read through settledCurrencyOf. */
  settledCurrency?: string;
  /** From an account in another currency paying foreign invoices: what the
   *  bank took, in base. The rate is worked out from it and `amount`. From
   *  a third currency it is `accountAmount` at the payment date's rate of
   *  the account's currency. */
  bankAmount?: number;
  /** From an account in a third currency (a CAD account paying a USD
   *  invoice, 27 Nov 2026, D7): what the bank took, in the account's
   *  currency. The bank's rate is it over `amount` (1 USD = 1.3935 CAD). */
  accountAmount?: number;
  /** Base per one unit of `currency`: worked out from the bank's figures
   *  from a base account, the daily market rate on the payment date from an
   *  account in the invoices' currency. Compared with each invoice's rate,
   *  it makes the realized FX Gain/Loss. */
  exchangeRate?: number;
  rateType?: RateType;
  rateDate?: string;
  /** The bank's figure was entered on the payment, not estimated at the day's rate. */
  rateEdited?: boolean;
  /** Proof of the bank's rate, such as the bank advice (optional, 2 Dec 2026). */
  rateProof?: { name: string; size: string; type: string }[];
  /** Check number / ACH trace number / wire confirmation. */
  reference: string;
  memo: string;
  /** Short memo line that prints on the check / transmits in the ACH/wire
   *  field — distinct from the long-form `memo` (description). Character-
   *  limited per instrument; defaults to a traceable stamp when left blank. */
  printMemo?: string;
  status: string;
  /** Payment run grouping (7/23/26): payments approved together on a run
   *  share a runId; each stays an individual per-vendor payment. runApprovedBy
   *  / runLabel carry the run's approval trail for the Scheduled tab. */
  runId?: string;
  runLabel?: string;
  runApprovedBy?: string;
  /** True when the payment was SCHEDULED before it paid (future-dated),
   *  so the lifecycle timeline shows Scheduled → Paid. A payment recorded
   *  for today/past is paid directly and shows just Paid (feedback
   *  7/22/26). */
  wasScheduled?: boolean;
  createdBy: string;
  /** Audit trail: last touch. Optional so UI-created records fall back
   *  to created-by/on (a fresh record's last update IS its creation). */
  updatedDate?: string;
  updatedBy?: string;
  /** Vendor credit consumed alongside cash (9/22/26 review response). */
  appliedCredits?: AppliedCreditRef[];
  /** Cash/credit split per covered invoice. `appliedInvoices` stays the
   *  cash-only view for back-compat with existing readers. */
  perInvoiceSplit?: PerInvoiceSplit[];
  /** GL snapshot taken at creation from the shared posting rule. */
  glEntries?: PaymentGlEntry[];
  /** Check-method payments only (Eli 9/25; 10/5 spec): who confirmed the
   *  check printed (or logged writing it by hand) and when. Absent on a
   *  check payment ⇒ the check is UNPRINTED. 'void' marks a voided check
   *  awaiting reprint. The payment status (Paid / Void / Reversed) is
   *  separate and never changes because of printing. */
  checkPrint?: { status: 'printed' | 'manual' | 'void'; by: string; at: string };
}

// Same vendor universe as mockInvoices/mockVendors so pickers, hover
// cards, and "top vendor" KPIs tell one consistent story.
const vendors = [
  'Global Logistics Partners',
  'Tech Innovations Supply',
  'Premium Materials Corp',
  'Swift Distribution Ltd',
  'Quality Components Inc',
  'Metro Wholesale Group',
  'Pacific Trading Co',
  'Elite Suppliers Network',
  'Acme Supplies Co.',
  'Premier Automotive',
  'Tech Components Inc.',
  'Global Materials Corp',
  'Midwest Manufacturing',
  'Pacific Steel Works',
  'Atlantic Electronics',
  'Summit Distribution',
  'Valley Wholesale',
  'Mountain Equipment Co.',
  'Coastal Logistics LLC',
  'Northern Trading Group',
  'Southern Industrial Supply',
  'Eastern Parts Depot',
  'Western Manufacturing Inc.',
  'Central Warehouse Solutions',
  'Metro Office Supplies',
  'Urban Industrial Group',
  'Rural Equipment Co.',
  'Suburban Services Inc.',
];

const methods = ['Bank Transfer', 'ACH', 'Wire', 'Check', 'Card', 'Cash'];

// All seven payment methods offered in the creation screen, plus the type of
// pay-from account each draws from. The method filters the Pay-from Account
// dropdown and drives the GL credit side. ('Other' allows any account.)
export type PayFromType = 'bank' | 'card' | 'cash' | 'any';
export const PAYMENT_METHODS: { value: string; accountType: PayFromType }[] = [
  { value: 'Check', accountType: 'bank' },
  { value: 'ACH', accountType: 'bank' },
  { value: 'Wire', accountType: 'bank' },
  { value: 'Bank Transfer', accountType: 'bank' },
  { value: 'Card', accountType: 'card' },
  { value: 'Cash', accountType: 'cash' },
  { value: 'Other', accountType: 'any' },
];
export function accountTypeForMethod(method: string): PayFromType {
  return PAYMENT_METHODS.find((m) => m.value === method)?.accountType ?? 'any';
}

// Same convention as mockInvoices (feedback 7/16/26; Irtaza above Rida
// 8/12/26): the first listing rows are pinned to Ahtisham, Eli,
// Mahreen, Irtaza, Rida in order; the rest draw from the whole roster.
const PINNED_CREATORS = ['Ahtisham Ahmad', 'Eli Rosenbloom', 'Mahreen Ghafoor', 'Irtaza Abid', 'Rida Iftikhar'];
const users = [
  ...PINNED_CREATORS,
  'John Smith',
  'Sarah Johnson',
  'Mike Wilson',
  'Emily Brown',
  'David Lee',
  'Jessica Martinez',
  'Robert Chen',
  'Amanda White',
];

// Pay-from accounts the payment can draw from, tagged by type so the chosen
// method can filter the dropdown (bank methods → bank accounts, Card → Card
// Payable, Cash → Petty Cash). `creditGl` is the GL account credited when
// paying from it (debit is always A/P).
export interface PayFromAccount {
  id: string;
  label: string;
  balance: number;
  type: 'bank' | 'card' | 'cash';
  creditGl: string;
  /** The bank this account is linked to in Cash Management (omitted for cash). */
  bankName?: string;
  /** Last 4 of the linked account number, shown masked (••••4321). */
  accountMask?: string;
  /** Human account type from Cash Management (Checking / Savings / etc.). */
  accountTypeLabel?: string;
  /** Credit accounts only: the card's limit. `balance` then reads as the
   *  AVAILABLE credit, so pickers show "Available $X of $Y" instead of a
   *  meaningless book balance (design review 7/9/26). */
  creditLimit?: number;
  /** The account's currency (Currency & Exchange Rates); its balance is in it. */
  currency: string;
}

/** Accounts that can pay invoices in this currency (Currency & Exchange
 *  Rates, rule 3, 27 Nov 2026): any account for a foreign invoice (the bank
 *  converts from the base or a third currency), a base-currency one for a
 *  base invoice. */
export function accountsForCurrency<T extends Pick<PayFromAccount, 'currency'>>(accounts: T[], currency: string): T[] {
  return accounts.filter((a) => canPayFrom(a.currency, currency));
}

/** Accounts a payment run can pay these invoices from: the run keeps the
 *  two-currency rule (in that currency or the base; its bank figure is
 *  entered in base). Pickers list the rest greyed, with runPayFromBlockReason. */
export function runAccountsForCurrency<T extends Pick<PayFromAccount, 'currency'>>(accounts: T[], currency: string): T[] {
  return accounts.filter((a) => canPayFromInRun(a.currency, currency));
}

/** The default account for a payment (rule 5): the first of the method's
 *  type in the PO's "You pay in" currency, else in base. */
export function defaultPayFromAccount(
  invoiceCurrency: string,
  youPayIn: string | undefined,
  type?: PayFromType,
  bankName?: string,
): PayFromAccount {
  const want = defaultPayFromCurrency(invoiceCurrency, youPayIn);
  const ofType = (cur: string) =>
    PAY_FROM_ACCOUNTS.filter((a) => a.currency === cur && (!type || type === 'any' || a.type === type));
  const pool = ofType(want).length ? ofType(want) : ofType(BASE_CURRENCY);
  return (bankName ? pool.find((a) => a.bankName === bankName) : undefined) ?? pool[0] ?? PAY_FROM_ACCOUNTS[0];
}

/** Per-type balance line for account pickers: card accounts show available
 *  credit against the limit, bank and cash accounts their actual balance. */
export function accountBalanceLabel(acct: PayFromAccount, _fmtMoney?: (n: number) => string): string {
  // In the account's own currency (Currency & Exchange Rates), whatever the caller formats in.
  const fmtMoney = (n: number) => formatMoney(n, acct.currency);
  if (acct.type === 'card' && acct.creditLimit) {
    return `Available ${fmtMoney(acct.balance)} of ${fmtMoney(acct.creditLimit)}`;
  }
  return fmtMoney(acct.balance);
}
// Linked-bank / account-number / type fields mirror the Cash Management banking
// page, so the Pay-from picker shows the same account identity the treasury team
// sees there. `creditGl` is the GL account credited (debit is always A/P).
// Balances are in each account's currency: the base-currency (PKR) accounts are
// sized in PKR, so a foreign payment converted to base doesn't overdraw them.
export const PAY_FROM_ACCOUNTS: PayFromAccount[] = [
  { id: '1010-Operating', label: '1010 · JPMorgan Operating', balance: 347_200_000, type: 'bank', creditGl: '1010 Operating Bank', bankName: 'JPMorgan Chase', accountMask: '4321', accountTypeLabel: 'Checking', currency: BASE_CURRENCY },
  { id: '1020-Payroll', label: '1020 · Corporate Checking', balance: 106_400_000, type: 'bank', creditGl: '1020 Corporate Checking', bankName: 'Bank of America', accountMask: '8842', accountTypeLabel: 'Checking', currency: BASE_CURRENCY },
  { id: '1030-AP Disbursements', label: '1030 · AP Disbursements', balance: 172_200_000, type: 'bank', creditGl: '1030 AP Disbursements', bankName: 'U.S. Bank', accountMask: '2025', accountTypeLabel: 'Checking', currency: BASE_CURRENCY },
  { id: '1040-FX Settlement', label: '1040 · Global FX Settlement', balance: 92_000, type: 'bank', creditGl: '1040 FX Settlement', bankName: 'Wells Fargo', accountMask: '7741', accountTypeLabel: 'Money Market', currency: 'USD' },
  // Bank-named disbursement accounts so the Pay-from default snaps to the
  // vendor's primary payment-method bank (e.g. a PNC Bank ACH method →
  // "1200 PNC Bank"). Bank names match vendorPaymentMethods' BANKS list.
  { id: '1200-PNC Bank', label: '1200 · PNC Disbursements', balance: 151_200_000, type: 'bank', creditGl: '1200 PNC Bank', bankName: 'PNC Bank', accountMask: '3318', accountTypeLabel: 'Checking', currency: BASE_CURRENCY },
  { id: '1210-Citibank', label: '1210 · Citibank Operating', balance: 131_600_000, type: 'bank', creditGl: '1210 Citibank', bankName: 'Citibank', accountMask: '6620', accountTypeLabel: 'Checking', currency: BASE_CURRENCY },
  { id: '1220-Chase Bank', label: '1220 · Chase Disbursements', balance: 246_400_000, type: 'bank', creditGl: '1220 Chase Bank', bankName: 'Chase Bank', accountMask: '1174', accountTypeLabel: 'Checking', currency: BASE_CURRENCY },
  { id: '2100-Card Payable', label: '2100 · Amex Card Payable', balance: 10_080_000, creditLimit: 14_000_000, type: 'card', creditGl: '2100 Card Payable', bankName: 'American Express', accountMask: '1009', accountTypeLabel: 'Credit Card', currency: BASE_CURRENCY },
  { id: '1000-Petty Cash', label: '1000 · Petty Cash Drawer', balance: 980_000, type: 'cash', creditGl: '1000 Cash on Hand', accountTypeLabel: 'Cash on Hand', currency: BASE_CURRENCY },
  // Foreign-currency settlement accounts (Currency & Exchange Rates): a
  // payment in the vendor's currency can draw from one in that currency.
  { id: '1050-EUR Settlement', label: '1050 · EUR Settlement', balance: 210_000, type: 'bank', creditGl: '1050 EUR Settlement', bankName: 'Deutsche Bank', accountMask: '5512', accountTypeLabel: 'Checking', currency: 'EUR' },
  { id: '1060-GBP Settlement', label: '1060 · GBP Settlement', balance: 145_000, type: 'bank', creditGl: '1060 GBP Settlement', bankName: 'Barclays', accountMask: '9034', accountTypeLabel: 'Checking', currency: 'GBP' },
  { id: '1070-AED Settlement', label: '1070 · AED Settlement', balance: 680_000, type: 'bank', creditGl: '1070 AED Settlement', bankName: 'Emirates NBD', accountMask: '3307', accountTypeLabel: 'Checking', currency: 'AED' },
  { id: '1075-CAD Settlement', label: '1075 · CAD Settlement', balance: 125_000, type: 'bank', creditGl: '1075 CAD Settlement', bankName: 'RBC Royal Bank', accountMask: '6120', accountTypeLabel: 'Checking', currency: 'CAD' },
  { id: '1080-JPY Settlement', label: '1080 · JPY Settlement', balance: 18_500_000, type: 'bank', creditGl: '1080 JPY Settlement', bankName: 'MUFG Bank', accountMask: '4418', accountTypeLabel: 'Checking', currency: 'JPY' },
  { id: '1085-CNY Settlement', label: '1085 · CNY Settlement', balance: 880_000, type: 'bank', creditGl: '1085 CNY Settlement', bankName: 'Bank of China', accountMask: '2963', accountTypeLabel: 'Checking', currency: 'CNY' },
];

/** The settlement accounts added for foreign currencies; the seed generator
 *  keeps to the accounts it always drew from, so no seed sequence changes. */
const FX_SETTLEMENT_IDS = new Set(['1050-EUR Settlement', '1060-GBP Settlement', '1070-AED Settlement', '1075-CAD Settlement', '1080-JPY Settlement', '1085-CNY Settlement']);
// Bank-only subset kept for the data generator + any bank-specific consumers.
export const BANK_ACCOUNTS = PAY_FROM_ACCOUNTS.filter((a) => a.type === 'bank');

const memos = [
  'Weekly AP payment run',
  'Net-30 settlement',
  'Partial payment per agreement',
  'Early-pay discount capture',
  'Consolidated multi-invoice payment',
  'Wire settlement - international vendor',
  'Month-end close payment batch',
  'Advance on order confirmation',
  'Deposit per contract terms',
  'Quarterly services retainer',
];

// Weighted status draws — most payments live at Paid, most prepayments
// still carry an unapplied balance (they feed Prepayments Outstanding).
function drawPaymentStatus(): string {
  const r = rand();
  // Draft payments no longer exist (Eli review 7/15/26).
  if (r < 0.30) return 'Scheduled';
  if (r < 0.88) return 'Paid';
  // Reversed: completed then returned (bounced/failed transfer).
  if (r < 0.94) return 'Reversed';
  return 'Cancelled';
}
function drawPrepaymentStatus(): string {
  const r = rand();
  if (r < 0.4) return 'Unapplied';
  if (r < 0.65) return 'Partially Applied';
  if (r < 0.9) return 'Fully Applied';
  return 'Cancelled';
}

function refFor(method: string): string {
  if (method === 'Check') return `CHK-${String(40000 + Math.floor(rand() * 9000))}`;
  if (method === 'Wire') return `WIRE-${String(700000 + Math.floor(rand() * 90000))}`;
  if (method === 'ACH') return `ACH-${String(900000 + Math.floor(rand() * 90000))}`;
  if (method === 'Card') return `CARD-${String(5000 + Math.floor(rand() * 4000))}`;
  if (method === 'Cash') return `CASH-${String(1000 + Math.floor(rand() * 9000))}`;
  return `TRF-${String(300000 + Math.floor(rand() * 90000))}`;
}

// Seeded payments may only claim application to invoices whose own row
// acknowledges received money (9/15/26): the listing's Payment Status and
// the detail page's journey both read the invoice row as the source of
// truth, so an application against an Unpaid invoice made the two
// surfaces disagree. Pool = invoices seeded Partially Paid / Paid in
// Full; the first listing rows stay fresh by construction (they seed as
// Pending Approval / Approved).
const PAID_INVOICE_POOL = mockInvoices
  .filter(
    (i) =>
      (i.status === 'Partially Paid' || i.status === 'Paid in Full') &&
      i.type !== 'Pre-Invoice' &&
      // The FX Gain/Loss examples have payments of their own (PAYMENT_FX_DEMO).
      !i.id.startsWith('inv-fx-'),
  )
  .map((i) => i.invoiceNumber);
const paidPoolPick = (n: number) => PAID_INVOICE_POOL[n % PAID_INVOICE_POOL.length];

function generatePayments(count: number): Payment[] {
  const payments: Payment[] = [];
  const today = new Date();
  const SPAN_DAYS = 365;
  const startDate = new Date(today);
  startDate.setDate(today.getDate() - SPAN_DAYS);

  for (let i = 0; i < count; i++) {
    const paymentDate = new Date(startDate);
    paymentDate.setDate(startDate.getDate() + Math.floor((i / count) * SPAN_DAYS));
    const createdDate = new Date(paymentDate);
    createdDate.setDate(paymentDate.getDate() + Math.floor(rand() * 2));

    // ~28% prepayments; first row is always a fresh Unapplied prepayment
    // so the listing leads with the advance story.
    const type: PaymentType = i === 0 ? 'Prepayment' : rand() < 0.28 ? 'Prepayment' : 'Payment';
    const vendor = vendors[Math.floor(rand() * vendors.length)];
    const method = methods[Math.floor(rand() * methods.length)];
    // Pick a pay-from account whose type matches the method (Card → Card
    // Payable, Cash → Petty Cash, bank methods → a bank account).
    const acctPool = PAY_FROM_ACCOUNTS.filter((a) => a.type === accountTypeForMethod(method) && !FX_SETTLEMENT_IDS.has(a.id));
    const payFromPool = acctPool.length ? acctPool : BANK_ACCOUNTS.filter((a) => !FX_SETTLEMENT_IDS.has(a.id));
    const bankAccount = payFromPool[Math.floor(rand() * payFromPool.length)].id;
    // rand() is drawn either way so the seeded stream stays identical
    // whether or not the row is pinned.
    const randomCreator = users[Math.floor(rand() * users.length)];
    const createdBy = i < PINNED_CREATORS.length ? PINNED_CREATORS[i] : randomCreator;
    const amount = Math.floor(rand() * 45000) + 2500;
    const status = type === 'Payment'
      ? (i === 1 ? 'Paid' : drawPaymentStatus())
      : (i === 0 ? 'Unapplied' : drawPrepaymentStatus());

    // Applied invoices + prepayment economics per status
    let appliedAmount = 0;
    const appliedInvoices: AppliedInvoiceRef[] = [];
    if (type === 'Payment') {
      // A payment carries its allocation from the start; it only
      // counts as settled once Paid, but the plan is always visible.
      if (status !== 'Cancelled') {
        const invCount = Math.floor(rand() * 3) + 1;
        let remaining = amount;
        for (let j = 0; j < invCount; j++) {
          const isLast = j === invCount - 1;
          const slice = isLast ? remaining : Math.round(remaining * (rand() * 0.4 + 0.2));
          remaining -= slice;
          appliedInvoices.push({
            // Drawn from the paid-acknowledging pool so the target
            // invoice's own status backs the application (9/15/26).
            invoiceNumber: paidPoolPick(i * 7 + j * 13),
            amount: slice,
          });
        }
        appliedAmount = status === 'Paid' ? amount : 0;
      }
    } else {
      // Prepayment: how much of the advance has been consumed so far.
      if (status === 'Partially Applied') appliedAmount = Math.round(amount * (rand() * 0.5 + 0.2));
      else if (status === 'Fully Applied') appliedAmount = amount;
      if (appliedAmount > 0) {
        const invCount = appliedAmount === amount ? Math.floor(rand() * 2) + 1 : 1;
        let remaining = appliedAmount;
        for (let j = 0; j < invCount; j++) {
          const isLast = j === invCount - 1;
          const slice = isLast ? remaining : Math.round(remaining * 0.6);
          remaining -= slice;
          appliedInvoices.push({
            // Same paid-acknowledging pool as payments (9/15/26).
            invoiceNumber: paidPoolPick(i * 11 + j * 17),
            amount: slice,
          });
        }
      }
    }
    const unappliedAmount =
      type === 'Prepayment' && (status === 'Unapplied' || status === 'Partially Applied')
        ? Math.round((amount - appliedAmount) * 100) / 100
        : 0;

    payments.push({
      id: `pmt-${i + 1}`,
      // One sequence for payments and advances (10/29): PMT-000001, PMT-000002, ...
      paymentNumber: formatPaymentId(i + 1),
      type,
      vendor,
      paymentDate: paymentDate.toISOString().split('T')[0],
      createdDate: createdDate.toISOString().split('T')[0],
      paymentMethod: method,
      bankAccount,
      apAccount: type === 'Prepayment' ? '1300-Vendor Prepayments' : '2000-Accounts Payable',
      amount,
      appliedInvoices,
      appliedAmount,
      unappliedAmount,
      linkedPO: type === 'Prepayment' && rand() < 0.5 ? String(2000 + Math.floor(rand() * 900)) : undefined,
      currency: 'USD',
      reference: refFor(method),
      memo: memos[Math.floor(rand() * memos.length)],
      status,
      // A currently-scheduled payment IS scheduled; a paid/reversed one
      // was scheduled first only ~1/3 of the time, the rest paid directly
      // (spec lifecycle 7/22/26). Prepayments are never scheduled.
      wasScheduled:
        type === 'Payment' &&
        (status === 'Scheduled' || ((status === 'Paid' || status === 'Reversed') && schedRand() < 0.34)),
      createdBy,
      ...(() => {
        // Last touch lands between creation and today; a different
        // teammate than the creator about half the time.
        const updated = new Date(createdDate);
        updated.setDate(createdDate.getDate() + Math.floor(auditRand() * 45));
        if (updated > today) updated.setTime(today.getTime());
        return {
          updatedDate: updated.toISOString().split('T')[0],
          updatedBy: auditRand() < 0.5 ? createdBy : users[Math.floor(auditRand() * users.length)],
        };
      })(),
      // Check-print trail (Eli 9/25): most seeded checks were confirmed
      // printed the day they paid; every 5th reads as a hand-written
      // manual check; every 7th stays UNPRINTED so the amber detail state
      // is reachable in the demo.
      ...(method === 'Check' && i % 7 !== 3
        ? {
            checkPrint: {
              status: (i % 5 === 0 ? 'manual' : 'printed') as 'printed' | 'manual',
              by: createdBy,
              at: paymentDate.toISOString().split('T')[0],
            },
          }
        : {}),
    });
  }

  return payments;
}

// ── Anchored prepayments (feedback 7/14/26) ────────────────────────────
// A prepayment is recorded against either a pre-invoice or the vendor
// account. The generator above only produces on-account advances, so a few
// Unapplied ones are re-anchored here to real payable pre-invoices from the
// invoice seed: preInvoiceId + autoApply drive the "prepayment attached"
// chip in the payment picker and the locked auto-apply in step 2.
function anchorPrepaymentsToPreInvoices(payments: Payment[]): Payment[] {
  // Anchored demos must be UNMISSABLE on the run's Step 2 (8/28/26
  // evening): the proposal's first accordion is Check, so the anchors
  // target open invoices of CHECK-primary vendors — one anchor each
  // across several vendors, pre-invoices first. Any run that picks one
  // of these invoices shows an auto-applied prepayment right where the
  // page opens.
  const seen = new Set<string>();
  const picks = mockInvoices
    .filter(
      (inv) =>
        (inv.status === 'Approved' || inv.status === 'Partially Paid') &&
        inv.outstandingBalance > 0 &&
        inv.type !== 'Standalone' &&
        paymentMethodsForVendor(inv.vendor).primary === 'Check',
    )
    .sort((a, b) => (a.type === 'Pre-Invoice' ? 0 : 1) - (b.type === 'Pre-Invoice' ? 0 : 1))
    .filter((inv) => (seen.has(inv.vendor) ? false : (seen.add(inv.vendor), true)))
    .slice(0, 6);
  const anchorable = payments.filter((p) => p.type === 'Prepayment' && p.status === 'Unapplied');
  picks.forEach((inv, i) => {
    const p = anchorable[i];
    if (!p) return;
    // The advance is a sensible partial deposit: 40% of the outstanding
    // balance, rounded to whole dollars.
    const advance = Math.max(500, Math.round(inv.outstandingBalance * 0.4));
    p.vendor = inv.vendor;
    p.preInvoiceId = inv.invoiceNumber;
    p.autoApply = true;
    p.amount = advance;
    p.unappliedAmount = advance;
    p.linkedPO = inv.linkedPOs?.[0];
    p.memo = `Deposit against ${inv.invoiceNumber}`;
  });
  return payments;
}

// The pay flow lists vendors by open payable due (desc), so the FIRST
// card is the vendor with the largest outstanding. Guarantee that vendor
// demos the whole prepayment story (feedback 7/22/26): a few on-account
// advances to pick from PLUS one or two anchored to a pre-invoice that
// auto-apply. Seeded deterministically for whoever tops the list.
/** Vendors that also bill in a second currency (see mockInvoices). */
const SECOND_CURRENCY_OF: Record<string, string> = { 'Acme Supplies Co.': 'GBP' };

function seedFirstVendorPrepayments(payments: Payment[]): Payment[] {
  const payable = (inv: (typeof mockInvoices)[number]) =>
    (inv.status === 'Approved' || inv.status === 'Partially Paid' || inv.status === 'Pending Approval') &&
    inv.outstandingBalance > 0 &&
    !inv.is_payment_held;
  const due: Record<string, number> = {};
  mockInvoices.forEach((i) => {
    if (payable(i)) due[i.vendor] = (due[i.vendor] ?? 0) + i.outstandingBalance;
  });
  const first = Object.entries(due).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!first) return payments;
  // In the vendor's own currency (Currency & Exchange Rates), like its invoices.
  const firstCurrency = mockInvoices.find((inv) => inv.vendor === first)?.currency ?? BASE_CURRENCY;

  const now = new Date();
  const ago = (n: number) => {
    const d = new Date(now);
    d.setDate(now.getDate() - n);
    return d.toISOString().split('T')[0];
  };
  const mk = (n: number, amount: number, extra: Partial<Payment>): Payment => ({
    id: `pmt-seed-fv-${n}`,
    paymentNumber: formatPaymentId(101 + n),
    type: 'Prepayment',
    vendor: first,
    // Recorded months back, so each carries a rate of its own day (the
    // vendor credit banner shows the rate each advance was paid at).
    paymentDate: ago(240 + n * 21),
    createdDate: ago(240 + n * 21),
    paymentMethod: 'Wire',
    bankAccount: '1010-Operating',
    apAccount: '1300-Vendor Prepayments',
    amount,
    appliedInvoices: [],
    appliedAmount: 0,
    unappliedAmount: amount,
    currency: firstCurrency,
    ...stampPaymentRate(firstCurrency, ago(240 + n * 21)),
    reference: `WIRE-${String(760000 + n * 137)}`,
    memo: 'On-account advance, available to apply',
    status: 'Unapplied',
    createdBy: 'Ahtisham Ahmad',
    wasScheduled: false,
    ...extra,
  });

  // 3 on-account advances to choose from ($1,000 / $3,000 / $5,000).
  const onAccount = [1000, 3000, 5000].map((amt, i) => mk(i + 1, amt, {}));
  // A credit in the vendor's second currency (Mahreen 12/14): it applies
  // only to that currency's invoices, so the vendor shows
  // "Available $9,000.00 · £2,000.00".
  const second = SECOND_CURRENCY_OF[first];
  if (second) {
    onAccount.push(mk(4, 2000, { currency: second, ...stampPaymentRate(second, ago(240 + 4 * 21)), memo: `On-account advance in ${second}, available to apply` }));
  }

  // 1 to 2 advances anchored to the vendor's own open invoices so the
  // "invoice-level prepayment" case always demos. Pre-invoices are the
  // natural target, but any open order-based invoice works (the anchor is
  // just a preInvoiceId → invoiceNumber link); standalone bills excluded.
  const anchored = mockInvoices
    .filter(
      (inv) =>
        inv.vendor === first &&
        (inv.status === 'Approved' || inv.status === 'Partially Paid') &&
        inv.outstandingBalance > 0 &&
        inv.type !== 'Standalone',
    )
    .sort((a, b) => (a.type === 'Pre-Invoice' ? 0 : 1) - (b.type === 'Pre-Invoice' ? 0 : 1))
    .slice(0, 2)
    .map((inv, i) => {
      const advance = Math.max(500, Math.round(inv.outstandingBalance * 0.4));
      return mk(10 + i, advance, {
        preInvoiceId: inv.invoiceNumber,
        autoApply: true,
        linkedPO: inv.linkedPOs?.[0],
        memo: `Deposit against ${inv.invoiceNumber}`,
      });
    });

  return [...onAccount, ...anchored, ...payments];
}

/* Currency & Exchange Rates: each payment is in its vendor's currency (what
 * the vendor receives), from an account in that currency or the base
 * currency. One from a base account records what the bank took; the seeds
 * have no bank statement, so that is the amount at the payment date's
 * daily market rate. Applied last, so no seed sequence changes. */
export function vendorPaymentCurrency(vendor: string): string {
  return resolveRegistryVendor(vendor)?.currency ?? currencyForVendorName(vendor);
}
function withPaymentCurrency(list: Payment[]): Payment[] {
  return list.map((p) => {
    const currency = p.currency && p.currency !== 'USD' ? p.currency : vendorPaymentCurrency(p.vendor);
    const account = PAY_FROM_ACCOUNTS.find((a) => a.id === p.bankAccount);
    // The seeds keep the two-currency rule they were drawn with.
    const bankAccount = account && canPayFromInRun(account.currency, currency) ? p.bankAccount : '1010-Operating';
    const rated = { ...p, currency, bankAccount, ...(p.exchangeRate ? {} : stampPaymentRate(currency, p.paymentDate)) };
    const fromBase = isBaseCurrency(PAY_FROM_ACCOUNTS.find((a) => a.id === bankAccount)?.currency ?? BASE_CURRENCY);
    return fromBase && !isBaseCurrency(currency) && rated.bankAmount == null
      ? { ...rated, bankAmount: toBase(rated.amount, rated.exchangeRate ?? 1) }
      : rated;
  });
}

/* ── FX Gain/Loss at payment: one example of each account ────────────
 * (Currency & Exchange Rates.) Ultra Corp's INV-000219 and INV-000220
 * (data/mockInvoices.ts) were invoiced Oct 16, 2025 at 1 GBP = ₨340.6802 PKR,
 * so A/P carried them at that rate. Each is paid in full:
 *   PMT-000121 pays INV-000219, £10,000.00, from 1020 Corporate Checking
 *     (PKR) on Oct 24, 2025. The bank took ₨3,503,000.00, so it converted
 *     at ₨350.3000 (the day's mid-market rate was ₨349.2371). A/P carried
 *     ₨3,406,802.00: a loss of ₨96,198.00.
 *   PMT-000122 pays INV-000220, £6,000.00, from 1060 GBP Settlement on
 *     Nov 24, 2025. Nothing converts; the pounds are valued at that day's
 *     mid-market rate, ₨337.9177, so they cost ₨2,027,506.20 against
 *     ₨2,044,081.20 carried: a gain of ₨16,575.00.
 * The journals are built by the rule Record Payment posts with. */
function paymentFxDemo(opts: {
  n: number;
  invoiceNumber: string;
  paymentDate: string;
  bankAccount: string;
  bankAmount?: number;
  method: string;
  reference: string;
  /** Scheduled, not paid yet: recorded this day, at the payment date's rate
   *  as an estimate (25 Nov 2026, Nophil item 9). */
  scheduledOn?: string;
}): Payment | null {
  const inv = mockInvoices.find((i) => i.invoiceNumber === opts.invoiceNumber);
  const account = PAY_FROM_ACCOUNTS.find((a) => a.id === opts.bankAccount);
  if (!inv || !account) return null;
  const amount = inv.amount;
  const base = {
    currency: inv.currency,
    amount,
    paymentDate: opts.paymentDate,
    bankAmount: opts.bankAmount,
    exchangeRate: stampPaymentRate(inv.currency, opts.paymentDate).exchangeRate,
  };
  const rate = paymentRateOf(base);
  const scheduled = !!opts.scheduledOn;
  // From a base account the estimate is the amount at that rate; the bank's
  // own figure comes when it's marked paid.
  const estimatedBank = scheduled && isBaseCurrency(account.currency) && !isBaseCurrency(inv.currency) && opts.bankAmount == null
    ? toBase(amount, rate)
    : undefined;
  const gl = buildPaymentGlFx({
    currency: inv.currency,
    lines: [{ invoiceNumber: inv.invoiceNumber, amount, rate: inv.exchangeRate ?? 1, rateDate: inv.rateDate, apAccount: inv.apAccount }],
    apAccount: inv.apAccount,
    cash: amount,
    bankGl: account.creditGl,
    accountCurrency: account.currency,
    bankAmount: opts.bankAmount,
    paymentRate: rate,
    paymentDate: opts.paymentDate,
    description: `Settle ${inv.invoiceNumber} · ${inv.vendor}`,
  });
  return {
    id: `pmt-fx-demo-${opts.n}`,
    paymentNumber: formatPaymentId(opts.n),
    type: 'Payment',
    vendor: inv.vendor,
    paymentDate: opts.paymentDate,
    createdDate: opts.scheduledOn ?? opts.paymentDate,
    paymentMethod: opts.method,
    bankAccount: account.id,
    apAccount: inv.apAccount,
    amount,
    appliedInvoices: [{ invoiceNumber: inv.invoiceNumber, amount }],
    // A scheduled payment applies nothing until it's paid.
    appliedAmount: scheduled ? 0 : amount,
    unappliedAmount: 0,
    currency: inv.currency,
    ...(opts.bankAmount != null ? { bankAmount: opts.bankAmount, rateEdited: true } : {}),
    ...(estimatedBank != null ? { bankAmount: estimatedBank } : {}),
    exchangeRate: rate,
    rateType: 'mid',
    rateDate: opts.paymentDate,
    reference: opts.reference,
    memo: `Payment for ${inv.invoiceNumber}`,
    printMemo: inv.invoiceNumber,
    status: scheduled ? 'Scheduled' : 'Paid',
    wasScheduled: scheduled,
    createdBy: 'Ahtisham Ahmad',
    updatedDate: opts.scheduledOn ?? opts.paymentDate,
    updatedBy: 'Ahtisham Ahmad',
    perInvoiceSplit: [{ invoiceNumber: inv.invoiceNumber, cash: amount, credit: 0 }],
    glEntries: gl.entries,
  };
}

export const PAYMENT_FX_DEMO: Payment[] = [
  paymentFxDemo({ n: 121, invoiceNumber: 'INV-000219', paymentDate: '2025-10-24', bankAccount: '1020-Payroll', bankAmount: 3_503_000, method: 'Wire', reference: 'WIRE-771219' }),
  paymentFxDemo({ n: 122, invoiceNumber: 'INV-000220', paymentDate: '2025-11-24', bankAccount: '1060-GBP Settlement', method: 'Wire', reference: 'WIRE-771220' }),
].filter((p): p is Payment => p !== null);

/* ── Mark as paid asks for the bank's rate (25 Nov 2026, Nophil item 9) ──
 *   PMT-000123 pays Acme Corp's INV-000221, $10,000.00, from 1010 JPMorgan
 *     Operating (PKR) on Nov 28, 2026. Scheduled on Nov 20 at the daily market
 *     rate, so the bank's figure is an estimate at it. Mark as paid asks for
 *     the rate the bank used; at ₨281.2500 it took ₨2,812,500.00, more than
 *     the estimate: an FX Loss. (The day's rate moves since 2 Dec 2026, when
 *     days after the last sync stopped all taking the 10 Apr 2026 rate.) */
/* ── Scheduled for today: the bank's rate is due (27 Nov 2026, Mahreen 7e) ──
 *   PMT-000124 pays Pacific Trading Co's USD invoice (INV-000110, or the
 *     vendor's next open USD invoice if that one isn't open) in full from
 *     1010 JPMorgan Operating (PKR). It was scheduled a week ago for TODAY
 *     (dates relative to the demo clock, localTodayIso), so the bank
 *     converts today: the invoice's Payments tab and Payment History show
 *     "PMT-000124 was scheduled for today" with Enter rate, which opens Mark
 *     as paid for the rate the bank gave. Until then it is an estimate at
 *     today's daily market rate. */
const daysFromToday = (n: number) => {
  const d = new Date(`${localTodayIso()}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const DUE_TODAY_INVOICE = (() => {
  const open = (i: (typeof mockInvoices)[number]) =>
    i.vendor === 'Pacific Trading Co' && i.currency === 'USD' && i.status === 'Approved' && !i.is_payment_held &&
    i.type !== 'Pre-Invoice' && i.outstandingBalance > 0 && i.outstandingBalance >= i.amount - 0.004;
  return (mockInvoices.find((i) => i.invoiceNumber === 'INV-000110' && open(i)) ?? mockInvoices.find(open))?.invoiceNumber;
})();

export const SCHEDULED_FX_DEMO: Payment[] = [
  paymentFxDemo({ n: 123, invoiceNumber: 'INV-000221', paymentDate: '2026-11-28', scheduledOn: '2026-11-20', bankAccount: '1010-Operating', method: 'Wire', reference: 'WIRE-771221' }),
  DUE_TODAY_INVOICE
    ? paymentFxDemo({ n: 124, invoiceNumber: DUE_TODAY_INVOICE, paymentDate: daysFromToday(0), scheduledOn: daysFromToday(-7), bankAccount: '1010-Operating', method: 'Wire', reference: 'WIRE-771224' })
    : null,
  /* Scheduled for three days from now (Mahreen, 7 Dec 2026, evening):
   *   PMT-000125 pays Global Logistics Partners' INV-000161 from 1010
   *   JPMorgan Operating (PKR). Until its payment date its Currency
   *   configuration shows today's rate, an estimate, and its FX variance at
   *   it; nothing can be entered until that day. */
  paymentFxDemo({ n: 125, invoiceNumber: 'INV-000161', paymentDate: daysFromToday(3), scheduledOn: daysFromToday(-1), bankAccount: '1010-Operating', method: 'Wire', reference: 'WIRE-771225' }),
].filter((p): p is Payment => p !== null);

/* ── Vendor credit from a vendor return (Mahreen, 7 Dec 2026, pointer 12) ──
 * "Unused credit stays in its own currency at its original rate. It shows as
 * available credit when making a vendor payment." Mountain Equipment Co.
 * bills in EUR; return RMA-01006 left it €640.00 of credit on Dec 6, 2026.
 * It keeps that day's rate (as an advance keeps the rate of the day it was
 * paid), applies only to its EUR invoices, and the gap against an invoice's
 * rate posts as currency gain or loss. Seeded beside the advances, so Record
 * Payment and the payment run list it with them, labelled by the return. */
export const RETURN_CREDIT_DEMO: Payment = {
  id: 'vc-return-rma-01006',
  paymentNumber: 'RMA-01006',
  sourceReturnId: 'RMA-01006',
  type: 'Prepayment',
  vendor: 'Mountain Equipment Co.',
  paymentDate: '2026-12-06',
  createdDate: '2026-12-06',
  paymentMethod: 'Vendor Return',
  bankAccount: '',
  apAccount: '2110-AP-Trade',
  amount: 640,
  appliedInvoices: [],
  appliedAmount: 0,
  unappliedAmount: 640,
  currency: 'EUR',
  ...stampPaymentRate('EUR', '2026-12-06'),
  reference: 'RMA-01006',
  memo: 'Vendor credit from return RMA-01006',
  status: 'Unapplied',
  createdBy: 'Ahtisham Ahmad',
  wasScheduled: false,
};

export const mockPayments = [
  ...withPaymentCurrency(seedFirstVendorPrepayments(anchorPrepaymentsToPreInvoices(generatePayments(100)))),
  ...PAYMENT_FX_DEMO,
  ...SCHEDULED_FX_DEMO,
  RETURN_CREDIT_DEMO,
];
