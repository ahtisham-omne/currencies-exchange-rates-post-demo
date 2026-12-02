import { DEFAULT_RATE_TYPE, RATE_TYPE_LABEL, rateOn, type RateType } from "@/app/currency/rates";
import { localTodayIso } from "@/app/lib/dueBucket";

/* ── Change rate on a vendor invoice (Mahad, 2 Dec 2026, as Purchase Orders,
 * Quotes and Sales Orders have it) ──
 * Every invoice starts with the company's rate type. A role allowed to change
 * an invoice's rate (Settings › Permissions) can change it on one invoice:
 * switch to the other rate type, or type a rate. Either needs a reason
 * (attachments optional), warns past the role's ± limit from the day's daily
 * market rate, and the invoice shows "Changed for this invoice". Picking the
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
