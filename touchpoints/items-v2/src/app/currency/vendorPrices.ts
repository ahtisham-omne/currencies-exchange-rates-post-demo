import { BASE_CURRENCY, CURRENCIES, isBaseCurrency } from './currencies';
import { currencyDecimals } from './money';
import { regionalRateToday } from './regionalPrices';
import { priceFromBase } from './vendorFx';
import type { QualifiedVendorConfig, VendorPriceRow, VendorUnitLimits } from '../context/purchasing/types';

/* ── A qualified vendor's prices, as the item's selling price works ─────
 * Mahad, 30 Nov 2026: "Purchasing should work exactly like how we have
 * defined selling price." Items › Purchasing › Edit Vendors › Pricing &
 * Ordering has one Defined prices list per vendor, as Selling's Custom price
 * per unit does: the first row is the base price, in the base currency, with
 * the Base tag, and is always there; "Add price" adds a row with its own
 * currency and unit of measure; a row not in the base currency shows
 * "≈ ₨3,342 today" at today's daily market rate. A currency without its own
 * price converts from the base price at the PO's exchange rate and shows as an
 * estimate, so a vendor has no rate setting of its own any more (the Daily
 * market rate | Corporate rate switch is gone). Min Order, Max Order and
 * Multiples are per unit, in an Order limits table under the list.
 *
 * Stored as `prices` and `unitLimits` on the vendor's config. The vendor
 * list, cards, detail and POs read the older fields, so a save keeps them in
 * step (withVendorPrices): `pricePerUnit` and `uom` are the first unit's
 * price in the vendor's own currency, `additionalPrices` one entry per
 * further unit. A unit with no price in the vendor's currency takes its base
 * price at today's daily market rate.
 *
 * A vendor saved before this (one price per selling unit, in its own
 * currency) opens with its base price worked out from its first unit's price
 * at today's daily market rate, then its own prices as they were. */

export const DEFAULT_VENDOR_UOM = 'Each';

const num = (s: string | undefined | null): number | null => {
  if (s == null || String(s).trim() === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const rowKey = (r: { currency: string; uom: string }) => `${r.currency.toUpperCase()}|${r.uom}`;

let seq = 0;
/** A form id for a new price row. */
export const newVendorPriceId = () => `vp-${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** The vendor's Defined prices: the saved ones, or a pre-30 Nov vendor's own
 *  prices with its base price worked out first. */
export function vendorPriceRows(cfg: QualifiedVendorConfig, vendorCurrency: string | null | undefined): VendorPriceRow[] {
  if (cfg.prices && cfg.prices.length) return cfg.prices;
  const code = (vendorCurrency || BASE_CURRENCY).toUpperCase();
  const foreign = !isBaseCurrency(code);
  const uom = cfg.uom || DEFAULT_VENDOR_UOM;
  const price = num(cfg.pricePerUnit);
  const rate = foreign ? regionalRateToday(code) : 1;
  const base = price == null ? '' : foreign ? (rate != null ? (price * rate).toFixed(currencyDecimals(BASE_CURRENCY)) : '') : cfg.pricePerUnit;
  const rows: VendorPriceRow[] = [{ id: `vp-base-${uom}`, currency: BASE_CURRENCY, price: base, uom }];
  if (foreign && price != null) rows.push({ id: `vp-${code}-${uom}`, currency: code, price: cfg.pricePerUnit, uom });
  (cfg.additionalPrices ?? []).forEach((t, i) => {
    if (t.uom) rows.push({ id: `vp-${code}-${t.uom}-${i}`, currency: foreign ? code : BASE_CURRENCY, price: t.price, uom: t.uom });
  });
  return rows;
}

/** The units the prices are in, in the list's order (the first is the base price's). */
export const vendorPriceUnits = (rows: VendorPriceRow[]) => [...new Set(rows.map((r) => r.uom))];

const EMPTY_LIMITS: VendorUnitLimits = { minOrderQty: '', maxOrderQty: '', multiples: '' };

/** Min Order, Max Order and Multiples per unit: the saved ones, or a pre-30 Nov
 *  vendor's from its selling units. */
export function vendorUnitLimits(cfg: QualifiedVendorConfig): Record<string, VendorUnitLimits> {
  if (cfg.unitLimits) return cfg.unitLimits;
  const out: Record<string, VendorUnitLimits> = {
    [cfg.uom || DEFAULT_VENDOR_UOM]: { minOrderQty: cfg.minOrderQty ?? '', maxOrderQty: cfg.maxOrderQty ?? '', multiples: cfg.multiples ?? '' },
  };
  (cfg.additionalPrices ?? []).forEach((t) => {
    if (t.uom && !out[t.uom]) out[t.uom] = { minOrderQty: t.minOrderQty ?? '', maxOrderQty: t.maxOrderQty ?? '', multiples: t.multiples ?? '' };
  });
  return out;
}
export const limitsFor = (limits: Record<string, VendorUnitLimits>, uom: string) => limits[uom] ?? EMPTY_LIMITS;

/* ── The list's rules, as Defined prices has them (regionalPrices.ts) ── */

/** A price after the base price must be above 0. */
export const vendorPriceInvalid = (row: { price: string }) => !(Number(row.price) > 0);

/** A row an earlier row already prices in the same currency and unit. */
export function isDuplicateVendorPrice(rows: VendorPriceRow[], id: string): boolean {
  const i = rows.findIndex((r) => r.id === id);
  return i > 0 && rows.slice(0, i).some((r) => rowKey(r) === rowKey(rows[i]));
}

/** Currencies a row can't switch to: those another row prices for its unit. */
export function takenVendorCurrencies(rows: VendorPriceRow[], id: string): string[] {
  const self = rows.find((r) => r.id === id);
  return rows.filter((r) => r.id !== id && r.uom === self?.uom).map((r) => r.currency.toUpperCase());
}

/** The currency "Add price" starts a row on: the vendor's own first, then the
 *  usual trading ones, then the library's order; never one the unit has. */
export function nextVendorPriceCurrency(rows: VendorPriceRow[], uom: string, vendorCurrency: string | null | undefined): string | null {
  const used = new Set(rows.filter((r) => r.uom === uom).map((r) => r.currency.toUpperCase()));
  const order = [vendorCurrency ?? '', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'CNY', ...CURRENCIES.map((c) => c.code)]
    .map((c) => c.toUpperCase())
    .filter((c) => c && !isBaseCurrency(c));
  return order.find((c) => !used.has(c)) ?? null;
}

/** Each unit's base price and price in the vendor's currency, as entered
 *  (null where the list has none), for the vendor list. */
export function vendorUnitPrices(rows: VendorPriceRow[], vendorCurrency: string | null | undefined) {
  const code = (vendorCurrency || BASE_CURRENCY).toUpperCase();
  return vendorPriceUnits(rows).map((uom) => {
    const base = num(rows.find((r) => r.uom === uom && isBaseCurrency(r.currency))?.price);
    const own = isBaseCurrency(code) ? base : num(rows.find((r) => r.uom === uom && r.currency.toUpperCase() === code)?.price);
    return { uom, base: base != null && base > 0 ? base : null, vendor: own != null && own > 0 ? own : null };
  });
}

/** The config as saved: the prices cleaned (the base price stays; another
 *  needs a price above 0 and its own currency and unit), the order limits for
 *  the units in use, and the older fields in step. */
export function withVendorPrices(cfg: QualifiedVendorConfig, vendorCurrency: string | null | undefined): QualifiedVendorConfig {
  const code = (vendorCurrency || BASE_CURRENCY).toUpperCase();
  const seen = new Set<string>();
  const rows = vendorPriceRows(cfg, code).filter((r, i) => {
    const key = rowKey(r);
    if (i > 0 && (vendorPriceInvalid(r) || seen.has(key))) return false;
    seen.add(key);
    return true;
  });
  const limits = vendorUnitLimits(cfg);
  const units = vendorPriceUnits(rows);
  const rate = isBaseCurrency(code) ? 1 : regionalRateToday(code);
  // A unit's price in the vendor's currency: as entered, else its base price at today's rate.
  const inVendor = (uom: string): string => {
    const own = rows.find((r) => r.uom === uom && r.currency.toUpperCase() === code);
    if (own && num(own.price) != null) return own.price;
    const base = num(rows.find((r) => r.uom === uom && isBaseCurrency(r.currency))?.price);
    if (base == null) return '';
    if (isBaseCurrency(code)) return String(base);
    return rate ? String(priceFromBase(base, rate, code)) : '';
  };
  const first = units[0] ?? DEFAULT_VENDOR_UOM;
  const firstLimits = limitsFor(limits, first);
  return {
    ...cfg,
    prices: rows,
    unitLimits: Object.fromEntries(units.map((u) => [u, limitsFor(limits, u)])),
    pricePerUnit: inVendor(first),
    uom: first,
    minOrderQty: firstLimits.minOrderQty,
    maxOrderQty: firstLimits.maxOrderQty,
    multiples: firstLimits.multiples,
    additionalPrices: units.slice(1).map((u) => {
      const was = cfg.additionalPrices?.find((t) => t.uom === u);
      const l = limitsFor(limits, u);
      return { ...(was ?? {}), uom: u, price: inVendor(u), minOrderQty: l.minOrderQty, maxOrderQty: l.maxOrderQty, multiples: l.multiples };
    }),
    // The first row is the primary unit; a vendor has no rate setting any more.
    primaryTierIndex: undefined,
    rateType: undefined,
    exchangeRate: undefined,
  };
}

export { BASE_CURRENCY };
