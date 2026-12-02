import * as React from 'react';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/app/components/ui/hover-card';
import { getCurrency, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney, formatRateDate, rateSentence } from '@/app/currency/money';
import { PAY_FROM_ESTIMATE_NOTE, localTodayIso, roundTo } from '@/app/currency/poFx';
import { RATE_TYPE_LABEL } from '@/app/currency/rates';
import { CurrencyFlag } from './CurrencyChip';
import type { DocPayIn } from './docCurrencyContext';
import { FX_ARROW_PADDING, FX_CARD_CLASS, FX_FLAG_PX, FxArrow, FxHead, FxInset, FxLine, FxLines, FxNote, FxRateType, withCode } from './FxCard';
import { MoneyTrigger } from './Money';

/* ── An amount in the currency you pay in ─────────────────────────────
 * The Line Items' "Show in" switch (1 Dec 2026; until then the
 * Order Summary's own) shows the PO page in the vendor's currency or in the
 * currency of the account the PO is paid from. When that is a third currency (a USD PO paid
 * from a CAD account), each amount is an estimate at today's direct rate,
 * the rate Currency information's "You pay" uses (payFromCross): "C$1,234.56",
 * with the exchange icon, and on hover the PO's amount, the rate and the
 * estimate note. */

export function PayInMoney({
  value,
  currency,
  payIn,
  prefix = '',
  role = 'Vendor currency',
  className = '',
}: {
  /** The amount in the PO's currency. */
  value: number;
  /** The PO's currency. */
  currency: string;
  payIn: DocPayIn;
  /** "+" or "−", before the figure. */
  prefix?: string;
  /** What the PO's currency is, on the hover. */
  role?: string;
  className?: string;
}) {
  const code = payIn.currency.toUpperCase();
  const from = currency.toUpperCase();
  const amount = roundTo(code, value * payIn.rate);
  // Nothing to estimate in a zero: "C$0.00", not "≈ C$0.00".
  if (!value) return <span className={`tabular-nums ${className}`}>{prefix}{formatMoney(0, code)}</span>;
  // No "≈" after the exchange icon (Mahad, 2 Dec 2026): the icon and the
  // hover say it's an estimate.
  const text = `${prefix}${formatMoney(amount, code)}`;
  // As Currency information writes it: the larger unit first (1 CAD = 0.0029 USD reads badly).
  const rate = payIn.rate < 0.1 ? rateSentence(code, 1 / payIn.rate, from) : rateSentence(from, payIn.rate, code);
  return (
    <HoverCard openDelay={200} closeDelay={80}>
      <HoverCardTrigger asChild>
        <MoneyTrigger cue="icon" className={className}>
          {text}
        </MoneyTrigger>
      </HoverCardTrigger>
      <HoverCardContent
        side="top"
        align="start"
        className={FX_CARD_CLASS}
        arrowPadding={FX_ARROW_PADDING}
        onClick={(e) => e.stopPropagation()}
      >
        <FxHead flag={<CurrencyFlag code={code} size={FX_FLAG_PX} />} name={getCurrency(code)?.name ?? code} code={code} role="you pay in" />
        <FxLines>
          <FxLine strong label={`≈ In ${code}`} value={withCode(formatMoney(amount, code), code)} />
          <FxLine label={role} value={withCode(formatMoney(value, from), from)} />
        </FxLines>
        <FxInset>
          <FxNote>At {rate} · Today, {formatRateDate(localTodayIso())}</FxNote>
          {!isBaseCurrency(from) && <FxRateType type={payIn.rateType} label={RATE_TYPE_LABEL[payIn.rateType]} />}
          <FxNote small>{PAY_FROM_ESTIMATE_NOTE}</FxNote>
        </FxInset>
        <FxArrow />
      </HoverCardContent>
    </HoverCard>
  );
}
