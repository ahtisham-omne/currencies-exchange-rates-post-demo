import * as React from 'react';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/app/components/ui/hover-card';
import { getCurrency, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney, formatRateDate, rateSentence } from '@/app/currency/money';
import { localTodayIso, roundTo } from '@/app/currency/soFx';
import { RATE_TYPE_LABEL } from '@/app/currency/rates';
import { RECEIVE_ESTIMATE_NOTE } from '@/app/currency/receiveCross';
import { CurrencyFlag } from './CurrencyChip';
import type { DocPayIn } from './docCurrencyContext';
import { FX_ARROW_PADDING, FX_CARD_CLASS, FX_FLAG_PX, FxArrow, FxHead, FxInset, FxLine, FxLines, FxNote, FxRateType, withCode } from './FxCard';
import { MoneyTrigger } from './Money';

/* ── An amount in the currency you receive in (1 Dec 2026) ─────────────
 * The Line Items' "Show in: Customer Currency | Receive-in Currency" switch,
 * as Purchase Orders' PayInMoney: when the account the customer pays into is
 * in a third currency (a USD order paid into the CAD account), each amount is
 * an estimate at today's direct rate (receiveCross): "C$1,234.56", with the
 * exchange icon, and on hover the order's amount, the rate and the estimate
 * note. `children` replaces the figure (a whole-number copy of it). */
export function PayInMoney({
  value,
  currency,
  payIn,
  role = 'Customer currency',
  className = '',
  style,
  children,
}: {
  /** The amount in the order's currency. */
  value: number;
  /** The order's currency. */
  currency: string;
  payIn: DocPayIn;
  /** What the order's currency is, on the hover. */
  role?: string;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  const code = payIn.currency.toUpperCase();
  const from = currency.toUpperCase();
  const amount = roundTo(code, value * payIn.rate);
  const figure = children ?? formatMoney(amount, code);
  // Nothing to estimate in a zero: "C$0.00", not "≈ C$0.00".
  if (!value) return <span className={`tabular-nums ${className}`} style={style}>{figure}</span>;
  // The larger unit first (1 CAD = 0.0029 USD reads badly).
  const rate = payIn.rate < 0.1 ? rateSentence(code, 1 / payIn.rate, from) : rateSentence(from, payIn.rate, code);
  return (
    <HoverCard openDelay={200} closeDelay={80}>
      <HoverCardTrigger asChild>
        {/* No "≈" after the exchange icon (Mahad, 2 Dec 2026). */}
        <MoneyTrigger className={className} style={style}>
          {figure}
        </MoneyTrigger>
      </HoverCardTrigger>
      <HoverCardContent
        side="top"
        align="start"
        className={FX_CARD_CLASS}
        arrowPadding={FX_ARROW_PADDING}
        onClick={(e) => e.stopPropagation()}
      >
        <FxHead flag={<CurrencyFlag code={code} size={FX_FLAG_PX} />} name={getCurrency(code)?.name ?? code} code={code} role="you receive in" />
        <FxLines>
          <FxLine strong label={`≈ In ${code}`} value={withCode(formatMoney(amount, code), code)} />
          <FxLine label={role} value={withCode(formatMoney(value, from), from)} />
        </FxLines>
        <FxInset>
          <FxNote>At {rate} · Today, {formatRateDate(localTodayIso())}</FxNote>
          {!isBaseCurrency(from) && <FxRateType type={payIn.rateType} label={RATE_TYPE_LABEL[payIn.rateType]} />}
          <FxNote small>{RECEIVE_ESTIMATE_NOTE}</FxNote>
        </FxInset>
        <FxArrow />
      </HoverCardContent>
    </HoverCard>
  );
}
