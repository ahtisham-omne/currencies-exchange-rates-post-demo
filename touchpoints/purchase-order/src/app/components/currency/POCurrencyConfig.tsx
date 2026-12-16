import * as React from "react";
import { ArrowLeftRight, Banknote, Check, ChevronDown, Landmark, Lock, LockOpen, RotateCcw, Settings2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { FONT } from "../designTokens";
import { computePOPricing } from "../poOrderPricing";
import { isPORateLocked, setPORateLock, withPOCurrency, type POCurrencyChoice, type PurchaseOrderData } from "../poStore";
import { BASE_CURRENCY, isBaseCurrency } from "@/app/currency/currencies";
import {
  accountLine,
  getCompanyAccount,
  payFromAccountsFor,
  resolvePayFrom,
  vendorPayFrom,
  type CompanyAccount,
} from "@/app/currency/companyAccounts";
import { formatMoney, formatRate, formatRateDate, moneyPrefix, rateSentence } from "@/app/currency/money";
import {
  COMPANY_RATE_CHANGE_REASON_REQUIRED,
  COMPANY_RATE_LOCKING_ENABLED,
  COMPANY_RATE_TYPE,
  PAY_FROM_ESTIMATE_NOTE,
  PO_RATE_BLOCK_LIMIT_PCT,
  PO_RATE_VARIANCE_LIMIT_PCT,
  localTodayIso,
  payFromCross,
  poFx,
  poRateLabel,
  vendorCurrency,
  type PORateChange,
  type PORateLock,
  type PayFromCross,
  type PoFx,
} from "@/app/currency/poFx";
import { RATES_READ_ON, RATE_PROVIDER, RATE_TYPE_LABEL, rateOn, toBase, type RateType } from "@/app/currency/rates";
import { CurrencyPill } from "./CurrencyChip";
import { ChangedRateTag, CurrencyBlock, LockChip, RateTypeChip, blockRateShort, blockRateText, withCode, type CurrencyBlockRow } from "./CurrencyBlock";
import { useCan } from "../poPermissions";
import type { RateAttachment } from "./RateAttachments";
import { CompareRatesLink } from "./CompareRates";
import { linkProvider } from "./ProviderLink";
import { CurrencyPicker, POCurrencyConfirmDialog, RateTypeToggle, type POCurrencyChange } from "./POCurrencyFields";
import { AccordionCard, InfoTip, Notice, ReasonAndDocs, RateLockFields, RateLockedTag, rateLockFrozen } from "./RateLock";

export { RateTypeChip } from "./CurrencyBlock";

/** Under an amount paid from an account in a third currency (now kept in poFx). */
export { PAY_FROM_ESTIMATE_NOTE };

/* ── The PO's currency: Order Summary block and Currency Configuration ──
 * Ported from the earlier Purchase Orders touchpoint (POSummaryRateBadge,
 * POCurrencyConfigModal) onto the redesign's currency model, then laid out
 * as the Currency Touchpoints Map draws it (Purchase Orders 3–4, 24 Nov):
 *  - "Vendor receives": the PO's currency, the vendor's by default (spec 4.2).
 *    Changing it converts every line at the PO date's rates, after the same
 *    confirmation the redesign shows (POCurrencyConfirmDialog).
 *  - "You pay in": the company bank or cash account the PO is paid from, in
 *    any currency (companyAccounts): the vendor's default unless chosen on
 *    the PO, else 1010 (27 Nov 2026). Paying from a base account, the amount
 *    is the base total at the PO's rate.
 *  - The rate: the PO date's, the daily market rate (read-only) or
 *    corporate (finance's, set only in Currency & Exchange Rates and never
 *    typed here, 1 Dec 2026). Unlocked while
 *    the PO is a Draft or Sent; it locks when the PO is confirmed
 *    (isPORateLocked), and then the configuration is read-only.
 * Every change goes through the page's edit guard and version history. */

const RATE_HEX: Record<RateType, string> = { mid: "#7C3AED", corporate: "#B45309" };

/** What the PO's lock chip says on hover. */
export function poLockTitle(po: Pick<PurchaseOrderData, "confirmationDate">, locked: boolean): string {
  if (!locked) return "Locks when the PO is confirmed";
  return po.confirmationDate
    ? `Locked when the PO was confirmed on ${formatRateDate(po.confirmationDate)}`
    : "Locked when the PO was confirmed";
}

/* ── Order Summary: CURRENCY ───────────────────────────────────────── */

/** Under an estimate in base: today's rate, or the day of the PO's rate when
 *  it was taken on another day (the PO's base equivalent is at the PO's rate). */
const baseEstimateNote = (rateDate: string) =>
  rateDate.slice(0, 10) === localTodayIso() ? "Estimate at today's rate" : `Estimate at the rate of ${formatRateDate(rateDate)}`;

/* Paid from an account in a third currency (Mahreen, 27 Nov 2026, PO-4): what
 * the vendor receives with its currency chip, the account, the estimate in
 * the account's currency, the one rate that changes hands (USD to CAD, today's)
 * with its type under it, then the base equivalent as one estimate line. No
 * rates through the base currency (removed 25 Nov). */
function crossRows(fx: PoFx, total: number, base: number, account: CompanyAccount, cross: PayFromCross): CurrencyBlockRow[] {
  const today = formatRateDate(localTodayIso());
  const crossTip =
    fx.rateType === "mid"
      ? `Today's ${RATE_TYPE_LABEL.mid.toLowerCase()}, ${today} · ${RATE_PROVIDER}. Your bank uses its own rate when you pay.`
      : `From today's corporate rates, ${today}, or the ${RATE_TYPE_LABEL.mid.toLowerCase()} where none is set. Your bank uses its own rate when you pay.`;
  return [
    {
      label: "Vendor receives",
      code: fx.currency,
      value: (
        <>
          <span className="truncate">{formatMoney(total, fx.currency)}</span>
          <CurrencyPill code={fx.currency} />
        </>
      ),
    },
    { label: "You pay in", code: account.currency, value: <span className="truncate">{accountLine(account)}</span> },
    { label: "You pay", code: cross.account, value: approxValue(cross.amount, cross.account) },
    {
      label: "Exchange rate",
      code: cross.to,
      value: <span className="whitespace-nowrap">{blockRateShort(cross.from, cross.shown, cross.to)}</span>,
      // The rate type of a base-currency PO's cross rate isn't the PO's to show.
      sub: fx.isBase ? (
        PAY_FROM_ESTIMATE_NOTE
      ) : (
        <Tooltip delayDuration={200}>
          <TooltipTrigger asChild>
            <span className="cursor-help inline-flex">
              <RateTypeChip type={fx.rateType} />
            </span>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-[240px] text-[11px]">
            {crossTip}
          </TooltipContent>
        </Tooltip>
      ),
    },
    ...(fx.isBase
      ? []
      : [{ label: "Base equivalent", code: BASE_CURRENCY, value: approxValue(base, BASE_CURRENCY), sub: baseEstimateNote(fx.rateDate) }]),
  ];
}

/** "≈ ₨47,278.77": an estimate in Currency information, without the code
 *  after it (1 Dec 2026). */
const approxValue = (amount: number, code: string) => <span className="truncate">≈ {formatMoney(amount, code)}</span>;

/** The Changed for this PO hover: who changed the rate, when, from what,
 *  and why (2 Dec 2026). */
export function changeTip(change: PORateChange): React.ReactNode {
  return (
    <span className="block space-y-1">
      <span className="block">
        Changed by {change.by} on {formatRateDate(change.on)}, from {change.from.label.toLowerCase()} {formatRate(change.from.rate)}.
      </span>
      {change.reason && <span className="block">Reason: {change.reason}</span>}
      {!!change.attachments?.length && <span className="block">Attachments: {change.attachments.map((a) => a.name).join(", ")}</span>}
    </span>
  );
}

export function POCurrencySummary({ po, total, onViewConfig }: { po: PurchaseOrderData; total: number; onViewConfig: () => void }) {
  const fx = poFx(po);
  const account = resolvePayFrom(fx.currency, po.payFromAccount, po.settlementCurrency, po.vendor.name);
  const locked = isPORateLocked(po);
  const base = toBase(total, fx.rate);
  // Paid from an account in a third currency (25 Nov 2026): the estimate in
  // that currency and the direct rate; the base currency only as the base
  // equivalent.
  const cross = payFromCross(fx, account.currency, total);

  // The PO's own rate (same-currency and base-currency accounts): the PO date's.
  const poRateTip = fx.entered
    ? `Entered on this PO (${formatRateDate(fx.rateDate)}, the PO date)`
    : fx.rateType === "mid"
      ? `The ${RATE_TYPE_LABEL.mid.toLowerCase()} on ${formatRateDate(fx.rateDate)}, the PO date · ${RATE_PROVIDER}`
      : `Finance's corporate rate in effect on ${formatRateDate(fx.rateDate)}, the PO date`;

  // Currency information (25 Nov 2026): what the vendor receives, the
  // account you pay from (1 Dec 2026: "1010 · JPMorgan Operating · PKR"),
  // the base figure and the exchange rate with its type. Paid from a
  // base-currency account the base figure is what you pay, so it reads
  // "You pay ≈ ₨47,278.77"; from an account in the vendor's currency it is
  // the "Base equivalent".
  const rows: CurrencyBlockRow[] = cross
    ? crossRows(fx, total, base, account, cross)
    : [
        { label: "Vendor receives", code: fx.currency, amount: total },
        { label: "You pay in", code: account.currency, value: <span className="truncate">{accountLine(account)}</span> },
        isBaseCurrency(account.currency)
          ? { label: "You pay", code: BASE_CURRENCY, value: approxValue(base, BASE_CURRENCY) }
          : { label: "Base equivalent", code: BASE_CURRENCY, value: approxValue(base, BASE_CURRENCY) },
      ];

  return (
    <div className="border-t border-muted pt-3 mt-3">
      <CurrencyBlock
        isBase={fx.isBase && !cross}
        rateType={cross ? undefined : fx.rateType}
        rateEntered={fx.entered}
        rateTag={
          !cross && ((fx.changed && po.rateChange) || po.rateLock?.locked) ? (
            <>
              {fx.changed && po.rateChange && <ChangedRateTag tip={changeTip(po.rateChange)} />}
              {/* Lock rate (3 Dec 2026): who, when and why on hover. */}
              {po.rateLock?.locked && <RateLockedTag lock={po.rateLock} />}
            </>
          ) : null
        }
        rate={cross ? null : { code: fx.currency, rate: fx.rate }}
        rateTypeTip={poRateTip}
        lock={{ locked, title: poLockTitle(po, locked) }}
        rows={rows}
        footer={
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onViewConfig}
              className="mt-1 w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-lg border border-border bg-white text-[12px] text-primary hover:bg-primary/5 hover:border-primary/30 transition-colors cursor-pointer"
              style={{ fontWeight: 500 }}
            >
              <Settings2 className="w-3.5 h-3.5" />
              Configure currency
            </button>
          </div>
        }
      />
    </div>
  );
}

/* ── Currency Configuration ────────────────────────────────────────── */

function Section({ label, tip, children }: { label: string; tip?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <p className="flex items-center gap-1.5 text-[12px] text-slate-700" style={{ fontWeight: 600 }}>
        {label}
        {/* The section's copy in a tooltip (11 Dec 2026). */}
        {tip && <InfoTip>{tip}</InfoTip>}
      </p>
      {children}
    </section>
  );
}

/** The amount (read-only) beside what it's in: a currency, or an account. */
function AmountRow({ amount, code, approx, picker }: { amount: number; code: string; approx?: boolean; picker: React.ReactNode }) {
  return (
    <div className="flex items-stretch gap-2">
      <div
        className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center text-[15px] text-slate-500 tabular-nums cursor-default select-none"
        style={{ fontWeight: 500 }}
        aria-readonly="true"
      >
        <span className="truncate">
          {approx ? "≈ " : ""}
          {formatMoney(amount, code)}
        </span>
      </div>
      <div className="w-[248px] shrink-0">{picker}</div>
    </div>
  );
}

const PICKER = "h-10 w-full rounded-md px-2.5 flex items-center gap-1.5 text-[12px]";

/** "🏛 1010 · JPMorgan Operating [PKR] ▾" (Mahreen, 27 Nov 2026, PO-2): one
 *  dropdown of the company's bank and cash accounts, each with its currency
 *  chip, the vendor's default first and tagged "From vendor". The account
 *  sets the currency you pay in; there is no separate currency choice. No
 *  balances (5e, waiting on Nophil). */
function PayFromPicker({
  value,
  currency,
  vendorName,
  onPick,
  disabled,
}: {
  value: string;
  /** The PO's currency (as drafted in the dialog). */
  currency: string;
  /** The PO's vendor, whose default account leads the list. */
  vendorName: string;
  onPick: (accountId: string) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const accounts = payFromAccountsFor(currency, vendorName);
  const vendorDefault = vendorPayFrom(vendorName).id;
  const current = getCompanyAccount(value) ?? accounts[0];
  const AccountIcon = current.type === "cash" ? Banknote : Landmark;
  const body = (
    <span className="flex items-center gap-1.5 min-w-0">
      <AccountIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      <span className="truncate text-slate-700" style={{ fontWeight: 500 }}>{current.label}</span>
      <CurrencyPill code={current.currency} party="Account" />
    </span>
  );
  if (disabled) {
    return (
      <div className={`${PICKER} border border-slate-200 bg-slate-50 cursor-not-allowed`} aria-label="Pay from account">
        {body}
        <Lock className="w-3 h-3 text-slate-300 shrink-0 ml-auto" />
      </div>
    );
  }
  return (
    // Modal: inside the dialog, the list wouldn't scroll by wheel otherwise.
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Pay from account"
          className={`${PICKER} bg-white border border-border hover:border-primary/45 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none justify-between cursor-pointer transition-colors`}
        >
          {body}
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[320px] p-0 rounded-lg z-[200]"
        style={{ fontFamily: FONT }}
      >
        <div className="max-h-[280px] overflow-y-auto py-1" role="listbox" aria-label="Pay from account">
          {accounts.map((a) => {
            const selected = a.id === current.id;
            return (
              <button
                key={a.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  setOpen(false);
                  if (!selected) onPick(a.id);
                }}
                className={`w-full flex items-center gap-2 px-3 py-1.5 text-left text-[12px] cursor-pointer transition-colors ${
                  selected ? "bg-primary/[0.06] text-primary" : "hover:bg-slate-50 text-foreground"
                }`}
              >
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate" style={{ fontWeight: 600 }}>{a.label}</span>
                    <CurrencyPill code={a.currency} party="Account" />
                  </span>
                  <span className="block truncate text-[10.5px] text-slate-400" style={{ fontWeight: 400 }}>
                    {a.type === "cash" ? "Cash on hand" : `${a.bankName} ••${a.accountMask}`}
                  </span>
                </span>
                {a.id === vendorDefault && (
                  <span className="shrink-0 text-[10px] text-slate-400" style={{ fontWeight: 500 }}>
                    From vendor
                  </span>
                )}
                {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Under the rate (25 Nov 2026): the day a daily market rate was read, or
 *  from when a corporate rate is in effect. A rate is read once a day and
 *  fixed for that date, so no time of day (Eli's ruling, 26 Nov 2026). */
export function rateAsOfLine(type: RateType, date: string, effectiveDate?: string | null, entered?: boolean): string {
  if (entered) return `Entered on this PO · effective from ${formatRateDate(date)}`;
  // A day still to come has today's read until its own.
  if (type === "mid") return `Read on ${formatRateDate(date.slice(0, 10) > RATES_READ_ON ? RATES_READ_ON : date)}`;
  return `Effective from ${formatRateDate(effectiveDate ?? date)}`;
}

/** The rate card (11 Dec 2026): the rate type once, here, with a "Locked"
 *  tag once the rate is locked; the rate, one way only; the PO total in the
 *  base currency under it; then the source and the date on one line. */
function RateCard({
  from,
  to,
  rate,
  type,
  entered = false,
  asOf,
  source,
  baseTotal,
  lock,
}: {
  from: string;
  /** A pair of two currencies (USD to CAD, 1 Dec 2026): "1 USD = C$1.3935".
   *  The base currency unless given. */
  to?: string;
  rate: number;
  type: RateType;
  /** A rate typed with Change rate: "Custom rate", in slate (11 Dec 2026). */
  entered?: boolean;
  /** The date part of the source line (rateAsOfLine), if any. */
  asOf?: string | null;
  /** Where the rate comes from, if anyone. */
  source?: string | null;
  /** The PO total in the base currency at this rate. */
  baseTotal?: { amount: number; approx: boolean } | null;
  /** The saved lock, for the "Locked" tag. */
  lock?: PORateLock | null;
}) {
  const sourceLine = [source, asOf].filter(Boolean) as string[];
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px]">
        <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ backgroundColor: entered ? "#475569" : RATE_HEX[type] }} />
        <span style={{ color: entered ? "#475569" : RATE_HEX[type], fontWeight: 600 }}>{entered ? "Custom rate" : RATE_TYPE_LABEL[type]}</span>
        {lock && (
          <span className="ml-auto inline-flex">
            <RateLockedTag lock={lock} label="Locked" />
          </span>
        )}
      </div>
      <div className="mt-1.5 text-[12px] text-slate-700 tabular-nums leading-5" style={{ fontWeight: 500 }}>
        {to ? <>1 {from} = {moneyPrefix(to)}{formatRate(rate)}</> : <>1 {from} = {formatRate(rate)} {BASE_CURRENCY}</>}
      </div>
      {baseTotal && (
        <div className="text-[12px] text-slate-500 tabular-nums leading-5">
          PO total in {BASE_CURRENCY}:{" "}
          <span className="text-slate-700" style={{ fontWeight: 500 }}>
            {baseTotal.approx ? "≈ " : ""}
            {formatMoney(baseTotal.amount, BASE_CURRENCY)}
          </span>
          {/* Unless the rate is locked, it is an estimate: said on hover (11 Dec 2026). */}
          {baseTotal.approx && (
            <span className="inline-flex align-middle ml-1.5">
              <InfoTip label="About this estimate">This rate is an estimate, so the PO total in {BASE_CURRENCY} may change.</InfoTip>
            </span>
          )}
        </div>
      )}
      {sourceLine.length > 0 && (
        <div className="mt-1.5 text-[10.5px] text-slate-400 tabular-nums">
          {sourceLine.map((part, i) => (
            <React.Fragment key={i}>
              {i > 0 && " · "}
              {part === source ? linkProvider(part) : part}
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Change rate (Mahad, 2 Dec 2026) ───────────────────────────────────
 * Every PO starts with the company's rate type. A user with the permission
 * "Change a PO's exchange rate" can change it on one PO: switch to the other
 * rate type, or type a rate. Either warns at 5% or more from the PO date's
 * daily market rate (a typed rate more than 10% away can't be used, 3 Dec
 * 2026), needs a reason when the company's settings say so (11 Dec 2026),
 * and the PO shows "Changed for this PO". Picking the company's rate type
 * again undoes it. */

/** What Change rate shows and offers (11 Dec 2026): "Daily market rate",
 *  "Corporate rate" and "Enter a rate", whichever is the company's. */
type RateChoice = RateType | "entered";

/** A rate of a type on the PO date. A corporate rate the PO date has none
 *  of (one dated before finance set any) is the one in effect today, so
 *  Change rate can always switch to it (2 Dec 2026). */
function poRateQuote(currency: string, rateDate: string, type: RateType) {
  const quote = rateOn(currency, rateDate, type);
  return type === "corporate" && quote.rate == null ? rateOn(currency, localTodayIso(), "corporate") : quote;
}

/** The Rate change tooltip (Mahreen, 11 Dec 2026), word for word: by the
 *  Change rate label, always in view, and on the Rate change card. */
const RATE_CHANGE_TIP = (
  <>
    <span className="block">Use a corporate rate or enter your own. Applies to this PO only.</span>
    <span className="block mt-1">IFRS and US GAAP require the exchange rate on the transaction date. Change it only to reflect the rate actually applied.</span>
  </>
);

/** Change rate as radio buttons (11 Dec 2026): Daily market rate, Corporate
 *  rate and Enter a rate side by side, each with its rate; the one in use is
 *  picked. Off while the rate is locked, saying why on hover. */
function ChangeRateRadios({
  currency,
  rateDate,
  choice,
  onPick,
  disabled,
}: {
  currency: string;
  rateDate: string;
  choice: RateChoice;
  onPick: (c: RateChoice) => void;
  disabled?: boolean;
}) {
  const mid = poRateQuote(currency, rateDate, "mid");
  const corporate = poRateQuote(currency, rateDate, "corporate");
  // Each option's subtext and hover (Mahreen, 11 Dec 2026), word for word:
  // the daily market rate with the day it was read, the corporate rate with
  // the month it's in effect for.
  const midDay = rateDate.slice(0, 10) > RATES_READ_ON ? RATES_READ_ON : rateDate;
  const corpMonth = new Date(`${(corporate.effectiveDate ?? corporate.date).slice(0, 10)}T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const options: { id: RateChoice; label: string; sub: string; tip: string; disabled?: boolean }[] = [
    {
      id: "mid",
      label: RATE_TYPE_LABEL.mid,
      sub: mid.rate != null ? `${blockRateShort(currency, mid.rate)} · ${formatRateDate(midDay)}` : "Not set",
      tip: `The market rate for this date, from ${RATE_PROVIDER}. Updated once a day.`,
    },
    {
      id: "corporate",
      label: RATE_TYPE_LABEL.corporate,
      sub: corporate.rate != null ? `${blockRateShort(currency, corporate.rate)} · ${corpMonth}` : "Not set",
      tip: "A rate your company sets for a period, such as a month.",
      disabled: corporate.rate == null,
    },
    { id: "entered", label: "Custom rate", sub: "Enter the rate you were given", tip: "Use a rate agreed with the vendor or quoted by your bank." },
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
              selected ? "border-primary bg-primary/[0.04] ring-1 ring-primary/20" : "border-slate-200 bg-white"
            } ${off ? "opacity-60 cursor-not-allowed" : selected ? "cursor-default" : "cursor-pointer hover:border-primary/45 hover:bg-slate-50/60"}`}
          >
            <span
              className={`mt-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${selected ? "border-primary" : "border-slate-300 bg-white"}`}
              aria-hidden
            >
              {selected && <span className="w-1.5 h-1.5 rounded-full bg-primary" />}
            </span>
            <span className="min-w-0">
              <span className={`block text-[12px] leading-tight truncate ${selected ? "text-primary" : "text-slate-700"}`} style={{ fontWeight: 600 }}>
                {o.label}
              </span>
              <span className="block text-[10.5px] text-slate-500 mt-0.5 tabular-nums truncate">{o.sub}</span>
            </span>
          </button>
          </span>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-[240px] text-[11px] leading-snug z-[300]">{o.tip}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
  if (!disabled) return group;
  return (
    <Tooltip delayDuration={150}>
      <TooltipTrigger asChild>
        <div tabIndex={0} className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20">{group}</div>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] text-[11px]">The rate is locked. Unlock it to change the rate or currency.</TooltipContent>
    </Tooltip>
  );
}

export function POCurrencyConfigDialog({
  po,
  open,
  onOpenChange,
  canEdit,
  onChange,
}: {
  po: PurchaseOrderData;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canEdit: boolean;
  onChange: (change: POCurrencyChange) => void;
}) {
  const fx = poFx(po);
  const vendorDefault = vendorCurrency(po.vendor.name);
  const savedAccount = resolvePayFrom(fx.currency, po.payFromAccount, po.settlementCurrency, po.vendor.name).id;
  // The configuration locks once the PO is confirmed; the exchange rate
  // shows no lock of its own anywhere (25 Nov 2026).
  const locked = isPORateLocked(po);
  const canChangeRate = useCan("po.change_exchange_rate");
  // Lock rate (3 Dec 2026): a locked rate can't be changed until it is
  // unlocked; locking or unlocking is open until the first receipt or bill.
  // Since 7 Dec 2026 a "Lock rate" checkbox here (Mahreen), saved with Save.
  const rateLocked = !!po.rateLock?.locked;
  const lockFrozen = rateLockFrozen(po);
  const [lockTicked, setLockTicked] = React.useState(rateLocked);
  const [lockReason, setLockReason] = React.useState("");
  const [lockFiles, setLockFiles] = React.useState<RateAttachment[]>([]);
  const [lockTried, setLockTried] = React.useState(false);

  const [currency, setCurrency] = React.useState(fx.currency);
  const [accountId, setAccountId] = React.useState(savedAccount);
  const [type, setType] = React.useState<RateType>(fx.rateType);
  // Change rate: a typed rate, and why the rate changed.
  const [entered, setEntered] = React.useState(fx.entered);
  const [rateText, setRateText] = React.useState<string | null>(fx.entered ? String(fx.rate) : null);
  const [reason, setReason] = React.useState("");
  // Optional proof for the change (Partners' attachments pattern).
  const [attachments, setAttachments] = React.useState<RateAttachment[]>([]);
  const [confirming, setConfirming] = React.useState(false);
  // Save is never disabled (16 Dec 2026): a missing rate or reason shows on
  // its field, in red, once Save is tried.
  const [changeTried, setChangeTried] = React.useState(false);
  // Change rate's and Lock rate's details as accordions (11 Dec 2026).
  // Each opens and closes on its own, so both can be open at once (16 Dec 2026).
  const [openDetails, setOpenDetails] = React.useState({ change: false, lock: false });
  const toggleDetails = (which: "change" | "lock") => setOpenDetails((cur) => ({ ...cur, [which]: !cur[which] }));

  React.useEffect(() => {
    if (!open) return;
    setCurrency(fx.currency);
    setAccountId(savedAccount);
    setType(fx.rateType);
    setEntered(fx.entered);
    setRateText(fx.entered ? String(fx.rate) : null);
    setReason("");
    setAttachments([]);
    setConfirming(false);
    setChangeTried(false);
    setLockTicked(rateLocked);
    setLockReason("");
    setLockFiles([]);
    setLockTried(false);
    setOpenDetails({ change: false, lock: false });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const corpQuote = poRateQuote(currency, fx.rateDate, "corporate");
  const midQuote = rateOn(currency, fx.rateDate, "mid");
  const foreign = !isBaseCurrency(currency);
  const sameCurrency = currency === fx.currency;
  // The rate the draft would use: the PO's own while nothing about it changes.
  const quotedRate = !foreign
    ? 1
    : sameCurrency && type === fx.rateType && !fx.entered
      ? fx.rate
      : type === "corporate"
        ? corpQuote.rate ?? midQuote.rate ?? 1
        : midQuote.rate ?? 1;
  const typedRate = rateText != null && Number(rateText) > 0 ? Number(rateText) : null;
  const rate = !foreign ? 1 : entered ? typedRate ?? fx.rate : quotedRate;
  const rateEdited = foreign && entered;

  // Preview totals in the draft currency.
  const previewPo = sameCurrency ? po : withPOCurrency(po, { currency, rateType: type, exchangeRate: rate });
  const vendorTotal = computePOPricing(previewPo).total;
  // The pay-from account (else the vendor's default, else 1010).
  const account = resolvePayFrom(currency, accountId, null, po.vendor.name);
  // An account in neither the base nor the drafted currency: the direct rate
  // and the estimate in the account's currency (25 Nov 2026).
  const cross = payFromCross({ currency, rate, rateType: type, rateDate: fx.rateDate }, account.currency, vendorTotal);
  // A corporate rate for the pair needs one on at least one side (the other takes its daily market rate).
  const crossCorporate =
    (!isBaseCurrency(currency) && rateOn(currency, localTodayIso(), "corporate").rate != null) ||
    rateOn(account.currency, localTodayIso(), "corporate").rate != null;

  const dirty =
    currency !== fx.currency ||
    account.id !== savedAccount ||
    (foreign && (type !== fx.rateType || entered !== fx.entered || Math.abs(rate - fx.rate) > 1e-9));

  // Change rate against what the PO has: anything but the company rate is a
  // change for this PO, which needs a reason and warns past the limit.
  const rateDirty = foreign && sameCurrency && !cross && (type !== fx.rateType || entered !== fx.entered || Math.abs(rate - fx.rate) > 1e-9);
  const changedDraft = rateDirty ? entered || type !== COMPANY_RATE_TYPE : fx.changed;
  // The reason only when the company's settings require one (11 Dec 2026);
  // the optional proof shows for any change.
  const changing = rateDirty && changedDraft;
  const needsReason = changing && COMPANY_RATE_CHANGE_REASON_REQUIRED;
  const variance = foreign && changedDraft && midQuote.rate ? ((rate - midQuote.rate) / midQuote.rate) * 100 : null;
  // 5% or more away warns; a typed rate more than 10% away can't be used (3 Dec 2026).
  const blocked = entered && variance != null && Math.abs(variance) > PO_RATE_BLOCK_LIMIT_PCT + 1e-9;
  const pastLimit = !blocked && variance != null && Math.abs(variance) >= PO_RATE_VARIANCE_LIMIT_PCT - 1e-9;
  const choice: RateChoice = entered ? "entered" : type;
  const pickChoice = (c: RateChoice) => {
    if (c === "entered") {
      setEntered(true);
      setRateText((t) => t ?? String(rate));
      return;
    }
    setEntered(false);
    setRateText(null);
    setType(c);
  };
  // Lock rate is never disabled by what else is picked here (Mahreen, 7 Dec
  // 2026): the rate type, a typed rate, the currency or the account can
  // change in the same Save, and the lock then holds the new rate. Only the
  // first receipt or bill (lockFrozen) ends it.
  // Only when the company has turned on rate locking (11 Dec 2026).
  const lockShown = foreign && COMPANY_RATE_LOCKING_ENABLED;
  const lockEditable = lockShown && !lockFrozen && canChangeRate && po.status !== "Cancelled";
  const lockDirty = lockEditable && lockTicked !== rateLocked;
  // Locking (not yet saved): its warning, reason and attachments.
  const lockDrafting = lockShown && lockTicked && !rateLocked;
  const wasChanging = React.useRef(false);
  const wasDrafting = React.useRef(false);
  React.useEffect(() => {
    if (changing && !wasChanging.current) setOpenDetails((cur) => ({ ...cur, change: true }));
    wasChanging.current = changing;
  }, [changing]);
  React.useEffect(() => {
    if (lockDrafting && !wasDrafting.current) setOpenDetails((cur) => ({ ...cur, lock: true }));
    wasDrafting.current = lockDrafting;
  }, [lockDrafting]);
  // A saved lock holds the rate and currency until it is unticked; a lock
  // being added doesn't.
  const rateHeld = rateLocked && lockTicked;
  // Change rate and Lock rate each have their own reason and documents.
  const lockInput = lockDirty
    ? {
        locked: lockTicked,
        reason: lockTicked ? lockReason : "",
        ...(lockTicked && lockFiles.length ? { attachments: lockFiles.map(({ name, size, type }) => ({ name, size, type })) } : {}),
      }
    : undefined;
  // Save stays on; what's missing shows on its field once Save is tried.
  const readOnly = !canEdit || locked;
  const rateMissing = entered && typedRate == null;
  const reasonMissing = needsReason && reason.trim() === "";
  const changeValid = !blocked && !reasonMissing && !rateMissing;

  const finish = (next: POCurrencyChoice, subject: string) => {
    onChange({ next, subject, lock: lockInput });
    onOpenChange(false);
  };

  const save = () => {
    // "Enter a rate." / "Enter a reason." only once Save is tried.
    const lockMissing = lockDirty && lockTicked && !lockReason.trim();
    const changeMissing = !readOnly && dirty && !changeValid;
    if (lockMissing || changeMissing) {
      if (lockMissing) setLockTried(true);
      if (changeMissing) setChangeTried(true);
      setOpenDetails((cur) => ({ change: cur.change || (changeMissing && reasonMissing), lock: cur.lock || lockMissing }));
      return;
    }
    // The lock alone (or on a PO whose configuration is read-only).
    if (lockInput && (readOnly || !dirty)) {
      setPORateLock(po.id, lockInput);
      onOpenChange(false);
      return;
    }
    if (readOnly || !dirty) {
      onOpenChange(false);
      return;
    }
    if (currency !== fx.currency) {
      setConfirming(true);
      return;
    }
    const rateChanged = foreign && (type !== fx.rateType || entered !== fx.entered || Math.abs(rate - fx.rate) > 1e-9);
    const rateChange: PORateChange | null | undefined = !rateDirty
      ? undefined
      : changedDraft
        ? {
            reason: reason.trim(),
            by: po.createdBy,
            on: new Date().toISOString(),
            from: { rate: fx.rate, label: poRateLabel(fx) },
            ...(attachments.length ? { attachments: attachments.map(({ name, size, type }) => ({ name, size, type })) } : {}),
          }
        : null;
    finish(
      { currency, rateType: type, exchangeRate: rate, rateEdited, payFromAccount: account.id, rateChange },
      rateChanged ? "Exchange rate" : "You pay",
    );
  };

  const reset = () => {
    // The vendor's default account (27 Nov 2026), else 1010.
    setAccountId(vendorPayFrom(po.vendor.name).id);
    // A locked rate (and so the currency) stays until it is unlocked.
    if (rateHeld) return;
    setCurrency(vendorDefault);
    setType(COMPANY_RATE_TYPE);
    setEntered(false);
    setRateText(null);
    setReason("");
    setAttachments([]);
  };

  return (
    <>
      <Dialog open={open && !confirming} onOpenChange={onOpenChange}>
        <DialogContent
          className="sm:max-w-[720px] p-0 gap-0 overflow-hidden !rounded-2xl border-0"
          style={{ fontFamily: FONT, boxShadow: "0 24px 48px -12px rgba(0,0,0,0.18), 0 0 0 1px rgba(0,0,0,0.05)" }}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <div className="border-b border-[#EEF2F6] bg-white px-5 pt-4 pb-3">
            <div className="flex items-start gap-2.5 pr-6">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md" style={{ backgroundColor: "#EFF6FF" }}>
                <Settings2 className="h-4 w-4" style={{ color: "#0A77FF" }} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <DialogTitle className="text-slate-900" style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3 }}>
                    Currency configuration
                  </DialogTitle>
                </div>
                <DialogDescription className="text-slate-500" style={{ fontSize: 12, marginTop: 4, lineHeight: 1.5 }}>
                  {locked
                    ? `This PO is confirmed, so its currency configuration can't be changed.${COMPANY_RATE_LOCKING_ENABLED && !lockFrozen && canChangeRate && po.status !== "Cancelled" && !fx.isBase ? " Its rate can still be locked or unlocked until the first receiving or invoice posts." : ""}`
                    : readOnly
                      ? "This PO can't be changed now, so its currency configuration is read-only."
                      : "Changes here apply to this PO only."}
                </DialogDescription>
              </div>
            </div>
          </div>

          <div className="px-5 py-4 space-y-4 max-h-[70vh] overflow-y-auto" style={{ backgroundColor: "#FAFBFC" }}>
            <Section
              label="PO total"
              tip={
                currency === vendorDefault
                  ? "Defaults to the vendor's currency."
                  : `Changed from ${vendorDefault}, the vendor's currency. Every line converts at the PO date's rate.`
              }
            >
              <AmountRow
                amount={vendorTotal}
                code={currency}
                picker={
                  <CurrencyPicker
                    value={currency}
                    onPick={(c) => {
                      setCurrency(c);
                      setEntered(false);
                      setRateText(null);
                      setReason("");
                      setAttachments([]);
                    }}
                    disabled={readOnly || rateHeld}
                    vendorDefault={vendorDefault}
                    ariaLabel="PO total currency"
                    className="!mt-0 !h-10"
                  />
                }
              />
            </Section>

            <Section label="Pay in">
              <PayFromPicker value={account.id} currency={currency} vendorName={po.vendor.name} onPick={setAccountId} disabled={readOnly} />
              {/* From a third currency's account (1 Dec 2026): the estimate and
                  the account, no code after the amount; the rate it uses is in
                  the Exchange rate card below. */}
              {cross && (
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                  <p className="text-[12px] text-slate-700 tabular-nums leading-5" style={{ fontWeight: 500 }}>
                    ≈ {formatMoney(cross.amount, cross.account)}
                    <span className="text-slate-500" style={{ fontWeight: 400 }}> from {account.label}</span>
                  </p>
                  <p className="mt-1 text-[10.5px] text-slate-400">Your bank uses its own rate when you pay.</p>
                </div>
              )}
            </Section>

            {/* No Base equivalent here (1 Dec 2026): the base amount shows in
                the Order Summary's Currency information and on the POs list. */}

            {(foreign || cross) && (
              <section className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Exchange rate</p>
                  {!cross && changedDraft && <ChangedRateTag tip={!rateDirty && po.rateChange ? changeTip(po.rateChange) : undefined} />}
                  {/* The rate type shows once, in the card (11 Dec 2026); for a
                      third currency's account the type is picked here. */}
                  {cross && !readOnly && !rateHeld && (
                    <RateTypeToggle
                      value={type}
                      onChange={(t) => {
                        setType(t);
                        setRateText(null);
                      }}
                      corporateAvailable={crossCorporate}
                    />
                  )}
                  {/* Compare rates beside the choice (PO review, 30 Nov 2026), in place of the rate hover;
                      for a third currency's account, the pair you pay across (1 Dec 2026). */}
                  <span className="ml-auto inline-flex">
                    <CompareRatesLink currency={cross ? cross.from : currency} to={cross ? cross.to : undefined} selected={type} />
                  </span>
                </div>
                {/* Corporate rates are set only in Currency & Exchange Rates (1 Dec
                    2026). A rate typed with Change rate (2 Dec 2026) is this PO's own,
                    never a corporate rate. */}
                {cross ? (
                  /* Paid from a third currency's account (1 Dec 2026): the rate
                     you pay across, USD to CAD, of the chosen type, today's. */
                  <RateCard
                    from={cross.from}
                    to={cross.to}
                    rate={cross.shown}
                    type={type}
                    asOf={type === "mid" ? rateAsOfLine("mid", localTodayIso()) : "From today's corporate rates, or the daily market rate where none is set"}
                    source={type === "mid" ? RATE_PROVIDER : "Set by your company"}
                  />
                ) : (
                <>
                <RateCard
                  from={currency}
                  rate={rate}
                  type={type}
                  entered={entered}
                  asOf={!rateEdited && type === "corporate" && corpQuote.rate == null ? null : rateAsOfLine(type, fx.rateDate, corpQuote.effectiveDate, rateEdited)}
                  source={
                    rateEdited
                      ? null
                      : type === "mid"
                        ? RATE_PROVIDER
                        : corpQuote.rate != null
                          ? corpQuote.source
                          : `No corporate rate set for ${currency}. Finance sets one in Currency & Exchange Rates.`
                  }
                  baseTotal={{ amount: toBase(vendorTotal, rate), approx: !rateHeld }}
                  lock={rateHeld ? po.rateLock : null}
                />
                {/* Change rate (11 Dec 2026): its own row, showing the rate in
                    use; off while the rate is locked. Only for a role with the
                    permission (2 Dec 2026). */}
                {/* Shown greyed out when the configuration can't be changed (16 Dec 2026). */}
                {canChangeRate && sameCurrency && (
                  <div className="space-y-1.5 pt-1">
                    <span className="flex items-center gap-1.5 text-[12px] text-slate-600" style={{ fontWeight: 500 }}>
                      Change rate
                      <InfoTip label="About changing the rate">{RATE_CHANGE_TIP}</InfoTip>
                    </span>
                    <ChangeRateRadios currency={currency} rateDate={fx.rateDate} choice={choice} onPick={pickChoice} disabled={readOnly || rateHeld} />
                  </div>
                )}
                {entered && !readOnly && !rateHeld && canChangeRate && (
                  <label className="flex items-center gap-2 text-[12px] text-slate-600">
                    <span className="shrink-0 tabular-nums">1 {currency} = {moneyPrefix(BASE_CURRENCY)}</span>
                    <input
                      inputMode="decimal"
                      value={rateText ?? ""}
                      onChange={(e) => setRateText(e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1"))}
                      aria-label={`Rate, ${BASE_CURRENCY} per 1 ${currency}`}
                      aria-invalid={changeTried && (rateMissing || blocked) ? true : undefined}
                      className={`h-8 w-[140px] px-2.5 rounded-md border bg-white text-[12.5px] tabular-nums outline-none focus:ring-1 ${
                        changeTried && (rateMissing || blocked) ? "border-red-400 ring-2 ring-red-100" : "border-border focus:border-primary focus:ring-primary/20"
                      }`}
                    />
                    {changeTried && rateMissing && (
                      <span className="text-[11px] text-red-600" role="alert">Enter a rate.</span>
                    )}
                  </label>
                )}
                {/* More than 10% away: Save shows this and doesn't save (3 Dec 2026). Always in
                    view, as it says why Save won't save. */}
                {blocked && variance != null && (
                  <Notice
                    tone="red"
                    role="alert"
                    title={`This rate is ${Math.abs(variance).toFixed(1)}% ${variance > 0 ? "higher" : "lower"} than the daily market rate, over your company’s ${PO_RATE_BLOCK_LIMIT_PCT}% limit.`}
                  >
                    Enter a rate within the limit to save.
                  </Notice>
                )}
                {/* The warning, reason and documents in an accordion card, as
                    the Partners qualified-vendor cards (11 Dec 2026). */}
                {changing && (
                  <AccordionCard
                    id={`po-change-rate-${po.id}`}
                    icon={ArrowLeftRight}
                    tone="blue"
                    title="Rate change"
                    summary={RATE_CHANGE_TIP}
                    chip={attachments.length ? { text: `${attachments.length} attachment${attachments.length === 1 ? "" : "s"}`, tone: "slate" } : null}
                    open={openDetails.change}
                    onToggle={() => toggleDetails("change")}
                  >
                    {/* Mahreen's copy, 11 Dec 2026, word for word. */}
                    {pastLimit && variance != null && (
                      <Notice title={`This rate is ${Math.abs(variance).toFixed(1)}% ${variance > 0 ? "higher" : "lower"} than the daily market rate.`}>
                        Check it before you save.
                      </Notice>
                    )}
                    {/* Optional proof, as Partners attaches files (2 Dec 2026). */}
                    <ReasonAndDocs
                      id={`po-change-rate-${po.id}`}
                      reason={reason}
                      onReasonChange={needsReason ? setReason : undefined}
                      placeholder="Enter a reason..."
                      error={changeTried && reasonMissing}
                      errorText="Enter a reason."
                      files={attachments}
                      onFilesChange={setAttachments}
                    />
                  </AccordionCard>
                )}
                </>
                )}
              </section>
            )}

            {/* Lock rate (3 Dec 2026; Mahreen's checkbox and copy, 7 Dec
                2026): until the first receipt or bill posts, whatever the
                PO's status; read-only after, saying why. */}
            {lockShown && (
              <section className="space-y-1.5">
                {/* No "Rate locked" tag here (7 Dec 2026, round 2): the
                    checkbox and the details under it say so. */}
                <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Rate lock</p>
                <div>
                  <RateLockFields
                    id={`po-rate-lock-${po.id}`}
                    checked={lockTicked}
                    onCheckedChange={(next) => {
                      setLockTicked(next);
                      setLockTried(false);
                    }}
                    disabled={!lockEditable}
                    locked={rateLocked}
                    lock={po.rateLock}
                    rate={{ code: currency, rate, label: poRateLabel({ rateType: type, entered }), date: fx.rateDate }}
                    reason={lockReason}
                    onReasonChange={setLockReason}
                    error={lockTried && !lockReason.trim()}
                    files={lockFiles}
                    onFilesChange={setLockFiles}
                    note={lockFrozen}
                    details={{ open: openDetails.lock, onToggle: () => toggleDetails("lock") }}
                  />
                </div>
              </section>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[#EEF2F6] bg-white px-5 py-3">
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
                {readOnly && !lockEditable ? "Close" : "Cancel"}
              </button>
              {(!readOnly || lockEditable) && (
                <button
                  type="button"
                  onClick={save}
                  className="inline-flex h-9 items-center rounded-lg px-4 text-[12.5px] font-semibold text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  style={{ backgroundColor: "#0A77FF" }}
                >
                  Save
                </button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {open && confirming && (
        <POCurrencyConfirmDialog
          po={po}
          to={currency}
          rateType={type}
          onCancel={() => setConfirming(false)}
          onConfirm={(next) => {
            setConfirming(false);
            finish({ ...next, payFromAccount: account.id }, "Currency");
          }}
        />
      )}
    </>
  );
}
