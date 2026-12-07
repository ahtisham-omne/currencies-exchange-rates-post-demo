import * as React from "react";
import { AlertTriangle, Check, ChevronDown, FileText, Lock, Paperclip, RotateCcw, Settings2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/app/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/app/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/app/components/ui/tooltip";
import { soRateLocked, soReceiveAccount, type SOCurrencyChoice } from "@/app/components/so/soCurrency";
import type { SalesOrder } from "@/app/components/so/types";
import { BASE_CURRENCY, getCurrency, isBaseCurrency } from "@/app/currency/currencies";
import { formatMoney, formatRate, formatRateDate, moneyPrefix } from "@/app/currency/money";
import { crossRate, customerCurrency, localTodayIso, roundTo, soFx } from "@/app/currency/soFx";
import { RECEIVE_ESTIMATE_NOTE, receiveCross } from "@/app/currency/receiveCross";
import { RATE_PROVIDER, RATE_TYPE_LABEL, rateOn, toBase, type RateType } from "@/app/currency/rates";
import { DEFAULT_ACCOUNT_ID, getCompanyAccount, isEligibleAccount, type CompanyAccount } from "@/app/currency/companyAccounts";
import { CurrencyFlag } from "./CurrencyChip";
import { CompareRatesLink } from "./CompareRates";
import { linkProvider } from "./ProviderLink";
import {
  AccountPicker,
  CurrencyPicker,
  RateTypeToggle,
  SOCurrencyConfirmDialog,
  type SOCurrencyChange,
  type SOCurrencyTotals,
} from "./SOCurrencyFields";
import {
  COMPANY_RATE_TYPE,
  OTHER_RATE_TYPE,
  RATE_BLOCK_PCT,
  RATE_WARN_PCT,
  SO_ACTOR,
  docRateQuote,
  rateLabel,
  useCanChangeSORate,
  type SORateChange,
} from "./changeRate";
import { RateAttachments, type RateAttachment } from "./RateAttachments";
import {
  LOCK_LOCKED_HELP,
  LOCK_NOT_LOCKED_HELP,
  LOCK_RATE_LABEL,
  LOCK_REASON_MISSING,
  LOCK_REASON_PLACEHOLDER,
  LOCK_UNLOCKING,
  LOCK_WARNING,
  firstPostedInvoice,
  lockRateText,
  lockWhichRate,
  rateLockSentence,
  soRateIsLocked,
  type SORateLock,
} from "./rateLock";

/* ── The order's currency: Order Summary block and Currency Configuration ──
 * Ported from the earlier Sales Orders touchpoint (OrderSummaryCurrencyBlock,
 * OrderCurrencyConfigModal) onto the redesign's currency model, in the shape
 * Purchase Orders uses, and reworked to the Currency Touchpoints Map
 * (24 Nov 2026, "Sales order after conversion"):
 *  - "Customer pays": the amount and the order's currency, the quote's or
 *    the customer's by default (spec 4.3). Changing it converts every line
 *    at the order date's rates, after the same confirmation the redesign
 *    shows (SOCurrencyConfirmDialog). An order made from a quote keeps the
 *    quote's currency: it can't change here.
 *  - "You receive in": an account, not a bare currency. The bank or cash
 *    account the customer's payment goes to, in any currency
 *    (companyAccounts.ts); into a third currency's, the estimate in it at
 *    today's direct rate (1 Dec 2026).
 *  - No "Base equivalent" in the dialog (1 Dec 2026): Currency information
 *    on the Order Summary shows the base figure.
 *  - "Exchange rate": the order date's (or the quote's), the daily market
 *    rate or the corporate rate (finance's, set in Currency & Exchange Rates,
 *    read-only here), with its date; for a third currency's account, the
 *    pair you receive across (USD to CAD). A new version can take today's rate.
 * Laid out as Purchase Orders has it (POCurrencyConfigDialog, 25 Nov 2026).
 * The configuration is read-only once the order is confirmed (leaves
 * Draft); the exchange rate shows no lock of its own anywhere (25 Nov 2026).
 * An order from a quote starts with the quote's configuration (currency,
 * rate, rate type, account); as a Draft its rate and account can still
 * change. */

const FONT = "Inter, system-ui, sans-serif";

const RATE_HEX: Record<RateType, string> = { mid: "#7C3AED", corporate: "#B45309" };
const RATE_TINT: Record<RateType, string> = { mid: "rgba(124,58,237,0.08)", corporate: "rgba(180,83,9,0.10)" };

/** "₨645.20 PKR": an amount with its code, as the block writes it. */
const withCode = (n: number, code: string) => {
  const t = formatMoney(n, code);
  return t.includes(code) ? t : `${t} ${code}`;
};

/** "Pakistani Rupee (PKR)": a currency by name, as the block writes it. */
const currencyNameWithCode = (code: string) => {
  const upper = code.toUpperCase();
  return `${getCurrency(upper)?.name ?? upper} (${upper})`;
};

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
 *  the day of the order's rate when it was taken on another day. */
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

/** "Changed for this order" (2 Dec 2026): the rate was changed with Change
 *  rate. Its hover says who changed it, when, from what and why. */
export function ChangedRateTag({ tip }: { tip?: React.ReactNode }) {
  const tag = (
    <span
      className="inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap"
      style={{ color: "#1D4ED8", backgroundColor: "#EFF6FF", borderColor: "#BFDBFE", fontWeight: 600 }}
    >
      Changed for this order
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

/** The Changed for this order hover: who changed the rate, when, from what, and why. */
export function changeTip(change: SORateChange): React.ReactNode {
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


/** "Rate locked" (3 Dec 2026): the order's rate is locked, so its customer
 *  invoices take it. The hover (Mahreen's copy, 7 Dec 2026) is exactly
 *  "Locked by {name} on {date}. {reason}", with " From quote {number}."
 *  after it on an order locked on a quote. */
export function RateLockedTag({ lock }: { lock: SORateLock }) {
  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <span
          className="cursor-help inline-flex shrink-0 items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap"
          style={{ color: "#047857", backgroundColor: "#ECFDF5", borderColor: "#A7F3D0", fontWeight: 600 }}
        >
          <Lock className="w-2.5 h-2.5" />
          Rate locked
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] text-[11px]">
        {rateLockSentence(lock)}
      </TooltipContent>
    </Tooltip>
  );
}

/** The locked rate, inline in Currency configuration (7 Dec 2026, round 2):
 *  a light grey box with "1 USD = ₨277.44 · Daily market rate", then the
 *  hover's sentence "Locked by {name} on {date}. {reason}" (with " From quote
 *  {number}." on an order locked on a quote), and any attachments as chips. */
export function RateLockSummary({ lock, rateText, rateName }: { lock: SORateLock; rateText: string; rateName: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 space-y-1">
      <p className="flex items-center gap-1.5 text-[12px] text-slate-700 tabular-nums" style={{ fontWeight: 500 }}>
        <Lock className="w-3 h-3 text-emerald-700 shrink-0" />
        {rateText}
        <span className="text-slate-500" style={{ fontWeight: 400 }}>· {rateName}</span>
      </p>
      <p className="text-[11px] text-slate-600 leading-relaxed">{rateLockSentence(lock)}</p>
      {!!lock.attachments?.length && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {lock.attachments.map((a, i) => (
            <span
              key={`${a.name}-${i}`}
              className="inline-flex items-center gap-1 max-w-[220px] px-1.5 py-0.5 rounded-md border border-slate-200 bg-white text-[10.5px] text-slate-600"
              title={a.size ? `${a.name} · ${a.size}` : a.name}
            >
              <Paperclip className="w-2.5 h-2.5 shrink-0 text-slate-400" />
              <span className="truncate">{a.name}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** "From quote" (3 Dec 2026): an order from a quote that kept the quote's
 *  rate, unlocked. The hover names the quote: "From quote QT-1042". */
export function FromQuoteTag({ quote, detail }: { quote: string; detail?: string }) {
  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <span
          className="cursor-help inline-flex shrink-0 items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap"
          style={{ color: "#475569", backgroundColor: "#F8FAFC", borderColor: "#E2E8F0", fontWeight: 600 }}
        >
          <FileText className="w-2.5 h-2.5" />
          From quote
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] text-[11px]">
        <span className="block">From quote {quote}</span>
        {detail && <span className="block mt-1">{detail}</span>}
      </TooltipContent>
    </Tooltip>
  );
}

/** Beside an order's rate: "Rate locked", or "From quote" when it kept an
 *  unlocked quote's rate; nothing otherwise. */
export function RateOriginTag({ so }: { so: SalesOrder }) {
  const fx = soFx(so);
  if (fx.isBase) return null;
  if (soRateIsLocked(so) && so.rateLock) return <RateLockedTag lock={so.rateLock} />;
  if (so.sourceQuoteRef && so.quoteRate !== "today" && !so.rateChange && !so.rateEdited) {
    return <FromQuoteTag quote={so.sourceQuoteRef} detail={`The quote's ${RATE_TYPE_LABEL[fx.rateType].toLowerCase()} of ${formatRateDate(fx.rateDate)}, kept when it was converted. ${LOCK_NOT_LOCKED_HELP}`} />;
  }
  return null;
}

/* ── Order Summary: CURRENCY ───────────────────────────────────────── */

export function SOCurrencySummary({ so, total, onViewConfig }: { so: SalesOrder; total: number; onViewConfig: () => void }) {
  const fx = soFx(so);
  const account = soReceiveAccount(so);
  const fromQuote = so.sourceQuoteRef || null;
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
     currency it is the "Base equivalent". A base-currency order paid into a
     base account has nothing to convert: what the customer pays, and the
     short note. */
  const rows: SummaryRow[] = [{ label: "Customer pays", flag: fx.currency, value: withCode(total, fx.currency) }];
  if (cross) {
    rows.push(
      { label: "You receive in", value: accountLine(account) },
      { label: "You receive", value: `≈ ${formatMoney(cross.amount, cross.account)}` },
      {
        label: "Exchange rate",
        value: blockRateShort(cross.from, cross.shown, cross.to),
        sub: fx.isBase ? RECEIVE_ESTIMATE_NOTE : (
          <span className="inline-flex flex-wrap items-center justify-end gap-1">
            <RateTypeChip type={fx.rateType} />
            <RateOriginTag so={so} />
          </span>
        ),
      },
    );
    if (!fx.isBase) rows.push({ label: "Base equivalent", value: `≈ ${formatMoney(baseTotal, BASE_CURRENCY)}`, sub: baseEstimateNote(fx.rateDate) });
  } else if (!fx.isBase) {
    rows.push(
      { label: "You receive in", value: accountLine(account) },
      isBaseCurrency(account.currency)
        ? { label: "You receive", value: `≈ ${formatMoney(baseTotal, BASE_CURRENCY)}` }
        : { label: "Base equivalent", value: `≈ ${formatMoney(baseTotal, BASE_CURRENCY)}` },
    );
  }

  const rateTip = so.rateEdited
    ? `Entered on this order (${formatRateDate(fx.rateDate)}, the order date)`
    : fromQuote
      ? so.quoteRate === "today"
        ? `Today's ${RATE_TYPE_LABEL[fx.rateType].toLowerCase()} when quote ${fromQuote} was converted (${formatRateDate(fx.rateDate)}).`
        : `From quote ${fromQuote}: its ${RATE_TYPE_LABEL[fx.rateType].toLowerCase()} of ${formatRateDate(fx.rateDate)}.`
      : fx.rateType === "mid"
        ? `The daily market rate on ${formatRateDate(fx.rateDate)}, the order date · ${RATE_PROVIDER}`
        : `Finance's corporate rate in effect on ${formatRateDate(fx.rateDate)}, the order date`;

  return (
    <div className="border-t border-muted pt-3 mt-3 space-y-2" style={{ fontFamily: FONT }}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[9.5px] uppercase text-slate-400" style={{ fontWeight: 600, letterSpacing: "0.06em" }}>
          Currency information
        </span>
        {/* No lock on the rate (25 Nov 2026): the configuration locks with the
            order, the exchange rate shows no lock of its own. */}
      </div>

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

      {cross ? null : !fx.isBase ? (
        <div className="flex items-start justify-between gap-2">
          <p className="text-slate-400 shrink-0 pt-0.5" style={{ fontSize: 10, fontWeight: 500 }}>Exchange rate</p>
          <div className="flex flex-col items-end min-w-0">
            <p className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1 text-slate-700 tabular-nums text-right" style={{ fontSize: 12, fontWeight: 500 }}>
              <span className="whitespace-nowrap">{blockRateShort(fx.currency, fx.rate, BASE_CURRENCY)}</span>
              <Tooltip delayDuration={200}>
                <TooltipTrigger asChild>
                  <span className="cursor-help shrink-0">
                    <RateTypeChip type={fx.rateType} entered={!!so.rateEdited} />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[240px] text-[11px]">
                  {rateTip}
                </TooltipContent>
              </Tooltip>
              {so.rateChange && <ChangedRateTag tip={changeTip(so.rateChange)} />}
              <RateOriginTag so={so} />
            </p>
          </div>
        </div>
      ) : (
        <p className="text-slate-400" style={{ fontSize: 10.5 }}>
          {BASE_CURRENCY} is the base currency, so there's no conversion.
        </p>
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

/* ── Currency Configuration ────────────────────────────────────────── */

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
      <span className="truncate" title={text}>{text}</span>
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

/** Under the rate: the day a daily market rate was read, or from when a
 *  corporate rate is in effect. A rate is read once a day and fixed for
 *  that date, so no time of day (Eli's ruling, 26 Nov 2026): "Read on
 *  Nov 09, 2026", the order's rate date, instead of "Rate updated as of
 *  {date}, {time}". */
export function rateAsOfLine(type: RateType, date: string, effectiveDate?: string | null, entered?: boolean): string {
  if (entered) return `Entered on this order · effective from ${formatRateDate(date)}`;
  if (type === "mid") return `Read on ${formatRateDate(date)}`;
  return `Effective from ${formatRateDate(effectiveDate ?? date)}`;
}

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
      {/* rateAsOfLine: "Read on Nov 09, 2026" or "Effective from
          May 01, 2026". The rate itself never locks
          (25 Nov 2026); only the configuration does, once the order is
          confirmed. */}
      <div className="mt-1.5 text-[10.5px] text-slate-400 tabular-nums">{day}</div>
    </div>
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

export function SOCurrencyConfigDialog({
  so,
  open,
  onOpenChange,
  canEdit,
  totals,
  totalsFor,
  onChange,
}: {
  so: SalesOrder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** False once the order is confirmed (has left Draft): the dialog is read-only. */
  canEdit: boolean;
  /** The order's totals in its currency, for the convert confirmation. */
  totals: SOCurrencyTotals;
  /** The totals the order would have in another currency or at another rate. */
  totalsFor?: (next: SOCurrencyChoice) => SOCurrencyTotals;
  onChange: (change: SOCurrencyChange) => void;
}) {
  const fx = soFx(so);
  const customerDefault = customerCurrency(so.customer);
  const savedAccount = soReceiveAccount(so).id;
  /* Made from a quote: the quote's currency, which can't change here. Its
     rate and account can, while the order is a Draft. */
  const fromQuote = so.sourceQuoteRef || null;
  const readOnly = !canEdit;
  /* The rate lock (3 Dec 2026): it can be set or lifted, with a reason,
     until the first invoice posts, whatever the order's status. A locked
     rate can't change: unlock it first. */
  const savedLocked = soRateIsLocked(so);
  const postedInvoice = firstPostedInvoice(so);
  const lockOpen = !postedInvoice && so.status !== "Cancelled" && so.status !== "Archived";
  const [lockOn, setLockOn] = React.useState(savedLocked);
  const [lockReason, setLockReason] = React.useState("");
  /* Saving a lock change with no reason: "Enter a reason." under the field. */
  const [lockError, setLockError] = React.useState(false);
  const [lockFiles, setLockFiles] = React.useState<RateAttachment[]>([]);
  /* Locked and staying locked: the rate and the currency are fixed. */
  const rateHeld = savedLocked && lockOn;
  const currencyFixed = readOnly || !!fromQuote || rateHeld;

  const [currency, setCurrency] = React.useState(fx.currency);
  const [accountId, setAccountId] = React.useState(savedAccount);
  const canChangeRate = useCanChangeSORate();
  const savedEntered = !!so.rateEdited && !fx.isBase;
  const [type, setType] = React.useState<RateType>(fx.rateType);
  // Change rate: a typed rate, why the rate changed, and optional proof.
  const [entered, setEntered] = React.useState(savedEntered);
  const [rateText, setRateText] = React.useState<string | null>(savedEntered ? String(fx.rate) : null);
  const [reason, setReason] = React.useState("");
  const [attachments, setAttachments] = React.useState<RateAttachment[]>([]);
  const [confirming, setConfirming] = React.useState(false);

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
    setLockOn(savedLocked);
    setLockError(false);
    setLockReason("");
    setLockFiles([]);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const corpQuote = docRateQuote(currency, fx.rateDate, "corporate");
  const midQuote = rateOn(currency, fx.rateDate, "mid");
  const foreign = !isBaseCurrency(currency);
  const sameCurrency = currency === fx.currency;
  // The rate the draft would use: the order's own while nothing about it changes.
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

  /* What the customer pays in the draft currency. Fixed pricing-rule
     amounts are written in base and follow the rate, so a new rate can move
     it too (totalsFor works it out the way the order will). */
  const customerTotal =
    sameCurrency && !rateChanged
      ? totals.total
      : totalsFor
        ? totalsFor({ currency, rateType: type, exchangeRate: rate }).total
        : sameCurrency
          ? totals.total
          : roundTo(currency, totals.total * crossRate(fx.rate, rate));
  const account = getCompanyAccount(accountId) ?? getCompanyAccount(DEFAULT_ACCOUNT_ID)!;
  // An account in neither the base nor the drafted currency: the estimate in
  // its currency at today's direct rate (1 Dec 2026, as Purchase Orders has it).
  const cross = receiveCross({ currency, rateType: type }, account.currency, customerTotal);
  // A corporate rate for the pair needs one on at least one side (the other takes its daily market rate).
  const crossCorporate =
    (foreign && rateOn(currency, localTodayIso(), "corporate").rate != null) ||
    rateOn(account.currency, localTodayIso(), "corporate").rate != null;

  const dirty = currency !== fx.currency || accountId !== savedAccount || rateChanged;

  // Change rate against what the order has: anything but the company rate is
  // a change for this order, which needs a reason and warns past the limit.
  const rateDirty = rateChanged && sameCurrency && !cross;
  const changedDraft = rateDirty ? entered || type !== COMPANY_RATE_TYPE : !!so.rateChange;
  const needsReason = rateDirty && changedDraft;
  const variance = foreign && changedDraft && midQuote.rate ? ((rate - midQuote.rate) / midQuote.rate) * 100 : null;
  /* Warn at 5%, can't be saved past 10% (3 Dec 2026, as POs; it warned past 2%). */
  const pastLimit = variance != null && Math.abs(variance) >= RATE_WARN_PCT - 1e-9;
  const pastBlock = rateDirty && variance != null && Math.abs(variance) > RATE_BLOCK_PCT + 1e-9;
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
  /* Never disabled by what else is picked here (Mahreen, 7 Dec 2026): a
     currency, account or rate change saves with it, and the lock then holds
     the new rate. Only a posted invoice ends it. */
  const lockEditable = foreign && lockOpen;
  const lockDirty = lockEditable && lockOn !== savedLocked;
  const canSave =
    (dirty || lockDirty) &&
    (!dirty || ((!needsReason || reason.trim() !== "") && (!entered || typedRate != null) && !pastBlock));
  /* Locking needs a reason; Save stays enabled and says so (7 Dec 2026).
     Unlocking needs none (round 2): the history entry has no reason. */
  const lockReasonMissing = lockDirty && lockOn && lockReason.trim() === "";
  /* "Enter a reason." shows only after Save is tried. */
  const lockReasonShown = lockError && lockReasonMissing;
  const lockReasonId = React.useId();
  /* The lock as it will be saved: who, when and why; unchanged when left out. */
  const nextLock = (): SORateLock | undefined =>
    lockDirty
      ? {
          locked: lockOn,
          by: SO_ACTOR,
          at: new Date().toISOString(),
          reason: lockOn ? lockReason.trim() : "",
          ...(lockOn && lockFiles.length ? { attachments: lockFiles.map(({ name, size, type: t }) => ({ name, size, type: t })) } : {}),
        }
      : undefined;

  const finish = (next: SOCurrencyChoice, subject: string) => {
    onChange({ next, subject });
    onOpenChange(false);
  };

  const save = () => {
    if ((readOnly || !dirty) && !lockDirty) {
      onOpenChange(false);
      return;
    }
    if (!canSave) return;
    if (lockReasonMissing) {
      setLockError(true);
      return;
    }
    const rateLock = nextLock();
    if (readOnly || !dirty) {
      // Only the lock changed.
      finish({ currency: fx.currency, rateType: fx.rateType, exchangeRate: fx.rate, rateEdited: savedEntered, rateLock }, "Rate lock");
      return;
    }
    if (currency !== fx.currency) {
      setConfirming(true);
      return;
    }
    const rateChange: SORateChange | null | undefined = !rateDirty
      ? undefined
      : changedDraft
        ? {
            reason: reason.trim(),
            by: SO_ACTOR,
            on: new Date().toISOString(),
            from: { rate: fx.rate, label: rateLabel(fx.rateType, savedEntered) },
            ...(attachments.length ? { attachments: attachments.map(({ name, size, type: t }) => ({ name, size, type: t })) } : {}),
          }
        : null;
    finish(
      { currency, rateType: type, exchangeRate: rate, rateEdited, payToAccount: accountId, rateChange, ...(rateLock && { rateLock }) },
      rateChanged ? "Exchange rate" : "You receive",
    );
  };

  /* Another currency: any account can still take it (25 Nov 2026). */
  const pickCurrency = (c: string) => {
    setCurrency(c);
    setEntered(false);
    setRateText(null);
    setReason("");
    setAttachments([]);
    if (!isEligibleAccount(account, c)) setAccountId(DEFAULT_ACCOUNT_ID);
  };

  const reset = () => {
    // An order from a quote keeps the quote's currency.
    setCurrency(fromQuote ? fx.currency : customerDefault);
    setAccountId(DEFAULT_ACCOUNT_ID);
    setType(COMPANY_RATE_TYPE);
    setEntered(false);
    setRateText(null);
    setReason("");
    setAttachments([]);
  };

  /* The configuration is read-only once the order is confirmed; the rate
     itself shows no lock (25 Nov 2026). */
  const locked = soRateLocked(so);
  /* Under the rate: the day the daily market rate was read (the order's
     rate date), or from when the corporate rate is in effect. */
  const rateDay = `${rateAsOfLine(type, fx.rateDate, corpQuote.effectiveDate, rateEdited)}${
    fromQuote && !rateChanged && !rateEdited ? (so.quoteRate === "today" ? ` · today's rate when quote ${fromQuote} was converted` : ` · from quote ${fromQuote}`) : ""
  }`;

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
                    ? lockEditable
                      ? "This order is confirmed, so its currency configuration can't be changed. Its rate can still be locked or unlocked until the first invoice posts."
                      : "This order is confirmed, so its currency configuration can't be changed."
                    : readOnly
                      ? "This order can't be changed now, so its currency configuration is read-only."
                      : "For this order only. The customer's currency stays the same."}
                </DialogDescription>
              </div>
            </div>
          </div>

          <div className="px-5 py-4 space-y-4 max-h-[70vh] overflow-y-auto" style={{ backgroundColor: "#FAFBFC" }}>
            <Section label="Customer pays">
              <AmountRow
                text={formatMoney(customerTotal, currency)}
                picker={
                  <CurrencyPicker
                    value={currency}
                    onPick={pickCurrency}
                    disabled={currencyFixed}
                    customerDefault={customerDefault}
                    ariaLabel="Customer pays currency"
                    className="!mt-0 !h-10"
                  />
                }
              />
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {fromQuote
                  ? `From quote ${fromQuote}. The currency carries over from the quote and doesn't change.`
                  : currency === customerDefault
                    ? "Defaults to the customer's currency."
                    : `Changed from ${customerDefault}, the customer's currency. Every line converts at the order date's rate.`}
              </p>
            </Section>

            <Section label="You receive in">
              <AccountPicker
                value={accountId}
                docCurrency={currency}
                onPick={setAccountId}
                disabled={readOnly}
                ariaLabel="You receive into"
                className="!mt-0 !h-10"
              />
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
                Order Summary's Currency information and on the sales orders list. */}

            {(foreign || cross) && (
              <section className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Exchange rate</p>
                  {!cross && changedDraft && <ChangedRateTag tip={!rateDirty && so.rateChange ? changeTip(so.rateChange) : undefined} />}
                  {!cross ? (
                    /* Change rate, only for a role with the permission (2 Dec
                       2026); everyone else sees the rate type. */
                    !readOnly && canChangeRate && sameCurrency && !rateHeld ? (
                      <ChangeRateMenu currency={currency} rateDate={fx.rateDate} choice={choice} onPick={pickChoice} />
                    ) : (
                      <span className="ml-auto"><RateTypeChip type={type} entered={entered} /></span>
                    )
                  ) : readOnly || rateHeld ? (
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
                    2026). A rate typed with Change rate (2 Dec 2026) is this order's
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
                    day={type === "mid" ? `Read on ${formatRateDate(localTodayIso())}` : "From today's corporate rates, or the daily market rate where none is set"}
                  />
                ) : (
                <>
                <RateCard
                  from={currency}
                  rate={rate}
                  type={type}
                  entered={entered}
                  day={rateDay}
                  source={
                    rateEdited
                      ? "Entered on this order"
                      : type === "mid"
                        ? RATE_PROVIDER
                        : corpQuote.rate != null
                          ? corpQuote.source.replace(/^Set by/, "set by")
                          : `No corporate rate set for ${currency}. Finance sets one in Currency & Exchange Rates.`
                  }
                />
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
                  <p className={`flex items-start gap-1.5 text-[11px] leading-relaxed ${pastBlock ? "text-red-700" : "text-amber-800"}`}>
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                    <span>
                      This rate is {Math.abs(variance).toFixed(2)}% {variance > 0 ? "higher" : "lower"} than the daily market rate for {formatRateDate(fx.rateDate)}.
                      {pastBlock && ` A rate more than ${RATE_BLOCK_PCT}% from the daily market rate can't be used.`}
                    </span>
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

            {/* Rate lock (3 Dec 2026; Mahreen's copy 7 Dec 2026; polish of
                7 Dec 2026, round 2): a "Lock rate" checkbox. Unticked: the
                not-locked line. Ticking: the amber warning, which rate gets
                locked, and a Reason ("Enter a reason." only after Save is
                tried). Locked: a summary of the rate and who locked it, then
                the locked line. Unticking a locked rate needs no reason: an
                amber line says what unlocking does. Changeable until the
                first invoice posts; read-only after, with the summary. No
                "Rate locked" tag beside the title here: the checkbox and the
                summary say it. */}
            {foreign && (
              <section className="space-y-1.5">
                <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Rate lock</p>
                <label
                  className={`inline-flex items-center gap-2 text-[12px] text-slate-700 ${lockEditable ? "cursor-pointer" : "opacity-60 cursor-not-allowed"}`}
                  style={{ fontWeight: 500 }}
                >
                  <input
                    type="checkbox"
                    checked={lockOn}
                    disabled={!lockEditable}
                    onChange={(e) => {
                      setLockOn(e.target.checked);
                      setLockReason("");
                      setLockFiles([]);
                      setLockError(false);
                    }}
                    className={`w-3.5 h-3.5 accent-primary ${lockEditable ? "cursor-pointer" : "cursor-not-allowed"}`}
                  />
                  {LOCK_RATE_LABEL}
                </label>
                {savedLocked && so.rateLock && (lockOn || !lockEditable) && (
                  <RateLockSummary lock={so.rateLock} rateText={lockRateText(fx.currency, fx.rate)} rateName={rateLabel(fx.rateType, savedEntered)} />
                )}
                {postedInvoice ? (
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {savedLocked ? "The rate is locked." : "The rate isn't locked."} Invoice {postedInvoice.number} has posted, so the rate lock can't change now.
                  </p>
                ) : (
                  <>
                    {!lockOn && !savedLocked && <p className="text-[11px] text-slate-500 leading-relaxed">{LOCK_NOT_LOCKED_HELP}</p>}
                    {!lockOn && savedLocked && (
                      <p className="flex items-start gap-1.5 text-[11px] text-amber-800 leading-relaxed">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                        {LOCK_UNLOCKING}
                      </p>
                    )}
                    {rateHeld && <p className="text-[11px] text-slate-500 leading-relaxed">{LOCK_LOCKED_HELP}</p>}
                    {lockOn && !savedLocked && (
                      <>
                        <p className="flex items-start gap-1.5 text-[11px] text-amber-800 leading-relaxed">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                          {LOCK_WARNING}
                        </p>
                        <p className="text-[11px] text-slate-500 leading-relaxed tabular-nums">
                          {lockWhichRate(currency, rate, rateLabel(type, entered), fx.rateDate)}
                        </p>
                        <div>
                          <label htmlFor={lockReasonId} className="block text-[11px] text-slate-600 mb-1" style={{ fontWeight: 600 }}>
                            Reason <span className="text-red-500">*</span>
                          </label>
                          <textarea
                            id={lockReasonId}
                            value={lockReason}
                            onChange={(e) => {
                              setLockReason(e.target.value);
                              if (e.target.value.trim()) setLockError(false);
                            }}
                            placeholder={LOCK_REASON_PLACEHOLDER}
                            rows={2}
                            aria-invalid={lockReasonShown || undefined}
                            aria-describedby={lockReasonShown ? `${lockReasonId}-error` : undefined}
                            className={`w-full px-2.5 py-1.5 rounded-md border bg-white text-[12px] outline-none resize-none focus:ring-1 ${
                              lockReasonShown ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-border focus:border-primary focus:ring-primary/20"
                            }`}
                          />
                          {lockReasonShown && (
                            <p id={`${lockReasonId}-error`} className="mt-1 text-[11px] text-red-600">{LOCK_REASON_MISSING}</p>
                          )}
                        </div>
                        <RateAttachments files={lockFiles} onChange={setLockFiles} />
                      </>
                    )}
                  </>
                )}
              </section>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[#EEF2F6] bg-white px-5 py-3">
            <button
              type="button"
              onClick={reset}
              disabled={readOnly || rateHeld}
              className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500 hover:text-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              style={{ fontWeight: 500 }}
              title={fromQuote ? `The quote's currency, ${BASE_CURRENCY} account 1010 and the daily market rate` : `The customer's currency, ${BASE_CURRENCY} account 1010 and the daily market rate`}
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
        <SOCurrencyConfirmDialog
          so={so}
          totals={totals}
          totalsFor={totalsFor}
          to={currency}
          rateType={type}
          onCancel={() => setConfirming(false)}
          onConfirm={(next) => {
            setConfirming(false);
            const rateLock = nextLock();
            finish({ ...next, payToAccount: accountId, ...(rateLock && { rateLock }) }, "Currency");
          }}
        />
      )}
    </>
  );
}
