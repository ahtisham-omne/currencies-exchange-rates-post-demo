import { DEFAULT_RATE_TYPE, RATE_TYPE_LABEL, rateOn, type RateType } from "@/app/currency/rates";
import { localTodayIso } from "@/app/lib/dueBucket";

/* ── Change rate on a vendor invoice (Mahad, 2 Dec 2026, as Purchase Orders,
 * Quotes and Sales Orders have it) ──
 * Every invoice starts with the company's rate type. A role allowed to change
 * an invoice's rate (Settings › Permissions) can change it on one invoice:
 * switch to the other rate type, or type a rate. Either needs a reason
 * (attachments optional), warns from 5% off the day's daily market rate and
 * is blocked past 10% (3 Dec 2026; the per-role ± limit is gone), and the
 * invoice shows "Changed for this invoice". Picking the
 * company rate again undoes it. */

/** Why an invoice's rate was changed: the reason, who and when, the rate it
 *  replaced, and any files attached as proof. */
export interface InvoiceRateChange {
  reason: string;
  by: string;
  /** ISO date-time of the change. */
  on: string;
  from: { rate: number; label: string };
  attachments?: { name: string; size: string; type: string }[];
}

/** The company's rate type (Company Setup): every invoice starts on it. */
export const COMPANY_RATE_TYPE: RateType = DEFAULT_RATE_TYPE;
export const OTHER_RATE_TYPE: RateType = COMPANY_RATE_TYPE === "mid" ? "corporate" : "mid";

/** The signed-in user, as the header shows them. */
export const INVOICE_ACTOR = "Ahtisham Ahmad";

/** "Daily market rate", "Corporate rate" or "Entered rate". */
export const rateLabel = (type: RateType, entered?: boolean) => (entered ? "Entered rate" : RATE_TYPE_LABEL[type]);

/** A rate of a type on the rate day. A corporate rate the day has none of
 *  (one dated before finance set any) is the one in effect today, so Change
 *  rate can always switch to it. */
export function docRateQuote(currency: string, rateDate: string, type: RateType) {
  const quote = rateOn(currency, rateDate, type);
  return type === "corporate" && quote.rate == null ? rateOn(currency, localTodayIso(), "corporate") : quote;
}

/* ── How far a changed rate may go (3 Dec 2026) ──
 * One rule for everyone allowed to change an invoice's rate, in place of the
 * per-role ± limit that was in Settings › Permissions: measured from the
 * daily market rate on the rate day, it warns from 5% and blocks past 10%.
 * Blocked means Save is off, with the reason under the rate. */
export const RATE_CHANGE_WARN_PCT = 5;
export const RATE_CHANGE_BLOCK_PCT = 10;

export type RateChangeLevel = "ok" | "warn" | "block";

/** The changed rate against the day's daily market rate: the signed gap in
 *  percent and whether it is fine, warns (at 5% or more) or blocks (more
 *  than 10%). `blocks: false` only warns, as an entered rate for a future
 *  posting date does. */
export function rateChangeCheck(
  rate: number | null | undefined,
  market: number | null | undefined,
  opts: { blocks?: boolean } = {},
): { pct: number | null; level: RateChangeLevel } {
  if (rate == null || !(rate > 0) || market == null || !(market > 0)) return { pct: null, level: "ok" };
  const pct = ((rate - market) / market) * 100;
  const gap = Math.abs(pct);
  if ((opts.blocks ?? true) && gap > RATE_CHANGE_BLOCK_PCT + 1e-9) return { pct, level: "block" };
  if (gap >= RATE_CHANGE_WARN_PCT - 1e-9) return { pct, level: "warn" };
  return { pct, level: "ok" };
}

/* ── A rate locked on the PO (3 Dec 2026) ──
 * A purchase order can have its rate locked ("Lock this rate" on the PO, with
 * who, when and why). A bill from that PO takes the PO's rate instead of its
 * posting date's, and nobody can change it on the bill: Currency
 * configuration shows it read-only, tagged "Locked on PO-xxxx". */
export interface PoRateLock {
  by: string;
  /** ISO date-time the PO's rate was locked. */
  at: string;
  reason: string;
}

/** The lock as the bill carries it: the PO, its rate and the rate's day. */
export interface InvoicePoRateLock extends PoRateLock {
  /** "PO-9106" */
  poNumber: string;
  rate: number;
  /** The PO date: the day the locked rate is for. */
  rateDate: string;
}

/** "PO-9106" from "9106" (or "PO-9106"). */
export const poLabel = (poNumber: string) => (/^PO-/i.test(poNumber) ? poNumber : `PO-${poNumber}`);

/** The bill's rate when its source PO's rate is locked: the PO's, in the
 *  PO's currency only (a bill moved to another currency has no PO rate to
 *  take). Null when the PO has no lock or no rate. */
export function poLockedRate(
  po: { poNumber: string; poDate: string; currency?: string; exchangeRate?: number; poRateLock?: PoRateLock | null } | null | undefined,
  invoiceCurrency: string,
): InvoicePoRateLock | null {
  if (!po?.poRateLock || !po.exchangeRate || !(po.exchangeRate > 0)) return null;
  if (!po.currency || po.currency.toUpperCase() !== invoiceCurrency.toUpperCase()) return null;
  return { ...po.poRateLock, poNumber: poLabel(po.poNumber), rate: po.exchangeRate, rateDate: po.poDate };
}
