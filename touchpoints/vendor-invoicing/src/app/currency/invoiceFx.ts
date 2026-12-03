import type { Invoice, InvoiceRateBasis } from '@/app/data/mockInvoices';
import { localTodayIso } from '@/app/lib/dueBucket';
import { BASE_CURRENCY, isBaseCurrency } from './currencies';
import { DEFAULT_RATE_TYPE, RATE_PROVIDER, rateOn, toBase, type RateType } from './rates';

/* ── An invoice's currency and rate (spec 4.4) ────────────────────────
 * An invoice is written in its own currency (the PO's, else the vendor's)
 * and carries the rate taken on its posting date: mid-market (read-only)
 * or corporate (editable on the invoice). A/P posts in the base currency at
 * that rate, and it is the rate a later payment is compared against.
 * Everything that sums or posts invoices converts through here. */

const todayIso = localTodayIso;

export interface InvoiceFx {
  currency: string;
  /** Base currency per one unit of `currency` (1 for the base currency). */
  rate: number;
  rateType: RateType;
  /** The day the rate is for. */
  rateDate: string;
  /** "Open Exchange Rates", "Corporate rate", "Entered on the invoice". */
  source: string;
  /** No rate taken yet (a pre-invoice posts when paid): today's rate stands in. */
  provisional: boolean;
  isBase: boolean;
  /** What the rate date is, for the hover: "vendor invoice date", "PO date"… */
  dateLabel: string;
}

/** The "Rate as of" date's name, lower case for running text. */
export const RATE_BASIS_DATE_LABEL: Record<InvoiceRateBasis, string> = {
  invoiceDate: 'vendor invoice date',
  receivingDate: 'receiving date',
  poDate: 'PO date',
  postingDate: 'posting date',
  paidDate: 'payment date',
};

type FxFields = Pick<Invoice, 'currency' | 'postingDate' | 'invoiceDate'> &
  Partial<Pick<Invoice, 'exchangeRate' | 'rateType' | 'rateDate' | 'rateEdited' | 'rateBasis'>>;

export function rateSourceLabel(type: RateType, edited?: boolean): string {
  if (type === 'mid') return RATE_PROVIDER;
  return edited ? 'Corporate rate, changed on the invoice' : 'Corporate rate';
}

export function invoiceFx(inv: FxFields): InvoiceFx {
  const currency = (inv.currency || BASE_CURRENCY).toUpperCase();
  const rateType = inv.rateType ?? DEFAULT_RATE_TYPE;
  const docDate = inv.postingDate || inv.invoiceDate || todayIso();
  if (isBaseCurrency(currency)) {
    return { currency, rate: 1, rateType, rateDate: docDate, source: 'Base currency', provisional: false, isBase: true, dateLabel: RATE_BASIS_DATE_LABEL[inv.rateBasis ?? 'postingDate'] };
  }
  if (inv.exchangeRate && inv.exchangeRate > 0) {
    return {
      currency,
      rate: inv.exchangeRate,
      rateType,
      rateDate: inv.rateDate || docDate,
      source: rateSourceLabel(rateType, inv.rateEdited),
      provisional: false,
      isBase: false,
      dateLabel: RATE_BASIS_DATE_LABEL[inv.rateBasis ?? 'postingDate'],
    };
  }
  // Not posted yet: today's rate of the same type (mid-market if there's none).
  const today = todayIso();
  const quote = rateOn(currency, today, rateType);
  const usable = quote.rate != null ? quote : rateOn(currency, today, 'mid');
  return {
    currency,
    rate: usable.rate ?? 1,
    rateType: usable.type,
    rateDate: today,
    source: rateSourceLabel(usable.type),
    provisional: true,
    isBase: false,
    dateLabel: 'today',
  };
}

/** Statuses an invoice has posted in (Approved onward): its rate is fixed. */
export const POSTED_INVOICE_STATUSES = ['Approved', 'Partially Paid', 'Paid in Full', 'Settled', 'Payment Hold'];

/** Whether an invoice's rate is locked (Currency Touchpoints Map, 24 Nov
 *  2026): Draft and Pending Approval are unlocked; posted is locked at the
 *  posting-date rate. A pre-invoice takes its rate when it's paid, so it
 *  locks then. */
export function invoiceRateLocked(inv: FxFields & Pick<Invoice, 'status'>): boolean {
  return POSTED_INVOICE_STATUSES.includes(inv.status) && !invoiceFx(inv).provisional;
}

/** An invoice amount (its total, balance, a line…) in the base currency. */
export const toInvoiceBase = (inv: FxFields, amount: number) => toBase(amount, invoiceFx(inv).rate);

/** A bill's total in base with its prepaid part at the prepayment's rate
 *  (IFRIC 22, 3 Dec 2026): each prepayment applied, in order and up to the
 *  total, at the rate it was paid at; the rest at the bill's own rate (its
 *  posting date's). What's still owed stays in the vendor's currency and
 *  converts at the bill's rate. */
export function prepaidSplitBase(
  total: number,
  rate: number,
  prepayments: { amount: number; rate?: number }[] = [],
): { prepaid: number; prepaidBase: number; rest: number; restBase: number; base: number } {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  let left = Math.max(0, total);
  let prepaid = 0;
  let prepaidBase = 0;
  for (const p of prepayments) {
    const used = r2(Math.min(Math.max(0, p.amount), left));
    if (used <= 0.004) continue;
    left = r2(left - used);
    prepaid = r2(prepaid + used);
    prepaidBase = r2(prepaidBase + toBase(used, p.rate && p.rate > 0 ? p.rate : rate));
  }
  const rest = r2(Math.max(0, total) - prepaid);
  const restBase = toBase(rest, rate);
  return { prepaid, prepaidBase, rest, restBase, base: r2(prepaidBase + restBase) };
}

/** A bill, its pre-invoices and its prepayments are in one currency (3 Dec
 *  2026, as Sage Intacct and NetSuite enforce): only those in the bill's
 *  currency apply to it, and a bill with any applied keeps its currency.
 *  The message when a change would break that; null when it doesn't. */
export function sameCurrencyMessage(billCurrency: string, appliedCurrencies: (string | null | undefined)[]): string | null {
  const bill = (billCurrency || BASE_CURRENCY).toUpperCase();
  const applied = Array.from(new Set(appliedCurrencies.map((c) => (c || BASE_CURRENCY).toUpperCase())));
  const other = applied.find((c) => c !== bill);
  if (!other) return null;
  return `Prepayments and pre-invoices on this bill are in ${applied.length === 1 ? other : applied.join(' and ')}. A bill must be in the same currency.`;
}

/** Whether a prepayment or pre-invoice in `currency` can apply to a bill in
 *  `billCurrency` (sameCurrencyMessage). An unknown currency is the bill's. */
export const appliesToBill = (billCurrency: string, currency: string | null | undefined) =>
  !currency || currency.toUpperCase() === (billCurrency || BASE_CURRENCY).toUpperCase();

/** A posted bill's total in base: the prepaid part at each prepayment's
 *  rate and the rest at the bill's (prepaidSplitBase). */
export function invoiceTotalBase(inv: FxFields & Pick<Invoice, 'amount' | 'appliedPrepayments'>): number {
  const fx = invoiceFx(inv);
  if (fx.isBase) return inv.amount;
  return prepaidSplitBase(inv.amount, fx.rate, inv.appliedPrepayments ?? []).base;
}

/** An invoice's base equivalent on the lists (Mahreen, 27 Nov 2026, 6a): a
 *  posted invoice's fixed base amount, at its own rate; an unposted one
 *  (Pending Approval, a pre-invoice not yet paid) an estimate at today's
 *  rate, marked ≈. A base-currency invoice is its own amount. */
export function invoiceBaseEquivalent(
  inv: FxFields & Pick<Invoice, 'status'> & Partial<Pick<Invoice, 'amount' | 'appliedPrepayments'>>,
  amount: number,
): { base: number; estimate: boolean } {
  const code = (inv.currency || BASE_CURRENCY).toUpperCase();
  if (isBaseCurrency(code)) return { base: amount, estimate: false };
  if (invoiceRateLocked(inv)) {
    // The whole bill: its prepaid part at the prepayment's rate (IFRIC 22).
    if (inv.amount != null && Math.abs(amount - inv.amount) < 0.005 && inv.appliedPrepayments?.length) {
      return { base: invoiceTotalBase({ ...inv, amount: inv.amount }), estimate: false };
    }
    return { base: toInvoiceBase(inv, amount), estimate: false };
  }
  return { base: toTodayBase(code, amount), estimate: true };
}

/** Today's rate for a currency: Company Setup's rate type, mid-market when
 *  there's none of that type (25 Nov 2026, Nophil item 8). The invoice
 *  lists' "Amount (PKR)" estimate converts at it; an invoice's own amount
 *  stays in its currency. */
export function todayFx(currency: string): InvoiceFx {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  const today = todayIso();
  if (isBaseCurrency(code)) {
    return { currency: code, rate: 1, rateType: DEFAULT_RATE_TYPE, rateDate: today, source: 'Base currency', provisional: false, isBase: true, dateLabel: 'today' };
  }
  const quote = rateOn(code, today, DEFAULT_RATE_TYPE);
  const usable = quote.rate != null ? quote : rateOn(code, today, 'mid');
  return {
    currency: code,
    rate: usable.rate ?? 1,
    rateType: usable.type,
    rateDate: today,
    source: rateSourceLabel(usable.type),
    provisional: false,
    isBase: false,
    dateLabel: 'today',
  };
}

/** An amount in a currency, in the base currency at today's rate (an estimate). */
export const toTodayBase = (currency: string, amount: number) => toBase(amount, todayFx(currency).rate);

/** "≈ " for a base-currency total that converts any foreign amount, "" when
 *  it's all in the base currency (25 Nov 2026, Nophil item 8): totals stay
 *  in the base currency and say they're estimates, as a run's total does. */
export function approxMark(currencies: Iterable<string | null | undefined>): string {
  for (const c of currencies) if (!isBaseCurrency((c || BASE_CURRENCY).toUpperCase())) return '≈ ';
  return '';
}

/** The rate fields to stamp on an invoice, taken on the given day (its
 *  posting date unless a basis says otherwise). */
export function stampRate(
  currency: string,
  day: string | undefined,
  rateType: RateType = DEFAULT_RATE_TYPE,
  basis?: InvoiceRateBasis,
): Pick<Invoice, 'exchangeRate' | 'rateType' | 'rateDate' | 'rateBasis'> {
  if (!day) return {};
  const quote = rateOn(currency, day, rateType);
  if (quote.rate == null) return {};
  return { exchangeRate: quote.rate, rateType, rateDate: quote.date, ...(basis ? { rateBasis: basis } : {}) };
}

/** A PO's own rate: the mid-market rate on its PO date (spec 4.3), the
 *  commitment an invoice's rate is compared against. Null when unknown. */
export function poRateFx(po: { currency?: string; exchangeRate?: number; poDate: string }): InvoiceFx | null {
  if (!po.currency || !po.exchangeRate) return null;
  return {
    currency: po.currency,
    rate: po.exchangeRate,
    rateType: 'mid',
    rateDate: po.poDate,
    source: RATE_PROVIDER,
    provisional: false,
    isBase: isBaseCurrency(po.currency),
    dateLabel: 'PO date',
  };
}

/* ── A vendor's currency (spec 4.2) ───────────────────────────────────
 * The partner record's default currency. Seeded per vendor name, so the
 * vendor registry, the invoices and the POs always agree. Local vendors bill
 * in the base currency; the rest in their own. */

const VENDOR_CURRENCY_MIX: [string, number][] = [
  ['USD', 38], ['PKR', 22], ['EUR', 12], ['GBP', 8], ['AED', 8], ['CNY', 7], ['SAR', 5],
];
const MIX_TOTAL = VENDOR_CURRENCY_MIX.reduce((s, [, w]) => s + w, 0);

/** Pinned so the demo's first screens show the range. Acme Corp (first in
 *  both vendor pickers) and Global Corp (the payments list's first row, as
 *  "Global Logistics Partners") are USD, so the first example is in dollars. */
const PINNED_VENDOR_CURRENCY: Record<string, string> = {
  'Acme Corp': 'USD',
  'Global Corp': 'USD',
  'Superior Industries': 'EUR',
  'Acme Industries': 'USD',
  'Ultra Corp': 'GBP',
};

export function currencyForVendorName(name: string): string {
  const pinned = PINNED_VENDOR_CURRENCY[name.trim()];
  if (pinned) return pinned;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (Math.imul(h, 31) + name.charCodeAt(i)) | 0;
  let pick = Math.abs(h) % MIX_TOTAL;
  for (const [code, weight] of VENDOR_CURRENCY_MIX) {
    if (pick < weight) return code;
    pick -= weight;
  }
  return BASE_CURRENCY;
}
