import * as React from "react";
import type { PoFx } from "@/app/currency/poFx";
import { BaseMoney, Money } from "./Money";
import { useDocCurrency } from "./docCurrencyContext";
import { useVersionInBase, versionMoney } from "../poVersionDisplay";

/** A version's amount with its hover, in the page's view: base at the
 *  version's own rate (the vendor's amount on hover), or the version's
 *  currency (base on hover). `children` replaces the text, as with Money.
 *  Under the PO page's "Show in" switch (the provider sets `view`) it is
 *  plain, no exchange icon or converter card (1 Dec 2026: a page with a
 *  currency switch shows the card only on the summary's total). */
export function VersionMoney({ value, fx, children }: { value: number; fx: PoFx; children?: React.ReactNode }) {
  const doc = useDocCurrency();
  const inBase = useVersionInBase();
  if (doc.view !== undefined) {
    return <span className="tabular-nums">{children ?? versionMoney(value, fx, inBase)}</span>;
  }
  if (inBase && !fx.isBase) {
    return (
      <BaseMoney value={value} currency={fx.currency} fx={fx} dateLabel="PO date" role="Vendor currency">
        {children}
      </BaseMoney>
    );
  }
  return (
    <Money value={value} currency={fx.currency} fx={fx} dateLabel="PO date">
      {children}
    </Money>
  );
}
