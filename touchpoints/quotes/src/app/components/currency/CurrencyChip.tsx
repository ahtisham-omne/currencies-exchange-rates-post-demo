import * as React from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import { BASE_CURRENCY, getCurrency } from '@/app/currency/currencies';
import { FlagImage } from './FlagImage';

/** A currency's flag from the Currency & Exchange Rates module's 4:3 set, `size` px tall:
 *  17×13 px by default, as that module's tables and lists draw it. */
export function CurrencyFlag({ code, size = 13, className }: { code: string | null | undefined; size?: number; className?: string }) {
  const flag = getCurrency(code)?.flag ?? null;
  // FlagImage is 1em tall and 1.33em wide.
  return <FlagImage code={flag ?? (code ? code.slice(0, 2) : null)} className={className} style={{ fontSize: size }} />;
}

/** The chip's hover, one line (25 Nov 2026): "Vendor's currency: US Dollar (USD)". */
export function currencyChipLabel(code: string, party: string = 'Customer'): string {
  const upper = code.toUpperCase();
  const name = upper === 'USD' ? 'US Dollar' : getCurrency(upper)?.name ?? upper;
  return `${party}'s currency: ${name} (${upper})`;
}

/** A small rounded pill (flag + code) for a record's currency, e.g. a customer's
 *  default currency in a picker row. `note` explains where it comes from. */
export function CurrencyPill({ code, note: _note, party }: { code: string; note?: string; party?: string }) {
  return (
    <Tooltip delayDuration={250}>
      <TooltipTrigger asChild>
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0 rounded-full text-[10px] bg-white text-slate-600 border border-slate-200 cursor-default"
          style={{ fontWeight: 500 }}
        >
          <CurrencyFlag code={code} size={10} />
          {code.toUpperCase()}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="z-[12500]">
        {currencyChipLabel(code, party)}
      </TooltipContent>
    </Tooltip>
  );
}

/** The currency tag after a customer's name or a quote's number (Currency
 *  Touchpoints Map): the pill on every customer, a base-currency one too
 *  (review of 1 Dec 2026, point 8: as vendors have it on POs). */
export function CurrencyTag({ code, note }: { code: string | null | undefined; note?: string }) {
  if (!code) return null;
  return <CurrencyPill code={code.toUpperCase()} note={note} />;
}

/**
 * Flag + ISO code, the way the module shows a currency in a cell or field;
 * the name rides a tooltip. The base currency is marked as such.
 */
export function CurrencyChip({
  code,
  size = 13,
  showName = false,
  className = '',
}: {
  code: string | null | undefined;
  size?: number;
  /** Write the name beside the code instead of only on hover. */
  showName?: boolean;
  className?: string;
}) {
  const cur = getCurrency(code);
  const label = (code || '').toUpperCase();
  if (!label) return null;
  const isBase = label === BASE_CURRENCY;
  const chip = (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      <CurrencyFlag code={label} size={size} />
      <span className="tabular-nums" style={{ fontWeight: 500 }}>{label}</span>
      {showName && cur && <span className="text-slate-500 truncate">{cur.name}</span>}
    </span>
  );
  if (showName && !isBase) return chip;
  return (
    <Tooltip delayDuration={250}>
      <TooltipTrigger asChild>{chip}</TooltipTrigger>
      <TooltipContent side="top" className="z-[12500]">
        <span style={{ fontWeight: 600 }}>{cur?.name ?? label}</span>
        {isBase && <span className="text-slate-500"> · base currency</span>}
      </TooltipContent>
    </Tooltip>
  );
}
