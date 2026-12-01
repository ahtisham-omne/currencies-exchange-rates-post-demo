import * as React from 'react';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/app/components/ui/hover-card';
import { BASE_CURRENCY, getCurrency, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney, formatRateDate, rateSentence } from '@/app/currency/money';
import { RATE_PROVIDER, RATE_TYPE_LABEL } from '@/app/currency/rates';
import { localTodayIso, toBaseToday, todayFx, todayRate } from '@/app/currency/poFx';
import { CurrencyFlag } from './CurrencyChip';
import { FX_ARROW_PADDING, FX_CARD_CLASS, FX_FLAG_PX, FxArrow, FxHead, FxInset, FxLine, FxLines, FxNote, FxRateType, withCode } from './FxCard';
import { BaseMoneyCard, MoneyTrigger } from './Money';

/* ── A total across vendors, in base, with the converter card ─────────
 * The cart's Order Summary adds up vendors in different currencies, each
 * converted at today's rate. Its totals get the exchange icon and the
 * converter card as every converted amount does (1 Dec 2026): the base
 * currency on top, the total in it, then each vendor's own amount, then
 * today's rate for each currency. With one vendor it is the plain converter
 * card. A total that is all in the base currency stays plain text. */

/** One vendor's share of a total, in the vendor's currency. */
export interface VendorPart {
  vendor: string;
  currency: string;
  amount: number;
}

const ZERO = 0.005;

/** Each vendor's amounts added up, in its own currency. */
export function vendorParts(rows: { vendor: string; currency: string; amount: number }[]): VendorPart[] {
  const byVendor = new Map<string, VendorPart>();
  for (const r of rows) {
    const p = byVendor.get(r.vendor);
    if (p) p.amount += r.amount;
    else byVendor.set(r.vendor, { vendor: r.vendor, currency: r.currency.toUpperCase(), amount: r.amount });
  }
  return [...byVendor.values()];
}

function VendorsTotalCard({ parts }: { parts: VendorPart[] }) {
  const base = getCurrency(BASE_CURRENCY);
  const total = parts.reduce((s, p) => s + toBaseToday(p.amount, p.currency), 0);
  const foreign = [...new Set(parts.map((p) => p.currency).filter((c) => !isBaseCurrency(c)))];
  return (
    <>
      <FxHead flag={<CurrencyFlag code={BASE_CURRENCY} size={FX_FLAG_PX} />} name={base?.name ?? BASE_CURRENCY} code={BASE_CURRENCY} role="base currency" />
      <FxLines>
        <FxLine strong label={`In ${BASE_CURRENCY}`} value={withCode(formatMoney(total, BASE_CURRENCY), BASE_CURRENCY)} />
        {parts.map((p) => (
          <FxLine key={p.vendor} label={p.vendor} value={withCode(formatMoney(p.amount, p.currency), p.currency)} />
        ))}
      </FxLines>
      <FxInset>
        <FxNote>Each vendor at today's rate · Today, {formatRateDate(localTodayIso())}</FxNote>
        {foreign.map((c) => (
          <FxNote key={c} small>{rateSentence(c, todayRate(c))}</FxNote>
        ))}
        <FxRateType type="mid" label={RATE_TYPE_LABEL.mid} source={RATE_PROVIDER} />
      </FxInset>
    </>
  );
}

/**
 * A base-currency total made of vendors' amounts. `children` is the figure as
 * the row shows it (with its sign); `parts` are what it was added up from.
 */
export function VendorsTotalMoney({
  parts,
  children,
  className = '',
  style,
}: {
  parts: VendorPart[];
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const shown = parts.filter((p) => Math.abs(p.amount) >= ZERO);
  if (!shown.some((p) => !isBaseCurrency(p.currency))) {
    return <span className={`tabular-nums ${className}`} style={style}>{children}</span>;
  }
  const only = shown.length === 1 ? shown[0] : null;
  return (
    <HoverCard openDelay={200} closeDelay={80}>
      <HoverCardTrigger asChild>
        <MoneyTrigger cue="icon" className={className} style={style}>
          {children}
        </MoneyTrigger>
      </HoverCardTrigger>
      <HoverCardContent
        side="top"
        align="end"
        className={FX_CARD_CLASS}
        arrowPadding={FX_ARROW_PADDING}
        onClick={(e) => e.stopPropagation()}
      >
        {only ? (
          <BaseMoneyCard value={only.amount} currency={only.currency} fx={todayFx(only.currency)} dateLabel="today" role="Vendor currency" />
        ) : (
          <VendorsTotalCard parts={shown} />
        )}
        <FxArrow />
      </HoverCardContent>
    </HoverCard>
  );
}
