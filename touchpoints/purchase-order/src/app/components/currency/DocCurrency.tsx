import * as React from "react";
import { BaseMoney, Money } from "./Money";
import { PayInMoney } from "./PayInMoney";
import { formatMoney } from "@/app/currency/money";
import { DocCurrencyContext, docInBase, useDocCurrency, useDocView, type DocCurrency } from "./docCurrencyContext";

/* Provider and amount for the document's currency (docCurrencyContext). */

export function DocCurrencyProvider({ children, ...value }: DocCurrency & { children: React.ReactNode }) {
  return (
    <DocCurrencyContext.Provider value={{ ...value, currency: value.currency.toUpperCase() }}>
      {children}
    </DocCurrencyContext.Provider>
  );
}

/** A document amount, in the shown currency: in base with the vendor's amount
 *  on hover, or in the document's currency with base on hover; under the
 *  Order Summary's pay-in switch, "≈ C$1,234.56" with the PO's amount on
 *  hover. `prefix` ("+", "−") goes before the amount, after any "≈". */
export function DocMoney({
  value,
  className,
  children,
  prefix,
  plain,
}: {
  value: number;
  className?: string;
  children?: React.ReactNode;
  prefix?: string;
  /** The figure in the shown currency with no exchange icon or hover: the
   *  Order Summary's rows under its Total, which keeps them (1 Dec 2026). */
  plain?: boolean;
}) {
  const doc = useDocCurrency();
  const view = useDocView();
  const { currency, fx, dateLabel, role } = doc;
  if (plain) {
    const approx = doc.payIn && value ? "≈ " : "";
    return (
      <span className={`tabular-nums ${className ?? ""}`}>
        {children ?? `${approx}${prefix ?? ""}${formatMoney(view.toView(value), view.viewCurrency)}`}
      </span>
    );
  }
  if (doc.payIn) {
    return <PayInMoney value={value} currency={currency} payIn={doc.payIn} prefix={prefix} role={role ? capitalize(role) : undefined} className={className} />;
  }
  if (docInBase(doc)) {
    return (
      <>
        {prefix}
        <BaseMoney value={value} currency={currency} fx={fx} dateLabel={dateLabel} role={role ? capitalize(role) : undefined} className={className}>
          {children}
        </BaseMoney>
      </>
    );
  }
  return (
    <>
      {prefix}
      <Money value={value} currency={currency} fx={fx} dateLabel={dateLabel} role={role} className={className}>
        {children}
      </Money>
    </>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
