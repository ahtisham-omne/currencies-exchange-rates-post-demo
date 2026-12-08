import { mockVendors } from '@/app/data/mockVendors';
import { authorizedQty, type RMA, type RMALineItem } from '@/app/data/mockRMAs';
import { getRMALinkedRecords } from '@/app/data/rmaLinkedRecords';
import { BASE_CURRENCY, isBaseCurrency } from './currencies';
import { formatMoney } from './money';
import { DEFAULT_RATE_TYPE, RATE_PROVIDER, fxOn, fxToday, midRateOn, todayIso, toBase, type MoneyFx, type RateType } from './rates';
import { PO_CURRENCY, PO_RATE_LOCK, PO_RATE_TYPE, VENDOR_CURRENCY } from './poCurrencySeed';

/* ── A return's currency ──────────────────────────────────────────────
 * A return is in the currency of the PO its goods came on: the vendor priced
 * the goods in it, invoiced them in it and credits or refunds in it, so every
 * amount on the return reads in it ("£30.23 per FT"). PKR is the base (since
 * 2026-11-20; it was dollars): the return's page opens in it, and the
 * listing's insights add returns up in it.
 *
 * One return, one currency: once a receiving document is picked, receipts
 * from a PO in another currency can't join it (Create New RMA, step 4).
 *
 * Amounts are stored as the PO priced them, so the figures in the seed are
 * read in the PO's currency; nothing is restated.
 *
 * The rate is the receiving-day rate. Sending goods back reverses their
 * receipt, and a receipt reverses at the rate it was booked at, so a return's
 * value converts to dollars at its receipt's rate (GL Impact). A return that
 * unwinds receipts from different days converts each receipt's share at that
 * receipt's own rate. */

const VENDOR_OF_PO = new Map<string, string>();
const PO_DATE = new Map<string, string>();
for (const v of mockVendors)
  for (const p of v.purchaseOrders) {
    VENDOR_OF_PO.set(p.poNumber, v.vendorCode);
    PO_DATE.set(p.poNumber, p.poDate);
  }

/** The bare PO number: "PO-11151", "PO 11151" and "11151" are one order. A
 *  receipt covering two orders ("11151, 11152") is read by its first. */
export function poKey(po: string | null | undefined): string {
  return (po ?? '').split(',')[0]!.trim().replace(/^PO[- ]?/i, '');
}

/** The currency the design's sample figures are written in. A PO with no
 *  currency of its own is in it. */
export const DESIGN_CURRENCY = 'USD';

/** The currency a PO was placed in. */
export function poCurrency(po: string | null | undefined): string {
  const key = poKey(po);
  const vendor = VENDOR_OF_PO.get(key);
  return PO_CURRENCY[key] ?? (vendor ? VENDOR_CURRENCY[vendor] : undefined) ?? DESIGN_CURRENCY;
}

/** A return's currency: its PO's. */
export function rmaCurrency(rma: Pick<RMA, 'sourcePO' | 'sourcePOs'>): string {
  return poCurrency(rma.sourcePOs?.[0] ?? rma.sourcePO);
}

/** "PO-11151", for the record's "Currency: GBP (from PO 11151)". */
export const rmaCurrencyPO = (rma: Pick<RMA, 'sourcePO' | 'sourcePOs'>) => poKey(rma.sourcePOs?.[0] ?? rma.sourcePO);

/** The rate type a PO was placed at: mid-market unless the seed says
 *  otherwise. */
export function poRateType(po: string | null | undefined): RateType {
  return PO_RATE_TYPE[poKey(po)] ?? DEFAULT_RATE_TYPE;
}

/** The rate type a return settles at by default: its PO's (Currency
 *  Touchpoints Map, 2026-11-24). */
export const rmaPORateType = (rma: Pick<RMA, 'sourcePO' | 'sourcePOs'>) => poRateType(rma.sourcePOs?.[0] ?? rma.sourcePO);

/** A PO's locked rate (Purchase Orders' "Lock rate"): its receipt and bill
 *  use it, and so does a return from it, so the return has no currency gain
 *  or loss (Mahreen, 7 Dec 2026, point 13). The PO date's daily market rate. */
export interface PORateLock {
  po: string;
  rate: number;
  rateDate: string;
  by: string;
  reason: string;
}

export function poRateLock(po: string | null | undefined): PORateLock | null {
  const key = poKey(po);
  const seed = PO_RATE_LOCK[key];
  const code = poCurrency(po);
  if (!seed || isBaseCurrency(code)) return null;
  const rateDate = (PO_DATE.get(key) ?? todayIso()).slice(0, 10);
  return { po: `PO-${key}`, rate: midRateOn(code, rateDate), rateDate, by: seed.by, reason: seed.reason };
}

/** The return's PO's locked rate, if it has one. */
export const rmaRateLock = (rma: Pick<RMA, 'sourcePO' | 'sourcePOs'>) => poRateLock(rma.sourcePOs?.[0] ?? rma.sourcePO);

export interface ReturnReceipt {
  grnNumber: string;
  /** The receiving date, as Linked Records shows it. */
  date: string;
  /** What this return takes back off the receipt, in the PO's currency. */
  value: number;
  /** Dollars per one unit of the PO's currency on that day. */
  rate: number;
}

const receiptsCache = new WeakMap<object, ReturnReceipt[]>();

/** The receipts a return unwinds, with their dates (read off Linked Records,
 *  so both tabs give a receipt the same day) and rates. */
export function returnReceipts(rma: RMA): ReturnReceipt[] {
  const hit = receiptsCache.get(rma);
  if (hit) return hit;
  const code = rmaCurrency(rma);
  // A locked PO's receipts were booked at its locked rate.
  const lock = rmaRateLock(rma);
  const out = getRMALinkedRecords(rma)
    .filter((r) => r.type === 'Receiving Document')
    .map((r) => ({ grnNumber: r.reference, date: r.date, value: r.amount ?? 0, rate: lock?.rate ?? midRateOn(code, r.date) }));
  receiptsCache.set(rma, out);
  return out;
}

/* ── A return with no receipt linked (3 Dec 2026) ─────────────────────
 * There's no receipt cost for its stock to leave at, so it leaves at the
 * items' current average cost, in the base currency. Whatever the vendor's
 * credit comes to against that cost is purchase price variance: with no
 * receipt rate there's no currency gain or loss to measure. */

/** No receipt behind the return at all. */
export function isUnlinkedReturn(rma: RMA): boolean {
  return returnReceipts(rma).length === 0;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** An item's current average cost, base per unit: the seed's, else derived
 *  from its price at the daily market rate a month before the return was
 *  raised, less a little (stock bought over time, at older rates). */
export function lineAverageUnitCost(rma: RMA, li: RMALineItem): number {
  if (li.averageUnitCost != null) return li.averageUnitCost;
  const code = rmaCurrency(rma);
  const price = li.originalUnitPrice ?? li.unitPrice;
  if (isBaseCurrency(code)) return round2(price * 0.97);
  const monthBefore = new Date(new Date(rma.createdDate).getTime() - 30 * 86_400_000).toISOString().slice(0, 10);
  return round2(price * midRateOn(code, monthBefore) * 0.97);
}

/** The return's goods at their current average cost, in base. */
export function averageCostOf(rma: RMA): number {
  return round2(rma.items.reduce((s, li) => s + round2(authorizedQty(li) * lineAverageUnitCost(rma, li)), 0));
}

/** The goods at the price they were bought at, in the return's currency. */
function valueAtPrice(rma: RMA): number {
  return round2(rma.items.reduce((s, li) => s + authorizedQty(li) * (li.originalUnitPrice ?? li.unitPrice), 0));
}

/** The rate a return's amounts convert to dollars at, for the hovers: its
 *  receipt's, or, across receipts from different days, each receipt's share at
 *  its own rate. Null for a return in dollars. With no receipt linked, the
 *  items' current average cost as a rate (base per unit of the return's
 *  currency), so the goods leave at that cost everywhere they're shown. */
export function returnFx(rma: RMA): MoneyFx | null {
  const code = rmaCurrency(rma);
  if (isBaseCurrency(code)) return null;
  const receipts = returnReceipts(rma);
  const days = [...new Set(receipts.map((r) => r.date))];
  if (receipts.length === 0) {
    const value = valueAtPrice(rma);
    if (value <= 0.004) return fxToday(code);
    return {
      rate: Math.round((averageCostOf(rma) / value) * 10_000) / 10_000,
      rateType: 'mid',
      rateDate: todayIso(),
      source: 'Current average cost',
      dateLabel: 'current average cost, no receipt linked',
    };
  }
  const lock = rmaRateLock(rma);
  if (lock) {
    return {
      rate: lock.rate,
      rateType: 'mid',
      rateDate: lock.rateDate,
      source: RATE_PROVIDER,
      dateLabel: `locked on ${lock.po}`,
    };
  }
  if (days.length === 1) {
    const r = receipts[0]!;
    return fxOn(code, r.date, receipts.length === 1 ? `receiving date, ${r.grnNumber}` : 'receiving date');
  }
  const weight = receipts.reduce((s, r) => s + (r.value || 1), 0);
  const blended = receipts.reduce((s, r) => s + (r.value || 1) * r.rate, 0) / weight;
  return {
    ...fxOn(code, receipts[0]!.date, 'receiving dates'),
    // To the 4 decimals every rate row shows (2026-11-24), so "base = amount ×
    // rate" checks by hand against the "receiving rate 307.6686" the return
    // prints. It was kept to 6, and the PKR figures were a few paisa off the
    // printed rate.
    rate: Math.round(blended * 10_000) / 10_000,
    breakdown: receipts.map((r) => ({ label: r.grnNumber, date: r.date, rate: r.rate })),
  };
}

/** An amount of a return in dollars, at the return's rate. */
export function returnToBase(rma: RMA, amount: number): number {
  const fx = returnFx(rma);
  return fx ? toBase(amount, fx.rate) : amount;
}

/** Amounts in several currencies, added up in dollars at today's rates, and
 *  the split that went into it: "£1,200.00 + €850.00 + $5,900.00". */
export function sumInBase(parts: { amount: number; currency: string }[]): { base: number; split: string; byCurrency: { currency: string; amount: number }[] } {
  const by = new Map<string, number>();
  for (const p of parts) if (p.amount) by.set(p.currency, (by.get(p.currency) ?? 0) + p.amount);
  // Pounds and euros first, dollars last, as the split reads.
  const byCurrency = [...by].map(([currency, amount]) => ({ currency, amount })).sort((a, b) => Number(isBaseCurrency(a.currency)) - Number(isBaseCurrency(b.currency)) || a.currency.localeCompare(b.currency));
  const base = Math.round(byCurrency.reduce((s, p) => s + toBase(p.amount, fxToday(p.currency).rate), 0) * 100) / 100;
  return { base, split: byCurrency.map((p) => formatMoney(p.amount, p.currency)).join(' + '), byCurrency };
}

/** The currency of the PO a vendor's receipt came on. */
export function receiptCurrency(vendorCode: string, grnNumber: string): string | null {
  const vendor = mockVendors.find((v) => v.vendorCode === vendorCode);
  const grn = vendor?.receivingDocuments.find((g) => g.grnNumber === grnNumber);
  return grn ? poCurrency(grn.poNumber) : null;
}

/** The PO a vendor's receipt came on, "PO-11151", for "Return currency GBP ·
 *  from PO-11151" on Create New RMA. */
export function receiptPO(vendorCode: string, grnNumber: string): string | null {
  const vendor = mockVendors.find((v) => v.vendorCode === vendorCode);
  const grn = vendor?.receivingDocuments.find((g) => g.grnNumber === grnNumber);
  const key = grn ? poKey(grn.poNumber) : '';
  return key ? `PO-${key}` : null;
}

/** Why a receipt can't join a return already in another currency. */
export const otherCurrencyReason = (currency: string) =>
  `This receiving is from a PO in ${currency}. Start a separate return for it.`;
