import * as React from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { BASE_CURRENCY, getCurrency, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney, formatRateDate, rateSentence } from '@/app/currency/money';
import { RATE_TYPE_LABEL, toBase, type RateType } from '@/app/currency/rates';
import { CurrencyFlag } from './CurrencyChip';
import { FX_ARROW_PADDING, FX_CARD_CLASS, FX_FLAG_PX, FxArrow, FxHead, FxInset, FxLine, FxLines, FxNote, FxRateType, withCode } from './FxCard';

/* ── Money with its rate ──────────────────────────────────────────────
 * An amount in a foreign currency has the currency exchange icon after it, and hovering it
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

export interface MoneyFx {
  /** Base currency per one unit of the amount's currency. */
  rate: number;
  rateType: RateType;
  /** The day the rate is for. */
  rateDate: string;
  /** After the rate type: "Open Exchange Rates", "Set by …", "Entered for this vendor". */
  source: string;
}

/** The hover body: the currency, the amount in it, then a grey block with the
 *  base-currency figure and the rate it was converted at. `note` adds a last
 *  line for one hover only (the qualified vendor price, 27 Nov 2026). */
export function MoneyCard({
  value,
  currency,
  fx,
  dateLabel = 'today',
  role,
  note,
}: {
  value: number;
  currency: string;
  fx: MoneyFx;
  /** What the rate date is, e.g. "today". */
  dateLabel?: string;
  /** "vendor currency", … */
  role?: string;
  /** A line under the rate, e.g. "For reference only: the PO sets the rate it uses." */
  note?: React.ReactNode;
}) {
  const cur = getCurrency(currency);
  const day = `${formatRateDate(fx.rateDate)} (${dateLabel})`;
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
        {note && <FxNote>{note}</FxNote>}
      </FxInset>
    </>
  );
}

/** The converter card (1 Dec 2026), as Purchase Orders has it: the base
 *  currency on top, the amount in it, the vendor's amount, then the rate. */
export function BaseMoneyCard({
  value,
  currency,
  fx,
  dateLabel = 'today',
  role = 'Vendor currency',
  note,
}: {
  /** The amount in `currency`. */
  value: number;
  currency: string;
  fx: MoneyFx;
  dateLabel?: string;
  /** What `currency` is to the record: "Vendor currency". */
  role?: string;
  /** A line under the rate, e.g. "For reference only: the PO sets the rate it uses." */
  note?: React.ReactNode;
}) {
  const base = getCurrency(BASE_CURRENCY);
  const day = `${formatRateDate(fx.rateDate)} (${dateLabel})`;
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
        {note && <FxNote>{note}</FxNote>}
      </FxInset>
    </>
  );
}

/** The hover's trigger: the currency exchange icon, then the amount (1 Dec
 *  2026: the icon on every converted amount, in every module, before it,
 *  "⇆ $310,546.00"; it replaced a dotted underline). */
export const MoneyTrigger = React.forwardRef<HTMLSpanElement, { className?: string; style?: React.CSSProperties; children: React.ReactNode } & React.HTMLAttributes<HTMLSpanElement>>(
  function MoneyTrigger({ className = '', style, children, ...rest }, ref) {
    return (
      <span
        ref={ref}
        tabIndex={0}
        style={style}
        {...rest}
        onClick={(e) => e.stopPropagation()}
        className={`group/fx inline-flex items-center gap-1.5 tabular-nums cursor-help rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/30 ${className}`}
      >
        <ArrowLeftRight className="w-3 h-3 shrink-0 text-slate-400 transition-colors group-hover/fx:text-primary group-focus-visible/fx:text-primary" aria-label="Converted amount on hover" />
        <span>{children}</span>
      </span>
    );
  },
);

/**
 * An amount in its currency. With `fx` and a foreign currency, it gets the
 * exchange icon and the converter card. `children` replaces the rendered text
 * (e.g. a search-highlighted copy of it); the hover stays the same.
 */
export function Money({
  value,
  currency,
  fx,
  className = '',
  dateLabel,
  role = 'vendor currency',
  note,
  children,
}: {
  value: number;
  currency: string | null | undefined;
  fx?: MoneyFx | null;
  className?: string;
  dateLabel?: string;
  role?: string;
  /** A last line on the hover (MoneyCard). */
  note?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  const text = children ?? formatMoney(value, code);
  if (!fx || isBaseCurrency(code) || !value) {
    return <span className={`tabular-nums ${className}`}>{text}</span>;
  }
  return <FxHover text={text} value={value} code={code} fx={fx} className={className} dateLabel={dateLabel} role={role} note={note} />;
}

/**
 * An amount kept in `currency`, shown in the base currency: the vendor list,
 * the Sales tab (Currency Touchpoints Map, 24 Nov 2026). A foreign amount
 * gets the exchange icon and the same converter card as Money. A base
 * amount is plain.
 */
export function BaseMoney({
  value,
  currency,
  fx,
  className = '',
  dateLabel,
  role = 'vendor currency',
  note,
}: {
  /** The amount in `currency`. */
  value: number;
  currency: string | null | undefined;
  fx?: MoneyFx | null;
  className?: string;
  dateLabel?: string;
  role?: string;
  /** A last line on the hover (MoneyCard). */
  note?: React.ReactNode;
}) {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  // No rate to convert at: the amount stays in its own currency, never relabelled as base.
  if (!fx || isBaseCurrency(code)) {
    return <span className={`tabular-nums ${className}`}>{formatMoney(value, code)}</span>;
  }
  const text = formatMoney(toBase(value, fx.rate), BASE_CURRENCY);
  if (!value) return <span className={`tabular-nums ${className}`}>{text}</span>;
  return <FxHover text={text} value={value} code={code} fx={fx} className={className} dateLabel={dateLabel} role={role} note={note} />;
}

/** The icon trigger and the converter card, for Money and BaseMoney. */
function FxHover({
  text,
  value,
  code,
  fx,
  className,
  dateLabel,
  role,
  note,
}: {
  text: React.ReactNode;
  value: number;
  code: string;
  fx: MoneyFx;
  className: string;
  dateLabel?: string;
  role?: string;
  note?: React.ReactNode;
}) {
  return (
    <HoverCard openDelay={200} closeDelay={80}>
      <HoverCardTrigger asChild>
        <MoneyTrigger className={className}>{text}</MoneyTrigger>
      </HoverCardTrigger>
      <HoverCardContent
        side="top"
        align="start"
        className={FX_CARD_CLASS}
        arrowPadding={FX_ARROW_PADDING}
        onClick={(e) => e.stopPropagation()}
      >
        <BaseMoneyCard value={value} currency={code} fx={fx} dateLabel={dateLabel} role={role} note={note} />
        <FxArrow />
      </HoverCardContent>
    </HoverCard>
  );
}
