import * as React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { BASE_CURRENCY, getCurrency, isBaseCurrency } from '@/app/currency/currencies';
import { currencyDecimals } from '@/app/currency/money';
import { basePrefix } from '@/app/currency/itemMoney';
import { pricePrefix, type VendorRate } from '@/app/currency/vendorFx';
import {
  isDuplicateVendorPrice, newVendorPriceId, nextVendorPriceCurrency, takenVendorCurrencies, vendorPriceInvalid,
} from '@/app/currency/vendorPrices';
import type { VendorPriceRow, VendorUnitLimits } from '@/app/context/purchasing/types';
import { CurrencyFlag, currencyChipLabel } from './CurrencyChip';
import { CurrencyPicker } from './CurrencyPicker';

/* ── A qualified vendor's prices in the Edit Vendors drawer ───────────
 * The row and Base tag styles are exported: Selling's Custom price per unit
 * uses the same rows (Mahad, 2 Dec 2026).
 * Mahad, 30 Nov 2026: "Purchasing should work exactly like how we have
 * defined selling price." One Defined prices list per vendor, as Selling's
 * Custom price per unit (SellingSection DefinedPrices) has it, in the
 * drawer's sizes: the first row is the base price, in the base currency,
 * with the Base tag, and is always there; "Add price" adds a row with its own
 * currency (picked inside the price field) and unit, and a bin ("Remove
 * price"). No figure in base beside a price (Mahad, 30 Nov 2026: the
 * "≈ ₨… today" is gone, here and in Selling). One price per currency per unit. Under it, Order limits
 * holds Min Order, Max Order and Multiples for each unit the prices use.
 * There is no rate setting: a currency without its own price converts from
 * the base price at the PO's exchange rate. The model is vendorPrices.ts.
 *
 * This replaces, the same day, the list with the vendor's own currency
 * first, and before it the Currency Touchpoints Map's Items 1 design (24 Nov
 * 2026): a card per selling unit with a base-currency box linked to the
 * vendor-currency box, and a Daily market rate | Corporate rate switch. */

export const BOX = 'flex items-stretch rounded-lg border overflow-hidden h-9 bg-white border-border focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20';
export const BOX_BAD = BOX.replace('border-border', 'border-[#FCA5A5]');
export const ADDON = 'inline-flex items-center justify-center min-w-9 px-1.5 text-[12px] text-slate-400 bg-[#FAFBFC] border-r border-border shrink-0';
export const INPUT = 'flex-1 min-w-0 px-2 text-[13px] tabular-nums outline-none bg-transparent';
export const CODE = 'inline-flex items-center pr-2.5 text-[11px] text-slate-400 shrink-0 tabular-nums';
const CARD = 'rounded-lg border border-[#E8ECF1] bg-white overflow-hidden';
const CARD_HEAD = 'px-3 py-2 border-b border-[#F1F5F9] bg-[#FAFBFC] flex items-center justify-between gap-2';
export const UNIT_W = 140;
export const BIN_W = 32;

/** A row fits on one line where the column has room for the price, the unit
 *  and the bin; a narrower column puts the unit under the price. */
export const ONE_LINE_MIN = 440;

export function useIsWide(ref: React.RefObject<HTMLElement>, min: number) {
  const [wide, setWide] = React.useState(false);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setWide(el.getBoundingClientRect().width >= min);
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, min]);
  return wide;
}

export const cleanDecimal = (raw: string) => raw.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
const cleanWhole = (raw: string) => raw.replace(/[^\d]/g, '');

/** The Base tag, as the Currency Library and Selling's Defined prices mark the base currency. */
export function BaseTag() {
  return (
    <span className="shrink-0 self-center inline-flex items-center rounded-md border bg-amber-100 text-amber-800 border-amber-200 text-[10.5px] px-1.5 py-px mr-1.5" style={{ fontWeight: 600 }}>
      Base
    </span>
  );
}

/** One vendor's Defined prices. */
export function VendorDefinedPrices({
  rows,
  onChange,
  vendorCurrency,
  label,
  renderUom,
  unitLabel,
}: {
  rows: VendorPriceRow[];
  onChange: (next: VendorPriceRow[]) => void;
  /** The partner's currency: "Add price" offers it first. */
  vendorCurrency: string;
  /** "Defined prices", its info icon and the drawer's Modified tag. */
  label: React.ReactNode;
  /** The drawer's unit-of-measure picker; `disabled` are units this row's
   *  currency already has a price for. */
  renderUom: (value: string, onChange: (uom: string) => void, disabled: Set<string>) => React.ReactNode;
  unitLabel: (uom: string) => string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const wide = useIsWide(ref, ONE_LINE_MIN);
  // A blank price shows its error once the field has been left (as Selling's does).
  const [touched, setTouched] = React.useState<Set<string>>(() => new Set());
  const touch = (id: string) => setTouched((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));

  const first = rows[0];
  const next = first ? nextVendorPriceCurrency(rows, first.uom, vendorCurrency) : null;
  const patch = (id: string, p: Partial<VendorPriceRow>) => onChange(rows.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const remove = (id: string) => onChange(rows.filter((r) => r.id !== id));
  const add = () => {
    if (first && next) onChange([...rows, { id: newVendorPriceId(), currency: next, price: '', uom: first.uom }]);
  };

  return (
    <div ref={ref} className={CARD}>
      <div className={CARD_HEAD}>
        <p className="flex items-center gap-1 text-[11.5px] text-slate-500 min-w-0" style={{ fontWeight: 500 }}>{label}</p>
        {next && (
          <button
            type="button"
            onClick={add}
            className="inline-flex items-center gap-1 text-[11.5px] text-primary hover:underline underline-offset-2 cursor-pointer shrink-0"
            style={{ fontWeight: 600 }}
          >
            <Plus className="w-3 h-3" />
            Add price
          </button>
        )}
      </div>
      <div className="p-3 space-y-2">
        {rows.map((row, i) => {
          const isFirst = i === 0;
          const isBase = isBaseCurrency(row.currency);
          const invalid = !isFirst && vendorPriceInvalid(row);
          const duplicate = isDuplicateVendorPrice(rows, row.id);
          const showInvalid = invalid && (row.price !== '' || touched.has(row.id));
          const unitTaken = new Set(rows.filter((r) => r.id !== row.id && r.currency.toUpperCase() === row.currency.toUpperCase()).map((r) => r.uom));

          const box = (
            <div className={`${showInvalid || duplicate ? BOX_BAD : BOX} flex-1 min-w-0`}>
              <span className={ADDON} style={{ fontWeight: 500 }}>{isBase ? basePrefix() : pricePrefix(row.currency)}</span>
              <input
                inputMode="decimal"
                value={row.price}
                onChange={(e) => patch(row.id, { price: cleanDecimal(e.target.value) })}
                onBlur={() => touch(row.id)}
                placeholder={(0).toFixed(currencyDecimals(row.currency))}
                aria-label={isFirst ? `Base price in ${BASE_CURRENCY} per ${unitLabel(row.uom)}` : `Price in ${row.currency} per ${unitLabel(row.uom)}`}
                aria-invalid={showInvalid || duplicate || undefined}
                className={INPUT}
              />
              {isFirst ? (
                <>
                  <BaseTag />
                  <span className={CODE} style={{ fontWeight: 500 }}>{BASE_CURRENCY}</span>
                </>
              ) : (
                <span className="inline-flex items-center pr-2 shrink-0">
                  <CurrencyPicker
                    inline
                    value={row.currency}
                    onPick={(code) => patch(row.id, { currency: code })}
                    exclude={takenVendorCurrencies(rows, row.id)}
                    ariaLabel={`Currency of this price, ${row.currency}`}
                  />
                </span>
              )}
            </div>
          );
          const unit = (
            <div className="shrink-0" style={{ width: UNIT_W }}>
              {renderUom(row.uom, (uom) => patch(row.id, { uom }), unitTaken)}
            </div>
          );
          const bin = isFirst ? (
            // The base price can't be removed: keep the column.
            <span className="shrink-0" style={{ width: BIN_W }} aria-hidden />
          ) : (
            <Tooltip delayDuration={250}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => remove(row.id)}
                  className="h-9 shrink-0 rounded-md text-slate-400 hover:text-destructive hover:bg-red-50 transition-colors cursor-pointer flex items-center justify-center"
                  style={{ width: BIN_W }}
                  aria-label={`Remove the ${row.currency} price per ${unitLabel(row.uom)}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-[11px]">Remove price</TooltipContent>
            </Tooltip>
          );

          return (
            <div key={row.id}>
              {wide ? (
                <div className="flex items-center gap-1.5">{box}{unit}{bin}</div>
              ) : (
                <>
                  <div className="flex items-center gap-1.5">{box}{bin}</div>
                  <div className="mt-1.5">{unit}</div>
                </>
              )}
              {(showInvalid || duplicate) && (
                <p className="mt-0.5 pl-0.5 text-[10.5px] text-[#B91C1C]">
                  {duplicate ? `Another price is already set in ${row.currency} per ${unitLabel(row.uom)}.` : 'Enter a price above 0.'}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Min Order, Max Order and Multiples for each unit the prices use. */
export function VendorOrderLimits({
  units,
  limits,
  onChange,
  label,
  heads,
  unitLabel,
}: {
  units: string[];
  limits: Record<string, VendorUnitLimits>;
  onChange: (uom: string, patch: Partial<VendorUnitLimits>) => void;
  /** "Order limits" and the drawer's Modified tag. */
  label: React.ReactNode;
  /** The three column heads, with their info icons. */
  heads: [React.ReactNode, React.ReactNode, React.ReactNode];
  unitLabel: (uom: string) => string;
}) {
  const cols = { gridTemplateColumns: 'minmax(0,1.25fr) repeat(3, minmax(0,1fr))' };
  const field = (uom: string, key: keyof VendorUnitLimits, placeholder: string) => (
    <input
      inputMode="numeric"
      value={limits[uom]?.[key] ?? ''}
      onChange={(e) => onChange(uom, { [key]: cleanWhole(e.target.value) })}
      placeholder={placeholder}
      aria-label={`${key === 'minOrderQty' ? 'Min Order' : key === 'maxOrderQty' ? 'Max Order' : 'Multiples'} for ${unitLabel(uom)}`}
      className="w-full h-9 px-2.5 rounded-lg border border-border bg-white text-[13px] tabular-nums outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
    />
  );
  return (
    <div className={CARD}>
      <div className={CARD_HEAD}>
        <p className="flex items-center gap-1 text-[11.5px] text-slate-500 min-w-0" style={{ fontWeight: 500 }}>{label}</p>
      </div>
      <div className="p-3 space-y-1.5">
        <div className="grid gap-2 text-[10.5px] text-slate-500" style={{ ...cols, fontWeight: 500 }}>
          <span>Unit</span>
          {heads.map((h, i) => <span key={i} className="flex items-center gap-1 min-w-0">{h}</span>)}
        </div>
        {units.map((uom) => (
          <div key={uom} className="grid gap-2 items-center" style={cols}>
            <span className="text-[12.5px] text-slate-700 truncate" style={{ fontWeight: 500 }} title={unitLabel(uom)}>{unitLabel(uom)}</span>
            {field(uom, 'minOrderQty', '0')}
            {field(uom, 'maxOrderQty', '0')}
            {field(uom, 'multiples', '1')}
          </div>
        ))}
      </div>
    </div>
  );
}

/* "Sells in euros": the vendor's currency in words, for the drawer header.
   The vendors' currencies come from their countries (vendorFx
   COUNTRY_CURRENCY); any other falls back to the currency's name. */
const SELLS_IN: Record<string, string> = {
  USD: 'US dollars',
  EUR: 'euros',
  GBP: 'pounds sterling',
  JPY: 'yen',
  CNY: 'renminbi',
  CAD: 'Canadian dollars',
  AUD: 'Australian dollars',
  KRW: 'won',
  MXN: 'Mexican pesos',
  INR: 'Indian rupees',
  AED: 'UAE dirhams',
  SAR: 'Saudi riyals',
  CHF: 'Swiss francs',
};

/** The vendor's currency tag in the drawer header: flag + code and "Sells in
 *  euros", inherited from the partner. A vendor in the base currency gets no
 *  tag (Currency Touchpoints Map, Items 1). */
export function VendorCurrencyChip({ fx }: { fx: VendorRate }) {
  if (isBaseCurrency(fx.currency)) return null;
  const name = getCurrency(fx.currency)?.name ?? fx.currency;
  return (
    <>
      <Tooltip delayDuration={200}>
        <TooltipTrigger asChild>
          <span
            className="inline-flex items-center gap-1 px-2 py-px rounded-md text-[10px] border cursor-default"
            style={{ fontWeight: 600, backgroundColor: '#F8FAFC', color: '#334155', borderColor: '#E2E8F0' }}
          >
            <CurrencyFlag code={fx.currency} size={10} />
            {fx.currency}
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[240px] text-[11px]">
          {currencyChipLabel(fx.currency)}
        </TooltipContent>
      </Tooltip>
      <span className="text-[11px] text-slate-500" style={{ fontWeight: 500 }}>
        Sells in {SELLS_IN[fx.currency] ?? name}
      </span>
    </>
  );
}
