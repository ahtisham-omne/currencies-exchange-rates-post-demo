import type { RMA } from '@/app/data/mockRMAs';
import type { LinkedFinancialRecord } from '@/app/data/invoiceLinkedRecords';
import { PAY_TO_ACCOUNTS, type PayFromAccount } from '@/app/data/mockPayments';
import {
  rmaSettlementBase,
  rmaSettlementParts,
  type RMAGLRates,
  type RMASettlementBase,
  type RMASettlementParts,
} from '@/app/data/rmaGLEntries';
import { BASE_CURRENCY, isBaseCurrency } from './currencies';
import { getRMALinkedRecords } from '@/app/data/rmaLinkedRecords';
import { RATE_PROVIDER, midRateOn, rateOn, todayIso, toBase, type MoneyFx, type RateType } from './rates';
import { averageCostOf, isUnlinkedReturn, returnFx, returnReceipts, rmaCurrency, rmaCurrencyPO, rmaPORateType, rmaRateLock, type PORateLock } from './returnCurrency';

/* ── What a return settles at (Currency Touchpoints Map, 2026-11-24) ────
 * A return's goods reverse at the receiving rate, the rate their receipt was
 * booked at. What the vendor settles (the credit note and the refund) is worth
 * today's rate instead: the rate type follows the PO (mid-market or
 * corporate, changeable in the return's currency configuration), it is taken
 * on the day the vendor settles, and until then it floats with today's. The
 * gap is the FX variance: settled amount × (settle rate − receiving rate),
 * + to FX Gain, − to FX Loss.
 *
 * Open return: unlocked. Settled (or refused): locked, at the settlement
 * day's rate.
 *
 * Since 2 Dec 2026 (the vendor returns spec, points 6–22; proposed): the rate
 * the return is booked at is the ship date's, because that's when the credit
 * is created. Until the return ships its base amounts are estimates at
 * today's rate ("≈"); once shipped they're fixed. Then:
 *  - Stock leaves at the cost it came in at, its receipt's rate (as Oracle).
 *  - A bill not paid yet: the payable drops in the vendor's currency at the
 *    bill's rate.
 *  - The rest (a refund owed, a vendor credit) at the ship date's rate.
 *  - The gap between what comes back and the stock's cost is the currency
 *    gain or loss (as PeopleSoft).
 *  - A refund that lands converts at the bank's rate; its gap against the
 *    rate the return was booked at is a gain or loss of its own, each part
 *    refund at its own rate.
 *  - A vendor credit stays in the vendor's currency; used on a later invoice,
 *    its rate gap goes to gain or loss there (as NetSuite).
 *  - A restocking fee is in the vendor's currency at the return's rate.
 *
 * Since 3 Dec 2026 (product owner's feedback on vendor returns):
 *  - A credit made from a bill uses the bill's rate, whether or not the bill
 *    is paid (as NetSuite and Dynamics). A refund owed stays at the ship
 *    date's rate.
 *  - The gap is split. gap = (credit at its rate) − (stock leaving at its
 *    receipt cost):
 *      currency part = the amount at the receipt's price, in the vendor's
 *        currency × (its rate − the receipt's rate) → currency gain or loss;
 *      price part = (credit − amount at the receipt's price), in the vendor's
 *        currency × the credit's rate → 5210 Purchase Price Variance.
 *  - Goods returned before they're billed use the receipt's rate, with no
 *    gain or loss, and reduce what's left to bill on the PO.
 *  - A return with no receipt linked leaves at the items' current average
 *    cost, and the whole gap is purchase price variance.
 *  - A refund follows the payments' pattern: the bank's rate (or what the
 *    bank received), bank fees to bank charges, a warning at 5% from the
 *    daily market rate (LogSettlementModal).
 *
 * Since 7 Dec 2026 (Mahreen's vendor returns pointers): a return from a PO
 * whose rate is locked uses the locked rate throughout (receipt, bill and
 * credit), so it has no currency gain or loss, and its rate type can't be
 * switched. Unused credit stays in the return's currency at the rate it was
 * credited at.
 *
 * "Deposited to" is an account, not a bare currency. The return's currency
 * configuration ("Refunded to", "You receive in" until 7 Dec 2026) can name any bank or cash account, in any
 * currency (25 Nov 2026, as a PO's "You pay in"), base-currency ones first.
 * Logging the money that landed (LogSettlementModal) still takes only one in
 * the base currency or the return's (as QuickBooks deposits only into a
 * home-currency account or one in the transaction's currency): its posting
 * converts at the bank only into the base. The money comes back in the
 * account's currency; an account not in PKR adds a Base equivalent. */

/** Accounts a return's money can be logged as landing in: the base
 *  currency's, or the return's own. */
export function depositAccountsFor(currency: string): PayFromAccount[] {
  const code = currency.toUpperCase();
  return PAY_TO_ACCOUNTS.filter((a) => {
    const c = (a.currency ?? BASE_CURRENCY).toUpperCase();
    return c === code || isBaseCurrency(c);
  });
}

/** Accounts a return's currency configuration can name ("Refunded to"):
 *  every bank and cash account, in any currency, base-currency ones first,
 *  then those in the return's currency, then the rest. */
export function receiveInAccountsFor(currency: string): PayFromAccount[] {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  const rank = (a: PayFromAccount) => {
    const c = accountCurrency(a);
    return isBaseCurrency(c) ? 0 : c === code ? 1 : 2;
  };
  return [...PAY_TO_ACCOUNTS].sort((a, b) => rank(a) - rank(b));
}

export const accountCurrency = (a: PayFromAccount | null | undefined) => (a?.currency ?? BASE_CURRENCY).toUpperCase();

/** The account the configuration starts on: the one the return names, from
 *  any currency, else the first base-currency account (1010). */
export function defaultDepositAccount(rma: RMA): PayFromAccount | null {
  const eligible = receiveInAccountsFor(rmaCurrency(rma));
  return eligible.find((a) => a.id === rma.payToAccountId) ?? eligible.find((a) => isBaseCurrency(accountCurrency(a))) ?? eligible[0] ?? null;
}

export interface ReturnSettlementFx extends RMAGLRates {
  foreign: boolean;
  /** "PO-11233", where the return's currency comes from. */
  po: string;
  /** The receiving-day rate, for the hovers (null on a PKR return). */
  receiving: MoneyFx | null;
  /** The PO's rate type: the default. */
  poRateType: RateType;
  /** The type picked (the PO's unless changed). */
  chosenType: RateType;
  /** The type the settle rate actually is: corporate falls back to mid-market
   *  where finance has set none. */
  rateType: RateType;
  rateDate: string;
  rateSource: string;
  rateFellBack: boolean;
  /** Shipped (or refused): the rate the return is booked at is fixed. */
  locked: boolean;
  /** The ship (or refusal) day. */
  settledOn: string | null;
  /** The PO's locked rate: the return uses it, with no gain or loss. */
  rateLock: PORateLock | null;
  /** The return has shipped. */
  shipped: boolean;
  /** The receipt the goods came in on, for "From receipt REC-…". */
  receiptLabel: string | null;
  /** What comes back at the receipt rate: "Original cost". */
  originalCost: number;
  /** The part of what comes back that is a credit made from a bill, in the
   *  return's currency, and that bill's rate: paid or not (3 Dec 2026; it was
   *  only a bill not paid yet). */
  billShare: number;
  billRate: number;
  /** No receipt linked: the stock leaves at the items' current average cost
   *  and the whole gap is purchase price variance (3 Dec 2026). */
  unlinked: boolean;
  /** The goods' current average cost, in base: unlinked returns only. */
  averageCost: number | null;
  /** The vendor's credit less the goods at the receipt's price, in the
   *  return's currency (a credit note only). */
  priceDiff: number;
  /** What the vendor will credit or refund, in its currency: the amount at
   *  the receipt's price plus the price difference. "Expected back". */
  creditAmount: number;
  /** The rate the credit note is valued at: the bill's, else the booked. */
  creditRate: number;
  /** Purchase price variance, in base: + a credit (the vendor gave back more
   *  than the cost), − a debit. */
  ppv: number;
  /** settlesNow − originalCost: the whole gap, fxVariance + ppv. */
  gap: number;
  /** Each refund logged, at the bank's rate, against the booked rate; what
   *  the bank kept, in base. */
  refunds: { id: string; amount: number; date: string; rate: number; fx: number; fees?: number }[];
  /** The refunds' gains or losses added up. */
  refundFx: number;
  account: PayFromAccount | null;
  accountCurrency: string;
  parts: RMASettlementParts;
  /** The parts in PKR at the receiving rate. */
  base: RMASettlementBase;
  /** What the vendor settles, in PKR: a credit made from a bill at the
   *  bill's rate, the rest at the booked rate ("Value today", fixed once
   *  shipped), with the price difference. */
  settlesNow: number;
  /** What comes back, in the deposit account's currency. */
  comesBack: { amount: number; currency: string };
  /** PKR, where the deposit account isn't in it. */
  baseEquivalent: number | null;
  /** The currency part of the gap: the amount at the receipt's price × (its
   *  rate − the receipt's rate). Gain (+) or loss (−). Zero when unlinked. */
  fxVariance: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** The gap between what the vendor credits and what the stock cost, split
 *  into its currency part and its price part (3 Dec 2026). All in base.
 *
 *  - `atBillRate` of the amount at the receipt's price is a credit made from
 *    a bill, at `billRate`; the rest is at `bookedRate`.
 *  - `priceDiff` (vendor's currency) is at `creditRate`.
 *  - `cost` is the stock leaving, at its receipt's cost (or the average cost
 *    when unlinked, where the whole gap is price variance). */
export function settlementGapSplit({
  atReceiptPrice,
  atBillRate,
  billRate,
  bookedRate,
  priceDiff,
  creditRate,
  cost,
  unlinked = false,
}: {
  atReceiptPrice: number;
  atBillRate: number;
  billRate: number;
  bookedRate: number;
  priceDiff: number;
  creditRate: number;
  cost: number;
  unlinked?: boolean;
}): { atReceiptPriceNow: number; priceNow: number; settlesNow: number; gap: number; fx: number; ppv: number } {
  const bill = Math.min(atReceiptPrice, Math.max(0, atBillRate));
  const atReceiptPriceNow = r2(toBase(bill, billRate) + toBase(r2(atReceiptPrice - bill), bookedRate));
  const priceNow = Math.abs(priceDiff) < 0.005 ? 0 : priceDiff > 0 ? toBase(priceDiff, creditRate) : -toBase(-priceDiff, creditRate);
  const settlesNow = r2(atReceiptPriceNow + priceNow);
  const gap = r2(settlesNow - cost);
  if (unlinked) return { atReceiptPriceNow, priceNow, settlesNow, gap, fx: 0, ppv: gap };
  const fx = r2(atReceiptPriceNow - cost);
  return { atReceiptPriceNow, priceNow, settlesNow, gap, fx, ppv: r2(gap - fx) };
}

export interface SettlementDraft {
  rateType?: RateType | undefined;
  accountId?: string | null | undefined;
}

/** The bill's rate for goods invoiced and not paid: the linked invoices'
 *  days' daily market rates, weighted by amount; the receipt's rate where
 *  there's no invoice on file. */
function billRateOf(rma: RMA, code: string, fallback: number): number {
  const invoices = getRMALinkedRecords(rma).filter((r) => r.type === 'Vendor Invoice' && (r.amount ?? 0) > 0);
  if (invoices.length === 0) return fallback;
  const weight = invoices.reduce((s, r) => s + (r.amount ?? 0), 0);
  const rate = invoices.reduce((s, r) => s + (r.amount ?? 0) * midRateOn(code, r.date), 0) / weight;
  return Math.round(rate * 10_000) / 10_000;
}

export function returnSettlementFx(rma: RMA, draft?: SettlementDraft): ReturnSettlementFx {
  const currency = rmaCurrency(rma).toUpperCase();
  const foreign = !isBaseCurrency(currency);
  const receiving = foreign ? returnFx(rma) : null;
  const unlinked = isUnlinkedReturn(rma);
  const parts = rmaSettlementParts(rma);
  // Unlinked: the stock leaves at its current average cost (3 Dec 2026); a
  // foreign return's returnFx already carries it as a rate.
  const averageCost = unlinked ? averageCostOf(rma) : null;
  const receivingRate = receiving?.rate ?? (unlinked && parts.value > 0.004 ? Math.round(((averageCost ?? 0) / parts.value) * 10_000) / 10_000 : 1);
  const poRateType = rmaPORateType(rma);
  const chosenType = draft?.rateType ?? rma.settlementRateType ?? poRateType;
  // Booked at the ship date's rate (2 Dec 2026): the credit is created then.
  const shipped = !!rma.shippedDate;
  const settledOn = (rma.shippedDate ?? rma.refusedDate ?? null)?.slice(0, 10) ?? null;
  const locked = !!settledOn;

  const rateLock = foreign ? rmaRateLock(rma) : null;
  const quote = !foreign
    ? { rate: 1, type: chosenType, date: settledOn ?? todayIso(), source: 'Base currency', fellBack: false }
    : rateLock
      ? { rate: rateLock.rate, type: 'mid' as RateType, date: rateLock.rateDate, source: `Locked on ${rateLock.po}`, fellBack: false }
      : (() => {
          const q = rateOn(currency, settledOn ?? todayIso(), chosenType);
          return { rate: q.rate, type: q.type, date: q.date, source: q.source, fellBack: !!q.fellBack };
        })();

  // Where it lands: the account the settlement was logged into, else the one
  // picked here, else the return's own, else 1010.
  const eligible = receiveInAccountsFor(currency);
  const logged = [...(rma.settlementEntries ?? [])].reverse().find((e) => e.depositedToAccountId)?.depositedToAccountId;
  const wanted = draft?.accountId !== undefined ? draft.accountId : (logged ?? rma.payToAccountId);
  const account = eligible.find((a) => a.id === wanted) ?? defaultDepositAccount(rma);
  const acctCode = accountCurrency(account);

  const base = rmaSettlementBase(parts, receivingRate);
  // A credit made from a bill drops at the bill's rate, paid or not (3 Dec
  // 2026; NetSuite and Dynamics); the rest at the booked rate. No bill
  // behind an unlinked return.
  const billRate = foreign && !unlinked ? rateLock?.rate ?? billRateOf(rma, currency, receivingRate) : 1;
  const billShare = foreign && !unlinked ? Math.min(parts.settles, Math.max(0, parts.settlesCredit)) : 0;
  const priceDiff = parts.settlesCredit > 0.004 ? r2(rma.creditPriceDifference ?? 0) : 0;
  const creditRate = !foreign ? 1 : billShare > 0.004 ? billRate : quote.rate;
  const split = settlementGapSplit({
    atReceiptPrice: parts.settles,
    atBillRate: billShare,
    billRate,
    bookedRate: foreign ? quote.rate : 1,
    priceDiff,
    creditRate,
    cost: base.settles,
    unlinked,
  });
  const settlesNow = split.settlesNow;
  const creditAmount = r2(parts.settles + priceDiff);
  // Each refund that landed, at the bank's rate, against the booked rate.
  const refunds = foreign
    ? (rma.settlementEntries ?? [])
        .filter((e) => e.amount > 0)
        .map((e) => {
          const rate = e.rate ?? quote.rate;
          return {
            id: e.id,
            amount: e.amount,
            date: e.date.slice(0, 10),
            rate,
            fx: Math.round((toBase(e.amount, rate) - toBase(e.amount, quote.rate)) * 100) / 100,
            ...(e.bankFeesBase ? { fees: e.bankFeesBase } : {}),
          };
        })
    : [];
  const inBase = isBaseCurrency(acctCode);
  return {
    currency,
    foreign,
    po: `PO-${rmaCurrencyPO(rma)}`,
    receiving,
    receivingRate,
    settleRate: quote.rate,
    poRateType,
    chosenType,
    rateType: quote.type,
    rateDate: quote.date,
    rateSource: quote.source,
    rateFellBack: quote.fellBack,
    locked,
    settledOn,
    rateLock,
    account,
    accountCurrency: acctCode,
    parts,
    base,
    shipped,
    receiptLabel: returnReceipts(rma)[0]?.grnNumber ?? null,
    originalCost: base.settles,
    billShare,
    billRate,
    unlinked,
    averageCost,
    priceDiff,
    creditAmount,
    creditRate,
    ppv: split.ppv,
    gap: split.gap,
    refunds,
    refundFx: Math.round(refunds.reduce((sum, r) => sum + r.fx, 0) * 100) / 100,
    settlesNow,
    // An account in a third currency: what comes back, at that currency's
    // mid-market rate on the same day.
    comesBack: inBase
      ? { amount: settlesNow, currency: BASE_CURRENCY }
      : acctCode === currency
        ? { amount: creditAmount, currency: acctCode }
        : { amount: Math.round((settlesNow / rateOn(acctCode, quote.date, 'mid').rate) * 100) / 100, currency: acctCode },
    baseEquivalent: inBase ? null : settlesNow,
    fxVariance: foreign ? split.fx : 0,
  };
}

/** The settle rate as the hover reads it. */
export function settlementMoneyFx(s: ReturnSettlementFx): MoneyFx {
  return {
    rate: s.settleRate,
    rateType: s.rateType,
    rateDate: s.rateDate,
    source: s.rateSource,
    dateLabel: s.rateLock ? `locked on ${s.rateLock.po}` : s.locked ? (s.shipped ? 'ship date' : 'refusal date') : 'today',
    ...(s.locked || s.rateLock ? {} : { provisional: true, note: 'Not shipped yet: at today’s rate until it ships.' }),
  };
}

/* ── Linked Records ────────────────────────────────────────────────────
 * Every record's amount in PKR, each at its own rate (Currency Touchpoints
 * Map, 2026-11-24): the PO at the PO date's rate of its type, a receipt at
 * its receiving date's, an invoice at its date's and a payment at its own;
 * what the vendor settled (the credit memo, the refund) at the settlement
 * rate; the clearing journal and stock with nothing behind it at the
 * receiving rate. */

const RECORD_DATE_LABEL: Partial<Record<LinkedFinancialRecord['type'], string>> = {
  'Purchase Order': 'PO date',
  'Receiving Document': 'receiving date',
  'Vendor Invoice': 'invoice date',
  Payment: 'payment date',
};

export function linkedRecordFx(rma: RMA, record: LinkedFinancialRecord, settle: ReturnSettlementFx = returnSettlementFx(rma)): MoneyFx | null {
  if (!settle.foreign) return null;
  const code = settle.currency;
  const settledBack = record.type === 'Credit Memo' || (record.type === 'Payment' && record.id === 'rma-refund');
  if (settledBack) return settlementMoneyFx(settle);
  if (record.type === 'Reversal' || record.type === 'Unlinked') return settle.receiving;
  // A locked PO's receipt and bill are at its locked rate (7 Dec 2026).
  if (settle.rateLock && (record.type === 'Receiving Document' || record.type === 'Vendor Invoice')) return settle.receiving;
  const type: RateType = record.type === 'Purchase Order' ? settle.poRateType : 'mid';
  const q = rateOn(code, record.date, type);
  return {
    rate: q.rate,
    rateType: q.type,
    rateDate: q.date,
    source: q.source,
    dateLabel: `${RECORD_DATE_LABEL[record.type] ?? 'record date'}, ${record.reference}`,
  };
}
