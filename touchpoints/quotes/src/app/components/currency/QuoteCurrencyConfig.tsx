import * as React from "react";
import { AlertTriangle, Banknote, Check, ChevronDown, Landmark, Lock, LockOpen, RotateCcw, Settings2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/app/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/app/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/app/components/ui/tooltip";
import type { QuoteCurrencyChoice } from "@/app/components/quote-details/quoteCurrency";
import { BASE_CURRENCY, getCurrency, isBaseCurrency } from "@/app/currency/currencies";
import { DEFAULT_ACCOUNT_ID, eligibleAccounts, resolveAccount, type CompanyAccount } from "@/app/currency/companyAccounts";
import { RECEIVE_ESTIMATE_NOTE, receiveCross } from "@/app/currency/receiveCross";
import { formatMoney, formatRate, formatRateDate, moneyPrefix } from "@/app/currency/money";
import { crossRate, customerCurrency, localTodayIso, type QuoteFx } from "@/app/currency/qFx";
import { RATES_READ_ON, RATE_PROVIDER, RATE_TYPE_LABEL, rateOn, toBase, type RateType } from "@/app/currency/rates";
import { CurrencyFlag, CurrencyPill } from "./CurrencyChip";
import { linkProvider } from "./ProviderLink";
import { CompareRatesLink } from "./CompareRates";
import {
  CurrencyPicker,
  QuoteCurrencyConfirmDialog,
  RateTypeToggle,
  type QuoteCurrencyChange,
  type QuoteCurrencyTotals,
} from "./QuoteCurrencyFields";
import {
  COMPANY_RATE_TYPE,
  OTHER_RATE_TYPE,
  QUOTE_ACTOR,
  RATE_VARIANCE_LIMIT_PCT,
  docRateQuote,
  rateLabel,
  useCanChangeQuoteRate,
  type QuoteRateChange,
} from "./changeRate";
import { RateAttachments, type RateAttachment } from "./RateAttachments";
import {
  RATE_LOCK_DISALLOWED,
  RateLockLearnMore,
  RateLockedTag,
  activeRateLock,
  useAllowQuoteRateLock,
  type QuoteRateLock,
  type QuoteRateLockEvent,
} from "./RateLock";

/* ── The quote's currency: Quote Summary card and Currency configuration ──
 * As the Currency Touchpoints Map draws it for quotes (24 Nov 2026), on the
 * module's earlier configuration (ported from the first Quotes touchpoint,
 * the way Purchase Orders has it):
 *  - "Customer pays": the quote's total and its currency, the customer's by
 *    default (spec 4.2). Changing it converts every line at the quote
 *    date's rates, after the redesign's confirmation (QuoteCurrencyConfirmDialog).
 *  - "You receive in": the bank or cash account the customer pays into, in
 *    any currency (currency/companyAccounts.ts); into a third currency's,
 *    the estimate in it at today's direct rate (1 Dec 2026).
 *  - No "Base equivalent" in the dialog (1 Dec 2026): Currency information
 *    on the Quote Summary shows the base figure.
 *  - "Exchange rate": the quote date's, the daily market rate or corporate
 *    (finance's, set in Currency & Exchange Rates, read-only here); for a
 *    third currency's account, the pair you receive across (USD to CAD). A
 *    "Compare rates" link after the rate type opens both of today's rates
 *    side by side and the difference (CompareRates, review of 1 Dec 2026,
 *    point 7, the same as on POs; it replaced Mahreen's 27 Nov rate hover).
 * Laid out as Purchase Orders has it (POCurrencyConfigDialog, 25 Nov 2026).
 * All of it changes only while the quote is a Draft; once the quote is sent
 * the configuration is read-only. The exchange rate shows no lock of its
 * own anywhere (25 Nov 2026). Every change goes through the page's
 * versioning (QuoteDetails handleCurrencyChange). */

const FONT = "Inter, system-ui, sans-serif";
const RATE_HEX: Record<RateType, string> = { mid: "#7C3AED", corporate: "#B45309" };
const RATE_TINT: Record<RateType, string> = { mid: "rgba(124,58,237,0.08)", corporate: "rgba(180,83,9,0.10)" };

/** "₨645.20 PKR": an amount with its code, as the card writes it. */
const withCode = (n: number, code: string) => {
  const t = formatMoney(n, code);
  return t.includes(code) ? t : `${t} ${code}`;
};

/** "Pakistani Rupee (PKR)": a currency by name, as the card writes it. */
const currencyNameWithCode = (code: string) => {
  const upper = code.toUpperCase();
  return `${getCurrency(upper)?.name ?? upper} (${upper})`;
};

/** "the quote date"; the day today's rate was applied on a version; or,
 *  on a duplicate that kept it, the original quote's rate date. */
const rateDayNote = (fx: QuoteFx, quoteDay?: string) =>
  !quoteDay || fx.rateDate === quoteDay
    ? "the quote date"
    : fx.rateDate > quoteDay
      ? "applied on a new version"
      : "kept from the original quote";

/** A row of Currency information: its figure, a flag before it, and a muted line under it. */
interface SummaryRow {
  label: string;
  value: React.ReactNode;
  flag?: string;
  sub?: React.ReactNode;
}

/** "1010 · JPMorgan Operating · PKR" (1 Dec 2026). */
const accountLine = (a: CompanyAccount) => `${a.label} · ${a.currency}`;

/** "1 USD = ₨278.52": Currency information's rate (1 Dec 2026), two decimals
 *  and no code after it; a rate under 1 keeps its four, so it never rounds
 *  to nothing. */
const blockRateShort = (code: string, rate: number, to: string) =>
  `1 ${code} = ${moneyPrefix(to)}${
    Math.abs(rate) >= 1 ? rate.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : formatRate(rate)
  }`;

/** Under the base equivalent of a third currency's account: today's rate, or
 *  the day of the quote's rate when it was taken on another day. */
const baseEstimateNote = (rateDate: string) =>
  rateDate.slice(0, 10) === localTodayIso() ? "Estimate at today's rate" : `Estimate at the rate of ${formatRateDate(rateDate)}`;

/** "● Daily market rate", "● Corporate rate"; a rate typed with Change rate
 *  (2 Dec 2026) reads "● Entered rate", in slate. */
export function RateTypeChip({ type, entered = false }: { type: RateType; entered?: boolean }) {
  const hex = entered ? "#475569" : RATE_HEX[type];
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px]"
      style={{ color: hex, backgroundColor: entered ? "rgba(71,85,105,0.08)" : RATE_TINT[type], fontWeight: 600 }}
    >
      <span className="inline-block w-1 h-1 rounded-full" style={{ backgroundColor: hex }} />
      {rateLabel(type, entered)}
    </span>
  );
}

/** "Changed for this quote" (2 Dec 2026): the rate was changed with Change
 *  rate. Its hover says who changed it, when, from what and why. */
export function ChangedRateTag({ tip }: { tip?: React.ReactNode }) {
  const tag = (
    <span
      className="inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap"
      style={{ color: "#1D4ED8", backgroundColor: "#EFF6FF", borderColor: "#BFDBFE", fontWeight: 600 }}
    >
      Changed for this quote
    </span>
  );
  if (!tip) return tag;
  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <span className="cursor-help inline-flex shrink-0">{tag}</span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] text-[11px]">
        {tip}
      </TooltipContent>
    </Tooltip>
  );
}

/** The Changed for this quote hover: who changed the rate, when, from what, and why. */
export function changeTip(change: QuoteRateChange): React.ReactNode {
  return (
    <span className="block space-y-1">
      <span className="block">
        Changed by {change.by} on {formatRateDate(change.on)}, from {change.from.label.toLowerCase()} {formatRate(change.from.rate)}.
      </span>
      <span className="block">Reason: {change.reason}</span>
      {!!change.attachments?.length && <span className="block">Attachments: {change.attachments.map((a) => a.name).join(", ")}</span>}
    </span>
  );
}

/* ── Quote Summary: CURRENCY ───────────────────────────────────────── */

export function QuoteCurrencySummary({
  fx,
  total,
  payToAccount,
  settlementCurrency,
  rateEdited,
  rateChange,
  rateLock: rateLockProp,
  quoteDay,
  onViewConfig,
}: {
  fx: QuoteFx;
  /** The quote's total, in its currency. */
  total: number;
  /** The account the customer pays into (currency/companyAccounts.ts). */
  payToAccount?: string;
  settlementCurrency?: string;
  /** The quote has left Draft. Not shown: the exchange rate shows no lock
   *  of its own (25 Nov 2026). */
  locked: boolean;
  rateEdited?: boolean;
  /** Change rate (2 Dec 2026): "Changed for this quote". */
  rateChange?: QuoteRateChange | null;
  /** The rate lock (3 Dec 2026): "Rate locked" on the Exchange rate row. */
  rateLock?: QuoteRateLock | null;
  /** The quote date (ISO), to tell a rate applied on a later version apart. */
  quoteDay?: string;
  onViewConfig: () => void;
}) {
  const rateLock = fx.isBase ? null : activeRateLock(rateLockProp);
  const account = resolveAccount(fx.currency, payToAccount, settlementCurrency);
  const baseTotal = toBase(total, fx.rate);
  // Paid into an account in a third currency (1 Dec 2026): the estimate in it
  // and the direct rate; the base currency only as the base equivalent.
  const cross = receiveCross(fx, account.currency, total);

  /* Currency information (1 Dec 2026, as Purchase Orders has it): what the
     customer pays, the account you receive in ("1010 · JPMorgan Operating ·
     PKR"), the base figure without a code after it ("≈ ₨47,278.77"), and
     the exchange rate in two decimals ("1 USD = ₨278.52") with its type.
     Received into a base-currency account the base figure is what you
     receive, so it reads "You receive"; into an account in the customer's
     currency it is the "Base equivalent". The amounts agree with Quote
     Summary's Grand Total: base = total × the quote's rate. */
  const rows: SummaryRow[] = cross
    ? [
        { label: "Customer pays", flag: fx.currency, value: withCode(total, fx.currency) },
        { label: "You receive in", value: accountLine(account) },
        { label: "You receive", value: `≈ ${formatMoney(cross.amount, cross.account)}` },
        {
          label: "Exchange rate",
          value: blockRateShort(cross.from, cross.shown, cross.to),
          sub: fx.isBase ? RECEIVE_ESTIMATE_NOTE : <RateTypeChip type={fx.rateType} />,
        },
        ...(fx.isBase
          ? []
          : [
              {
                label: "Base equivalent",
                value: `≈ ${formatMoney(baseTotal, BASE_CURRENCY)}`,
                sub: rateLock ? (
                  <span className="inline-flex items-center gap-1.5">
                    {baseEstimateNote(fx.rateDate)}
                    <RateLockedTag lock={rateLock} />
                  </span>
                ) : (
                  baseEstimateNote(fx.rateDate)
                ),
              },
            ]),
      ]
    : [
        { label: "Customer pays", flag: fx.currency, value: withCode(total, fx.currency) },
        { label: "You receive in", value: accountLine(account) },
        isBaseCurrency(account.currency)
          ? { label: "You receive", value: `≈ ${formatMoney(baseTotal, BASE_CURRENCY)}` }
          : { label: "Base equivalent", value: `≈ ${formatMoney(baseTotal, BASE_CURRENCY)}` },
      ];
  const rateTypeTip = rateEdited
    ? `Entered on this quote (${formatRateDate(fx.rateDate)}, ${rateDayNote(fx, quoteDay)})`
    : fx.rateType === "mid"
      ? `The daily market rate on ${formatRateDate(fx.rateDate)}, ${rateDayNote(fx, quoteDay)} · ${RATE_PROVIDER}`
      : `Finance's corporate rate in effect on ${formatRateDate(fx.rateDate)}, ${rateDayNote(fx, quoteDay)}`;

  return (
    <div className="border-t border-muted pt-3 mt-3 space-y-2" style={{ fontFamily: FONT }}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[9.5px] uppercase text-slate-400" style={{ fontWeight: 600, letterSpacing: "0.06em" }}>
          Currency information
        </span>
        {/* No lock on the rate (25 Nov 2026): the configuration locks with the
            quote, the exchange rate shows no lock of its own. */}
      </div>

      {fx.isBase && !cross ? (
        <p className="text-slate-400" style={{ fontSize: 10.5 }}>
          {BASE_CURRENCY} is the base currency, so there's no conversion.
        </p>
      ) : (
        <>
          {rows.map((r) => {
            const value = (
              <p className="flex items-center justify-end gap-1.5 text-slate-700 tabular-nums text-right min-w-0" style={{ fontSize: 12, fontWeight: 500 }}>
                {r.flag && <CurrencyFlag code={r.flag} size={11} />}
                <span className="truncate">{r.value}</span>
              </p>
            );
            return r.sub ? (
              <div key={r.label} className="flex items-start justify-between gap-2">
                <p className="text-slate-400 shrink-0 pt-0.5" style={{ fontSize: 10, fontWeight: 500 }}>{r.label}</p>
                <div className="flex flex-col items-end gap-1 min-w-0">
                  {value}
                  <div className="text-slate-400 text-right" style={{ fontSize: 10 }}>{r.sub}</div>
                </div>
              </div>
            ) : (
              <div key={r.label} className="flex items-center justify-between gap-2">
                <p className="text-slate-400 shrink-0" style={{ fontSize: 10, fontWeight: 500 }}>{r.label}</p>
                {value}
              </div>
            );
          })}
          {!cross && (
            <div className="flex items-start justify-between gap-2">
              <p className="text-slate-400 shrink-0 pt-0.5" style={{ fontSize: 10, fontWeight: 500 }}>Exchange rate</p>
              <div className="flex flex-col items-end min-w-0">
                <p className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1 text-slate-700 tabular-nums text-right" style={{ fontSize: 12, fontWeight: 500 }}>
                  <span className="whitespace-nowrap">{blockRateShort(fx.currency, fx.rate, BASE_CURRENCY)}</span>
                  <Tooltip delayDuration={200}>
                    <TooltipTrigger asChild>
                      <span className="cursor-help shrink-0">
                        <RateTypeChip type={fx.rateType} entered={!!rateEdited} />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-[240px] text-[11px]">
                      {rateTypeTip}
                    </TooltipContent>
                  </Tooltip>
                  {rateChange && <ChangedRateTag tip={changeTip(rateChange)} />}
                  {rateLock && <RateLockedTag lock={rateLock} />}
                </p>
              </div>
            </div>
          )}
        </>
      )}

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
    </div>
  );
}

/* ── Currency configuration ────────────────────────────────────────── */

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>{label}</p>
      {children}
    </section>
  );
}

/** A read-only amount, as the dialog shows it. */
function AmountBox({ text }: { text: string }) {
  return (
    <div
      className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center text-[15px] text-slate-500 tabular-nums cursor-default select-none"
      style={{ fontWeight: 500 }}
      aria-readonly="true"
    >
      <span className="truncate">{text}</span>
    </div>
  );
}

/** The amount (read-only) beside the currency it's in. */
function AmountRow({ text, picker }: { text: string; picker: React.ReactNode }) {
  return (
    <div className="flex items-stretch gap-2">
      <AmountBox text={text} />
      <div className="w-[248px] shrink-0">{picker}</div>
    </div>
  );
}

/** Under the rate: the day a daily market rate was read (Eli's ruling, 26
 *  Nov 2026: read once a day and fixed for that date, so no time of day),
 *  or from when a corporate rate is in effect. For the quote's rate, its
 *  rate date; a date after today's read has today's. */
export function rateAsOfLine(type: RateType, date: string, effectiveDate?: string | null, entered?: boolean): string {
  if (entered) return `Entered on this quote · effective from ${formatRateDate(date)}`;
  if (type === "mid") {
    const day = date.slice(0, 10);
    return `Read on ${formatRateDate(day > RATES_READ_ON ? RATES_READ_ON : day)}`;
  }
  return `Effective from ${formatRateDate(effectiveDate ?? date)}`;
}

/** "● Daily market rate · Open Exchange Rates", the rate both ways, and the
 *  day it was read (rateAsOfLine). */
function RateCard({ from, to, rate, type, entered = false, source, day }: { from: string; to?: string; rate: number; type: RateType; entered?: boolean; source: string; day: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px]">
        <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ backgroundColor: entered ? "#475569" : RATE_HEX[type] }} />
        <span style={{ color: entered ? "#475569" : RATE_HEX[type], fontWeight: 600 }}>{rateLabel(type, entered)}</span>
        <span className="text-slate-500">· {linkProvider(source)}</span>
      </div>
      <div className="mt-1.5 text-[12px] text-slate-700 tabular-nums leading-5" style={{ fontWeight: 500 }}>
        {to ? (
          /* A pair of two currencies (USD to CAD, 1 Dec 2026): "1 USD = C$1.3935", the other way under it. */
          <>
            <div>1 {from} = {moneyPrefix(to)}{formatRate(rate)}</div>
            <div className="text-slate-500" style={{ fontWeight: 400 }}>1 {to} = {moneyPrefix(from)}{formatRate(1 / rate)}</div>
          </>
        ) : (
          <>
            <div>1 {from} = {formatRate(rate)} {BASE_CURRENCY}</div>
            <div className="text-slate-500" style={{ fontWeight: 400 }}>1 {BASE_CURRENCY} = {formatRate(1 / rate)} {from}</div>
          </>
        )}
      </div>
      {/* The rate itself never locks (25 Nov 2026); only the configuration
          does, once the quote is sent. */}
      <div className="mt-1.5 text-[10.5px] text-slate-400 tabular-nums">{day}</div>
    </div>
  );
}

const FIELD = "h-10 w-full rounded-lg px-2.5 flex items-center gap-1.5 text-[12px]";

/** The pay-to account: any bank or cash account (25 Nov 2026), base
 *  currency first, then the quote's, then the rest. Drawn as Purchase
 *  Orders' "You pay in" (1 Dec 2026): the account's icon, name and currency
 *  pill; in the list, each with its bank and last digits, 1010 tagged
 *  "Default", the chosen one ticked. */
function AccountPicker({
  value,
  docCurrency,
  onPick,
  disabled,
}: {
  value: CompanyAccount;
  docCurrency: string;
  onPick: (id: string) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const accounts = eligibleAccounts(docCurrency);
  const current = value;
  const AccountIcon = current.type === "cash" ? Banknote : Landmark;
  const face = (
    <span className="flex items-center gap-1.5 min-w-0">
      <AccountIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      <span className="truncate text-slate-700" style={{ fontWeight: 500 }}>{current.label}</span>
      <CurrencyPill code={current.currency} party="Account" />
    </span>
  );
  if (disabled) {
    return (
      <div className={`${FIELD} border border-slate-200 bg-slate-50 cursor-not-allowed`} aria-label="Account the customer pays into">
        {face}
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
          aria-label="Account the customer pays into"
          className={`${FIELD} bg-white border border-border hover:border-primary/45 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none justify-between cursor-pointer transition-colors`}
        >
          {face}
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[320px] p-0 rounded-lg z-[200]"
        style={{ fontFamily: FONT }}
      >
        <div className="max-h-[280px] overflow-y-auto py-1" role="listbox" aria-label="Accounts the customer pays into">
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
                {a.id === DEFAULT_ACCOUNT_ID && (
                  <span className="shrink-0 text-[10px] text-slate-400" style={{ fontWeight: 500 }}>
                    Default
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

/* ── Change rate (Mahad, 2 Dec 2026, as Purchase Orders has it) ── */
type RateChoice = "company" | "other" | "entered";

function ChangeRateMenu({
  currency,
  rateDate,
  choice,
  onPick,
}: {
  currency: string;
  rateDate: string;
  choice: RateChoice;
  onPick: (c: RateChoice) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const company = docRateQuote(currency, rateDate, COMPANY_RATE_TYPE);
  const other = docRateQuote(currency, rateDate, OTHER_RATE_TYPE);
  const options: { id: RateChoice; label: string; rate: number | null; disabled?: boolean }[] = [
    { id: "company", label: `${RATE_TYPE_LABEL[COMPANY_RATE_TYPE]} (company rate)`, rate: company.rate },
    { id: "other", label: RATE_TYPE_LABEL[OTHER_RATE_TYPE], rate: other.rate, disabled: other.rate == null },
    { id: "entered", label: "Enter rate", rate: null },
  ];
  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="ml-auto inline-flex items-center gap-1 text-[11.5px] text-primary hover:underline underline-offset-2 cursor-pointer shrink-0"
          style={{ fontWeight: 600 }}
        >
          Change rate
          <ChevronDown className="w-3 h-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] p-1 rounded-lg z-[200]" style={{ fontFamily: FONT }}>
        <div role="listbox" aria-label="Change rate">
          {options.map((o) => {
            const selected = o.id === choice;
            return (
              <button
                key={o.id}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={o.disabled}
                onClick={() => {
                  setOpen(false);
                  onPick(o.id);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-left text-[12px] transition-colors ${
                  o.disabled ? "opacity-50 cursor-not-allowed" : selected ? "bg-primary/[0.06] text-primary cursor-pointer" : "hover:bg-slate-50 text-foreground cursor-pointer"
                }`}
              >
                <span className="flex-1 min-w-0 truncate" style={{ fontWeight: selected ? 600 : 500 }}>{o.label}</span>
                {o.id !== "entered" && (
                  <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                    {o.rate != null ? blockRateShort(currency, o.rate, BASE_CURRENCY) : "Not set"}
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

export function QuoteCurrencyConfigDialog({
  fx,
  customerName,
  quoteNumber,
  lineCount,
  payToAccount,
  settlementCurrency,
  rateEdited: savedRateEdited,
  rateChange: savedRateChange,
  rateLock: rateLockProp,
  rateLockHistory = [],
  canLock = false,
  converted = false,
  onRateLock,
  quoteDay,
  open,
  onOpenChange,
  canEdit,
  locked,
  totals,
  totalsFor,
  onChange,
}: {
  fx: QuoteFx;
  customerName: string;
  quoteNumber: string;
  lineCount: number;
  payToAccount?: string;
  settlementCurrency?: string;
  rateEdited?: boolean;
  /** Change rate (2 Dec 2026): the quote's saved change, if any. */
  rateChange?: QuoteRateChange | null;
  /** The rate lock (3 Dec 2026) and every lock and unlock. */
  rateLock?: QuoteRateLock | null;
  rateLockHistory?: QuoteRateLockEvent[];
  /** The rate can be locked or unlocked: until the quote becomes a sales
   *  order, whatever else is read-only. */
  canLock?: boolean;
  /** The quote became a sales order: the lock is read-only. */
  converted?: boolean;
  onRateLock?: (action: "locked" | "unlocked", reason: string) => void;
  quoteDay?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A Draft that isn't read-only. */
  canEdit: boolean;
  /** The quote has left Draft: the configuration is read-only. */
  locked: boolean;
  totals: QuoteCurrencyTotals;
  /** The quote's totals at another currency or rate (the convert confirmation's). */
  totalsFor?: (next: QuoteCurrencyChoice) => QuoteCurrencyTotals;
  onChange: (change: QuoteCurrencyChange) => void;
}) {
  const customerDefault = customerCurrency(customerName);
  const savedAccount = resolveAccount(fx.currency, payToAccount, settlementCurrency).id;

  const [currency, setCurrency] = React.useState(fx.currency);
  const [accountId, setAccountId] = React.useState(savedAccount);
  const canChangeRate = useCanChangeQuoteRate();
  const savedEntered = !!savedRateEdited && !fx.isBase;
  const [type, setType] = React.useState<RateType>(fx.rateType);
  // Change rate: a typed rate, why the rate changed, and optional proof.
  const [entered, setEntered] = React.useState(savedEntered);
  const [rateText, setRateText] = React.useState<string | null>(savedEntered ? String(fx.rate) : null);
  const [reason, setReason] = React.useState("");
  const [attachments, setAttachments] = React.useState<RateAttachment[]>([]);
  const [confirming, setConfirming] = React.useState(false);
  // Lock or unlock: the reason, asked for once the action is picked.
  const [lockAction, setLockAction] = React.useState<"locked" | "unlocked" | null>(null);
  const [lockReason, setLockReason] = React.useState("");
  const allowLock = useAllowQuoteRateLock();
  const rateLock = fx.isBase ? null : activeRateLock(rateLockProp);

  React.useEffect(() => {
    if (!open) return;
    setCurrency(fx.currency);
    setAccountId(savedAccount);
    setType(fx.rateType);
    setEntered(savedEntered);
    setRateText(savedEntered ? String(fx.rate) : null);
    setReason("");
    setAttachments([]);
    setConfirming(false);
    setLockAction(null);
    setLockReason("");
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const corpQuote = docRateQuote(currency, fx.rateDate, "corporate");
  const midQuote = rateOn(currency, fx.rateDate, "mid");
  const foreign = !isBaseCurrency(currency);
  const sameCurrency = currency === fx.currency;
  // The rate the draft would use: the quote's own while nothing about it changes.
  const quotedRate = !foreign
    ? 1
    : sameCurrency && type === fx.rateType && !savedEntered
      ? fx.rate
      : type === "corporate"
        ? corpQuote.rate ?? midQuote.rate ?? 1
        : midQuote.rate ?? 1;
  const typedRate = rateText != null && Number(rateText) > 0 ? Number(rateText) : null;
  const rate = !foreign ? 1 : entered ? typedRate ?? fx.rate : quotedRate;
  const rateEdited = foreign && entered;
  const rateChanged = foreign && (type !== fx.rateType || entered !== savedEntered || Math.abs(rate - fx.rate) > 1e-9);

  /* Any account can take the draft currency (25 Nov 2026); a currency
     change keeps the one picked. */
  const account = resolveAccount(currency, accountId);

  /* Preview totals as the quote will have them: a fixed-amount pricing rule
     converts at the quote's rate, so a rate change can move the total too. */
  const customerTotal = React.useMemo(() => {
    if (sameCurrency && !rateChanged) return totals.total;
    if (totalsFor) return totalsFor({ currency, rateType: type, exchangeRate: rate }).total;
    return sameCurrency ? totals.total : totals.total * crossRate(fx.rate, rate);
  }, [sameCurrency, rateChanged, totals.total, totalsFor, currency, type, rate, fx.rate]);
  // An account in neither the base nor the drafted currency: the estimate in
  // its currency at today's direct rate (1 Dec 2026, as Purchase Orders has it).
  const cross = receiveCross({ currency, rateType: type }, account.currency, customerTotal);
  // A corporate rate for the pair needs one on at least one side (the other takes its daily market rate).
  const crossCorporate =
    (foreign && rateOn(currency, localTodayIso(), "corporate").rate != null) ||
    rateOn(account.currency, localTodayIso(), "corporate").rate != null;

  const dirty = currency !== fx.currency || account.id !== savedAccount || rateChanged;

  // Change rate against what the quote has: anything but the company rate is
  // a change for this quote, which needs a reason and warns past the limit.
  const rateDirty = rateChanged && sameCurrency && !cross;
  const changedDraft = rateDirty ? entered || type !== COMPANY_RATE_TYPE : !!savedRateChange;
  const needsReason = rateDirty && changedDraft;
  const variance = foreign && changedDraft && midQuote.rate ? ((rate - midQuote.rate) / midQuote.rate) * 100 : null;
  const pastLimit = variance != null && Math.abs(variance) > RATE_VARIANCE_LIMIT_PCT + 1e-9;
  const choice: RateChoice = entered ? "entered" : type === COMPANY_RATE_TYPE ? "company" : "other";
  const pickChoice = (c: RateChoice) => {
    if (c === "entered") {
      setEntered(true);
      setRateText((t) => t ?? String(rate));
      return;
    }
    setEntered(false);
    setRateText(null);
    setType(c === "company" ? COMPANY_RATE_TYPE : OTHER_RATE_TYPE);
  };
  const canSave = dirty && (!needsReason || reason.trim() !== "") && (!entered || typedRate != null);

  const finish = (next: QuoteCurrencyChoice, subject: string) => {
    onChange({ next, subject });
    onOpenChange(false);
  };

  const save = () => {
    if (!canEdit || !dirty) {
      onOpenChange(false);
      return;
    }
    if (!canSave) return;
    if (currency !== fx.currency) {
      setConfirming(true);
      return;
    }
    const rateChange: QuoteRateChange | null | undefined = !rateDirty
      ? undefined
      : changedDraft
        ? {
            reason: reason.trim(),
            by: QUOTE_ACTOR,
            on: new Date().toISOString(),
            from: { rate: fx.rate, label: rateLabel(fx.rateType, savedEntered) },
            ...(attachments.length ? { attachments: attachments.map(({ name, size, type: t }) => ({ name, size, type: t })) } : {}),
          }
        : null;
    finish(
      { currency, rateType: type, exchangeRate: rate, rateEdited, payToAccount: account.id, rateChange },
      rateChanged ? "Exchange rate" : "You receive",
    );
  };

  const reset = () => {
    setCurrency(customerDefault);
    setAccountId(resolveAccount(customerDefault).id);
    setType(COMPANY_RATE_TYPE);
    setEntered(false);
    setRateText(null);
    setReason("");
    setAttachments([]);
  };

  const readOnly = !canEdit;
  /* A locked rate (3 Dec 2026) can't change, nor the currency, until it is
     unlocked. */
  const rateFrozen = !!rateLock;
  const source = rateEdited
    ? "Entered on this quote"
    : type === "mid"
      ? RATE_PROVIDER
      : corpQuote.rate == null
        ? `No corporate rate set for ${currency}. Finance sets one in Currency & Exchange Rates.`
        : corpQuote.source.replace(/^Set by/, "set by");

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
                    ? "This quote has been sent, so its currency configuration can't be changed."
                    : readOnly
                      ? "This quote can't be changed now, so its currency configuration is read-only."
                      : "For this quote only. The customer's currency stays the same."}
                </DialogDescription>
              </div>
            </div>
          </div>

          <div className="px-5 py-4 space-y-4 max-h-[70vh] overflow-y-auto" style={{ backgroundColor: "#FAFBFC" }}>
            <Section label="Customer pays">
              <AmountRow
                text={withCode(customerTotal, currency)}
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
                    disabled={readOnly || rateFrozen}
                    customerDefault={customerDefault}
                    ariaLabel="Customer pays currency"
                    className="!mt-0 !h-10"
                  />
                }
              />
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {currency === customerDefault
                  ? "Defaults to the customer's currency."
                  : `Changed from ${customerDefault}, the customer's currency. Every line converts at the quote date's rate.`}
              </p>
            </Section>

            <Section label="You receive in">
              <AccountPicker value={account} docCurrency={currency} onPick={setAccountId} disabled={readOnly} />
              {/* Into a third currency's account (1 Dec 2026): the estimate and the
                  account, no code after the amount; the rate is in the card below. */}
              {cross && (
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                  <p className="text-[12px] text-slate-700 tabular-nums leading-5" style={{ fontWeight: 500 }}>
                    ≈ {formatMoney(cross.amount, cross.account)}
                    <span className="text-slate-500" style={{ fontWeight: 400 }}> into {account.label}</span>
                  </p>
                  <p className="mt-1 text-[10.5px] text-slate-400">Your bank uses its own rate when the payment arrives.</p>
                </div>
              )}
            </Section>

            {/* No Base equivalent here (1 Dec 2026): the base amount shows in the
                Quote Summary's Currency information and on the quotes list. */}

            {(foreign || cross) && (
              <section className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Exchange rate</p>
                  {!cross && changedDraft && <ChangedRateTag tip={!rateDirty && savedRateChange ? changeTip(savedRateChange) : undefined} />}
                  {!cross ? (
                    /* Change rate, only for a role with the permission (2 Dec
                       2026); everyone else sees the rate type. */
                    !readOnly && canChangeRate && sameCurrency && !rateFrozen ? (
                      <ChangeRateMenu currency={currency} rateDate={fx.rateDate} choice={choice} onPick={pickChoice} />
                    ) : (
                      <span className="ml-auto"><RateTypeChip type={type} entered={entered} /></span>
                    )
                  ) : readOnly ? (
                    <span className="ml-auto"><RateTypeChip type={type} /></span>
                  ) : (
                    <RateTypeToggle
                      value={type}
                      onChange={(t) => {
                        setType(t);
                        setRateText(null);
                      }}
                      corporateAvailable={cross ? crossCorporate : corpQuote.rate != null}
                    />
                  )}
                  {/* Compare rates beside the choice, the same as on POs
                      (review of 1 Dec 2026, point 7), in place of the rate
                      hover: both of today's rates side by side and the
                      difference. Nothing for the base currency. */}
                  <CompareRatesLink currency={cross ? cross.from : currency} to={cross ? cross.to : undefined} selected={type} />
                </div>
                {/* Corporate rates are set only in Currency & Exchange Rates (1 Dec
                    2026). A rate typed with Change rate (2 Dec 2026) is this quote's
                    own, never a corporate rate. */}
                {cross ? (
                  /* Into a third currency's account (1 Dec 2026): the rate you
                     receive across, USD to CAD, of the chosen type, today's. */
                  <RateCard
                    from={cross.from}
                    to={cross.to}
                    rate={cross.shown}
                    type={type}
                    source={type === "mid" ? RATE_PROVIDER : "set by your company"}
                    day={type === "mid" ? rateAsOfLine("mid", localTodayIso()) : "From today's corporate rates, or the daily market rate where none is set"}
                  />
                ) : (
                  <>
                    <RateCard from={currency} rate={rate} type={type} entered={entered} source={source} day={rateAsOfLine(type, fx.rateDate, corpQuote.effectiveDate, rateEdited)} />
                    {rateFrozen && !readOnly && (
                      <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Lock className="w-3 h-3 shrink-0" />
                        The rate is locked. Unlock it to change the rate or the currency.
                      </p>
                    )}
                    {entered && !readOnly && canChangeRate && (
                      <label className="flex items-center gap-2 text-[12px] text-slate-600">
                        <span className="shrink-0 tabular-nums">1 {currency} = {moneyPrefix(BASE_CURRENCY)}</span>
                        <input
                          inputMode="decimal"
                          value={rateText ?? ""}
                          onChange={(e) => setRateText(e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1"))}
                          aria-label={`Rate, ${BASE_CURRENCY} per 1 ${currency}`}
                          className="h-8 w-[140px] px-2.5 rounded-md border border-border bg-white text-[12.5px] tabular-nums outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                        />
                      </label>
                    )}
                    {pastLimit && variance != null && (
                      <p className="flex items-start gap-1.5 text-[11px] text-amber-800 leading-relaxed">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                        This rate is {Math.abs(variance).toFixed(2)}% {variance > 0 ? "higher" : "lower"} than the daily market rate for {formatRateDate(fx.rateDate)}.
                      </p>
                    )}
                    {needsReason && (
                      <label className="block">
                        <span className="block text-[11px] text-slate-600 mb-1" style={{ fontWeight: 600 }}>
                          Reason <span className="text-red-500">*</span>
                        </span>
                        <textarea
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder="Enter a reason..."
                          rows={2}
                          className="w-full px-2.5 py-1.5 rounded-md border border-border bg-white text-[12px] outline-none resize-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                        />
                      </label>
                    )}
                    {/* Switched to the other rate type or a rate typed: optional
                        proof, as Partners attaches files (2 Dec 2026). */}
                    {needsReason && <RateAttachments files={attachments} onChange={setAttachments} />}
                  </>
                )}
              </section>
            )}

            {/* Rate lock (3 Dec 2026): lock or unlock the quote's rate until
                it becomes a sales order, each with a reason and a history
                entry. A locked rate passes on to the order with no choice. */}
            {!fx.isBase && (
              <section className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Rate lock</p>
                  {rateLock ? (
                    <RateLockedTag lock={rateLock} />
                  ) : (
                    <span className="text-[11px] text-slate-400" style={{ fontWeight: 500 }}>Not locked</span>
                  )}
                  <span className="ml-auto"><RateLockLearnMore /></span>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 space-y-2">
                  {converted ? (
                    <p className="text-[11.5px] text-slate-500">
                      {rateLock
                        ? "The quote became a sales order, which took this locked rate. The lock can't change now."
                        : "The quote became a sales order, so its rate can't be locked now."}
                    </p>
                  ) : !canLock || !onRateLock ? (
                    <p className="text-[11.5px] text-slate-500">This quote can't be changed now, so its rate lock can't change.</p>
                  ) : lockAction ? (
                    <>
                      <p className="text-[11.5px] text-slate-600 tabular-nums">
                        {lockAction === "locked"
                          ? `Lock ${blockRateShort(fx.currency, fx.rate, BASE_CURRENCY)} (${rateLabel(fx.rateType, savedEntered).toLowerCase()}, ${formatRateDate(fx.rateDate)}). The sales order keeps it.`
                          : "Unlock the rate. The sales order then takes today's rate unless the rep keeps the quote's."}
                      </p>
                      <label className="block">
                        <span className="block text-[11px] text-slate-600 mb-1" style={{ fontWeight: 600 }}>
                          Reason <span className="text-red-500">*</span>
                        </span>
                        <textarea
                          value={lockReason}
                          onChange={(e) => setLockReason(e.target.value)}
                          placeholder="Enter a reason..."
                          rows={2}
                          autoFocus
                          className="w-full px-2.5 py-1.5 rounded-md border border-border bg-white text-[12px] outline-none resize-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                        />
                      </label>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setLockAction(null);
                            setLockReason("");
                          }}
                          className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={lockReason.trim() === ""}
                          onClick={() => {
                            onRateLock(lockAction, lockReason.trim());
                            setLockAction(null);
                            setLockReason("");
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                          style={{ backgroundColor: "#0A77FF" }}
                        >
                          {lockAction === "locked" ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}
                          {lockAction === "locked" ? "Lock rate" : "Unlock rate"}
                        </button>
                      </div>
                    </>
                  ) : rateLock ? (
                    <div className="flex items-center gap-2">
                      <p className="text-[11.5px] text-slate-500 flex-1">The sales order takes this rate. You can unlock it until the quote becomes a sales order.</p>
                      <button
                        type="button"
                        onClick={() => setLockAction("unlocked")}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <LockOpen className="w-3.5 h-3.5" />
                        Unlock rate
                      </button>
                    </div>
                  ) : !allowLock ? (
                    <p className="flex items-center gap-1.5 text-[11.5px] text-slate-500">
                      <LockOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {RATE_LOCK_DISALLOWED}
                    </p>
                  ) : dirty ? (
                    <p className="text-[11.5px] text-slate-500">Save your changes first, then lock the rate.</p>
                  ) : (
                    <div className="flex items-center gap-2">
                      <p className="text-[11.5px] text-slate-500 flex-1">Not locked: the sales order takes today's rate by default.</p>
                      <button
                        type="button"
                        onClick={() => setLockAction("locked")}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[12px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Lock this rate
                      </button>
                    </div>
                  )}
                  {rateLockHistory.length > 0 && (
                    <div className="border-t border-slate-100 pt-2 space-y-1">
                      <p className="text-[10px] uppercase text-slate-400" style={{ fontWeight: 600, letterSpacing: "0.06em" }}>History</p>
                      {[...rateLockHistory].reverse().map((e, i) => (
                        <p key={`${e.at}-${i}`} className="text-[11px] text-slate-500 leading-relaxed">
                          <span className="text-slate-700" style={{ fontWeight: 500 }}>{e.action === "locked" ? "Locked" : "Unlocked"}</span> by {e.by} on{" "}
                          {formatRateDate(e.at)} · {e.reason}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[#EEF2F6] bg-white px-5 py-3">
            <button
              type="button"
              onClick={reset}
              disabled={readOnly || rateFrozen}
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
                {readOnly ? "Close" : "Cancel"}
              </button>
              {!readOnly && (
                <button
                  type="button"
                  onClick={save}
                  disabled={!canSave}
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
        <QuoteCurrencyConfirmDialog
          fx={fx}
          quoteNumber={quoteNumber}
          lineCount={lineCount}
          totals={totals}
          totalsFor={totalsFor}
          to={currency}
          rateType={type}
          onCancel={() => setConfirming(false)}
          onConfirm={(next) => {
            setConfirming(false);
            finish({ ...next, payToAccount: resolveAccount(next.currency, account.id).id }, "Currency");
          }}
        />
      )}
    </>
  );
}
