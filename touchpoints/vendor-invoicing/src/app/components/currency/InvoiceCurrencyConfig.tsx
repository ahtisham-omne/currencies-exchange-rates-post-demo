import * as React from 'react';
import { ArrowLeftRight, ChevronRight, Info, Lock, Pencil, RotateCcw, Settings2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/app/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import { BASE_CURRENCY, getCurrency, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney, formatRate, formatRateDate, formatRateShort, moneyPrefix, rateSentence } from '@/app/currency/money';
import { localTodayIso } from '@/app/lib/dueBucket';
import { RATES_READ_ON, RATE_PROVIDER, RATE_TYPE_LABEL, corporateRateOn, rateOn, toBase, type RateQuote, type RateType } from '@/app/currency/rates';
import { fxVarianceOf, gainLossOf, type FxVariance, type LockedPrepayment, type ReceiptValue } from '@/app/currency/fxVariance';
import { sameCurrencyMessage } from '@/app/currency/invoiceFx';
import { FX_GAIN_LOSS_ACCOUNT_LABEL, FX_VARIANCE_ACCOUNT_LABEL } from '@/app/data/glAccounts';
import { eligiblePayFromId, payFromAccountsFor } from '@/app/currency/payFrom';
import { PayFromAccountPicker } from './PayFromAccountPicker';
import { CompareRatesLink } from './CompareRates';
import { rateChangePct } from '@/app/hooks/useApSettings';
import type { InvoiceRateBasis } from '@/app/data/mockInvoices';
import type { PayFromAccount } from '@/app/data/mockPayments';
import { CurrencyFlag } from './CurrencyChip';
import { linkProvider } from './ProviderLink';
import { CurrencyPicker, PoRateCompare, RateTypeToggle, type CurrencySource } from './InvoiceCurrencyFields';
import { COMPANY_RATE_TYPE, INVOICE_ACTOR, RATE_CHANGE_BLOCK_PCT, docRateQuote, rateChangeCheck, rateLabel, type InvoicePoRateLock, type InvoiceRateChange } from './changeRate';
import type { RateAttachment } from './RateAttachments';
import { AccordionCard, InfoTip, Notice, ReasonAndDocs } from './RateDetailsUi';
import { accountDayRateOn } from '@/app/currency/paymentRules';
import {
  ChangedRateTag,
  CurrencyBlock,
  PoLockedRateTag,
  INVOICE_FX_VARIANCE_TITLE,
  shortBaseRate,
  signedVariance,
  varianceHex,
  type CurrencyBlockRow,
} from './CurrencyBlock';

export { RateTypeChip } from './CurrencyBlock';

/* ── An invoice's currency: the currency block and Currency Configuration ──
 * Modelled on Purchase Orders' Order Summary card and Currency Configuration
 * dialog (POCurrencyConfig), in the shape the Currency Touchpoints Map gives
 * (24 Nov 2026), on this module's invoice model:
 *  - "Vendor invoiced": the invoice's amount and currency, the PO's by
 *    default (else the vendor's), and not locked: changing it converts every
 *    line at the rate day's daily market cross rate when applied
 *    (CreateInvoiceScreen). The vendor's default currency doesn't change.
 *  - "Prepayment": each one deducted at the rate it was paid at.
 *  - "You pay in": the currency of the account it is paid from (the
 *    account on hover), any bank or cash account, base-currency ones first
 *    (currency/payFrom.ts). "Base equivalent" is always shown: an estimate at
 *    the invoice rate; the payment records what the bank took.
 *  - "Exchange rate": daily market (read-only) or corporate (typed if the role may
 *    change an invoice's rate, Settings, Permissions; it warns from 5% off the
 *    daily market rate and is blocked past 10%), on
 *    the posting date (the module default). No lock on the rate (25 Nov
 *    2026); the configuration is read-only once the invoice posts.
 *  - "FX variance": receiving booked the goods at the receiving-date rate,
 *    the invoice converts them at the posting-date rate; the gap posts to
 *    5215 Receipt-to-bill FX variance, its own account apart from a
 *    payment's gain or loss (currency/fxVariance.ts, 3 Dec 2026).
 * On the create and edit screen the dialog edits the form's currency, rate
 * and account (Save writes them back). On a saved invoice it is read-only,
 * and Edit Invoice is the way to change it while the invoice allows edits. */

const RATE_HEX: Record<RateType, string> = { mid: '#7C3AED', corporate: '#B45309' };

/** "₨355.4200" */
export const baseRate = (rate: number) => `${moneyPrefix(BASE_CURRENCY).trim()}${formatRate(rate)}`;

/** A posting date whose rate isn't read yet (a future day). Since 2 Dec 2026
 *  a new or edited invoice takes an entered rate for it, today's until the
 *  user changes it (futureRateWarning); a saved one without an entered rate
 *  shows today's as an estimate (futureRateNote). Still open for Eli:
 *  whether a future posting date is allowed at all. */
export const rateNotReadYet = (isoDay?: string | null) => !!isoDay && isoDay.slice(0, 10) > localTodayIso();
export const futureRateNote = (isoDay: string) =>
  `The rate for ${formatRateDate(isoDay)} isn't available yet. Showing today's rate as an estimate.`;
export const futureRateWarning = (isoDay: string) => `The rate for ${formatRateDate(isoDay)} isn't available yet. Enter the rate to use.`;

/** [Gain] / [Loss] beside an FX variance. */
export function GainLossTag({ amount }: { amount: number }) {
  const k = gainLossOf(amount);
  if (k === 'none') return null;
  return (
    <span
      className="inline-flex items-center px-1.5 py-px rounded border text-[10px] shrink-0"
      style={{
        fontWeight: 600,
        backgroundColor: k === 'gain' ? '#ECFDF5' : '#FEF2F2',
        color: k === 'gain' ? '#047857' : '#B91C1C',
        borderColor: k === 'gain' ? '#A7F3D0' : '#FECACA',
      }}
    >
      {k === 'gain' ? 'Gain' : 'Loss'}
    </span>
  );
}

/** "+₨34,646.00" / "−₨2,180.00" */
export const signedBase = signedVariance;

/** "posting-date rate", "vendor invoice date rate": the invoice rate by its date. */
export const invoiceRateName = (dateLabel?: string) =>
  dateLabel === 'posting date' ? 'posting-date rate' : dateLabel === 'receiving date' ? 'receiving-date rate' : dateLabel === 'PO date' ? 'PO-date rate' : dateLabel ? `${dateLabel} rate` : 'invoice rate';

/** "Receiving rate 278.5200 → posting-date rate 279.5200" */
export function varianceRatesText(v: FxVariance, dateLabel?: string): string {
  const rates = Array.from(new Set(v.rest.map((r) => r.rate))).sort((a, b) => a - b);
  const from =
    rates.length === 0
      ? 'Prepaid rate'
      : rates.length === 1
        ? `Receiving rate ${formatRate(rates[0])}`
        : `Receiving rates ${formatRate(rates[0])} to ${formatRate(rates[rates.length - 1])}`;
  return `${from} → ${invoiceRateName(dateLabel)} ${formatRate(v.invoiceRate)}`;
}

/* ── The currency block (invoice) ──────────────────────────────────── */

export interface InvoiceCurrencyBlockProps {
  currency: string;
  /** What the vendor invoiced, in its currency. */
  total: number;
  /** Prepayments applied, in its currency. */
  prepaid?: number;
  /** The invoice's rate (today's while pending), base per one unit. */
  rate: number;
  rateType: RateType;
  rateDate?: string;
  /** "posting date", "vendor invoice date"… */
  dateLabel?: string;
  /** The Rate row's qualifier; defaults to the date label. */
  qualifier?: string;
  /** No rate yet: a pre-invoice takes its rate when paid. */
  pending?: boolean;
  /** A foreign invoice with no usable rate (no corporate rate on the day). */
  rateMissing?: boolean;
  /** The rate changed on the invoice from the rate table. */
  rateEdited?: boolean;
  /** Change rate (2 Dec 2026): "Changed for this invoice". */
  rateChange?: InvoiceRateChange | null;
  /** The bill takes its PO's locked rate (3 Dec 2026): "Locked on PO-xxxx". */
  poLock?: InvoicePoRateLock | null;
  /** The rate difference on received goods, at this rate. */
  variance?: FxVariance | null;
  /** The invoice has posted. The block shows no lock (25 Nov 2026). */
  locked: boolean;
  /** The account it is paid from. */
  payFrom: Pick<PayFromAccount, 'label' | 'currency'>;
  /** A saved invoice (27 Nov 2026, Mahreen 6b): what the vendor invoiced is
   *  locked, "From the vendor's invoice GF-7781" under it. */
  vendorInvoiceNumber?: string;
  /** Under the base equivalent: "Follows the posting date's rate". */
  baseNote?: string;
  onViewConfig?: () => void;
  className?: string;
}

/** The Changed for this invoice hover: who changed the rate, when, from
 *  what, and why (2 Dec 2026). */
/** The Locked on PO hover: the PO's rate, who locked it, when and why (3 Dec 2026). */
export function poLockTip(lock: InvoicePoRateLock, currency: string): React.ReactNode {
  return (
    <span className="block space-y-1">
      <span className="block">
        This invoice uses {lock.poNumber}'s rate, 1 {currency} = {shortBaseRate(lock.rate)} from {formatRateDate(lock.rateDate)}. It can't be changed on the invoice.
      </span>
      <span className="block">
        Locked by {lock.by} on {formatRateDate(lock.at)}.
      </span>
      <span className="block">Reason: {lock.reason}</span>
    </span>
  );
}

export function changeTip(change: InvoiceRateChange): React.ReactNode {
  return (
    <span className="block space-y-1">
      <span className="block">
        Changed by {change.by} on {formatRateDate(change.on)}, from {change.from.label.toLowerCase()} {formatRate(change.from.rate)}.
      </span>
      <span className="block">Reason: {change.reason}</span>
      {!!change.attachments?.length && <span className="block">Attachments: {change.attachments.map((a) => a.name).join(', ')}</span>}
    </span>
  );
}

/* ── Change rate (Mahad, 2 Dec 2026; radio buttons, 11 Dec 2026, as
 * Purchase Orders has it) ── */
type RateChoice = RateType | 'entered';

/** The Change rate (i) tooltip (Mahreen, 11 Dec 2026), word for word. */
export const changeRateTip = (doc: 'invoice' | 'payment') => (
  <>
    <span className="block">Use a corporate rate or enter your own. Applies to this {doc} only.</span>
    <span className="block mt-1">IFRS and US GAAP require the exchange rate on the transaction date. Change it only to reflect the rate actually applied.</span>
  </>
);

/** "May 2026": the month a corporate rate is in effect for. */
const monthOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

/** Change rate as radio cards (11 Dec 2026): Daily market rate, Corporate
 *  rate and Custom rate, each with its rate and its own tooltip (Mahreen's
 *  copy, word for word). Off with `disabledTip` saying why. */
export function ChangeRateRadios({
  currency,
  rateDate,
  choice,
  onPick,
  disabledTip,
}: {
  currency: string;
  rateDate: string;
  choice: RateChoice;
  onPick: (c: RateChoice) => void;
  disabledTip?: string | null;
}) {
  const disabled = !!disabledTip;
  const mid = docRateQuote(currency, rateDate, 'mid');
  const corporate = docRateQuote(currency, rateDate, 'corporate');
  const midDay = rateDate.slice(0, 10) > RATES_READ_ON ? RATES_READ_ON : rateDate;
  const corpDay = corporate.effectiveDate ?? rateDate;
  const options: { id: RateChoice; label: string; sub: string; tip: string; disabled?: boolean }[] = [
    {
      id: 'mid',
      label: RATE_TYPE_LABEL.mid,
      sub: mid.rate != null ? `1 ${currency} = ${shortBaseRate(mid.rate)} · ${formatRateDate(midDay)}` : 'Not set',
      tip: `The market rate for this date, from ${RATE_PROVIDER}. Updated once a day.`,
    },
    {
      id: 'corporate',
      label: RATE_TYPE_LABEL.corporate,
      sub: corporate.rate != null ? `1 ${currency} = ${shortBaseRate(corporate.rate)} · ${monthOf(corpDay)}` : 'Not set',
      tip: 'A rate your company sets for a period, such as a month.',
      disabled: corporate.rate == null,
    },
    { id: 'entered', label: 'Custom rate', sub: 'Enter the rate you were given', tip: 'Use a rate agreed with the vendor or quoted by your bank.' },
  ];
  const group = (
    <div role="radiogroup" aria-label="Change rate" aria-disabled={disabled || undefined} className="grid grid-cols-3 gap-2">
      {options.map((o) => {
        const selected = o.id === choice;
        const off = disabled || o.disabled;
        return (
          <Tooltip key={o.id} delayDuration={300}>
            <TooltipTrigger asChild>
              <span className="flex">
                <button
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={off}
                  onClick={() => !selected && onPick(o.id)}
                  className={`w-full flex items-start gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    selected ? 'border-primary bg-primary/[0.04] ring-1 ring-primary/20' : 'border-slate-200 bg-white'
                  } ${off ? 'opacity-60 cursor-not-allowed' : selected ? 'cursor-default' : 'cursor-pointer hover:border-primary/45 hover:bg-slate-50/60'}`}
                >
                  <span
                    className={`mt-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${selected ? 'border-primary' : 'border-slate-300 bg-white'}`}
                    aria-hidden
                  >
                    {selected && <span className="w-1.5 h-1.5 rounded-full bg-primary" />}
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-[12px] leading-tight truncate ${selected ? 'text-primary' : 'text-slate-700'}`} style={{ fontWeight: 600 }}>
                      {o.label}
                    </span>
                    <span className="block text-[10.5px] text-slate-500 mt-0.5 tabular-nums truncate">{o.sub}</span>
                  </span>
                </button>
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-[240px] text-[11px] leading-snug z-[300]">
              {disabled ? disabledTip : o.tip}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
  return group;
}

/** Vendor invoiced / [Prepaid] / You pay in / Base equivalent / [FX variance] / Exchange rate. */
export function InvoiceCurrencyBlock({
  currency,
  total,
  prepaid = 0,
  rate,
  rateType,
  rateDate,
  dateLabel,
  qualifier,
  pending,
  rateMissing,
  rateEdited,
  rateChange,
  poLock = null,
  variance,
  payFrom,
  vendorInvoiceNumber,
  baseNote,
  onViewConfig,
  className = '',
}: InvoiceCurrencyBlockProps) {
  const code = currency.toUpperCase();
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const rest = Math.max(0, r2(total - Math.min(prepaid, total)));
  const restBase = toBase(rest, rate);
  const payInBase = isBaseCurrency(payFrom.currency);
  // Currency information (25 Nov 2026): what the vendor invoiced, the
  // currency you pay in (the pay-from account's, the account on hover), and
  // what you pay (2 Dec 2026, as Purchase Orders has it; it was the base
  // equivalent).
  // What the vendor billed is fixed; only the base amount moves (Mahreen,
  // 27 Nov 2026, 6b). The create screen leaves these off.
  const rows: CurrencyBlockRow[] = [
    {
      label: 'Vendor invoiced',
      code,
      amount: total,
      ...(vendorInvoiceNumber ? { locked: true, note: `From the vendor's invoice ${vendorInvoiceNumber}` } : {}),
    },
  ];
  if (prepaid > 0.004) rows.push({ label: 'Prepaid', code, amount: Math.min(prepaid, total), sign: '−', title: 'Deducted at the rate it was paid at.' });
  rows.push({
    label: 'You pay in',
    code: payInBase ? BASE_CURRENCY : payFrom.currency.toUpperCase(),
    title: `From ${payFrom.label} (${payFrom.currency})${pending ? ", at today's rate until it's paid" : ''}`,
  });
  // "You pay", as Purchase Orders has it (2 Dec 2026; it replaced "Base
  // equivalent"): from a base account, the rest in base, "≈ ₨47,278.77",
  // an estimate until it's paid at the bank's rate; from an account in the
  // invoice's currency, the rest itself; from a third currency, the rest at
  // today's direct rate, "≈ C$13,935.00".
  const payCode = payFrom.currency.toUpperCase();
  if (payInBase) {
    rows.push({ label: 'You pay', code: BASE_CURRENCY, amount: restBase, approx: true, ...(baseNote && !pending ? { note: baseNote } : {}) });
  } else if (payCode === code) {
    rows.push({ label: 'You pay', code, amount: rest });
  } else {
    rows.push({ label: 'You pay', code: payCode, amount: r2(rest * accountDayRateOn(code, payCode, localTodayIso())), approx: true });
  }
  const corporate = rateType === 'corporate' && rateDate ? corporateRateOn(code, rateDate) : undefined;
  const rateTip = poLock
    ? `Locked on ${poLock.poNumber}: the PO date's rate, ${formatRateDate(poLock.rateDate)}`
    : rateEdited
    ? `Entered on this invoice (${formatRateDate(rateDate)}, the ${dateLabel ?? 'posting date'})`
    : rateType === 'mid'
      ? `The daily market rate on ${formatRateDate(rateDate)}, the ${dateLabel ?? 'posting date'} · ${RATE_PROVIDER}`
        : corporate
          ? `Corporate rate · Set by ${corporate.setBy} · In effect since ${formatRateDate(corporate.effectiveDate)}`
          : `Corporate rate on ${formatRateDate(rateDate)}, the ${dateLabel ?? 'posting date'}`;
  return (
    <CurrencyBlock
      className={className}
      currency={code}
      rateType={pending ? null : rateType}
      rateTip={rateTip}
      rateEntered={!!rateEdited && !poLock}
      rateTag={
        !pending && poLock ? (
          <PoLockedRateTag poNumber={poLock.poNumber} tip={poLockTip(poLock, code)} />
        ) : !pending && rateChange ? (
          <ChangedRateTag tip={changeTip(rateChange)} />
        ) : null
      }
      rows={rows}
      variance={variance ? { amount: variance.amount, title: varianceRatesText(variance, dateLabel), tip: INVOICE_FX_VARIANCE_TITLE } : null}
      rate={
        pending
          ? { rate: null, pendingText: 'Set when paid' }
          : rateMissing
            ? { rate: null, pendingText: 'No corporate rate for this date' }
            : poLock
              ? { rate, qualifier: `PO date ${formatRateDate(poLock.rateDate)}` }
              : { rate, qualifier: rateNotReadYet(rateDate) && !rateEdited ? futureRateNote(rateDate!) : qualifier ?? dateLabel }
      }
      onViewConfig={onViewConfig}
    />
  );
}

/* ── Currency Configuration ────────────────────────────────────────── */

export function Section({ label, tip, right, children }: { label?: string; tip?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      {(label || right) && (
        <div className="flex items-center gap-2">
          {label && (
            <p className="flex items-center gap-1.5 text-[12px] text-slate-700" style={{ fontWeight: 600 }}>
              {label}
              {/* The section's copy in a tooltip (11 Dec 2026). */}
              {tip && <InfoTip>{tip}</InfoTip>}
            </p>
          )}
          {right && <span className="ml-auto inline-flex">{right}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

/** An amount (read-only) as text, in the field recipe. */
export function AmountBox({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div
      className={`flex-1 min-w-0 h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center text-[15px] text-slate-500 tabular-nums cursor-default select-none ${className}`}
      style={{ fontWeight: 500 }}
      aria-readonly="true"
    >
      <span className="truncate">{text}</span>
    </div>
  );
}

/** The amount (read-only) beside the currency or account it's in. */
export function AmountRow({ amount, code, side, prefix = '', sideWidth = 200 }: { amount: number; code: string; side: React.ReactNode; prefix?: string; sideWidth?: number }) {
  return (
    <div className="flex items-stretch gap-2">
      <AmountBox text={`${prefix}${formatMoney(amount, code)}`} />
      <div className="shrink-0" style={{ width: sideWidth }}>{side}</div>
    </div>
  );
}

/** A currency shown where a picker would be, fixed (from the PO, or the
 *  base). `detail` replaces the currency's name ("· invoice currency"). */
export function LockedCurrency({ code, note, detail }: { code: string; note: string; detail?: string }) {
  const cur = getCurrency(code);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="h-10 w-full rounded-lg text-sm px-3 flex items-center gap-2 border border-slate-200 bg-slate-50 cursor-not-allowed">
          <CurrencyFlag code={code} size={18} />
          <span style={{ fontWeight: 500 }}>{code}</span>
          <span className="text-slate-500 truncate">{detail ?? cur?.name}</span>
          <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0 ml-auto" />
        </div>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] p-2.5 bg-white border border-border rounded-lg shadow-md z-[300]">
        <p className="text-[11px] text-slate-500 leading-snug">{note}</p>
      </TooltipContent>
    </Tooltip>
  );
}

/** Under the rate (25 Nov 2026, as POCurrencyConfig's): the day a daily
 *  market rate was read, or from when a corporate rate is in effect.
 *  A rate is read once a day and fixed for that date (Eli's ruling, 26 Nov
 *  2026), so no time of day: "Read on Nov 25, 2026". A day still to come (a
 *  scheduled payment) has today's read until its own. */
export function rateAsOfLine(type: RateType, date: string, effectiveDate?: string | null, entered?: boolean): string {
  if (type === 'mid') return `Read on ${formatRateDate(date.slice(0, 10) > RATES_READ_ON ? RATES_READ_ON : date)}`;
  if (entered) return `Entered on this invoice · effective from ${formatRateDate(date)}`;
  return `Effective from ${formatRateDate(effectiveDate ?? date)}`;
}

/** One rate, as the Exchange Rates module writes it (POCurrencyConfig's
 *  RateCard): the type and source, the rate, its inverse, then the line
 *  under it (rateAsOfLine). No lock on the rate (25 Nov 2026). */
export function RateCard({
  from,
  rate,
  type,
  source,
  caption,
  amount,
}: {
  from: string;
  rate: number;
  type: RateType;
  source: string;
  /** The line under the rate (rateAsOfLine). */
  caption: React.ReactNode;
  /** What this rate converts, in `from` and base. */
  amount?: number;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px] min-w-0">
        <span className="inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: RATE_HEX[type] }} />
        <span className="shrink-0" style={{ color: RATE_HEX[type], fontWeight: 600 }}>{RATE_TYPE_LABEL[type]}</span>
        <span className="text-slate-500 truncate">· {linkProvider(source)}</span>
      </div>
      <div className="mt-1.5 flex items-start justify-between gap-3">
        <div className="text-[12px] text-slate-700 tabular-nums leading-5" style={{ fontWeight: 500 }}>
          <div>1 {from} = {shortBaseRate(rate)}</div>
          <div className="text-slate-500" style={{ fontWeight: 400 }}>1 {BASE_CURRENCY} = {moneyPrefix(from).trim()}{formatRateShort(1 / rate)}</div>
        </div>
        {amount != null && amount > 0 && (
          <div className="text-right text-[11px] tabular-nums leading-5">
            <div className="text-slate-500">{formatMoney(amount, from)}</div>
            <div className="text-slate-700" style={{ fontWeight: 600 }}>{formatMoney(toBase(amount, rate), BASE_CURRENCY)}</div>
          </div>
        )}
      </div>
      <div className="mt-1.5 text-[10.5px] text-slate-400 tabular-nums">{caption}</div>
    </div>
  );
}

/** The FX variance at a glance, then what it compares, for the dialogs. */
export function VarianceCard({
  amount,
  caption,
  children,
}: {
  amount: number;
  /** "Receiving rate 278.5200 → posting-date rate 279.5200" */
  caption: string;
  children?: React.ReactNode;
}) {
  const k = gainLossOf(amount);
  return (
    <div className="rounded-lg border px-3 py-2.5" style={{ backgroundColor: 'rgba(241,245,249,0.5)', borderColor: '#EEF2F6' }}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] tabular-nums" style={{ fontWeight: 700, color: varianceHex(amount) }}>
          {signedVariance(amount)}
        </span>
        <span className="text-[11px] text-slate-500 tabular-nums text-right">{caption}</span>
      </div>
      {children}
      <p className="text-[11px] text-slate-500 leading-relaxed mt-1.5">
        {k === 'gain'
          ? `You pay less in the base currency: a gain. Posts to ${FX_GAIN_LOSS_ACCOUNT_LABEL}.`
          : k === 'loss'
            ? `You pay more in the base currency: a loss. Posts to ${FX_GAIN_LOSS_ACCOUNT_LABEL}.`
            : 'No difference, so nothing posts.'}
      </p>
    </div>
  );
}

export interface InvoiceCurrencyChoice {
  currency: string;
  rateType: RateType;
  /** A corporate rate typed on the invoice; null keeps the rate table's. */
  typedRate: string | null;
  /** The account it's paid from (a PAY_FROM_ACCOUNTS id). */
  payFromAccount: string;
}

export interface InvoiceCurrencyConfigDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "INV-000218". */
  documentLabel: string;
  vendorName: string;
  /** The vendor's default currency, from the partner record. */
  vendorDefault: string;
  /** The invoice total, in its currency. */
  total: number;
  /** Where the currency comes from: the PO or the vendor. */
  source: CurrencySource;
  /** The invoice's currency, rate and account as they stand. */
  value: InvoiceCurrencyChoice;
  /** The Rate as of date and its basis (the rate line states them). */
  rateAsOf?: { date: string | undefined; basis: InvoiceRateBasis; wanted?: InvoiceRateBasis };
  /** The day the rate is taken on (the Rate as of date, or today while pending). */
  rateDay: string;
  /** What the rate date is, for captions ("posting date"). */
  dateLabel: string;
  /** An edited invoice keeps its rate: the rate it carries now, used while
   *  the currency and rate choice are unchanged. */
  heldRate?: { rate: number; rateType: RateType; rateDate: string; edited?: boolean } | null;
  /** A pre-invoice: its rate is taken when it is paid. */
  pending?: boolean;
  /** The PO's own rate, for the "vs PO" chip. */
  po?: { poNumber: string; rate: number; date: string } | null;
  /** What receiving booked for the goods (each receiving's date and rate). */
  receipts?: ReceiptValue[];
  /** Prepayments applied, each at its locked rate. */
  prepayments?: LockedPrepayment[];
  /** Settings › Permissions: whether the acting role may change the rate
   *  (how far is the same for everyone: changeRate.ts, 5% / 10%). */
  canEditRate: boolean;
  /** A saved invoice: nothing changes here. */
  readOnly?: boolean;
  /** The saved invoice's rate (read-only mode). */
  savedRate?: { rate: number; rateType: RateType; rateDate: string; edited?: boolean; source?: string };
  /** A saved invoice that has posted: its configuration is read-only. */
  posted?: boolean;
  /** The vendor's invoice date: the FX variance says when the posting date
   *  is it (Eli's ruling, 26 Nov 2026: the posting date defaults to it). */
  vendorInvoiceDate?: string;
  /** Read-only: open the invoice's edit screen, where currency and rate change. */
  onEdit?: () => void;
  /** Change rate (2 Dec 2026): the invoice's change, if any. */
  rateChange?: InvoiceRateChange | null;
  /** The bill's source PO has its rate locked (3 Dec 2026): the bill takes
   *  the PO's rate, read-only, tagged "Locked on PO-xxxx". */
  poLock?: InvoicePoRateLock | null;
  /** Editable: write the choice back to the form. `rateChanged` is false
   *  when only the account changed (an edited invoice then keeps its rate).
   *  `rateChange`: Change rate's, null to clear it, undefined to keep it. */
  onSave?: (next: InvoiceCurrencyChoice & { rateChanged: boolean; rateChange?: InvoiceRateChange | null }) => void;
}

export function InvoiceCurrencyConfigDialog(props: InvoiceCurrencyConfigDialogProps) {
  const {
    open,
    onOpenChange,
    documentLabel,
    vendorDefault,
    total,
    source,
    value,
    rateDay,
    dateLabel,
    heldRate = null,
    pending = false,
    po,
    receipts = [],
    prepayments = [],
    canEditRate,
    readOnly = false,
    savedRate,
    posted = false,
    vendorInvoiceDate,
    onEdit,
    onSave,
    rateChange: savedChange = null,
    poLock = null,
  } = props;

  const [currency, setCurrency] = React.useState(value.currency);
  const [rateType, setRateType] = React.useState<RateType>(value.rateType);
  const [typed, setTyped] = React.useState<string | null>(value.typedRate);
  const [accountId, setAccountId] = React.useState(value.payFromAccount);
  // An edited invoice keeps its rate until the user takes the day's instead.
  const [releaseHeld, setReleaseHeld] = React.useState(false);
  // Change rate: why the rate changed, and optional proof.
  const [reason, setReason] = React.useState('');
  const [attachments, setAttachments] = React.useState<RateAttachment[]>([]);
  // The Rate change card, open when a change starts (11 Dec 2026).
  const [changeOpen, setChangeOpen] = React.useState(true);

  React.useEffect(() => {
    if (!open) return;
    setCurrency(value.currency);
    setRateType(value.rateType);
    setTyped(value.typedRate);
    setAccountId(value.payFromAccount);
    setReleaseHeld(false);
    setReason('');
    setAttachments([]);
    setChangeOpen(true);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const foreign = !isBaseCurrency(currency);
  const currencyChanged = currency !== value.currency;
  // A bill from a PO whose rate is locked takes the PO's rate; nothing about
  // the rate (or the currency it is for) changes here (3 Dec 2026).
  const poLocked = !!poLock && foreign && !pending && !currencyChanged;
  // A bill and the prepayments and pre-invoices applied to it are in one
  // currency (3 Dec 2026, as Sage Intacct and NetSuite enforce): with any
  // applied, another currency can't be saved.
  const currencyBlocked = !readOnly && currencyChanged && !pending && prepayments.length > 0
    ? sameCurrencyMessage(currency, prepayments.map((p) => p.paid?.currency ?? value.currency))
    : null;
  const sameRateChoice = !currencyChanged && rateType === value.rateType && (typed ?? null) === (value.typedRate ?? null);
  const useHeld = !readOnly && !!heldRate && sameRateChoice && !releaseHeld;
  // A posting date after today (2 Dec 2026): its rate isn't read yet, so the
  // rate field opens with today's rate, as an entered rate the user keeps or
  // changes. It's not a Change rate: no reason, no "Changed" tag, and anyone
  // editing the invoice can enter it. Still open for Eli: whether a future
  // posting date is allowed at all.
  const futureDay = !readOnly && foreign && !pending && !useHeld && !poLocked && rateNotReadYet(rateDay);
  /** Today's rate of the company's type: a future day's quote is today's. */
  const todaysRateText = (code: string) => {
    const r = docRateQuote(code, rateDay, COMPANY_RATE_TYPE).rate;
    return r != null ? String(r) : '';
  };
  // The rate the draft would carry, exactly as the form works it out.
  const quote: RateQuote = docRateQuote(currency, rateDay, rateType);
  const typedNum = typed != null && typed.trim() !== '' ? Number(typed) : null;
  const draftRate: number | null = readOnly && savedRate
    ? savedRate.rate
    : !foreign
      ? 1
      : poLocked && poLock
        ? poLock.rate
      : useHeld && heldRate
        ? heldRate.rate
        : rateType === 'corporate' && typed != null
          ? typedNum != null && typedNum > 0 ? typedNum : null
          : quote.rate;
  const draftType: RateType = poLocked ? 'mid' : readOnly && savedRate ? savedRate.rateType : useHeld && heldRate ? heldRate.rateType : rateType;
  const draftDate = poLocked && poLock ? poLock.rateDate : readOnly && savedRate ? savedRate.rateDate : useHeld && heldRate ? heldRate.rateDate : rateDay;
  const edited = poLocked
    ? false
    : readOnly
    ? !!savedRate?.edited
    : useHeld
      ? !!heldRate?.edited
      : futureDay || (rateType === 'corporate' && typedNum != null && typedNum !== quote.rate);
  const missing = !readOnly && foreign && !pending && draftRate == null;
  // No corporate rate on the day, and this role can't type one.
  const blockedNoRate = !readOnly && !useHeld && foreign && !pending && rateType === 'corporate' && !canEditRate && quote.rate == null;

  // A changed currency converts the invoice at the rate day's mid-market cross
  // rate when applied (as a PO converts its lines); shown converted here.
  const midOf = (code: string) => (isBaseCurrency(code) ? 1 : rateOn(code, rateDay, 'mid').rate ?? 1);
  const k = currencyChanged ? midOf(value.currency) / midOf(currency) : 1;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const shownTotal = r2(total * k);
  // Receivings and prepayments, read in the draft currency at the base
  // values they were booked at; a prepayment remembers what it was paid in.
  const draftReceipts = k === 1 ? receipts : receipts.map((r) => ({ ...r, amount: r2(r.amount * k), rate: r.rate / k }));
  const draftPrepayments: LockedPrepayment[] =
    k === 1
      ? prepayments
      : prepayments.map((p) => ({ ...p, amount: p.amount * k, rate: p.rate / k, paid: p.paid ?? { currency: value.currency, rate: p.rate } }));
  // From a PO whose rate is locked, receiving booked at that rate too: no
  // FX variance (11 Dec 2026).
  const variance = foreign && draftRate != null && !pending
    ? fxVarianceOf({ currency, invoiceRate: draftRate, invoiceDate: draftDate, receipts: draftReceipts, prepayments: draftPrepayments, lockedRate: poLocked && poLock ? poLock.rate : null })
    : null;
  const shownVariance = variance && !variance.rateLocked ? variance : null;
  const prepaid = Math.min(shownTotal, r2(draftPrepayments.reduce((s, p) => s + p.amount, 0)));
  const rest = Math.max(0, r2(shownTotal - prepaid));

  // You pay: any bank or cash account, base-currency ones first (payFrom.ts).
  const accounts = payFromAccountsFor(currency);
  const effectiveAccountId = eligiblePayFromId(accountId, currency);
  const amountRate = draftRate ?? rateOn(currency, rateDay, 'mid').rate ?? 1;
  const restBase = toBase(rest, amountRate);

  const accountChanged = effectiveAccountId !== value.payFromAccount;
  const rateChanged = !sameRateChoice || (releaseHeld && !!heldRate);
  const dirty = !readOnly && (rateChanged || accountChanged);

  // Change rate against what the invoice has: anything but the company rate
  // is a change for this invoice, which needs a reason, warns from 5% off
  // the day's daily market rate and is blocked past 10%.
  const entered = rateType === 'corporate' && typed != null;
  const rateDirty = !readOnly && !pending && foreign && rateChanged && !currencyChanged && !poLocked;
  const changedDraft = futureDay || poLocked ? false : rateDirty ? entered || rateType !== COMPANY_RATE_TYPE : !!savedChange;
  const needsReason = rateDirty && changedDraft;
  const midOnDay = foreign ? rateOn(currency, draftDate, 'mid').rate : null;
  // A future day's daily market rate is today's, so this also checks an
  // entered rate for a future posting date against today's.
  const variancePct = (changedDraft || futureDay) && draftRate != null && midOnDay ? ((draftRate - midOnDay) / midOnDay) * 100 : null;
  // 5% / 10% (3 Dec 2026): a changed rate warns from 5% off the day's daily
  // market rate and can't be saved past 10%; a future day's entered rate
  // only warns.
  const limitCheck = rateChangeCheck(variancePct != null ? draftRate : null, midOnDay, { blocks: !futureDay });
  const pastLimit = limitCheck.level !== 'ok';
  const overLimit = rateDirty && limitCheck.level === 'block';
  const choice: RateChoice = entered ? 'entered' : rateType;
  const pickChoice = (c: RateChoice) => {
    setReleaseHeld(true);
    if (c === 'entered') {
      setRateType('corporate');
      setTyped((t) => t ?? (draftRate != null ? String(draftRate) : ''));
      return;
    }
    setRateType(c);
    setTyped(null);
  };
  const typedOk = !entered || (typedNum != null && typedNum > 0);
  // The rate the invoice had before the change: its kept rate, its typed one, or the day's.
  const fromRate =
    heldRate?.rate ??
    (value.rateType === 'corporate' && value.typedRate != null && Number(value.typedRate) > 0
      ? Number(value.typedRate)
      : docRateQuote(value.currency, rateDay, value.rateType).rate) ??
    0;
  const canSave = dirty && !missing && !blockedNoRate && typedOk && !overLimit && !currencyBlocked && (!needsReason || reason.trim() !== '');

  const save = () => {
    if (readOnly || !dirty) {
      onOpenChange(false);
      return;
    }
    if (!canSave) return;
    onSave?.({
      currency,
      rateType,
      typedRate: rateType === 'corporate' ? typed : null,
      payFromAccount: effectiveAccountId,
      rateChanged,
      rateChange: currencyChanged
        ? null
        : !rateDirty
          ? undefined
          : changedDraft
            ? {
                reason: reason.trim(),
                by: INVOICE_ACTOR,
                on: new Date().toISOString(),
                from: { rate: fromRate, label: rateLabel(value.rateType, value.rateType === 'corporate' && value.typedRate != null) },
                ...(attachments.length ? { attachments: attachments.map(({ name, size, type }) => ({ name, size, type })) } : {}),
              }
            : null,
    });
    onOpenChange(false);
  };

  const reset = () => {
    const def = source.kind === 'po' ? source.currency ?? value.currency : vendorDefault;
    setCurrency(def);
    setRateType(COMPANY_RATE_TYPE);
    setTyped(null);
    setAccountId(eligiblePayFromId(null, def));
    setReleaseHeld(true);
    setReason('');
    setAttachments([]);
  };

  // "Daily market rate · Open Exchange Rates", "Corporate rate · Set by
  // Ahtisham Ahmad · In effect since Apr 01, 2026" (Mahreen, 2026-11-20: the person, not
  // "Finance's corporate rate").
  const corporate = draftType === 'corporate' ? corporateRateOn(currency, draftDate) : undefined;
  const rateSource = poLocked && poLock
    ? `Locked on ${poLock.poNumber} · ${RATE_PROVIDER}`
    : draftType === 'mid'
      ? RATE_PROVIDER
      : edited
        ? 'Entered on this invoice'
        : corporate
          ? `Set by ${corporate.setBy} · In effect since ${formatRateDate(corporate.effectiveDate)}`
          : readOnly
            ? savedRate?.source ?? 'Corporate rate'
            : `No corporate rate for ${currency} on ${formatRateDate(draftDate)}`;
  const poCompare = po && !currencyChanged && draftRate != null && !pending && !poLocked ? po : null;
  // The rate kept on an edit, from before the date changed.
  const keptFromEarlier = !poLocked && useHeld && heldRate != null && heldRate.rateDate !== rateDay;
  // The configuration is read-only once the invoice posts; the rate itself
  // shows no lock (25 Nov 2026).
  const description = posted
    ? "This invoice is posted, so its currency configuration can't be changed."
    : readOnly
      ? onEdit
        ? 'Edit the invoice to change its currency configuration.'
        : "This invoice can't be changed now, so its currency configuration is read-only."
      : 'Changes here apply to this invoice only.';
  // Where the currency comes from: the PO's, else the vendor's.
  const defaultCurrency = source.kind === 'po' ? source.currency ?? value.currency : vendorDefault;
  const currencyHelper = currencyChanged
    ? `Changed from ${value.currency}. Saving converts every line at the ${formatRateDate(rateDay)} daily market rate.`
    : currency === defaultCurrency
      ? source.kind === 'po'
        ? "Defaults to the PO's currency."
        : "Defaults to the vendor's currency."
      : source.kind === 'po'
        ? `Changed from ${defaultCurrency}, the PO's currency.`
        : `Changed from ${vendorDefault}, the vendor's currency.`;
  // "Read on Nov 25, 2026" / "Effective from Apr 1, 2026" (25 Nov 2026: not
  // "Rate on posting date: …"; 27 Nov 2026: no time of day).
  const rateDateLine = poLocked && poLock ? `PO date ${formatRateDate(poLock.rateDate)}` : rateAsOfLine(draftType, draftDate, rateOn(currency, draftDate, 'corporate').effectiveDate, edited);

  // Receiving's side of the variance (Mahreen, 27 Nov 2026, 6c): one row per
  // receipt with its date, number, rate and amount in base (2 Dec 2026),
  // oldest first. A receipt's lines are one row. The part not prepaid only:
  // the prepaid part is left out of the FX variance (Mahad, 2 Dec 2026).
  const receiptRows = React.useMemo(() => {
    if (!shownVariance) return [];
    const groups = new Map<string, { grn?: string; date: string; rate: number; base: number }>();
    for (const l of shownVariance.rest) {
      const key = `${l.grnNumber ?? ''}|${l.date}|${l.rate}`;
      const g = groups.get(key) ?? { grn: l.grnNumber, date: l.date, rate: l.rate, base: 0 };
      g.base += l.base;
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.grn ?? '').localeCompare(b.grn ?? ''));
  }, [shownVariance]);
  // More than 3 receipts fold into "{count} receipts", which opens the list.
  const RECEIPTS_SHOWN = 3;
  const receiptsFold = receiptRows.length > RECEIPTS_SHOWN;
  const [receiptsOpen, setReceiptsOpen] = React.useState(false);
  React.useEffect(() => {
    if (open) setReceiptsOpen(false);
  }, [open]);
  const receiptsBase = receiptRows.reduce((s, r) => s + r.base, 0);
  const receiptRates = receiptRows.map((r) => r.rate);
  // No helper under the table (Mahad, 2 Dec 2026): it read "On $9,920.00,
  // the part not prepaid. A negative amount means this invoice costs more in
  // your base currency. Posts when the invoice posts."
  const receiptRow = (g: (typeof receiptRows)[number], i: number, nested = false) => (
    <tr key={`${g.grn ?? ''}-${g.date}-${g.rate}`} className={i > 0 || nested ? 'border-t border-[#F1F5F9]' : undefined} style={nested ? { backgroundColor: '#FCFDFE' } : undefined}>
      <td className={`py-2 align-top ${nested ? 'pl-8 pr-3' : 'px-3'}`}>
        <p className="text-[12px] text-slate-700" style={{ fontWeight: 500 }}>Received · {formatRateDate(g.date)}</p>
        {g.grn && <p className="text-[10.5px] text-slate-400">{g.grn}</p>}
      </td>
      <td className="px-3 py-2 text-[12px] text-slate-700 tabular-nums align-top whitespace-nowrap">1 {currency} = {shortBaseRate(g.rate)}</td>
      <td className="px-3 py-2 text-[12px] text-slate-700 tabular-nums text-right align-top whitespace-nowrap">{formatMoney(g.base, BASE_CURRENCY)}</td>
    </tr>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-[720px] p-0 gap-0 overflow-hidden !rounded-2xl border-0"
        style={{ boxShadow: '0 24px 48px -12px rgba(0,0,0,0.18), 0 0 0 1px rgba(0,0,0,0.05)' }}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="border-b border-[#EEF2F6] bg-white px-5 pt-4 pb-3">
          <div className="flex items-start gap-2.5 pr-6">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md" style={{ backgroundColor: '#EFF6FF' }}>
              <Settings2 className="h-4 w-4" style={{ color: '#0A77FF' }} />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-slate-900" style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3 }}>
                Currency configuration
              </DialogTitle>
              <DialogDescription className="text-slate-500" style={{ fontSize: 12, marginTop: 4, lineHeight: 1.5 }}>
                {description}
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="px-5 py-4 space-y-4 max-h-[70vh] overflow-y-auto" style={{ backgroundColor: '#FAFBFC' }}>
          <Section label="Vendor invoiced" tip={currencyBlocked ? undefined : currencyHelper}>
            <AmountRow
              amount={shownTotal}
              code={currency}
              sideWidth={248}
              side={
                readOnly ? (
                  <LockedCurrency code={currency} note="The currency this invoice was entered in. Edit the invoice to change it." />
                ) : poLocked && poLock ? (
                  <LockedCurrency code={currency} note={`${poLock.poNumber}'s rate is locked, so the invoice stays in ${currency}, the PO's currency.`} />
                ) : (
                  <CurrencyPicker
                    value={currency}
                    onChange={(c) => {
                      setCurrency(c);
                      if (rateNotReadYet(rateDay) && !pending && !isBaseCurrency(c)) {
                        setRateType('corporate');
                        setTyped(todaysRateText(c));
                      } else setTyped(null);
                    }}
                    ariaLabel="Vendor invoiced currency"
                    className="!mt-0 !h-10"
                  />
                )
              }
            />
            {/* The helper line is the (i) tooltip now (11 Dec 2026); a currency
                that can't be saved still says so in view. */}
            {currencyBlocked && <Notice tone="red" role="alert" title={currencyBlocked} />}
          </Section>

          {/* Each prepayment at the rate it was paid at (Mahreen, 2026-11-20),
              then what's left to pay: one box under Vendor invoiced (25 Nov
              2026 layout). */}
          {foreign && !pending && draftPrepayments.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
              {draftPrepayments.map((p, i) => (
                <div key={`${p.invoiceNumber}-${i}`} className={i > 0 ? 'mt-2' : ''}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[12px] text-slate-700">Prepayment {p.invoiceNumber}</span>
                    <span className="text-[12px] tabular-nums text-violet-700" style={{ fontWeight: 600 }}>
                      −{formatMoney(p.amount, currency)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed tabular-nums">
                    Deducted at its paid rate: 1 {p.paid?.currency ?? currency} = {shortBaseRate(p.paid?.rate ?? p.rate)}
                    {p.rateDate ? `, ${formatRateDate(p.rateDate)}` : ''}
                  </p>
                </div>
              ))}
              <div className="mt-2 pt-2 border-t border-[#EEF2F6] flex items-center justify-between gap-3">
                <span className="text-[12px] text-slate-800" style={{ fontWeight: 600 }}>Total due</span>
                <span className="text-[12px] tabular-nums text-slate-800" style={{ fontWeight: 600 }}>{formatMoney(rest, currency)}</span>
              </div>
            </div>
          )}

          <Section label="You pay in">
            <PayFromAccountPicker
              value={effectiveAccountId}
              accounts={accounts}
              onChange={setAccountId}
              readOnly={readOnly}
              documentCurrency={currency}
              ariaLabel="You pay in account"
            />
          </Section>

          {/* No Base equivalent here (2 Dec 2026, as Purchase Orders has it):
              the base amount shows in the invoice's Currency information and
              on the invoices list. */}

          {foreign && (
            <Section
              label="Exchange rate"
              right={
                /* Changed for this invoice, then Compare rates (the rate type
                   shows once, in the card; 11 Dec 2026). */
                <span className="inline-flex items-center gap-1">
                  {!pending && changedDraft && <ChangedRateTag tip={!rateDirty && savedChange ? changeTip(savedChange) : undefined} />}
                  <CompareRatesLink currency={currency} selected={draftType} />
                </span>
              }
            >
              {pending ? (
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  A pre-invoice takes its rate when it's paid.
                  {quote.rate != null && rateType === 'mid' ? ` Today's daily market rate is ${rateSentence(currency, quote.rate)}.` : ''}
                </p>
              ) : (
                <>
                  {/* The rate card (11 Dec 2026, as Purchase Orders has it): the
                      type once, with "Rate locked" from a locked PO; the rate one
                      way; what is due in the base currency under it; then the
                      source and the date on one line. */}
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] min-w-0">
                      <span className="inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: edited ? '#475569' : RATE_HEX[draftType] }} />
                      <span className="shrink-0" style={{ color: edited ? '#475569' : RATE_HEX[draftType], fontWeight: 600 }}>{edited ? 'Custom rate' : RATE_TYPE_LABEL[draftType]}</span>
                      {poLocked && poLock && (
                        <span className="ml-auto inline-flex items-center gap-1.5">
                          {/* Receiving took the locked rate too: no FX variance (11 Dec 2026). */}
                          <InfoTip label="About the locked rate">
                            Receiving and this invoice both use {poLock.poNumber}'s locked rate, so there is no FX variance.
                          </InfoTip>
                          <PoLockedRateTag poNumber={poLock.poNumber} tip={poLockTip(poLock, currency)} />
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 text-[12px] text-slate-700 tabular-nums leading-5" style={{ fontWeight: 500 }}>
                      {draftRate != null ? <>1 {currency} = {shortBaseRate(draftRate)}</> : <span className="text-slate-400" style={{ fontWeight: 400 }}>No rate yet</span>}
                    </div>
                    {draftRate != null && rest > 0 && (
                      <div className="text-[12px] text-slate-500 tabular-nums leading-5">
                        {prepaid > 0.004 ? 'Total due' : 'Invoice total'} in {BASE_CURRENCY}:{' '}
                        <span className="text-slate-700" style={{ fontWeight: 500 }}>
                          {rateNotReadYet(draftDate) && !edited ? '≈ ' : ''}
                          {formatMoney(restBase, BASE_CURRENCY)}
                        </span>
                        {rateNotReadYet(draftDate) && !edited && (
                          <span className="inline-flex align-middle ml-1.5">
                            <InfoTip label="About this estimate">{futureRateNote(draftDate)}</InfoTip>
                          </span>
                        )}
                      </div>
                    )}
                    <div className="mt-1.5 flex items-center gap-1.5 flex-wrap text-[10.5px] text-slate-400 tabular-nums">
                      <span>
                        {/* A custom rate's date line already says it was entered here. */}
                        {!edited && (
                          <>
                            {linkProvider(poLocked ? RATE_PROVIDER : rateSource)}
                            {' · '}
                          </>
                        )}
                        {rateDateLine}
                      </span>
                      {poCompare && draftRate != null && (
                        <>
                          <span>·</span>
                          <PoRateCompare currency={currency} invoiceRate={draftRate} invoiceDate={draftDate} po={poCompare} />
                        </>
                      )}
                    </div>
                  </div>
                  {keptFromEarlier && heldRate && (
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      The invoice keeps its rate from {formatRateDate(heldRate.rateDate)}.{' '}
                      <button
                        type="button"
                        onClick={() => setReleaseHeld(true)}
                        className="text-primary hover:underline cursor-pointer"
                        style={{ fontWeight: 600 }}
                      >
                        Use {formatRateDate(rateDay)}'s rate
                      </button>
                    </p>
                  )}
                  {/* Change rate as radio cards (11 Dec 2026), only for a role
                      allowed to change an invoice's rate (2 Dec 2026). From a
                      locked PO they show, off, saying why. */}
                  {!readOnly && (poLocked || (canEditRate && !currencyChanged && !futureDay)) && (
                    <div className="space-y-1.5 pt-1">
                      <span className="flex items-center gap-1.5 text-[12px] text-slate-600" style={{ fontWeight: 500 }}>
                        Change rate
                        <InfoTip label="About changing the rate">{changeRateTip('invoice')}</InfoTip>
                      </span>
                      <ChangeRateRadios
                        currency={currency}
                        rateDate={poLocked && poLock ? poLock.rateDate : rateDay}
                        choice={poLocked ? 'mid' : choice}
                        onPick={pickChoice}
                        disabledTip={poLocked && poLock ? `This invoice uses the rate locked on ${poLock.poNumber}. It can't be changed here.` : null}
                      />
                    </div>
                  )}
                  {futureDay && <Notice title={futureRateWarning(rateDay)} />}
                  {entered && !readOnly && (futureDay || (canEditRate && !currencyChanged)) && (
                    <label className="flex items-center gap-2 text-[12px] text-slate-600">
                      <span className="shrink-0 tabular-nums">1 {currency} = {moneyPrefix(BASE_CURRENCY)}</span>
                      <input
                        inputMode="decimal"
                        value={typed ?? ''}
                        onChange={(e) => setTyped(e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1'))}
                        aria-label={`Rate, ${BASE_CURRENCY} per 1 ${currency}`}
                        className="h-8 w-[140px] px-2.5 rounded-md border border-border bg-white text-[12.5px] tabular-nums outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                      />
                    </label>
                  )}
                  {/* Past the limit, Save is off: always in view (11 Dec 2026). */}
                  {pastLimit && variancePct != null && limitCheck.level === 'block' && (
                    <Notice
                      tone="red"
                      role="alert"
                      title={`This rate is ${Math.abs(variancePct).toFixed(1)}% ${variancePct > 0 ? 'higher' : 'lower'} than the daily market rate, over your company’s ${RATE_CHANGE_BLOCK_PCT}% limit.`}
                    >
                      Enter a rate within the limit to save.
                    </Notice>
                  )}
                  {/* A future day's entered rate isn't a change: its warning stays in view. */}
                  {futureDay && pastLimit && variancePct != null && limitCheck.level === 'warn' && (
                    <Notice title={`This rate is ${Math.abs(variancePct).toFixed(1)}% ${variancePct > 0 ? 'higher' : 'lower'} than today's daily market rate.`}>
                      Check it before you save.
                    </Notice>
                  )}
                  {/* The warning, reason and documents in an accordion card (11
                      Dec 2026), as the Partners qualified-vendor cards. */}
                  {needsReason && (
                    <AccordionCard
                      id="invoice-rate-change"
                      icon={ArrowLeftRight}
                      tone="blue"
                      title="Rate change"
                      summary={changeRateTip('invoice')}
                      chip={attachments.length ? { text: `${attachments.length} attachment${attachments.length === 1 ? '' : 's'}`, tone: 'slate' } : null}
                      open={changeOpen}
                      onToggle={() => setChangeOpen((o) => !o)}
                    >
                      {pastLimit && variancePct != null && limitCheck.level === 'warn' && (
                        <Notice title={`This rate is ${Math.abs(variancePct).toFixed(1)}% ${variancePct > 0 ? 'higher' : 'lower'} than the daily market rate.`}>
                          Check it before you save.
                        </Notice>
                      )}
                      <ReasonAndDocs
                        id="invoice-rate-change"
                        reason={reason}
                        onReasonChange={setReason}
                        placeholder="Enter a reason..."
                        files={attachments}
                        onFilesChange={setAttachments}
                      />
                    </AccordionCard>
                  )}
                  {(blockedNoRate || (missing && !entered)) && (
                    <Notice
                      tone="red"
                      title={
                        blockedNoRate || (rateType === 'corporate' && quote.rate == null)
                          ? // Corporate rates are set only in Currency & Exchange Rates (1 Dec 2026).
                            `No corporate rate for ${currency} on ${formatRateDate(draftDate)}.`
                          : 'No rate for this date.'
                      }
                    >
                      {blockedNoRate || (rateType === 'corporate' && quote.rate == null)
                        ? 'Finance sets corporate rates in Currency & Exchange Rates; use the daily market rate.'
                        : undefined}
                    </Notice>
                  )}
                </>
              )}
            </Section>
          )}

          {/* Receiving to invoice, after the rate (25 Nov 2026 layout): what
              receiving booked, what the invoice posts, and the gap (Currency
              Touchpoints Map, Receiving 4). */}
          {shownVariance && (
            <Section label="FX variance">
              {/* Both rates and the posting date, so the sign explains itself
                  (Mahreen, 27 Nov 2026, 6c; Eli's ruling, 26 Nov 2026), in
                  Partners' table pattern (PaymentTermCurrencyTable): what
                  receiving booked for the part not prepaid, receipt by
                  receipt; what the invoice posts for it; then the variance.
                  The prepaid part is applied at its locked rate and makes no
                  variance (the split was taken out on 2 Dec 2026). */}
              {shownVariance.restForeign <= 0.004 ? (
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  The prepayment covers all the goods at the rate it was paid at, so there's no FX variance.
                </p>
              ) : (
              <div className="space-y-1.5 text-[12px] tabular-nums">
                <div className="rounded-xl border border-[#E8ECF1] bg-white overflow-hidden">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-[#FAFBFC] border-b border-[#E8ECF1]">
                        <th className="px-3 py-2 text-[11px] text-slate-500 text-left" style={{ fontWeight: 600 }}>Booked</th>
                        <th className="px-3 py-2 text-[11px] text-slate-500 text-left" style={{ fontWeight: 600 }}>Rate</th>
                        <th className="px-3 py-2 text-[11px] text-slate-500 text-right" style={{ fontWeight: 600 }}>In {BASE_CURRENCY}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {receiptsFold ? (
                        <>
                          <tr>
                            <td className="px-3 py-2 align-top">
                              <button
                                type="button"
                                onClick={() => setReceiptsOpen((o) => !o)}
                                aria-expanded={receiptsOpen}
                                className="group inline-flex items-start gap-1.5 text-left cursor-pointer"
                              >
                                <ChevronRight
                                  className={`w-3.5 h-3.5 mt-px shrink-0 text-slate-400 transition-transform group-hover:text-slate-600 ${receiptsOpen ? 'rotate-90' : ''}`}
                                />
                                <span>
                                  <span className="block text-[12px] text-primary group-hover:underline underline-offset-2" style={{ fontWeight: 600 }}>
                                    {receiptRows.length} receivings
                                  </span>
                                  <span className="block text-[10.5px] text-slate-400">
                                    {formatRateDate(receiptRows[0].date)} to {formatRateDate(receiptRows[receiptRows.length - 1].date)}
                                  </span>
                                </span>
                              </button>
                            </td>
                            <td className="px-3 py-2 text-[12px] text-slate-700 tabular-nums align-top whitespace-nowrap">
                              {Math.min(...receiptRates) === Math.max(...receiptRates) ? (
                                <>1 {currency} = {shortBaseRate(receiptRates[0])}</>
                              ) : (
                                <>
                                  1 {currency} = {shortBaseRate(Math.min(...receiptRates))} to {shortBaseRate(Math.max(...receiptRates))}
                                </>
                              )}
                            </td>
                            <td className="px-3 py-2 text-[12px] text-slate-700 tabular-nums text-right align-top whitespace-nowrap">
                              {formatMoney(receiptsBase, BASE_CURRENCY)}
                            </td>
                          </tr>
                          {receiptsOpen && receiptRows.map((g, i) => receiptRow(g, i, true))}
                        </>
                      ) : (
                        receiptRows.map((g, i) => receiptRow(g, i))
                      )}
                      {shownVariance.restForeign > 0.004 && (
                        <tr className="border-t border-[#E8ECF1]">
                          <td className="px-3 py-2 text-[12px] text-slate-700" style={{ fontWeight: 500 }}>
                            Invoiced · {dateLabel ? `${dateLabel.charAt(0).toUpperCase()}${dateLabel.slice(1)} ` : ''}{formatRateDate(draftDate)}
                          </td>
                          <td className="px-3 py-2 text-[12px] text-slate-700 tabular-nums whitespace-nowrap">1 {currency} = {shortBaseRate(shownVariance.invoiceRate)}</td>
                          <td className="px-3 py-2 text-[12px] text-slate-700 tabular-nums text-right whitespace-nowrap">{formatMoney(shownVariance.restAtInvoice, BASE_CURRENCY)}</td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#FAFBFC] border-t border-[#E8ECF1]">
                        <td colSpan={2} className="px-3 py-2 text-[12px] text-slate-800" style={{ fontWeight: 600 }}>
                          <span className="inline-flex items-center gap-1">
                            FX variance
                            <Tooltip delayDuration={200}>
                              <TooltipTrigger asChild>
                                <span tabIndex={0} className="inline-flex cursor-help text-slate-400 hover:text-slate-600" aria-label="What is FX variance?">
                                  <Info className="w-3 h-3" />
                                </span>
                              </TooltipTrigger>
                              <TooltipContent side="top" className="max-w-[260px] text-[11px] z-[300]">
                                {INVOICE_FX_VARIANCE_TITLE}
                              </TooltipContent>
                            </Tooltip>
                          </span>
                          {/* Its own account, apart from payment gains and losses (3 Dec 2026). */}
                          <span className="block text-[10.5px] text-slate-400" style={{ fontWeight: 400 }}>Posts to {FX_VARIANCE_ACCOUNT_LABEL}</span>
                        </td>
                        {/* Signed again (2 Dec 2026): the line that said which
                            way ("This invoice costs more…") was removed. */}
                        <td className="px-3 py-2 text-[12px] tabular-nums text-right whitespace-nowrap" style={{ fontWeight: 700, color: varianceHex(shownVariance.amount) }}>
                          {signedVariance(shownVariance.amount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
              )}
            </Section>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#EEF2F6] bg-white px-5 py-3">
          {/* Reset as Purchase Orders has it: always there, off when read-only. */}
          <button
            type="button"
            onClick={reset}
            disabled={readOnly}
            className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500 hover:text-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            style={{ fontWeight: 500 }}
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-4 text-[12.5px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:border-slate-300 cursor-pointer"
            >
              {readOnly ? 'Close' : 'Cancel'}
            </button>
            {/* A saved invoice that still allows edits opens Edit Invoice,
                where its currency configuration changes. */}
            {readOnly && onEdit && !posted && (
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onEdit();
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[12.5px] font-semibold text-white transition-colors cursor-pointer"
                style={{ backgroundColor: '#0A77FF' }}
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit Invoice
              </button>
            )}
            {!readOnly && (
              <button
                type="button"
                onClick={save}
                disabled={!canSave}
                className="inline-flex h-9 items-center rounded-lg px-4 text-[12.5px] font-semibold text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                style={{ backgroundColor: '#0A77FF' }}
              >
                Save
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
