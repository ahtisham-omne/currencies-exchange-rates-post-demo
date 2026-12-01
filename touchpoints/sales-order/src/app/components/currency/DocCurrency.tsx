import * as React from "react";
import { formatMoney } from "@/app/currency/money";
import { BaseMoney, Money } from "./Money";
import { PayInMoney } from "./PayInMoney";
import { DocCurrencyContext, docInBase, useDocCurrency, useDocView, type DocCurrency } from "./docCurrencyContext";

/* Provider and amount for the document's currency (docCurrencyContext). */

export function DocCurrencyProvider({ children, ...value }: DocCurrency & { children: React.ReactNode }) {
  return (
    <DocCurrencyContext.Provider value={{ ...value, currency: value.currency.toUpperCase() }}>
      {children}
    </DocCurrencyContext.Provider>
  );
}

/** A document amount, in the shown currency: in base with the customer's
 *  amount on hover, or in the document's currency with base on hover. */
export function DocMoney({
  value,
  className,
  style,
  children,
  plain,
}: {
  value: number;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  /** The figure in the shown currency with no exchange icon or hover: the
   *  summary's rows under its total, which keeps them (1 Dec 2026). */
  plain?: boolean;
}) {
  const doc = useDocCurrency();
  const view = useDocView();
  const { currency, fx, dateLabel, role } = doc;
  if (plain) {
    const approx = doc.payIn && value ? "≈ " : "";
    return (
      <span className={`tabular-nums ${className ?? ""}`} style={style}>
        {approx}
        {children ?? formatMoney(view.toView(value), view.viewCurrency)}
      </span>
    );
  }
  // Received into a third currency's account: an estimate in it, the customer's amount on hover.
  if (doc.payIn) {
    return (
      <PayInMoney value={value} currency={currency} payIn={doc.payIn} role={role ? capitalize(role) : undefined} className={className} style={style}>
        {children}
      </PayInMoney>
    );
  }
  if (docInBase(doc)) {
    return (
      <BaseMoney value={value} currency={currency} fx={fx} dateLabel={dateLabel} role={role ? capitalize(role) : undefined} className={className} style={style}>
        {children}
      </BaseMoney>
    );
  }
  return (
    <Money value={value} currency={currency} fx={fx} dateLabel={dateLabel} role={role} className={className} style={style}>
      {children}
    </Money>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
