import { isBaseCurrency } from './currencies';
import { crossRate, localTodayIso, roundTo } from './soFx';
import { rateOn, type RateType } from './rates';

/* ── Received into an account in a third currency (1 Dec 2026) ─────────
 * As Purchase Orders has it for the account a PO is paid from (poFx's
 * payFromCross): a order in USD paid into the CAD account is an estimate in
 * CAD at today's direct rate, USD to CAD, of the order's rate type (each
 * side's corporate rate where one is set, else its daily market rate). The
 * base currency then shows only as the base equivalent. An account in the
 * base currency or in the order's own currency converts at the order's rate,
 * so it has none. */
export interface ReceiveCross {
  /** The account's currency. */
  account: string;
  /** Account currency per 1 unit of the order's currency. */
  rate: number;
  /** The total in the account's currency, rounded to its minor units. */
  amount: number;
  /** The rate the way that reads best: "1 USD = C$1.3935", or
   *  "1 CAD = ₨199.8700" for a base-currency order (not 1 PKR = 0.0050). */
  from: string;
  to: string;
  shown: number;
}

export function receiveCross(
  doc: { currency: string; rateType: RateType },
  accountCurrency: string,
  total: number,
): ReceiveCross | null {
  const code = doc.currency.toUpperCase();
  const acct = accountCurrency.toUpperCase();
  if (isBaseCurrency(acct) || acct === code) return null;
  const today = localTodayIso();
  const todayRate = (c: string) => rateOn(c, today, doc.rateType).rate ?? rateOn(c, today, 'mid').rate;
  const docRate = isBaseCurrency(code) ? 1 : todayRate(code);
  const acctRate = todayRate(acct);
  if (!acctRate || acctRate <= 0 || !docRate || !(docRate > 0)) return null;
  const rate = crossRate(docRate, acctRate);
  const flip = rate < 0.1;
  return {
    account: acct,
    rate,
    amount: roundTo(acct, total * rate),
    from: flip ? acct : code,
    to: flip ? code : acct,
    shown: flip ? 1 / rate : rate,
  };
}

/** Under an estimate in the account's currency. */
export const RECEIVE_ESTIMATE_NOTE = "Estimate at today's rate. Your bank uses its own rate when the payment arrives.";
