import * as React from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { CurrencyFlag } from './CurrencyChip';
import { linkProvider } from './ProviderLink';
import { InfoTooltip } from '../ui/info-tooltip';
import { BASE_CURRENCY, getCurrency, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney, formatRate, formatRateDate, moneyPrefix } from '@/app/currency/money';
import { RATES_READ_ON, RATE_PROVIDER, RATE_TYPE_LABEL, corporateRateOn, midRateOn, type RateType } from '@/app/currency/rates';

/* ── Compare rates (30 Nov 2026) ───────────────────────────────────────
 * Sales Orders copy (review of 1 Dec 2026, point 7: the Daily market rate |
 * Corporate rate choice and "Compare rates" in the currency settings, the
 * same as on POs). Same as Partners' CompareRates.tsx, but the card of the
 * rate type the order uses is tagged "In use", and the modal stacks over the
 * currency configuration (both portal to the body; this one opens later).
 * Partners' notes follow. Keep the copies in step.
 *
 * Partner › Currency and Partner group › Currency: "Default exchange rate"
 * is the Daily market rate | Corporate rate switch, with a "Compare rates"
 * link next to it. The link opens a modal with both of today's rates side by
 * side for the partner's currency against the base currency (USD to PKR),
 * each with the rate, when it was last updated, and who set it (the
 * corporate rate: "Set by Ahtisham Ahmad · May 01, 2026") or where it came
 * from (the daily market rate: "Open Exchange Rates · read on Nov 30, 2026"),
 * then the Difference between them ("₨2.98 per USD (1.07%)"), with a tooltip.
 * Each card says what its rate is, in the copy of 30 Nov 2026: "Read once a
 * day from Open Exchange Rates and fixed for that day." and "A rate set by
 * your company." The card of the rate type
 * the switch has chosen is marked Default. Read-only; nothing for a partner
 * in the base currency. The rate info hover (RateTypeInfo) stays beside the
 * label for a quick look. Numbers and dates as the module writes them (R27). */

const RATE_DOT: Record<RateType, string> = { mid: '#7C3AED', corporate: '#B45309' };

/** "1 USD = ₨278.5200 PKR" */
/** "1 USD = ₨278.5200 PKR", or "1 USD = C$1.3935 CAD" for a pair. */
const rateText = (code: string, rate: number, to: string = BASE_CURRENCY) => `1 ${code} = ${moneyPrefix(to)}${formatRate(rate)} ${to}`;

/** The "Compare rates" link beside a Default exchange rate switch, and its modal. */
/** `to` compares a pair other than against the base currency: a document
 *  received into a third currency's account compares USD to CAD (1 Dec 2026,
 *  as Purchase Orders has it). */
export function CompareRatesLink({ currency, selected, to }: { currency: string | null | undefined; selected?: RateType; to?: string | null }) {
  const [open, setOpen] = React.useState(false);
  const code = (currency ?? '').toUpperCase();
  const target = (to ?? BASE_CURRENCY).toUpperCase();
  if (!code || code === target || (isBaseCurrency(code) && isBaseCurrency(target))) return null;
  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline underline-offset-2 cursor-pointer shrink-0"
        style={{ fontWeight: 500 }}
      >
        <ArrowLeftRight className="w-3 h-3" />
        Compare rates
      </button>
      <CompareRatesModal open={open} onOpenChange={setOpen} currency={code} selected={selected} to={target} />
    </>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <dt className="text-[10.5px] text-slate-500" style={{ fontWeight: 500 }}>{label}</dt>
      <dd className="text-[12px] text-slate-700 leading-snug">{children}</dd>
    </div>
  );
}

function RateCard({ type, isDefault, description, children, rate }: { type: RateType; isDefault: boolean; description: React.ReactNode; rate: React.ReactNode; children: React.ReactNode }) {
  return (
    <div
      className="rounded-xl border bg-white p-4 flex flex-col gap-3 min-w-0"
      style={{
        borderColor: isDefault ? '#BFDBFE' : '#E2E8F0',
        boxShadow: isDefault ? '0 0 0 1px rgba(10,119,255,0.10)' : '0 1px 2px rgba(15,23,42,0.04)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[12px] text-slate-800" style={{ fontWeight: 600 }}>
          <span className="w-[7px] h-[7px] rounded-full shrink-0" style={{ background: RATE_DOT[type] }} />
          {RATE_TYPE_LABEL[type]}
        </span>
        {isDefault && (
          <span
            className="px-1.5 py-px rounded-full text-[10px] border bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
            style={{ fontWeight: 600 }}
            title="The rate type this order uses"
          >
            In use
          </span>
        )}
      </div>
      <p className="-mt-1.5 text-[11.5px] text-slate-500 leading-snug">{description}</p>
      {rate}
      <dl className="flex flex-col gap-2.5">{children}</dl>
    </div>
  );
}

export function CompareRatesModal({
  open,
  onOpenChange,
  currency,
  selected,
  to,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currency: string;
  selected?: RateType;
  /** The other currency; the base currency unless given. */
  to?: string;
}) {
  const code = currency.toUpperCase();
  const target = (to ?? BASE_CURRENCY).toUpperCase();
  // A pair of two foreign currencies (USD to CAD): each rate is the two
  // currencies' rates to the base, divided, as the receive-in estimate works
  // it out (receiveCross). A corporate pair uses each side's corporate rate
  // where one is set, else its daily market rate.
  const pair = !isBaseCurrency(target);
  const day = RATES_READ_ON;
  const midOf = (c: string) => (isBaseCurrency(c) ? 1 : midRateOn(c, day));
  const midFrom = midOf(code);
  const midTo = midOf(target);
  const mid = midFrom != null && midTo ? midFrom / midTo : null;
  const corpFrom = isBaseCurrency(code) ? undefined : corporateRateOn(code, day);
  const corpTo = pair ? corporateRateOn(target, day) : undefined;
  const corpRate = corpFrom || corpTo ? (corpFrom?.rate ?? midFrom ?? 0) / (corpTo?.rate ?? midTo ?? 1) : null;
  // What the corporate card says it is made of, newest first.
  const corpParts = [corpFrom, corpTo].filter((r): r is NonNullable<typeof r> => !!r).sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
  const corpMissing = pair ? [code, target].filter((_c, i) => !(i === 0 ? corpFrom : corpTo)) : [];
  const gap = mid != null && corpRate != null ? corpRate - mid : null;
  const gapPct = gap != null && mid ? (Math.abs(gap) / mid) * 100 : 0;
  const name = getCurrency(code)?.name ?? code;
  const targetName = pair ? getCurrency(target)?.name ?? target : 'your base currency';
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        className="p-0 gap-0 border-0 sm:border !max-w-[580px] !w-[580px] !rounded-2xl overflow-hidden"
        onClick={stop}
        onPointerDown={stop}
      >
        <DialogTitle className="sr-only">Compare rates, {code} to {target}</DialogTitle>
        <DialogDescription className="sr-only">
          Today's daily market rate and corporate rate for {name} against {targetName}, and the difference between them.
        </DialogDescription>

        <div className="px-5 pt-4 pb-3.5 flex items-start gap-3 border-b border-[#EEF2F6] bg-white">
          <span className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 bg-[#EFF6FF] border border-[#BFDBFE]">
            <ArrowLeftRight className="w-[17px] h-[17px] text-primary" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] text-foreground" style={{ fontWeight: 700 }}>Compare rates</p>
            <p className="text-[12px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
              <CurrencyFlag code={code} />
              <span>{code} to {target} today · {name} against {targetName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-muted transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 bg-[#FAFBFC] flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <RateCard
              type="mid"
              isDefault={selected === 'mid'}
              description={linkProvider(`Read once a day from ${RATE_PROVIDER} and fixed for that day.`)}
              rate={<p className="text-[16px] text-foreground tabular-nums" style={{ fontWeight: 600 }}>{mid != null ? rateText(code, mid, target) : 'No rate'}</p>}
            >
              <Fact label="Last updated">{formatRateDate(day)}</Fact>
              <Fact label="Source">{linkProvider(`${RATE_PROVIDER} · read on ${formatRateDate(day)}`)}</Fact>
            </RateCard>
            <RateCard
              type="corporate"
              isDefault={selected === 'corporate'}
              description={pair ? `From your company's rates for ${code} and ${target}.` : 'A rate set by your company.'}
              rate={<p className={`text-[16px] tabular-nums ${corpRate != null ? 'text-foreground' : 'text-slate-400'}`} style={{ fontWeight: 600 }}>{corpRate != null ? rateText(code, corpRate, target) : 'Not set'}</p>}
            >
              {corpParts.length > 0 ? (
                <>
                  <Fact label="Last updated">{formatRateDate(corpParts[0].effectiveDate)}</Fact>
                  <Fact label="Set by">
                    {corpParts.map((r) => (
                      <span key={r.code} className="block">
                        {pair ? `${r.code}: ` : ''}{r.setBy} · {formatRateDate(r.effectiveDate)}
                      </span>
                    ))}
                  </Fact>
                  {corpMissing.length > 0 && (
                    <p className="text-[11.5px] text-slate-500 leading-snug">
                      No corporate rate is set for {corpMissing.join(' or ')}, so {corpMissing.length === 1 ? 'its' : 'their'} daily market rate is used.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-[12px] text-slate-500 leading-snug">
                  No corporate rate is set for {pair ? `${code} or ${target}` : code}. Finance sets corporate rates in Currency &amp; Exchange Rates.
                </p>
              )}
            </RateCard>
          </div>

          {gap != null && (
            <div className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[12px] text-slate-800" style={{ fontWeight: 600 }}>
                  Difference
                  {/* Above the modal (z 320). */}
                  <InfoTooltip className="z-[330]">How far the corporate rate is from today's daily market rate, for 1 {code}.</InfoTooltip>
                </p>
                <p className="text-[11.5px] text-slate-500 mt-0.5">
                  {gap === 0
                    ? 'The two rates are the same today.'
                    : `The corporate rate is ${gap > 0 ? 'higher' : 'lower'} than the daily market rate.`}
                </p>
              </div>
              <p className="text-[15px] text-foreground tabular-nums shrink-0" style={{ fontWeight: 600 }}>
                {gap < 0 ? '−' : ''}{pair ? `${moneyPrefix(target)}${formatRate(Math.abs(gap))}` : formatMoney(Math.abs(gap), BASE_CURRENCY)} per {code} ({gap < 0 ? '−' : ''}{gapPct.toFixed(2)}%)
              </p>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#EEF2F6] bg-white flex justify-end">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="inline-flex items-center justify-center h-9 px-4 rounded-lg border border-border bg-white text-[13px] text-slate-600 hover:text-foreground hover:border-slate-300 transition-colors cursor-pointer"
            style={{ fontWeight: 500 }}
          >
            Close
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
