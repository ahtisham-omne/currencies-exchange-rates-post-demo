import { BASE_CURRENCY, CURRENCIES, isBaseCurrency } from './currencies';
import { currencyDecimals } from './money';
import { RATES_READ_ON, rateOn, toBase } from './rates';
import { roundTo } from './vendorFx';

/* ── Item prices in other currencies ──────────────────────────────────
 * An item can have its own price in any currency, next to its base price
 * (Mahad, 30 Nov 2026, after Nophil's review of 25 Nov; still waiting on
 * Eli). They sit in one Defined Prices list: the first row is the base price,
 * in the base currency, and can't be removed; "Add a price" adds a row with
 * its own currency, unit of measure and "≈ ₨… today". A currency without a
 * price converts from the base price at the order's rate, and orders mark it
 * as an estimate. A company prices the same item differently per market
 * (duties, VAT, import fees).
 *
 * Base-currency rows stay the item's `pricing`; rows in another currency are
 * its `regionalPrices`, one per currency and unit, never the base currency.
 * (This replaces the 27 Nov "Other currencies" proposal: its "Convert from
 * the base price" | "Set a price for each currency" choice and its partner
 * groups are gone.) */

/** As the item stores it: the unit price in that currency, per unit of measure. */
export interface RegionalPrice {
  currency: string;
  unitPrice: number;
  /** The unit of measure the price is for; "Each" when missing. */
  uom?: string;
}

/** As the form edits it: the price as typed. */
export interface RegionalPriceDraft {
  /** The row's identity in the form (not stored). */
  id: string;
  currency: string;
  unitPrice: string;
  uom: string;
}

export const DEFAULT_PRICE_UOM = 'Each';

type PriceRow = { currency: string; uom?: string };

/** A row's identity: its currency + unit of measure (one price each). */
export const priceKey = (row: PriceRow) => `${row.currency.toUpperCase()}|${row.uom ?? DEFAULT_PRICE_UOM}`;

/* The currencies a new row offers first, USD leading; then the library's order. */
const SUGGESTED = ['USD', 'EUR', 'GBP', 'AED', 'SAR', 'CNY'];
const PICK_ORDER = [...new Set([...SUGGESTED, ...CURRENCIES.map((c) => c.code)])].filter((code) => !isBaseCurrency(code));

/** The currency a new row starts on: the first suggested one with no price
 *  for that unit yet. */
export function nextPriceCurrency(rows: PriceRow[], uom: string = DEFAULT_PRICE_UOM): string | null {
  const used = new Set(rows.filter((r) => (r.uom ?? DEFAULT_PRICE_UOM) === uom).map((r) => r.currency.toUpperCase()));
  return PICK_ORDER.find((code) => !used.has(code)) ?? null;
}

/** Currencies a row can't switch to: those another row already prices for
 *  the same unit. */
export const takenCurrencies = (rows: (PriceRow & { id: string })[], id: string) => {
  const self = rows.find((r) => r.id === id);
  const uom = self?.uom ?? DEFAULT_PRICE_UOM;
  return rows.filter((r) => r.id !== id && (r.uom ?? DEFAULT_PRICE_UOM) === uom).map((r) => r.currency.toUpperCase());
};

/** A row another row already prices in the same currency and unit. */
export const isDuplicatePrice = (rows: (PriceRow & { id: string })[], id: string) => {
  const idx = rows.findIndex((r) => r.id === id);
  return idx > 0 && rows.slice(0, idx).some((r) => priceKey(r) === priceKey(rows[idx]));
};

/** A price in another currency is valid when it is a number above 0. */
export const regionalPriceInvalid = (row: { unitPrice: string }) => !(Number(row.unitPrice) > 0);

/** The rows that block saving: only while the price card shows them (selling
 *  to all partners), a price not above 0 or a second price for the same
 *  currency and unit. */
export function blockingRegionalPrices(config: {
  sellingScope?: string;
  pricing?: { id: string; uom: string }[];
  regionalPrices?: RegionalPriceDraft[];
}): RegionalPriceDraft[] {
  if (config.sellingScope !== 'all') return [];
  const rows = config.regionalPrices ?? [];
  const all = [
    ...(config.pricing ?? []).map((p) => ({ id: p.id, currency: BASE_CURRENCY, uom: p.uom })),
    ...rows,
  ];
  return rows.filter((r) => regionalPriceInvalid(r) || isDuplicatePrice(all, r.id));
}

let draftSeq = 0;
/** A form id for a new price row. */
export const newPriceRowId = () => `rp-${Date.now().toString(36)}-${(draftSeq++).toString(36)}`;

export function toRegionalDrafts(prices: RegionalPrice[] | undefined): RegionalPriceDraft[] {
  return (prices ?? []).map((p, i) => ({
    id: `rp-${p.currency}-${p.uom ?? DEFAULT_PRICE_UOM}-${i}`,
    currency: p.currency,
    unitPrice: p.unitPrice.toFixed(currencyDecimals(p.currency)),
    uom: p.uom ?? DEFAULT_PRICE_UOM,
  }));
}

/** The valid rows, rounded to each currency's minor units, one per currency + unit. */
export function fromRegionalDrafts(rows: RegionalPriceDraft[] | undefined): RegionalPrice[] {
  const seen = new Set<string>();
  return (rows ?? [])
    .filter((r) => !regionalPriceInvalid(r) && !isBaseCurrency(r.currency))
    .filter((r) => {
      const key = priceKey(r);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((r) => ({
      currency: r.currency,
      unitPrice: roundTo(r.currency, Number(r.unitPrice)),
      uom: r.uom || DEFAULT_PRICE_UOM,
    }));
}

/** Today's daily market rate for a currency, base per one unit (read on RATES_READ_ON). */
export const regionalRateToday = (code: string) => rateOn(code, RATES_READ_ON, 'mid').rate;

/** A price in base at today's daily market rate (null without a rate). */
export function regionalBaseEquivalent(code: string, amount: number): number | null {
  const rate = regionalRateToday(code);
  return rate == null ? null : toBase(amount, rate);
}

export { BASE_CURRENCY, RATES_READ_ON };
