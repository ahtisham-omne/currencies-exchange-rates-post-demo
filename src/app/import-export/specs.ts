/* Currency & Exchange Rates' export specs (30 Nov 2026), one per listing the
 * plugin's Export modal opens on: the Currency Library, and the Exchange Rates
 * tab's Daily Market Rates and Corporate Rates. The module never imports, so
 * the export fields are the listing's columns in the listing's order (the
 * plugin's "listing columns first, identity column locked"), with each
 * column's own tooltip as its help and Glossary line. The listing's
 * Currency column (code and name together) is two fields here, Currency Code
 * (locked: how each row is identified in the file) and Currency Name.
 *
 * Values follow the module's rules: rates with four decimals, six under 0.01
 * (R27), variance and change as the listing prints them, dates as yyyy-mm-dd
 * in ids ending "_on" so Excel gets real date cells (the plugin's export.ts).
 * One Data Import/Export slug for the module; each kind is its own entity. */

import type { Currency } from "../data/currencies";
import { CURRENCY_TOOLTIPS, RATE_TOOLTIPS, NOTES_TOOLTIP } from "../utils/rateCopy";
import { auditFacts, countInUse, countriesOf, regionOf, statusOf } from "../pages/currency/model";
import { auditTooltips } from "../pages/auditColumns";
import { BASE, fmtInverse, fmtRate, fmtSignedPct, fmtVariance, type CorpRow, type MidRow } from "../pages/exchange/rateModel";
import type { ExportField, ExportSpec } from "./spec";

const MODULE_SLUG = "currency-exchange-rates";
const UNIT_IN_BASE = `1 Unit in ${BASE}`;
const BASE_IN_UNIT = `1 ${BASE} in That Currency`;
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "");
const place = (r: { country: string; region: string | null }) => (r.region && r.region !== r.country ? `${r.country} · ${r.region}` : r.country);

/* The four audit columns, keyed to the listing's (auditColumns.tsx). */
function auditFields<T>(of: (row: T) => { createdBy: string; createdAt: string; updatedBy: string; updatedAt: string }, noun: string): ExportField<T>[] {
  const tip = auditTooltips(noun);
  return [
    { id: "created_by", label: "Created By", listing: true, listingKey: "createdBy", helpText: tip.createdBy, extract: (r) => of(r).createdBy },
    { id: "created_on", label: "Created On", listing: true, listingKey: "createdAt", helpText: tip.createdAt, extract: (r) => day(of(r).createdAt) },
    { id: "updated_by", label: "Last Updated By", listing: true, listingKey: "updatedBy", helpText: tip.updatedBy, extract: (r) => of(r).updatedBy },
    { id: "updated_on", label: "Last Updated On", listing: true, listingKey: "updatedAt", helpText: tip.updatedAt, extract: (r) => day(of(r).updatedAt) },
  ];
}

const codeField = <T extends { code: string }>(noun: string): ExportField<T> => ({
  id: "code", label: "Currency Code", locked: true, listing: true, listingKey: "currency",
  helpText: `The three-letter ISO (International Organization for Standardization) code of this ${noun}'s currency.`,
  extract: (r) => r.code,
});
const nameField = <T extends { name: string }>(): ExportField<T> => ({
  id: "name", label: "Currency Name", listing: true, listingKey: "currency",
  helpText: "The currency's name.",
  extract: (r) => r.name,
});

/* ── Currency Library ─────────────────────────────────────────────────── */

export const CURRENCIES_EXPORT_SPEC: ExportSpec<Currency> = {
  entity: "Currencies",
  entitySingular: "Currency",
  nounLower: "currency",
  nounPluralLower: "currencies",
  moduleSlug: MODULE_SLUG,
  // Currencies are activated and deactivated, never archived.
  archivedLeftOut: false,
  exportFields: [
    { ...codeField<Currency>("currency"), helpText: "This currency's three-letter ISO (International Organization for Standardization) code." },
    nameField<Currency>(),
    { id: "symbol", label: "Symbol", listing: true, helpText: CURRENCY_TOOLTIPS.symbol, extract: (c) => c.symbol },
    { id: "decimals", label: "Decimals", listing: true, helpText: CURRENCY_TOOLTIPS.decimals, extract: (c) => c.decimalPlaces },
    { id: "country", label: "Country", listing: true, helpText: CURRENCY_TOOLTIPS.country, extract: (c) => c.country },
    { id: "region", label: "Region", listing: true, helpText: CURRENCY_TOOLTIPS.region, extract: (c) => regionOf(c) ?? "" },
    { id: "active_transactions", label: "Active Transactions", listing: true, listingKey: "linked", helpText: "Transactions in this currency that are still open. Drafts, and finished, cancelled or archived ones, aren't counted.", extract: (c) => countInUse(c) },
    { id: "total_transactions", label: "Total Transactions", listing: true, listingKey: "linked", helpText: "Every transaction ever made in this currency.", extract: (c) => c.usage.totalLifetimeDocuments },
    { id: "status", label: "Status", listing: true, helpText: CURRENCY_TOOLTIPS.status, extract: (c) => statusOf(c) },
    { id: "numeric", label: "ISO Numeric Code", listing: true, helpText: CURRENCY_TOOLTIPS.numericCode, extract: (c) => c.numericCode },
    // Not columns of the listing, so left unticked: the Base tag rides the Currency column, and the
    // listing names only the main country.
    { id: "base", label: "Base Currency", defaultChecked: false, helpText: "Yes for your base currency, the one your books are kept in.", extract: (c) => (c.isBaseCurrency ? "Yes" : "No") },
    { id: "countries", label: "Countries / Regions", defaultChecked: false, helpText: "Every country and region that uses this currency, its main country first.", extract: (c) => countriesOf(c) },
    ...auditFields<Currency>(auditFacts, "currency"),
  ],
};

/* ── Daily Market Rates ───────────────────────────────────────────────── */

export const DAILY_MARKET_RATES_EXPORT_SPEC: ExportSpec<MidRow> = {
  entity: "Daily Market Rates",
  entitySingular: "Daily Market Rate",
  nounLower: "daily market rate",
  nounPluralLower: "daily market rates",
  moduleSlug: MODULE_SLUG,
  // Read from the provider each day: nothing to archive.
  archivedLeftOut: false,
  exportFields: [
    codeField<MidRow>("rate"),
    nameField<MidRow>(),
    { id: "rate", label: UNIT_IN_BASE, listing: true, helpText: RATE_TOOLTIPS.unitInBaseMid, extract: (r) => fmtRate(r.rate) },
    { id: "inverse", label: BASE_IN_UNIT, listing: true, helpText: RATE_TOOLTIPS.inverse, extract: (r) => fmtInverse(r.rate) },
    // A failed read has no fresh rate to compare, so no change (as the listing shows it).
    { id: "change", label: "Change", listing: true, helpText: RATE_TOOLTIPS.change24h, extract: (r) => (r.syncFailed ? "" : fmtSignedPct(r.change24h)) },
    { id: "country", label: "Country / Region", listing: true, helpText: CURRENCY_TOOLTIPS.country, extract: place },
    { id: "rate_on", label: "Rate Date", listing: true, listingKey: "effective", helpText: RATE_TOOLTIPS.lastSync, extract: (r) => day(r.effectiveDate) },
    ...auditFields<MidRow>((r) => r, "rate"),
  ],
};

/* ── Corporate Rates ──────────────────────────────────────────────────── */

/* The rate the row shows: the one in effect, else the upcoming one (libraryConfig's shownRate). */
const shownRate = (r: CorpRow) => r.rate ?? r.upcoming?.rate ?? null;
const shownDate = (r: CorpRow) => (r.rate != null ? r.effectiveDate : r.upcoming?.effectiveDate ?? "");
/* An upcoming rate behind one in effect (one with none in effect is the row's rate). */
const laterRate = (r: CorpRow) => (r.rate != null ? r.upcoming : null);

export const CORPORATE_RATES_EXPORT_SPEC: ExportSpec<CorpRow> = {
  entity: "Corporate Rates",
  entitySingular: "Corporate Rate",
  nounLower: "corporate rate",
  nounPluralLower: "corporate rates",
  moduleSlug: MODULE_SLUG,
  // Show All lists the rates in force; archived ones wait behind their own pill.
  archivedLeftOut: true,
  exportFields: [
    codeField<CorpRow>("rate"),
    nameField<CorpRow>(),
    { id: "rate", label: UNIT_IN_BASE, listing: true, helpText: RATE_TOOLTIPS.unitInBaseCorporate, extract: (r) => { const n = shownRate(r); return n == null ? "" : fmtRate(n); } },
    { id: "inverse", label: BASE_IN_UNIT, listing: true, helpText: RATE_TOOLTIPS.inverse, extract: (r) => { const n = shownRate(r); return n == null ? "" : fmtInverse(n); } },
    { id: "mid", label: "Daily Market Rate", listing: true, helpText: RATE_TOOLTIPS.unitInBaseMid, extract: (r) => (r.mid == null ? "" : fmtRate(r.mid)) },
    { id: "variance", label: "Variance", listing: true, helpText: RATE_TOOLTIPS.variance, extract: (r) => (r.variance == null ? "" : fmtVariance(r.rate!, r.mid) ?? fmtSignedPct(r.variance)) },
    { id: "effective_on", label: "Effective Date", listing: true, listingKey: "effective", helpText: RATE_TOOLTIPS.effectiveDate, extract: (r) => day(shownDate(r)) },
    // The listing shows an upcoming rate under the one in effect, in the same cell.
    { id: "upcoming_rate", label: "Upcoming Rate", listing: true, listingKey: "rate", helpText: RATE_TOOLTIPS.upcoming, extract: (r) => { const u = laterRate(r); return u ? fmtRate(u.rate) : ""; } },
    { id: "upcoming_on", label: "Upcoming Effective Date", listing: true, listingKey: "rate", helpText: "The date the upcoming rate takes effect.", extract: (r) => day(laterRate(r)?.effectiveDate) },
    { id: "status", label: "Status", listing: true, helpText: "Whether you can use this rate on new transactions.", extract: (r) => r.status },
    { id: "notes", label: "Notes", listing: true, helpText: NOTES_TOOLTIP, extract: (r) => r.notes },
    { id: "country", label: "Country / Region", listing: true, helpText: CURRENCY_TOOLTIPS.country, extract: place },
    ...auditFields<CorpRow>((r) => r, "rate"),
  ],
};
