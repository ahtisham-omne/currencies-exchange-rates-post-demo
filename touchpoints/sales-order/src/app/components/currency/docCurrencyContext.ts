import * as React from "react";
import { BASE_CURRENCY, isBaseCurrency } from "@/app/currency/currencies";
import { currencyDecimals, formatMoney } from "@/app/currency/money";
import { toBase, type RateType } from "@/app/currency/rates";
import { formatWhole, restateDesign, restateDesignText } from "@/app/components/so/soMoney";
import { LAST_SYNC_DAY } from "@/app/currency/soFx";
import type { MoneyFx } from "./Money";

/* ── The document's currency, and which one the page shows ────────────
 * An SO's amounts are kept in its currency, the customer's (spec 4.3), at a
 * rate to the base currency taken on the order date. The page shows them in
 * the customer's currency by default (27 Nov 2026, D1), the base amount
 * riding the hover; the Line Items toolbar's Base Currency | Customer
 * Currency switch flips that (`view`). The
 * SO page puts the currency, its rate and the view here so the pieces (line
 * rows, Order Summary, hover cards, rule, adjustment and freight modals,
 * invoicing) don't each need a prop; creating an SO does the same for the
 * customer's currency at today's rate. Outside a provider (no rate), amounts
 * are in base. */

export type DocView = "base" | "document";

/** The currency you receive in, when it is neither the document's nor the
 *  base (the Line Items' "Show in: Customer Currency | Receive-in Currency",
 *  1 Dec 2026): one unit of the document's currency in it at today's direct
 *  rate (receiveCross). Amounts then show as estimates in it. */
export interface DocPayIn {
  currency: string;
  rate: number;
  rateType: RateType;
}

export interface DocCurrency {
  currency: string;
  /** The rate to base; null where there is none (a base-currency order). */
  fx: MoneyFx | null;
  /** What the rate date is, for the hover ("order date", "today"). */
  dateLabel?: string;
  /** What the currency is, for the hover ("order currency", "customer currency"). */
  role?: string;
  /** The document's rate date (ISO), also when `fx` is null (a base-currency
   *  order): the design's USD figures convert on it. */
  rateDate?: string;
  /** Which currency amounts are shown in: the document's unless the page says base. */
  view?: DocView;
  /** Shows amounts as estimates in a third currency you receive in. Overrides `view`. */
  payIn?: DocPayIn | null;
}

export const DocCurrencyContext = React.createContext<DocCurrency>({ currency: BASE_CURRENCY, fx: null });

export const useDocCurrency = () => React.useContext(DocCurrencyContext);

/** Where a document's amounts are shown: its own currency (the default
 *  since 27 Nov 2026, D1), or base when the page asks for it on a foreign
 *  document with a rate. */
export function docInBase(doc: DocCurrency): boolean {
  return (doc.view ?? "document") === "base" && !!doc.fx && !isBaseCurrency(doc.currency);
}

/** The shown currency, and the conversions between it and the document's. */
export function useDocView() {
  const doc = useDocCurrency();
  // The currency you receive in, when it is a third one: estimates at today's direct rate.
  const payIn = doc.payIn ?? null;
  const inBase = !payIn && docInBase(doc);
  const rate = payIn ? payIn.rate : doc.fx?.rate ?? 1;
  const converted = inBase || !!payIn;
  const viewCurrency = payIn ? payIn.currency.toUpperCase() : inBase ? BASE_CURRENCY : doc.currency;
  return React.useMemo(
    () => ({
      inBase,
      /** Shown in another currency than the document's (base, or the one you receive in). */
      converted,
      viewCurrency,
      decimals: currencyDecimals(viewCurrency),
      /** A document amount, in the shown currency. */
      toView: (n: number) => (converted ? toBase(n, rate) : n),
      /** An amount typed in the shown currency, back in the document's. */
      fromView: (n: number) => (converted ? (rate > 0 ? n / rate : n) : n),
    }),
    [inBase, converted, viewCurrency, rate],
  );
}

/** formatMoney for a document amount, in the shown currency. */
export function useDocMoney(): (value: number) => string {
  const { viewCurrency, toView } = useDocView();
  return React.useCallback((value: number) => formatMoney(toView(value), viewCurrency), [viewCurrency, toView]);
}

/** Whole document amounts in the shown currency, as the summaries and modals
 *  write them: "₨36,816,233", "$132,186", "€16,692", "-¥3,000". */
export function useDocWhole(): (value: number) => string {
  const { viewCurrency, toView } = useDocView();
  return React.useCallback((value: number) => formatWhole(toView(value), viewCurrency), [viewCurrency, toView]);
}

/** "≈ €243.78" — a document amount in the currency not shown (the customer's
 *  in base view, base in the customer's); null when there's only one. */
export function useDocOtherText(): (value: number) => string | null {
  const doc = useDocCurrency();
  // Shown in another currency (base, or the one you receive in): the other is the customer's.
  const converted = !!doc.payIn || docInBase(doc);
  const rate = doc.fx?.rate ?? 1;
  const single = !doc.payIn && (!doc.fx || isBaseCurrency(doc.currency));
  return React.useCallback(
    (value: number) =>
      single ? null : converted ? `≈ ${formatMoney(value, doc.currency)}` : `≈ ${formatMoney(toBase(value, rate), BASE_CURRENCY)}`,
    [single, converted, doc.currency, rate],
  );
}

/** The design's fixed USD figures (mock history) in the document's currency,
 *  at the rate on its date: amounts, whole amounts in the shown currency
 *  (base at the order's rate in base view), and "$1,200" text (change
 *  notes, which stay in the order's currency, as the order recorded them). */
export function useDesignMoney() {
  const { currency, fx, rateDate } = useDocCurrency();
  const { viewCurrency, toView } = useDocView();
  const day = fx?.rateDate ?? rateDate ?? LAST_SYNC_DAY;
  return React.useMemo(
    () => ({
      amount: (usd: number) => restateDesign(usd, currency, day),
      whole: (usd: number) => formatWhole(toView(restateDesign(usd, currency, day)), viewCurrency),
      text: (s: string) => restateDesignText(s, currency, day),
    }),
    [currency, day, toView, viewCurrency],
  );
}
