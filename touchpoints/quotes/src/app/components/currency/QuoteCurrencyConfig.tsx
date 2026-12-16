import * as React from "react";
import { ArrowLeftRight, Banknote, Check, ChevronDown, Landmark, Lock, RotateCcw, Settings2 } from "lucide-react";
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
  COMPANY_RATE_CHANGE_REASON_REQUIRED,
  COMPANY_RATE_TYPE,
  QUOTE_ACTOR,
  RATE_BLOCK_LIMIT_PCT,
  RATE_VARIANCE_LIMIT_PCT,
  docRateQuote,
  rateLabel,
  useCanChangeQuoteRate,
  type QuoteRateChange,
} from "./changeRate";
import type { RateAttachment } from "./RateAttachments";
import {
  AccordionCard,
  InfoTip,
  LockRateField,
  Notice,
  ReasonAndDocs,
  RateLockedTag,
  activeRateLock,
  type DraftRateLock,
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

function Section({ label, tip, children }: { label: string; tip?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <p className="flex items-center gap-1.5 text-[12px] text-slate-700" style={{ fontWeight: 600 }}>
        {label}
        {/* The section's copy in a tooltip (11 Dec 2026, as Purchase Orders). */}
        {tip && <InfoTip>{tip}</InfoTip>}
      </p>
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

/** The rate card (11 Dec 2026, as Purchase Orders): the rate type once,
 *  here, with a "Locked" tag once the rate is locked; the rate, one way
 *  only; the quote total in the base currency under it, its estimate note on
 *  hover; then the source and the date on one line. */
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
  /** A pair of two currencies (USD to CAD, 1 Dec 2026): "1 USD = C$1.3935". */
  to?: string;
  rate: number;
  type: RateType;
  /** A typed rate: "Custom rate", in slate. */
  entered?: boolean;
  /** The date part of the source line (rateAsOfLine), if any. */
  asOf?: string | null;
  /** Where the rate comes from, if anyone. */
  source?: string | null;
  /** The quote total in the base currency at this rate. */
  baseTotal?: { amount: number; approx: boolean } | null;
  /** The saved lock, for the "Locked" tag. */
  lock?: QuoteRateLock | null;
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
          Quote total in {BASE_CURRENCY}:{" "}
          <span className="text-slate-700" style={{ fontWeight: 500 }}>
            {baseTotal.approx ? "≈ " : ""}
            {formatMoney(baseTotal.amount, BASE_CURRENCY)}
          </span>
          {/* Unless the rate is locked, it is an estimate: said on hover. */}
          {baseTotal.approx && (
            <span className="inline-flex align-middle ml-1.5">
              <InfoTip label="About this estimate">This rate is an estimate, so the quote total in {BASE_CURRENCY} may change.</InfoTip>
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

/* ── Change rate (Mahad, 2 Dec 2026; radio buttons, 11 Dec 2026, as
 * Purchase Orders has it) ── */
type RateChoice = RateType | "entered";

/** The Rate change tooltip (Mahreen, 11 Dec 2026), word for word: by the
 *  Change rate label and on the Rate change card. */
const RATE_CHANGE_TIP = (
  <>
    <span className="block">Use a corporate rate or enter your own. Applies to this quote only.</span>
    <span className="block mt-1">IFRS and US GAAP require the exchange rate on the transaction date. Change it only to reflect the rate actually applied.</span>
  </>
);

/** Daily market rate, Corporate rate and Custom rate side by side, each with
 *  its rate and day (or month), its copy on hover; the one in use is picked.
 *  Off while the rate is locked, saying why on hover. */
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
  const mid = docRateQuote(currency, rateDate, "mid");
  const corporate = docRateQuote(currency, rateDate, "corporate");
  const midDay = rateDate.slice(0, 10) > RATES_READ_ON ? RATES_READ_ON : rateDate;
  const corpMonth = new Date(`${(corporate.effectiveDate ?? corporate.date).slice(0, 10)}T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  // Each option's subtext and hover (Mahreen, 11 Dec 2026), word for word.
  const options: { id: RateChoice; label: string; sub: string; tip: string; disabled?: boolean }[] = [
    {
      id: "mid",
      label: RATE_TYPE_LABEL.mid,
      sub: mid.rate != null ? `${blockRateShort(currency, mid.rate, BASE_CURRENCY)} · ${formatRateDate(midDay)}` : "Not set",
      tip: `The market rate for this date, from ${RATE_PROVIDER}. Updated once a day.`,
    },
    {
      id: "corporate",
      label: RATE_TYPE_LABEL.corporate,
      sub: corporate.rate != null ? `${blockRateShort(currency, corporate.rate, BASE_CURRENCY)} · ${corpMonth}` : "Not set",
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
            <TooltipContent side="top" className="max-w-[240px] text-[11px] leading-snug z-[13000]">{o.tip}</TooltipContent>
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
      <TooltipContent side="top" className="max-w-[260px] text-[11px] z-[13000]">The rate is locked. Unlock it to change the rate or currency.</TooltipContent>
    </Tooltip>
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
  onRateLock?: (action: "locked" | "unlocked", reason: string, attachments?: { name: string; size: string; type: string }[]) => void;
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
  // Save is never disabled (16 Dec 2026): a missing rate or reason shows on
  // its field, in red, once Save is tried.
  const [changeTried, setChangeTried] = React.useState(false);
  // "Lock rate" (Mahreen's copy, 7 Dec 2026): the checkbox's draft, applied on Save.
  const rateLock = fx.isBase ? null : activeRateLock(rateLockProp);
  const [lockDraft, setLockDraft] = React.useState<DraftRateLock>({ lock: !!rateLock, reason: "" });
  const [lockErrors, setLockErrors] = React.useState(false);
  // Change rate's and Lock rate's details as an accordion (11 Dec 2026, as
  // Purchase Orders): each opens and closes on its own, so both can be open at once.
  const [openDetails, setOpenDetails] = React.useState({ change: false, lock: false });
  const toggleDetails = (which: "change" | "lock") => setOpenDetails((cur) => ({ ...cur, [which]: !cur[which] }));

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
    setChangeTried(false);
    setLockDraft({ lock: !!rateLock, reason: "" });
    setLockErrors(false);
    setOpenDetails({ change: false, lock: false });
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
  // The reason only when the company's settings require one (11 Dec 2026);
  // the optional proof shows for any change.
  const changing = rateDirty && changedDraft;
  const needsReason = changing && COMPANY_RATE_CHANGE_REASON_REQUIRED;
  const variance = foreign && changedDraft && midQuote.rate ? ((rate - midQuote.rate) / midQuote.rate) * 100 : null;
  // 5% or more away warns; a custom rate more than 10% away can't be used
  // (11 Dec 2026, as Purchase Orders).
  const blocked = entered && variance != null && Math.abs(variance) > RATE_BLOCK_LIMIT_PCT + 1e-9;
  const pastLimit = !blocked && variance != null && Math.abs(variance) >= RATE_VARIANCE_LIMIT_PCT - 1e-9;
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
  /* The lock can change until the quote becomes a sales order, whatever
     else is read-only. Never disabled by what else is picked here (Mahreen,
     7 Dec 2026): a currency or rate change saves with it, then the lock. */
  const lockEditable = foreign && !converted && !!canLock && !!onRateLock;
  const lockChanged = lockEditable && lockDraft.lock !== !!rateLock;
  // Locking (not yet saved): its reason and documents open.
  const lockDrafting = foreign && lockDraft.lock && !rateLock;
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
  // Save stays on; what's missing shows on its field once Save is tried.
  const rateMissing = entered && typedRate == null;
  const reasonMissing = needsReason && reason.trim() === "";
  const changeValid = !blocked && !reasonMissing && !rateMissing;
  // Locked or unlocked with its own reason and documents, after any change.
  const applyLock = () => {
    if (!lockChanged || !onRateLock) return;
    const files = lockDraft.lock ? (lockDraft.files ?? []).map(({ name, size, type: t }) => ({ name, size, type: t })) : [];
    onRateLock(lockDraft.lock ? "locked" : "unlocked", lockDraft.lock ? lockDraft.reason.trim() : "", files.length ? files : undefined);
  };

  const finish = (next: QuoteCurrencyChoice, subject: string) => {
    onChange({ next, subject });
    applyLock();
    onOpenChange(false);
  };

  const save = () => {
    // Ticking needs a reason (whitespace counts as none), unticking
    // doesn't and records none.
    const lockMissing = lockChanged && lockDraft.lock && lockDraft.reason.trim() === "";
    const changeMissing = canEdit && dirty && !changeValid;
    if (lockMissing || changeMissing) {
      if (lockMissing) setLockErrors(true);
      if (changeMissing) setChangeTried(true);
      setOpenDetails((cur) => ({ change: cur.change || (changeMissing && reasonMissing), lock: cur.lock || lockMissing }));
      return;
    }
    if (!canEdit || !dirty) {
      applyLock();
      onOpenChange(false);
      return;
    }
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
  const rateFrozen = !!rateLock && lockDraft.lock;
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
                      : "Changes here apply to this quote only."}
                </DialogDescription>
              </div>
            </div>
          </div>

          <div className="px-5 py-4 space-y-4 max-h-[70vh] overflow-y-auto" style={{ backgroundColor: "#FAFBFC" }}>
            <Section
              label="Quote total"
              tip={
                currency === customerDefault
                  ? "Defaults to the customer's currency."
                  : `Changed from ${customerDefault}, the customer's currency. Every line converts at the quote date's rate.`
              }
            >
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
                    ariaLabel="Quote total currency"
                    className="!mt-0 !h-10"
                  />
                }
              />
            </Section>

            <Section label="Receive in">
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
                  {/* The rate type shows once, in the card (11 Dec 2026); for a
                      third currency's account the type is picked here. */}
                  {cross && !readOnly && !rateFrozen && (
                    <RateTypeToggle
                      value={type}
                      onChange={(t) => {
                        setType(t);
                        setRateText(null);
                      }}
                      corporateAvailable={crossCorporate}
                    />
                  )}
                  {/* Compare rates beside the choice, the same as on POs
                      (review of 1 Dec 2026, point 7). Nothing for the base currency. */}
                  <span className="ml-auto inline-flex">
                    <CompareRatesLink currency={cross ? cross.from : currency} to={cross ? cross.to : undefined} selected={type} />
                  </span>
                </div>
                {/* Corporate rates are set only in Currency & Exchange Rates (1 Dec
                    2026). A custom rate is this quote's own, never a corporate rate. */}
                {cross ? (
                  /* Into a third currency's account (1 Dec 2026): the rate you
                     receive across, USD to CAD, of the chosen type, today's. */
                  <RateCard
                    from={cross.from}
                    to={cross.to}
                    rate={cross.shown}
                    type={type}
                    source={type === "mid" ? RATE_PROVIDER : "Set by your company"}
                    asOf={type === "mid" ? rateAsOfLine("mid", localTodayIso()) : "From today's corporate rates, or the daily market rate where none is set"}
                  />
                ) : (
                  <>
                    <RateCard
                      from={currency}
                      rate={rate}
                      type={type}
                      entered={entered}
                      source={rateEdited ? null : type === "corporate" && corpQuote.rate != null ? corpQuote.source : source}
                      asOf={!rateEdited && type === "corporate" && corpQuote.rate == null ? null : rateAsOfLine(type, fx.rateDate, corpQuote.effectiveDate, rateEdited)}
                      baseTotal={{ amount: toBase(customerTotal, rate), approx: !rateFrozen }}
                      lock={rateFrozen ? rateLock : null}
                    />
                    {/* Change rate as radio buttons (11 Dec 2026): only for a
                        role with the permission (2 Dec 2026); off while locked. */}
                    {/* Shown greyed out when the configuration can't be changed (16 Dec 2026). */}
                    {canChangeRate && sameCurrency && (
                      <div className="space-y-1.5 pt-1">
                        <span className="flex items-center gap-1.5 text-[12px] text-slate-600" style={{ fontWeight: 500 }}>
                          Change rate
                          <InfoTip label="About changing the rate">{RATE_CHANGE_TIP}</InfoTip>
                        </span>
                        <ChangeRateRadios currency={currency} rateDate={fx.rateDate} choice={choice} onPick={pickChoice} disabled={readOnly || rateFrozen} />
                      </div>
                    )}
                    {entered && !readOnly && !rateFrozen && canChangeRate && (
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
                    {/* More than 10% away: Save shows this and doesn't save. Always in view, as it
                        says why Save won't save. */}
                    {blocked && variance != null && (
                      <Notice
                        tone="red"
                        role="alert"
                        title={`This rate is ${Math.abs(variance).toFixed(1)}% ${variance > 0 ? "higher" : "lower"} than the daily market rate, over your company’s ${RATE_BLOCK_LIMIT_PCT}% limit.`}
                      >
                        Enter a rate within the limit to save.
                      </Notice>
                    )}
                    {/* The warning, reason and documents in an accordion card, as
                        the Partners qualified-vendor cards (11 Dec 2026). */}
                    {changing && (
                      <AccordionCard
                        id="quote-change-rate"
                        icon={ArrowLeftRight}
                        tone="blue"
                        title="Rate change"
                        summary={RATE_CHANGE_TIP}
                        chip={attachments.length ? { text: `${attachments.length} attachment${attachments.length === 1 ? "" : "s"}`, tone: "slate" } : null}
                        open={openDetails.change}
                        onToggle={() => toggleDetails("change")}
                      >
                        {pastLimit && variance != null && (
                          <Notice title={`This rate is ${Math.abs(variance).toFixed(1)}% ${variance > 0 ? "higher" : "lower"} than the daily market rate.`}>
                            Check it before you save.
                          </Notice>
                        )}
                        {/* Optional proof, as Partners attaches files (2 Dec 2026). */}
                        <ReasonAndDocs
                          id="quote-change-rate"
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

            {/* "Lock rate" (3 Dec 2026; Mahreen's copy and controls, 7 Dec
                2026): tick to lock the quote's rate with a reason, untick to
                unlock, until it becomes a sales order; applied on Save, each
                with a history entry. A locked rate passes on to the order.
                Polish (7 Dec, round 2): the rate it locks, the locked summary
                inline, no "Rate locked" tag in the dialog. */}
            {foreign && (
              <section className="space-y-1.5">
                <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Rate lock</p>
                <LockRateField
                  value={lockDraft}
                  onChange={(next) => {
                    setLockDraft(next);
                    // "Enter a reason." waits for the next Save once unticked.
                    if (!next.lock) setLockErrors(false);
                  }}
                  savedLock={rateLock}
                  rate={{ currency, rate, label: rateLabel(type, entered), date: fx.rateDate }}
                  disabled={!lockEditable}
                  showErrors={lockErrors}
                  idSuffix="-config"
                  details={{ open: openDetails.lock, onToggle: () => toggleDetails("lock") }}
                  note={
                    converted
                      ? rateLock
                        ? "The quote became a sales order, which took this locked rate. The lock can't change now."
                        : "The quote became a sales order, so its rate can't be locked now."
                      : !lockEditable
                        ? "This quote can't be changed now, so its rate lock can't change."
                        : undefined
                  }
                />
                {rateLockHistory.length > 0 && (
                  <div className="rounded-xl border border-[#E8ECF1] bg-white px-4 py-3 space-y-1">
                    <p className="text-[10px] uppercase text-slate-400" style={{ fontWeight: 600, letterSpacing: "0.06em" }}>History</p>
                    {[...rateLockHistory].reverse().map((e, i) => (
                      <p key={`${e.at}-${i}`} className="text-[11px] text-slate-500 leading-relaxed">
                        <span className="text-slate-700" style={{ fontWeight: 500 }}>{e.action === "locked" ? "Locked" : "Unlocked"}</span> by {e.by} on{" "}
                        {formatRateDate(e.at)}{e.reason ? ` · ${e.reason}` : ""}
                      </p>
                    ))}
                  </div>
                )}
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
                {readOnly && !lockChanged ? "Close" : "Cancel"}
              </button>
              {(!readOnly || lockChanged) && (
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
