import { useSyncExternalStore } from "react";
import { DEFAULT_RATE_TYPE, RATE_TYPE_LABEL, rateOn, type RateType } from "@/app/currency/rates";
import { localTodayIso } from "@/app/currency/qFx";

/* ── Change rate on a quote (Mahad, 2 Dec 2026, as Purchase Orders has it) ──
 * Every quote starts with the company's rate type. A user with the
 * permission "Change a quote's exchange rate" can change it on one quote:
 * switch to the other rate type, or type a rate. Either needs a reason
 * (attachments optional), warns past ±2% from the quote date's daily market
 * rate, and the quote shows "Changed for this quote". Picking the company
 * rate again undoes it. Quotes has no permissions panel yet, so the
 * permission is on unless turned off here (setCanChangeQuoteRate). */

/** Why a quote's rate was changed: the reason, who and when, the rate it
 *  replaced, and any files attached as proof. */
export interface QuoteRateChange {
  reason: string;
  by: string;
  /** ISO date-time of the change. */
  on: string;
  from: { rate: number; label: string };
  attachments?: { name: string; size: string; type: string }[];
}

/** The company's rate type (Company Setup): every quote starts on it. */
export const COMPANY_RATE_TYPE: RateType = DEFAULT_RATE_TYPE;
export const OTHER_RATE_TYPE: RateType = COMPANY_RATE_TYPE === "mid" ? "corporate" : "mid";

/** Change rate warns at this, in percent either side of the daily market
 *  rate (5%, as Purchase Orders since 3 Dec 2026; it was ±2% here until
 *  11 Dec 2026). */
export const RATE_VARIANCE_LIMIT_PCT = 5;

/** A custom rate more than this far from the daily market rate can't be
 *  used: Save is disabled (the company's limit, as Purchase Orders). */
export const RATE_BLOCK_LIMIT_PCT = 10;

/** Company setting (11 Dec 2026): a changed rate needs a reason. */
export const COMPANY_RATE_CHANGE_REASON_REQUIRED = true;

/** The signed-in user, as the header shows them. */
export const QUOTE_ACTOR = "Ahtisham Ahmad";

/** "Daily market rate", "Corporate rate" or "Entered rate". */
export const rateLabel = (type: RateType, entered?: boolean) => (entered ? "Entered rate" : RATE_TYPE_LABEL[type]);

/** A rate of a type on the quote date. A corporate rate the date has none of
 *  (one dated before finance set any) is the one in effect today, so Change
 *  rate can always switch to it. */
export function docRateQuote(currency: string, rateDate: string, type: RateType) {
  const quote = rateOn(currency, rateDate, type);
  return type === "corporate" && quote.rate == null ? rateOn(currency, localTodayIso(), "corporate") : quote;
}

/* The permission, kept for the session (and in local storage). */
const STORE_KEY = "quotes:permissions:change_exchange_rate";
let canChange = (() => {
  try {
    return localStorage.getItem(STORE_KEY) !== "false";
  } catch {
    return true;
  }
})();
const listeners = new Set<() => void>();

export function setCanChangeQuoteRate(next: boolean) {
  canChange = next;
  try {
    localStorage.setItem(STORE_KEY, String(next));
  } catch {
    /* storage unavailable: the setting still applies for the session */
  }
  listeners.forEach((l) => l());
}

export function useCanChangeQuoteRate(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => canChange,
    () => true,
  );
}
