import { useSyncExternalStore } from "react";
import { DEFAULT_RATE_TYPE, RATE_TYPE_LABEL, rateOn, type RateType } from "@/app/currency/rates";
import { localTodayIso } from "@/app/currency/soFx";

/* ── Change rate on a sales order (Mahad, 2 Dec 2026, as Purchase Orders has it) ──
 * Every order starts with the company's rate type. A user with the
 * permission "Change a sales order's exchange rate" can change it on one order:
 * switch to the other rate type, or type a rate. Either needs a reason
 * (attachments optional), warns at ±5% from the order date's daily market
 * rate and can't be saved past ±10% (3 Dec 2026; ±2% until then), and the order shows "Changed for this order". Picking the company
 * rate again undoes it. Sales Orders has no permissions panel yet, so the
 * permission is on unless turned off here (setCanChangeSORate). */

/** Why an order's rate was changed: the reason, who and when, the rate it
 *  replaced, and any files attached as proof. */
export interface SORateChange {
  reason: string;
  by: string;
  /** ISO date-time of the change. */
  on: string;
  from: { rate: number; label: string };
  attachments?: { name: string; size: string; type: string }[];
}

/** The company's rate type (Company Setup): every order starts on it. */
export const COMPANY_RATE_TYPE: RateType = DEFAULT_RATE_TYPE;
export const OTHER_RATE_TYPE: RateType = COMPANY_RATE_TYPE === "mid" ? "corporate" : "mid";

/** Change rate warns at this, in percent either side of the daily market
 *  rate, and blocks past RATE_BLOCK_PCT (3 Dec 2026: 5% and 10%, as POs
 *  have them; it warned past 2% until then). */
export const RATE_WARN_PCT = 5;
export const RATE_BLOCK_PCT = 10;

/** Company settings (11 Dec 2026), as Purchase Orders has them: whether the
 *  company has turned on rate locking (Lock rate shows only then), and
 *  whether a changed rate needs a reason (the Reason field shows only then). */
export const COMPANY_RATE_LOCKING_ENABLED = true;
export const COMPANY_RATE_CHANGE_REASON_REQUIRED = true;

/** The signed-in user, as the header shows them. */
export const SO_ACTOR = "Ahtisham Ahmad";

/** "Daily market rate", "Corporate rate" or "Entered rate". */
export const rateLabel = (type: RateType, entered?: boolean) => (entered ? "Entered rate" : RATE_TYPE_LABEL[type]);

/** A rate of a type on the order date. A corporate rate the date has none of
 *  (one dated before finance set any) is the one in effect today, so Change
 *  rate can always switch to it. */
export function docRateQuote(currency: string, rateDate: string, type: RateType) {
  const quote = rateOn(currency, rateDate, type);
  return type === "corporate" && quote.rate == null ? rateOn(currency, localTodayIso(), "corporate") : quote;
}

/* The permission, kept for the session (and in local storage). */
const STORE_KEY = "sales-order:permissions:change_exchange_rate";
let canChange = (() => {
  try {
    return localStorage.getItem(STORE_KEY) !== "false";
  } catch {
    return true;
  }
})();
const listeners = new Set<() => void>();

export function setCanChangeSORate(next: boolean) {
  canChange = next;
  try {
    localStorage.setItem(STORE_KEY, String(next));
  } catch {
    /* storage unavailable: the setting still applies for the session */
  }
  listeners.forEach((l) => l());
}

export function useCanChangeSORate(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => canChange,
    () => true,
  );
}
