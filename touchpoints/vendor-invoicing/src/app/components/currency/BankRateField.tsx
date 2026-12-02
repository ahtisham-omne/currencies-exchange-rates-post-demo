import * as React from 'react';
import { AlertCircle, AlertTriangle, Check, Info, Lock, RotateCcw } from 'lucide-react';
import { Label } from '@/app/components/ui/label';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import { BASE_CURRENCY, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney, formatRate, formatRateDate, moneyPrefix } from '@/app/currency/money';
import { localTodayIso } from '@/app/lib/dueBucket';
import { dayRateOn, isThirdCurrency, pairRateText, rateGapPct, realizedFxOf, type CreditUsed, type SettledLine } from '@/app/currency/paymentRules';
import { DEFAULT_RATE_TYPE, RATE_TYPE_LABEL, toBase } from '@/app/currency/rates';
import { signedVariance, varianceHex } from './CurrencyBlock';

/* ── The bank's rate (27 Nov 2026, Mahreen 7a–7c) ─────────────────────
 * One shared field and breakdown for Record Payment's Payment Details, Mark
 * as paid and the payment's Currency configuration (lifted out of
 * MarkPaidDialog's "Rate the bank used"). The payment's rate fills in from
 * the payment date ("Our rate", the daily market rate); the user enters the
 * one rate the bank gave, and everything else works out from it (Eli's
 * ruling, 26 Nov 2026: a payment takes the payment date's rate, the bank's
 * spread goes to FX gain or loss):
 *
 *   Our rate        1 AED = ₨76.1000 PKR
 *                   Daily market rate · Dec 05, 2026 · ₨754,912.00
 *   Bank's rate *   1 AED = [76.2500] PKR
 *                   Enter the exchange rate the bank gave you.
 *   Invoice booked at ₨75.8400        ₨752,332.80
 *   Bank took at ₨76.2500             ₨756,400.00
 *   Rate change since invoice          −₨2,579.20   amount × (invoice rate − our rate)
 *   Bank's rate vs ours                −₨1,488.00   amount × (our rate − bank's rate)
 *   FX variance                        −₨4,067.20   their sum: + gain green, − loss red
 *
 * The rate is in the pay-from account's currency per one unit of the
 * invoice's: base per unit from a base account; the direct pair from a third
 * currency (1 USD = 1.3935 CAD), which shows no PKR rate: only what the bank
 * took, in the account's currency, and the FX variance it makes in base.
 * From an account in the invoice's currency nothing converts:
 * SameCurrencyNote stands in for all of it.
 *
 * Since 2 Dec 2026 (Vendor payments 9–18, Nophil 25 Nov) it's one field,
 * no "Our rate" beside it:
 *
 *   Bank's rate *   1 USD = ₨[278.52]
 *                   Enter the rate your bank used. Filled in with today's
 *                   daily market rate.
 *                   ⚠ This rate is 1.20% higher than the daily market rate
 *                     for Dec 02, 2026.
 *   Attach proof (optional), such as the bank advice. No reason: it's the
 *   real rate.
 *   Invoice at its rate · 1 USD = ₨275.00              ₨2,750,000.00
 *   Payment at the bank's rate · 1 USD = ₨278.52       ₨2,785,200.00
 *   Currency loss: ₨35,200.00
 *   This payment cost more in your base currency than the invoice.
 *
 * From a third currency the rate is the direct pair only, 1 USD = C$1.3935. */

/** How the bank's rate stands against the module's allowed difference. */
export type BankRateCheck = 'ok' | 'review' | 'blocked';

/** The text a rate input starts with: "76.2500", no thousands separators. */
export const rateInputText = (rate: number) => formatRate(rate).replace(/,/g, '');

/** A typed rate, or null when it isn't a number above zero. */
export function parseRateInput(text: string | null | undefined): number | null {
  if (text == null || text.trim() === '') return null;
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** "₨76.1000", or "1.3935" between two foreign currencies. */
const rateFigure = (rate: number, accountCurrency: string) =>
  isBaseCurrency(accountCurrency) ? `${moneyPrefix(BASE_CURRENCY).trim()}${formatRate(rate)}` : formatRate(rate);

/** 'form': Record Payment's field labels; 'dialog': Mark as paid's; 'section':
 *  a Currency configuration dialog's section labels. */
type FieldVariant = 'form' | 'dialog' | 'section';
const LABEL_CLASS: Record<FieldVariant, string> = {
  form: 'text-xs sm:text-[13px] text-foreground flex items-center gap-1.5',
  dialog: 'text-[11px] text-slate-500 flex items-center gap-1.5',
  section: 'text-[12px] text-slate-700 flex items-center gap-1.5',
};
const LABEL_WEIGHT: Record<FieldVariant, number> = { form: 500, dialog: 500, section: 600 };
const LOCKED = 'h-10 w-full rounded-lg text-sm px-3 flex items-center gap-2 border border-slate-200 bg-slate-50 cursor-not-allowed';

/** "Our rate": the payment date's daily market rate, read-only, with its
 *  base amount under it (a third currency shows the direct pair only). */
export function OurRateField({
  label = 'Our rate',
  variant = 'form',
  currency,
  accountCurrency,
  rate,
  paymentDate,
  amount,
}: {
  label?: string;
  variant?: FieldVariant;
  /** The invoice's currency. */
  currency: string;
  /** The pay-from account's currency. */
  accountCurrency: string;
  /** In the account's currency per one unit of the invoice's. */
  rate: number;
  paymentDate: string;
  /** What the vendor receives, for the base amount at this rate. */
  amount?: number;
}) {
  const toBaseAccount = isBaseCurrency(accountCurrency);
  const meta = [
    RATE_TYPE_LABEL.mid,
    formatRateDate(paymentDate),
    ...(toBaseAccount && amount != null && amount > 0 ? [formatMoney(Math.round(amount * rate * 100) / 100, BASE_CURRENCY)] : []),
  ].join(' · ');
  return (
    <div>
      <Label className={LABEL_CLASS[variant]} style={{ fontWeight: LABEL_WEIGHT[variant] }}>
        {label}
      </Label>
      <div className={`${LOCKED} ${variant === 'form' ? 'mt-1' : 'mt-1.5'}`} aria-readonly="true">
        <span className="inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: '#7C3AED' }} />
        <span className="tabular-nums text-foreground truncate" style={{ fontWeight: 500 }}>
          {pairRateText(currency, accountCurrency, rate)}
        </span>
        <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0 ml-auto" />
      </div>
      <p className="text-[11px] text-slate-400 mt-1 truncate tabular-nums">{meta}</p>
    </div>
  );
}

/** "today's daily market rate", or "the daily market rate for Nov 28, 2026"
 *  for a payment dated before today: what the bank's rate starts as. */
export function rateFillText(paymentDate?: string): string {
  const type = RATE_TYPE_LABEL[DEFAULT_RATE_TYPE].toLowerCase();
  return !paymentDate || paymentDate >= localTodayIso() ? `today's ${type}` : `the ${type} for ${formatRateDate(paymentDate)}`;
}

/** "1 USD = ₨" / "1 USD = C$": the field's text before the rate. */
const ratePrefix = (currency: string, accountCurrency: string) => `1 ${currency.toUpperCase()} = ${moneyPrefix(accountCurrency).trim()}`;

/** "Bank's rate *": the one rate the user enters, filled in with the
 *  company's rate type for the payment date (2 Dec 2026). */
export function BankRateField({
  label = "Bank's rate",
  variant = 'form',
  currency,
  accountCurrency,
  value,
  onChange,
  ourRate,
  check = 'ok',
  allowedPct,
  readOnly = false,
  className = '',
  paymentDate,
  filledWith,
}: {
  label?: string;
  variant?: FieldVariant;
  /** The invoice's currency. */
  currency: string;
  /** The pay-from account's currency: what the rate is in. */
  accountCurrency: string;
  /** The rate as typed. */
  value: string;
  onChange?: (text: string) => void;
  /** The payment date's daily market rate: the fill, the reset and what
   *  the warning measures against. */
  ourRate: number;
  check?: BankRateCheck;
  allowedPct?: number;
  readOnly?: boolean;
  className?: string;
  /** The payment date, for the warning ("… for Dec 02, 2026"). */
  paymentDate?: string;
  /** What it was filled in with, after "Filled in with " (Mark as paid:
   *  "the estimate"). Defaults to today's daily market rate. */
  filledWith?: string;
}) {
  const rate = parseRateInput(value);
  const edited = rate == null || Math.abs(rate - ourRate) > 1e-9;
  const gap = rate != null ? rateGapPct(rate, ourRate) : 0;
  const invalid = !readOnly && rate == null;
  const cur = currency.toUpperCase();
  const acc = accountCurrency.toUpperCase();
  const fill = filledWith ?? rateFillText(paymentDate);
  const far = !invalid && (check === 'review' || check === 'blocked');
  const farText = `This rate is ${Math.abs(gap).toFixed(2)}% ${gap > 0 ? 'higher' : 'lower'} than the daily market rate${paymentDate ? ` for ${formatRateDate(paymentDate)}` : ''}.`;
  return (
    <div className={className}>
      <Label className={LABEL_CLASS[variant]} style={{ fontWeight: LABEL_WEIGHT[variant] }}>
        {label}
        {!readOnly && <span className="text-red-500">*</span>}
        {variant === 'form' && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Info className="w-3 h-3 text-slate-300 cursor-help" />
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-[270px] p-2.5 bg-white border border-border rounded-lg shadow-md z-[300]">
              <p className="text-[11px] text-slate-500 leading-snug">
                The rate on the bank's advice or statement, in {acc} for 1 {cur}. The difference from the invoice's rate is the
                payment's currency gain or loss.
              </p>
            </TooltipContent>
          </Tooltip>
        )}
      </Label>
      {readOnly ? (
        <div className={`${LOCKED} ${variant === 'form' ? 'mt-1' : 'mt-1.5'}`} aria-readonly="true">
          <span className="text-slate-500 whitespace-nowrap shrink-0">{ratePrefix(cur, acc)}</span>
          <span className="tabular-nums text-foreground -ml-1.5" style={{ fontWeight: 500 }}>{rate != null ? formatRate(rate) : '—'}</span>
          <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0 ml-auto" />
        </div>
      ) : (
        /* The app's rate input (the corporate rate field on the invoice's
           currency configuration). */
        <div
          className={`${variant === 'form' ? 'mt-1' : 'mt-1.5'} h-10 w-full rounded-lg px-3 flex items-center gap-1 text-[13px] bg-white border ${
            invalid || check === 'blocked'
              ? 'border-red-400 ring-2 ring-red-100'
              : check === 'review'
                ? 'border-amber-300 focus-within:border-amber-400 focus-within:ring-1 focus-within:ring-amber-100'
                : 'border-border focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/20'
          }`}
        >
          <span className="text-slate-500 whitespace-nowrap shrink-0">{ratePrefix(cur, acc)}</span>
          <input
            inputMode="decimal"
            aria-label={`Bank's rate, ${acc} per 1 ${cur}`}
            value={value}
            placeholder="Enter rate"
            onChange={(e) => onChange?.(e.target.value.replace(/[^\d.]/g, ''))}
            className="flex-1 min-w-0 bg-transparent outline-none tabular-nums text-slate-700"
            style={{ fontWeight: 500 }}
          />
          {edited && (
            <button
              type="button"
              onClick={() => onChange?.(rateInputText(ourRate))}
              className="shrink-0 text-slate-400 hover:text-primary cursor-pointer"
              title={`Back to ${fill}, ${formatRate(ourRate)}`}
              aria-label={`Back to ${fill}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
      {invalid ? (
        <p className="text-[11px] mt-1 flex items-start gap-1 leading-snug text-red-600">
          <AlertCircle className="w-3 h-3 mt-px shrink-0" />
          <span>Enter the bank's rate, above zero.</span>
        </p>
      ) : (
        <p className="text-[11px] mt-1 leading-snug text-slate-400">
          {readOnly ? 'The rate your bank used.' : `Enter the rate your bank used. Filled in with ${fill}.`}
        </p>
      )}
      {/* Far from the daily market rate (Settings' allowed difference): a
          warning; a role that can't record it is stopped. */}
      {far && (
        <p className={`text-[11px] mt-1 flex items-start gap-1 leading-snug ${check === 'blocked' ? 'text-red-600' : 'text-amber-800'}`}>
          {check === 'blocked' ? <AlertCircle className="w-3 h-3 mt-px shrink-0" /> : <AlertTriangle className="w-3 h-3 mt-px shrink-0" />}
          <span>
            {farText}
            {check === 'blocked' ? ` Your role can't record a rate past ${allowedPct ?? 0}% from it.` : ''}
          </span>
        </p>
      )}
    </div>
  );
}

/** What the breakdown reads, all in base except `accountTook`. */
export interface BankRateFigures {
  /** The settled invoices at their own rates (what A/P carried). */
  carried: number;
  /** Vendor credit drawn, at the rates it was paid. */
  credit: number;
  /** The cash at our rate (the payment date's daily market rate). */
  atOurRate: number;
  /** What the bank took, in base. */
  cost: number;
  /** What the bank took, in the account's currency (a third currency). */
  accountTook?: number;
  /** "₨75.8400", or null when the invoices carry different rates. */
  invoiceRate: number | null;
  /** The bank's rate, in the account's currency per one unit. */
  bankRate: number | null;
  /** No invoice is settled (a prepayment): only what the bank took. */
  noInvoices?: boolean;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** The breakdown's figures for one payment: the settled invoices at their
 *  own rates, the cash at our rate (`dayRate`, base per one unit) and at
 *  the bank's (in the account's currency per one unit; from a third
 *  currency, its amount at the payment date's rate of that currency). */
export function bankRateFigures({
  currency,
  accountCurrency,
  lines,
  credits = [],
  cash,
  dayRate,
  bankRate,
  paymentDate,
}: {
  currency: string;
  accountCurrency: string;
  lines: SettledLine[];
  credits?: CreditUsed[];
  cash: number;
  dayRate: number;
  bankRate: number | null;
  paymentDate: string;
}): BankRateFigures {
  const atOurRate = toBase(cash, dayRate);
  const third = isThirdCurrency(accountCurrency, currency);
  const accountTook = third && bankRate != null ? r2(cash * bankRate) : undefined;
  const cost =
    bankRate == null ? atOurRate : accountTook != null ? toBase(accountTook, dayRateOn(accountCurrency, paymentDate)) : toBase(cash, bankRate);
  const fx = realizedFxOf(lines, credits, cost);
  const rates = Array.from(new Set(lines.map((l) => l.rate)));
  return {
    carried: fx.carried,
    credit: fx.credit,
    atOurRate,
    cost,
    accountTook,
    invoiceRate: rates.length === 1 ? rates[0] : null,
    bankRate,
    noInvoices: lines.length === 0,
  };
}

/** Several payments' figures added up (Mark as paid, one rate per pair). */
export function addBankRateFigures(list: BankRateFigures[]): BankRateFigures {
  const sum = (pick: (f: BankRateFigures) => number) => r2(list.reduce((s, f) => s + pick(f), 0));
  const rates = Array.from(new Set(list.map((f) => f.invoiceRate)));
  const took = list.every((f) => f.accountTook != null) ? sum((f) => f.accountTook ?? 0) : undefined;
  return {
    carried: sum((f) => f.carried),
    credit: sum((f) => f.credit),
    atOurRate: sum((f) => f.atOurRate),
    cost: sum((f) => f.cost),
    accountTook: took,
    invoiceRate: rates.length === 1 ? rates[0] : null,
    bankRate: list[0]?.bankRate ?? null,
    noInvoices: list.every((f) => f.noInvoices),
  };
}

/** The currency gain or loss under the bank's rate (2 Dec 2026, Vendor
 *  payments 16–20): the invoice at its own rate, the payment at the bank's,
 *  then "Currency loss: ₨35,200.00" and what it means. Each payment has its
 *  own (a part payment at its own rate); a prepaid part keeps the
 *  prepayment's rate, so it has none. A prepayment, which settles no
 *  invoice, shows only what it cost. */
export function BankRateBreakdown({
  currency,
  accountCurrency,
  figures,
  prepaidNote = false,
  className = '',
}: {
  currency: string;
  accountCurrency: string;
  figures: BankRateFigures;
  /** A settled invoice had a prepayment applied. */
  prepaidNote?: boolean;
  className?: string;
}) {
  const { carried, credit, cost, accountTook, invoiceRate, bankRate, noInvoices } = figures;
  const third = !isBaseCurrency(accountCurrency) && accountCurrency.toUpperCase() !== currency.toUpperCase();
  const fx = r2(carried - credit - cost);
  const kind = Math.abs(fx) < 0.005 ? 'none' : fx > 0 ? 'gain' : 'loss';
  const cur = currency.toUpperCase();
  const bankRateText = bankRate != null ? `1 ${cur} = ${moneyPrefix(accountCurrency).trim()}${formatRate(bankRate)}` : null;
  const Row = ({ label, value }: { label: React.ReactNode; value: string }) => (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[12px] min-w-0 text-slate-500">{label}</span>
      <span className="text-[12px] tabular-nums whitespace-nowrap text-slate-700" style={{ fontWeight: 600 }}>{value}</span>
    </div>
  );
  return (
    <div className={`rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5 space-y-2 ${className}`}>
      {!noInvoices && (
        <Row
          label={invoiceRate != null ? `Invoice at its rate · 1 ${cur} = ${rateFigure(invoiceRate, BASE_CURRENCY)}` : 'Invoices at their own rates'}
          value={formatMoney(carried, BASE_CURRENCY)}
        />
      )}
      {!noInvoices && credit > 0.004 && <Row label="Vendor credit, at the rates it was paid" value={`−${formatMoney(credit, BASE_CURRENCY)}`} />}
      <Row
        label={
          <>
            {noInvoices ? 'Payment' : "Payment at the bank's rate"}
            {bankRateText ? ` · ${bankRateText}` : ''}
            {/* A third currency: what the bank took, in the account's currency. */}
            {third && accountTook != null && <span className="block text-[10.5px] text-slate-400">The bank took {formatMoney(accountTook, accountCurrency)}</span>}
          </>
        }
        value={bankRate != null ? formatMoney(cost, BASE_CURRENCY) : '—'}
      />
      {!noInvoices && bankRate != null && (
        <div className="pt-2 border-t border-slate-200">
          <p className="text-[12px] tabular-nums" style={{ fontWeight: 700, color: kind === 'none' ? '#334155' : varianceHex(fx) }}>
            {kind === 'none' ? 'No currency gain or loss' : `Currency ${kind}: ${formatMoney(Math.abs(fx), BASE_CURRENCY)}`}
          </p>
          {kind !== 'none' && (
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
              This payment cost {kind === 'loss' ? 'more' : 'less'} in your base currency than the invoice.
            </p>
          )}
          {prepaidNote && (
            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">The prepaid part keeps the prepayment's rate, so it has no gain or loss.</p>
          )}
        </div>
      )}
    </div>
  );
}

/** Same currency (Mahreen 7b; Nophil, 25 Nov, wording of 2 Dec 2026): an
 *  account in the invoice's currency pays it, so there is no rate to enter. */
export function SameCurrencyNote({ className = '' }: { className?: string }) {
  return (
    <div className={`rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 flex items-center gap-2 text-[12px] text-slate-600 ${className}`}>
      <Check className="w-3.5 h-3.5 text-slate-500 shrink-0" />
      <span>Same currency as the invoice. No conversion needed.</span>
    </div>
  );
}
