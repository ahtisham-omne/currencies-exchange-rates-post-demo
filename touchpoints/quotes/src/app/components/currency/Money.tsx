import * as React from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/app/components/ui/hover-card';
import { BASE_CURRENCY, getCurrency, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney, formatRateDate, rateSentence } from '@/app/currency/money';
import { RATE_TYPE_LABEL, toBase } from '@/app/currency/rates';
import type { QuoteFx } from '@/app/currency/qFx';
import { CurrencyFlag } from './CurrencyChip';
import { FX_ARROW_PADDING, FX_CARD_CLASS, FX_FLAG_PX, FxArrow, FxHead, FxInset, FxLine, FxLines, FxNote, FxRateType, withCode } from './FxCard';

/* ── Money with its rate ──────────────────────────────────────────────
 * An amount in a foreign currency has a currency exchange icon after it
 * (review of 1 Dec 2026, points 4 and 5: Nophil asked how a user would know
 * the hover is there, so the icon shows on its own; it replaced a dotted
 * underline, as on POs), and hovering it
 * shows what it is in the base currency, at which rate, of which type, and for
 * which day. Base-currency amounts are plain text. The card is the shared
 * currency card (FxCard), so it reads the same as the Partners and Chart of
 * Accounts cards.
 *
 * Every hover that converts is the converter card (BaseMoneyCard, 1 Dec
 * 2026), whichever face the amount shows: the base currency on top, the
 * amount in it, the party's amount, then the rate. One card in every module. */

/** "vendor currency" → "Vendor currency", for the card's line label. */
const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The hover's trigger: the exchange icon, then the amount (1 Dec 2026:
 *  the icon leads, "⇆ $310,546.00"). */
export const MoneyTrigger = React.forwardRef<HTMLSpanElement, { className: string; style?: React.CSSProperties; children: React.ReactNode } & React.HTMLAttributes<HTMLSpanElement>>(
  function MoneyTrigger({ className, style, children, ...rest }, ref) {
    return (
      <span
        ref={ref}
        tabIndex={0}
        style={style}
        {...rest}
        className={`group/fx inline-flex items-center gap-1.5 tabular-nums cursor-help rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/30 ${className}`}
      >
        <ArrowLeftRight className="w-3 h-3 shrink-0 text-slate-400 transition-colors group-hover/fx:text-primary group-focus-visible/fx:text-primary" aria-label="Converted amount on hover" />
        <span>{children}</span>
      </span>
    );
  },
);

export type MoneyFx = Pick<QuoteFx, 'rate' | 'rateType' | 'rateDate' | 'source'> & {
  /** Not on a quote yet (creating one): today's rate stands in. */
  provisional?: boolean;
};

/** The hover body: the currency, the amount in it, then a grey block with the
 *  base-currency figure and the rate it was converted at. */
export function MoneyCard({
  value,
  currency,
  fx,
  dateLabel = 'quote date',
  role,
}: {
  value: number;
  currency: string;
  fx: MoneyFx;
  /** What the rate date is, e.g. "quote date". */
  dateLabel?: string;
  /** "quote currency", "customer currency", … */
  role?: string;
}) {
  const cur = getCurrency(currency);
  const day = fx.provisional ? `Today, ${formatRateDate(fx.rateDate)}` : `${formatRateDate(fx.rateDate)} (${dateLabel})`;
  return (
    <>
      <FxHead flag={<CurrencyFlag code={currency} size={FX_FLAG_PX} />} name={cur?.name ?? currency} code={currency} role={role} />
      <FxLines>
        <FxLine label={`In ${currency}`} value={withCode(formatMoney(value, currency), currency)} />
      </FxLines>
      <FxInset>
        <FxLine strong label={`In ${BASE_CURRENCY} (base)`} value={withCode(formatMoney(toBase(value, fx.rate), BASE_CURRENCY), BASE_CURRENCY)} />
        <FxNote>At {rateSentence(currency, fx.rate)} · {day}</FxNote>
        <FxRateType type={fx.rateType} label={RATE_TYPE_LABEL[fx.rateType]} source={fx.source} />
      </FxInset>
    </>
  );
}

/** The hover for an amount shown in base: the base currency on top, the
 *  amount in the customer's (the quote's) currency, then the rate. */
export function BaseMoneyCard({
  value,
  currency,
  fx,
  dateLabel = 'quote date',
  role = 'Customer currency',
}: {
  /** The amount in `currency`. */
  value: number;
  currency: string;
  fx: MoneyFx;
  dateLabel?: string;
  /** What `currency` is to the record: "Customer currency". */
  role?: string;
}) {
  const base = getCurrency(BASE_CURRENCY);
  const day = fx.provisional ? `Today, ${formatRateDate(fx.rateDate)}` : `${formatRateDate(fx.rateDate)} (${dateLabel})`;
  return (
    <>
      <FxHead flag={<CurrencyFlag code={BASE_CURRENCY} size={FX_FLAG_PX} />} name={base?.name ?? BASE_CURRENCY} code={BASE_CURRENCY} role="base currency" />
      <FxLines>
        <FxLine strong label={`In ${BASE_CURRENCY}`} value={withCode(formatMoney(toBase(value, fx.rate), BASE_CURRENCY), BASE_CURRENCY)} />
        <FxLine label={sentenceCase(role)} value={withCode(formatMoney(value, currency), currency)} />
      </FxLines>
      <FxInset>
        <FxNote>At {rateSentence(currency, fx.rate)} · {day}</FxNote>
        <FxRateType type={fx.rateType} label={RATE_TYPE_LABEL[fx.rateType]} source={fx.source} />
      </FxInset>
    </>
  );
}

/**
 * An amount kept in `currency`, shown in the base currency. A foreign one
 * gets the exchange icon and the converter card: the customer's amount and the
 * rate; a base one is plain text. `children` replaces the rendered text.
 */
export function BaseMoney({
  value,
  currency,
  fx,
  className = '',
  style,
  dateLabel,
  role,
  children,
}: {
  /** The amount in `currency`. */
  value: number;
  currency: string | null | undefined;
  fx?: MoneyFx | null;
  className?: string;
  style?: React.CSSProperties;
  dateLabel?: string;
  role?: string;
  children?: React.ReactNode;
}) {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  if (!fx || isBaseCurrency(code)) {
    return <span className={`tabular-nums ${className}`} style={style}>{children ?? formatMoney(value, code)}</span>;
  }
  const text = children ?? formatMoney(toBase(value, fx.rate), BASE_CURRENCY);
  if (!value) return <span className={`tabular-nums ${className}`} style={style}>{text}</span>;
  return (
    <HoverCard openDelay={200} closeDelay={80}>
      <HoverCardTrigger asChild>
        <MoneyTrigger style={style} className={className}>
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
        <BaseMoneyCard value={value} currency={code} fx={fx} dateLabel={dateLabel} role={role} />
        <FxArrow />
      </HoverCardContent>
    </HoverCard>
  );
}

/**
 * An amount in its currency. With `fx` and a foreign currency, it gets the
 * exchange icon and the rate hover. `children` replaces the rendered text
 * (e.g. a search-highlighted copy of it); the hover stays the same.
 */
export function Money({
  value,
  currency,
  fx,
  className = '',
  style,
  dateLabel,
  role = 'Customer currency',
  children,
}: {
  value: number;
  currency: string | null | undefined;
  fx?: MoneyFx | null;
  className?: string;
  style?: React.CSSProperties;
  dateLabel?: string;
  role?: string;
  children?: React.ReactNode;
}) {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  const text = children ?? formatMoney(value, code);
  if (!fx || isBaseCurrency(code) || !value) {
    return <span className={`tabular-nums ${className}`} style={style}>{text}</span>;
  }
  return (
    <HoverCard openDelay={200} closeDelay={80}>
      <HoverCardTrigger asChild>
        <MoneyTrigger style={style} className={className}>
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
        <BaseMoneyCard value={value} currency={code} fx={fx} dateLabel={dateLabel} role={role} />
        <FxArrow />
      </HoverCardContent>
    </HoverCard>
  );
}
