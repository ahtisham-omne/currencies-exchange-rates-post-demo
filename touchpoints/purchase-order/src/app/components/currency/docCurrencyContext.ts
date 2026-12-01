import * as React from "react";
import { BASE_CURRENCY, isBaseCurrency } from "@/app/currency/currencies";
import { currencyDecimals, formatMoney } from "@/app/currency/money";
import { toBase, type RateType } from "@/app/currency/rates";
import type { MoneyFx } from "./Money";

/* ── The document's currency, and which one the page shows ────────────
 * A PO's amounts are kept in its currency, the vendor's (spec 4.2, 4.3), at a
 * rate to the base currency taken on the PO date. The page shows them in that
 * currency (D1, 27 Nov 2026: order line items open in the document's
 * currency); the Line Items' "Show in" switch (1 Dec 2026) shows
 * them in the currency you pay in: base (`view`), the vendor's amount riding
 * the hover, or a third currency as estimates (`payIn`). The PO
 * page puts the currency, its rate and the view here so the pieces (line
 * rows, hover cards, rule and adjustment modals) don't each need a prop; the
 * cart does the same for each vendor group. Outside a provider, amounts are in base. */

export type DocView = "base" | "document";

/** The currency the PO is paid in, when it is neither the PO's nor the base:
 *  one unit of the PO's currency in it at today's direct rate (payFromCross). */
export interface DocPayIn {
  currency: string;
  rate: number;
  rateType: RateType;
}

export interface DocCurrency {
  currency: string;
  /** The rate to base; null where there is none. */
  fx: MoneyFx | null;
  /** What the rate date is, for the hover ("PO date", "today"). */
  dateLabel?: string;
  /** What the currency is, for the hover ("PO currency", "vendor currency"). */
  role?: string;
  /** Which currency amounts are shown in. The document's unless the page says otherwise (D1, 27 Nov 2026). */
  view?: DocView;
  /** Shows amounts as estimates in the currency you pay in (the Order
   *  Summary's switch, PO review, 30 Nov 2026). Overrides `view`. */
  payIn?: DocPayIn | null;
}

export const DocCurrencyContext = React.createContext<DocCurrency>({ currency: BASE_CURRENCY, fx: null });

export const useDocCurrency = () => React.useContext(DocCurrencyContext);

/** Where a document's amounts are shown: its own currency (the default,
 *  D1, 27 Nov 2026) or, for a foreign document with a rate, the base. */
export function docInBase(doc: DocCurrency): boolean {
  return (doc.view ?? "document") === "base" && !!doc.fx && !isBaseCurrency(doc.currency);
}

/** The shown currency, and the conversions between it and the document's. */
export function useDocView() {
  const doc = useDocCurrency();
  // The currency you pay in, when it is a third one (the page's "Show in"
  // switch, 1 Dec 2026): estimates at today's direct rate.
  const payIn = doc.payIn ?? null;
  const inBase = !payIn && docInBase(doc);
  const rate = payIn ? payIn.rate : doc.fx?.rate ?? 1;
  const converted = inBase || !!payIn;
  const viewCurrency = payIn ? payIn.currency.toUpperCase() : inBase ? BASE_CURRENCY : doc.currency;
  return React.useMemo(
    () => ({
      inBase,
      /** Shown in another currency than the document's (base, or the one you pay in). */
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

/** "≈ €243.78" — a document amount in the currency not shown (the vendor's in
 *  base view, base in the vendor's); null when there's only one. */
export function useDocOtherText(): (value: number) => string | null {
  const doc = useDocCurrency();
  // Shown in another currency (base, or the one you pay in): the other is the vendor's.
  const converted = !!doc.payIn || docInBase(doc);
  const rate = doc.fx?.rate ?? 1;
  const single = !doc.payIn && (!doc.fx || isBaseCurrency(doc.currency));
  return React.useCallback(
    (value: number) =>
      single ? null : converted ? `≈ ${formatMoney(value, doc.currency)}` : `≈ ${formatMoney(toBase(value, rate), BASE_CURRENCY)}`,
    [single, converted, doc.currency, rate],
  );
}
