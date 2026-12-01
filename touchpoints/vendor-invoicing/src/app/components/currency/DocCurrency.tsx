import * as React from 'react';
import { BASE_CURRENCY } from '@/app/currency/currencies';
import { formatMoney } from '@/app/currency/money';
import { toBase } from '@/app/currency/rates';
import { BaseMoney, Money } from './Money';
import { DocCurrencyContext, docInBase, useDocCurrency, type DocCurrency } from './docCurrencyContext';

/* Provider and amount for the document's currency (docCurrencyContext). */

export function DocCurrencyProvider({ children, ...value }: DocCurrency & { children: React.ReactNode }) {
  return (
    <DocCurrencyContext.Provider value={{ ...value, currency: value.currency.toUpperCase() }}>
      {children}
    </DocCurrencyContext.Provider>
  );
}

/** A document amount, in the shown currency: in base with the vendor's amount
 *  on hover, or in the document's currency with base on hover. `children`
 *  replaces the text (a highlighted or signed copy); the hover stays.
 *  `plain`: no exchange icon or converter card. A page with a currency
 *  switch (invoice, payment, creating an invoice) is plain everywhere but
 *  its summary's total (1 Dec 2026, every module). */
export function DocMoney({ value, className, children, plain }: { value: number; className?: string; children?: React.ReactNode; plain?: boolean }) {
  const doc = useDocCurrency();
  const { currency, fx, dateLabel, role } = doc;
  if (plain) {
    const inBase = docInBase(doc);
    return (
      <span className={`tabular-nums ${className ?? ''}`}>
        {children ?? (inBase && fx ? formatMoney(toBase(value, fx.rate), BASE_CURRENCY) : formatMoney(value, currency))}
      </span>
    );
  }
  if (docInBase(doc)) {
    return (
      <BaseMoney value={value} currency={currency} fx={fx} dateLabel={dateLabel} role={role ? capitalize(role) : undefined} className={className}>
        {children}
      </BaseMoney>
    );
  }
  return (
    <Money value={value} currency={currency} fx={fx} dateLabel={dateLabel} role={role} className={className}>
      {children}
    </Money>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
