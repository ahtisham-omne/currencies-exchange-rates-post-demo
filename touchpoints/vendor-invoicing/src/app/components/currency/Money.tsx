import * as React from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/app/components/ui/hover-card';
import { BASE_CURRENCY, getCurrency, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney, formatRateDate, rateSentence } from '@/app/currency/money';
import { RATE_TYPE_LABEL, toBase } from '@/app/currency/rates';
import type { InvoiceFx } from '@/app/currency/invoiceFx';
import { CurrencyFlag } from './CurrencyChip';
import { FX_ARROW_PADDING, FX_CARD_CLASS, FX_FLAG_PX, FxAlert, FxArrow, FxHead, FxInset, FxLine, FxLines, FxNote, FxRateType, withCode } from './FxCard';

/* ── Money with its rate ──────────────────────────────────────────────
 * An amount in a foreign currency has the currency exchange icon after it, and hovering it
 * shows what it is in the base currency, at which rate, of which type, and for
 * which day. Base-currency amounts are plain text. The card is the shared
 * currency card (FxCard), so it reads the same as the Partners and Chart of
 * Accounts cards.
 *
 * Two faces of the same amount, as Purchase Orders has them:
 *  - Money: the amount in its own (the vendor's) currency, base on hover.
 *  - BaseMoney: the amount in the base currency, the vendor's on hover. This
 *    is the default face on lists and documents; the header's Base Currency |
 *    Vendor Currency toggle (CurrencyHeaderControls) switches a document to
 *    Money. DocMoney (DocCurrency.tsx) picks the face from the page's view.
 *
 * Every hover that converts is the converter card (BaseMoneyCard, 1 Dec
 * 2026), whichever face the amount shows: the base currency on top, the
 * amount in it, the party's amount, then the rate. One card in every module. */

/** "vendor currency" → "Vendor currency", for the card's line label. */
const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type MoneyFx = Pick<InvoiceFx, 'rate' | 'rateType' | 'rateDate' | 'source' | 'provisional'> &
  Partial<Pick<InvoiceFx, 'dateLabel'>>;

/** "Nov 04, 2026 (vendor invoice date)", or "Today, Nov 18, 2026" for a rate not fixed yet. */
function rateDayText(fx: MoneyFx, dateLabel?: string): string {
  return fx.provisional
    ? `Today, ${formatRateDate(fx.rateDate)}`
    : `${formatRateDate(fx.rateDate)} (${dateLabel ?? fx.dateLabel ?? 'posting date'})`;
}

/** The hover body: the currency, the amount in it, then a grey block with the
 *  base-currency figure and the rate it was converted at. */
export function MoneyCard({
  value,
  currency,
  fx,
  dateLabel,
  role,
}: {
  value: number;
  currency: string;
  fx: MoneyFx;
  /** What the rate date is, e.g. "posting date". Defaults to the fx's own
   *  label (the invoice's rate basis), else the posting date. */
  dateLabel?: string;
  /** "invoice currency", "PO currency", … */
  role?: string;
}) {
  const cur = getCurrency(currency);
  return (
    <>
      <FxHead flag={<CurrencyFlag code={currency} size={FX_FLAG_PX} />} name={cur?.name ?? currency} code={currency} role={role} />
      <FxLines>
        <FxLine label={`In ${currency}`} value={withCode(formatMoney(value, currency), currency)} />
      </FxLines>
      <FxInset>
        <FxLine strong label={`In ${BASE_CURRENCY} (base)`} value={withCode(formatMoney(toBase(value, fx.rate), BASE_CURRENCY), BASE_CURRENCY)} />
        <FxNote>At {rateSentence(currency, fx.rate)} · {rateDayText(fx, dateLabel)}</FxNote>
        <FxRateType type={fx.rateType} label={RATE_TYPE_LABEL[fx.rateType]} source={fx.source} />
        {fx.provisional && <FxAlert>Not posted yet; the rate is set when it posts.</FxAlert>}
      </FxInset>
    </>
  );
}

/** The hover for an amount shown in base: the base currency on top, the
 *  amount in the vendor's (the document's) currency, then the rate. */
export function BaseMoneyCard({
  value,
  currency,
  fx,
  dateLabel,
  role = 'Vendor currency',
  rateLine,
  baseValue,
  note,
}: {
  /** The amount in `currency`. */
  value: number;
  currency: string;
  fx: MoneyFx;
  /** The base figure when it isn't value × rate: a bill whose prepaid part
   *  keeps the prepayment's rate (IFRIC 22, 3 Dec 2026). */
  baseValue?: number;
  /** A line under the rate, saying how baseValue was worked out. */
  note?: React.ReactNode;
  dateLabel?: string;
  /** What `currency` is to the record: "Vendor currency", "Invoice currency". */
  role?: string;
  /** Replaces the rate type line (a payment's "Bank's rate", or "Daily
   *  market rate · Estimate until paid"; 2 Dec 2026). */
  rateLine?: React.ReactNode;
}) {
  const base = getCurrency(BASE_CURRENCY);
  return (
    <>
      <FxHead flag={<CurrencyFlag code={BASE_CURRENCY} size={FX_FLAG_PX} />} name={base?.name ?? BASE_CURRENCY} code={BASE_CURRENCY} role="base currency" />
      <FxLines>
        <FxLine strong label={`In ${BASE_CURRENCY}`} value={withCode(formatMoney(baseValue ?? toBase(value, fx.rate), BASE_CURRENCY), BASE_CURRENCY)} />
        <FxLine label={sentenceCase(role)} value={withCode(formatMoney(value, currency), currency)} />
      </FxLines>
      <FxInset>
        <FxNote>At {rateSentence(currency, fx.rate)} · {rateDayText(fx, dateLabel)}</FxNote>
        {note && <p className="text-[10px] leading-[14px] text-slate-500 max-w-[240px] whitespace-normal">{note}</p>}
        {rateLine ?? (
          <>
            <FxRateType type={fx.rateType} label={RATE_TYPE_LABEL[fx.rateType]} source={fx.source} />
            {fx.provisional && <FxAlert>Not posted yet; the rate is set when it posts.</FxAlert>}
          </>
        )}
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

/** The icon trigger and the shared card around a hover body. */
function FxHover({ text, className, children }: { text: React.ReactNode; className: string; children: React.ReactNode }) {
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
        {children}
        <FxArrow />
      </HoverCardContent>
    </HoverCard>
  );
}

/**
 * An amount kept in `currency`, shown in the base currency. A foreign one
 * gets the exchange icon and a hover with the vendor's amount and the
 * rate; a base one is plain text. `children` replaces the rendered text
 * (e.g. a search-highlighted or compact copy of it); the hover stays the same.
 */
export function BaseMoney({
  value,
  currency,
  fx,
  className = '',
  dateLabel,
  role,
  rateLine,
  baseValue,
  note,
  children,
}: {
  /** The amount in `currency`. */
  value: number;
  currency: string | null | undefined;
  fx?: MoneyFx | null;
  className?: string;
  dateLabel?: string;
  role?: string;
  /** Replaces the card's rate type line (BaseMoneyCard). */
  rateLine?: React.ReactNode;
  /** The base figure when it isn't value × rate (BaseMoneyCard). */
  baseValue?: number;
  note?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  if (!fx || isBaseCurrency(code)) {
    return <span className={`tabular-nums ${className}`}>{children ?? formatMoney(value, code)}</span>;
  }
  const text = children ?? formatMoney(baseValue ?? toBase(value, fx.rate), BASE_CURRENCY);
  if (!value) return <span className={`tabular-nums ${className}`}>{text}</span>;
  return (
    <FxHover text={text} className={className}>
      <BaseMoneyCard value={value} currency={code} fx={fx} dateLabel={dateLabel} role={role} rateLine={rateLine} baseValue={baseValue} note={note} />
    </FxHover>
  );
}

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
  role = 'Vendor currency',
  children,
}: {
  value: number;
  currency: string | null | undefined;
  fx?: MoneyFx | null;
  className?: string;
  dateLabel?: string;
  role?: string;
  children?: React.ReactNode;
}) {
  const code = (currency || BASE_CURRENCY).toUpperCase();
  const text = children ?? formatMoney(value, code);
  if (!fx || isBaseCurrency(code) || !value) {
    return <span className={`tabular-nums ${className}`}>{text}</span>;
  }
  return (
    <FxHover text={text} className={className}>
      <BaseMoneyCard value={value} currency={code} fx={fx} dateLabel={dateLabel} role={role} />
    </FxHover>
  );
}
