import * as React from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/app/components/ui/hover-card';
import { BASE_CURRENCY, getCurrency, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney, formatRateDate, rateSentence } from '@/app/currency/money';
import { RATE_TYPE_LABEL, toBase, type MoneyFx } from '@/app/currency/rates';
import { CurrencyFlag } from './CurrencyChip';
import { useReturnView } from './returnView';
import { FX_ARROW_PADDING, FX_CARD_CLASS, FX_FLAG_PX, FxAlert, FxArrow, FxHead, FxInset, FxLine, FxLines, FxNote, FxRateType, withCode } from './FxCard';

/* ── Money with its rate (as in the Vendor Invoicing touchpoint) ──────
 * In RMA a return keeps the currency of its PO, and PKR is the base. The
 * return's page shows amounts in PKR on Base Currency (the PO's amount and
 * the rate on hover) and in the PO's currency on Vendor Currency (PKR on
 * hover): `Money` follows the page's view, `BaseMoney` is always PKR.
 *
 * An amount in a foreign currency has the currency exchange icon after it, and hovering it
 * shows what it is in the base currency, at which rate, of which type, and for
 * which day. Base-currency amounts are plain text. The card is the shared
 * currency card (FxCard), so it reads the same as the Partners and Chart of
 * Accounts cards.
 *
 * Two faces of the same amount:
 *  - Money: the amount in the PO's currency, dollars on hover. Returns show
 *    their amounts this way, as the vendor sees them.
 *  - BaseMoney: the amount in dollars, the PO's currency on hover.
 *
 * Every hover that converts is the converter card (BaseMoneyCard, 1 Dec
 * 2026), whichever face the amount shows: the base currency on top, the
 * amount in it, the party's amount, then the rate. One card in every module. */

/** A page with a currency switch (1 Dec 2026, every module): its amounts are
 *  plain, no exchange icon or converter card, since the switch already
 *  converts them. Only the summary's total keeps the card (`card`). The
 *  return's page turns it on; outside it (lists, creating a return) the
 *  cards stay. */
const FxCardsOffContext = React.createContext(false);

export function FxCardsOff({ value = true, children }: { value?: boolean; children: React.ReactNode }) {
  return <FxCardsOffContext.Provider value={value}>{children}</FxCardsOffContext.Provider>;
}

/** "vendor currency" → "Vendor currency", for the card's line label. */
const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type { MoneyFx };

/** "Nov 04, 2026 (vendor invoice date)", or "Today, Nov 18, 2026" for a rate not fixed yet. */
function rateDayText(fx: MoneyFx, dateLabel?: string): string {
  return fx.provisional
    ? `Today, ${formatRateDate(fx.rateDate)}`
    : `${formatRateDate(fx.rateDate)} (${dateLabel ?? fx.dateLabel ?? 'posting date'})`;
}

/** The rate an amount converted at, and its day. For receipts from different
 *  days, each receipt's rate: each one's share converted at its own. */
function RateNote({ currency, fx, dateLabel }: { currency: string; fx: MoneyFx; dateLabel?: string | undefined }) {
  if (fx.breakdown && fx.breakdown.length > 1) {
    return (
      <FxNote>
        At each receipt's rate:
        {fx.breakdown.map((b) => (
          <span key={b.label} className="block tabular-nums">
            {b.label} · {formatRateDate(b.date)} · {rateSentence(currency, b.rate)}
          </span>
        ))}
      </FxNote>
    );
  }
  return (
    <FxNote>
      At {rateSentence(currency, fx.rate)} · {rateDayText(fx, dateLabel)}
    </FxNote>
  );
}

/** The hover body: the currency, the amount in it, then a grey block with the
 *  base-currency figure and the rate it was converted at. */
export function MoneyCard({
  value,
  currency,
  fx,
  dateLabel,
  role,
  baseValue,
}: {
  value: number;
  currency: string;
  fx: MoneyFx;
  /** The PKR figure where it is a share of a larger conversion. */
  baseValue?: number | undefined;
  /** What the rate date is, e.g. "posting date". Defaults to the fx's own
   *  label (the invoice's rate basis), else the posting date. */
  dateLabel?: string | undefined;
  /** "invoice currency", "PO currency", … */
  role?: string | undefined;
}) {
  const cur = getCurrency(currency);
  return (
    <>
      <FxHead flag={<CurrencyFlag code={currency} size={FX_FLAG_PX} />} name={cur?.name ?? currency} code={currency} role={role} />
      <FxLines>
        <FxLine label={`In ${currency}`} value={withCode(formatMoney(value, currency), currency)} />
      </FxLines>
      <FxInset>
        <FxLine strong label={`In ${BASE_CURRENCY} (base)`} value={withCode(formatMoney(baseValue ?? toBase(value, fx.rate), BASE_CURRENCY), BASE_CURRENCY)} />
        <RateNote currency={currency} fx={fx} dateLabel={dateLabel} />
        <FxRateType type={fx.rateType} label={RATE_TYPE_LABEL[fx.rateType]} source={fx.source} />
        {fx.provisional && <FxAlert>{fx.note ?? "Not settled yet: at today's rate until it is."}</FxAlert>}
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
  role = 'PO currency',
  baseValue,
}: {
  /** The amount in `currency`. */
  value: number;
  currency: string;
  fx: MoneyFx;
  dateLabel?: string | undefined;
  /** What `currency` is to the record: "Vendor currency", "Invoice currency". */
  role?: string | undefined;
  /** The PKR figure where it is a share of a larger conversion (a ledger
   *  line), so the card shows the paisa the page shows. */
  baseValue?: number | undefined;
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
        <RateNote currency={currency} fx={fx} dateLabel={dateLabel} />
        <FxRateType type={fx.rateType} label={RATE_TYPE_LABEL[fx.rateType]} source={fx.source} />
        {fx.provisional && <FxAlert>{fx.note ?? "Not settled yet: at today's rate until it is."}</FxAlert>}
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
  baseValue,
  children,
  card,
}: {
  /** The amount in `currency`. */
  value: number;
  currency: string | null | undefined;
  fx?: MoneyFx | null;
  className?: string | undefined;
  dateLabel?: string | undefined;
  role?: string | undefined;
  /** The PKR figure, where it is a share of a larger conversion (a journal
   *  line, a Return Summary row) rather than `value` × the rate on its own. */
  baseValue?: number | undefined;
  children?: React.ReactNode | undefined;
  /** Keep the converter card under FxCardsOff: the summary's total. */
  card?: boolean | undefined;
}) {
  const cardsOff = React.useContext(FxCardsOffContext) && !card;
  const code = (currency || BASE_CURRENCY).toUpperCase();
  if (!fx || isBaseCurrency(code)) {
    return (
      <span className={`tabular-nums ${className}`}>
        {children ?? (baseValue !== undefined ? formatMoney(baseValue, BASE_CURRENCY) : formatMoney(value, code))}
      </span>
    );
  }
  const text = children ?? formatMoney(baseValue ?? toBase(value, fx.rate), BASE_CURRENCY);
  if (!value || cardsOff) return <span className={`tabular-nums ${className}`}>{text}</span>;
  return (
    <FxHover text={text} className={className}>
      <BaseMoneyCard value={value} currency={code} fx={fx} dateLabel={dateLabel} role={role} baseValue={baseValue} />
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
  role = 'PO currency',
  baseValue,
  children,
  card,
}: {
  value: number;
  currency: string | null | undefined;
  fx?: MoneyFx | null;
  className?: string | undefined;
  dateLabel?: string | undefined;
  role?: string | undefined;
  /** The PKR figure where it is a share of a larger conversion (a Return
   *  Summary row), shown on Base Currency and in the hover. */
  baseValue?: number | undefined;
  children?: React.ReactNode | undefined;
  /** Keep the converter card under FxCardsOff: the summary's total. */
  card?: boolean | undefined;
}) {
  const cardsOff = React.useContext(FxCardsOffContext) && !card;
  const code = (currency || BASE_CURRENCY).toUpperCase();
  // A return's page on Base Currency (returnView.tsx): PKR, the PO's amount on hover.
  const view = useReturnView();
  if (view === 'base' && fx && !isBaseCurrency(code)) {
    return <BaseMoney value={value} currency={code} fx={fx} className={className} dateLabel={dateLabel} role={role} baseValue={baseValue} card={card} />;
  }
  const text = children ?? formatMoney(value, code);
  if (!fx || isBaseCurrency(code) || !value || cardsOff) {
    return <span className={`tabular-nums ${className}`}>{text}</span>;
  }
  return (
    <FxHover text={text} className={className}>
      <BaseMoneyCard value={value} currency={code} fx={fx} dateLabel={dateLabel} role={role} baseValue={baseValue} />
    </FxHover>
  );
}
