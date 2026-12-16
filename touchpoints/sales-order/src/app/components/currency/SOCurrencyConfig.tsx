import * as React from "react";
import { ArrowLeftRight, FileText, Lock, LockOpen, Paperclip, RotateCcw, Settings2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/app/components/ui/dialog";
import { Checkbox } from "@/app/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/app/components/ui/tooltip";
import { soRateLocked, soReceiveAccount, type SOCurrencyChoice } from "@/app/components/so/soCurrency";
import type { SalesOrder } from "@/app/components/so/types";
import { BASE_CURRENCY, getCurrency, isBaseCurrency } from "@/app/currency/currencies";
import { formatMoney, formatRate, formatRateDate, moneyPrefix } from "@/app/currency/money";
import { crossRate, customerCurrency, localTodayIso, roundTo, soFx } from "@/app/currency/soFx";
import { RECEIVE_ESTIMATE_NOTE, receiveCross } from "@/app/currency/receiveCross";
import { RATES_READ_ON, RATE_PROVIDER, RATE_TYPE_LABEL, rateOn, toBase, type RateType } from "@/app/currency/rates";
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
  COMPANY_RATE_CHANGE_REASON_REQUIRED,
  COMPANY_RATE_LOCKING_ENABLED,
  COMPANY_RATE_TYPE,
  RATE_BLOCK_PCT,
  RATE_WARN_PCT,
  SO_ACTOR,
  docRateQuote,
  rateLabel,
  useCanChangeSORate,
  type SORateChange,
} from "./changeRate";
import type { RateAttachment } from "./RateAttachments";
import { AccordionCard, InfoTip, Notice, ReasonAndDocs } from "./RateDetailsUi";
import {
  LOCK_NOT_LOCKED_HELP,
  LOCK_RATE_LABEL,
  LOCK_REASON_PLACEHOLDER,
  LOCK_TIP_LINES,
  firstPostedInvoice,
  lockRateText,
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
export function RateLockedTag({ lock, lead }: { lock: SORateLock; lead?: string }) {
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
        {lead && <span className="block mb-1">{lead}</span>}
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

/** The rate card (11 Dec 2026, as Purchase Orders has it): the rate type
 *  once, here, with a "Locked" tag once the rate is locked; the rate, one way
 *  only; the order total in the base currency under it, its estimate note in
 *  a tooltip; then the source and the date on one line. */
function RateCard({
  from,
  to,
  rate,
  type,
  entered = false,
  source,
  day,
  baseTotal,
  lock,
}: {
  from: string;
  to?: string;
  rate: number;
  type: RateType;
  entered?: boolean;
  source?: string | null;
  day?: string | null;
  baseTotal?: { amount: number; approx: boolean } | null;
  lock?: SORateLock | null;
}) {
  const parts = [source, day].filter(Boolean) as string[];
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px]">
        <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ backgroundColor: entered ? "#475569" : RATE_HEX[type] }} />
        {/* A typed rate is a "Custom rate" (11 Dec 2026). */}
        <span style={{ color: entered ? "#475569" : RATE_HEX[type], fontWeight: 600 }}>{entered ? "Custom rate" : RATE_TYPE_LABEL[type]}</span>
        {lock && (
          <span className="ml-auto inline-flex">
            <LockedTag lock={lock} />
          </span>
        )}
      </div>
      <div className="mt-1.5 text-[12px] text-slate-700 tabular-nums leading-5" style={{ fontWeight: 500 }}>
        {to ? <>1 {from} = {moneyPrefix(to)}{formatRate(rate)}</> : <>1 {from} = {formatRate(rate)} {BASE_CURRENCY}</>}
      </div>
      {baseTotal && (
        <div className="text-[12px] text-slate-500 tabular-nums leading-5">
          Order total in {BASE_CURRENCY}:{" "}
          <span className="text-slate-700" style={{ fontWeight: 500 }}>
            {baseTotal.approx ? "≈ " : ""}
            {formatMoney(baseTotal.amount, BASE_CURRENCY)}
          </span>
          {/* Unless the rate is locked, it is an estimate: said on hover (11 Dec 2026). */}
          {baseTotal.approx && (
            <span className="inline-flex align-middle ml-1.5">
              <InfoTip label="About this estimate">This rate is an estimate, so the order total in {BASE_CURRENCY} may change.</InfoTip>
            </span>
          )}
        </div>
      )}
      {parts.length > 0 && (
        <div className="mt-1.5 text-[10.5px] text-slate-400 tabular-nums">
          {parts.map((part, i) => (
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

/** "Locked", green, inside the rate card; who, when and why on hover. */
function LockedTag({ lock }: { lock: SORateLock }) {
  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <span
          className="cursor-help inline-flex shrink-0 items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap"
          style={{ color: "#047857", backgroundColor: "#ECFDF5", borderColor: "#A7F3D0", fontWeight: 600 }}
        >
          <Lock className="w-2.5 h-2.5" />
          Locked
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] text-[11px]">
        {rateLockSentence(lock)}
      </TooltipContent>
    </Tooltip>
  );
}

/* ── Change rate (Mahad, 2 Dec 2026; radio buttons and Mahreen's copy,
 * 11 Dec 2026, as Purchase Orders has it) ── */
type RateChoice = RateType | "entered";

/** The Rate change tooltip (Mahreen, 11 Dec 2026), word for word: by the
 *  Change rate label, always in view, and on the Rate change card. */
const RATE_CHANGE_TIP = (
  <>
    <span className="block">Use a corporate rate or enter your own. Applies to this sales order only.</span>
    <span className="block mt-1">IFRS and US GAAP require the exchange rate on the transaction date. Change it only to reflect the rate actually applied.</span>
  </>
);

/** Change rate as radio buttons: Daily market rate, Corporate rate and
 *  Custom rate side by side, each with its subtext and hover; the one in
 *  use is picked. Off while the rate is locked, saying why on hover. */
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
  // The daily market rate with the day it was read, the corporate rate with
  // the month it's in effect for (Mahreen, 11 Dec 2026).
  const midDay = rateDate.slice(0, 10) > RATES_READ_ON ? RATES_READ_ON : rateDate;
  const corpMonth = new Date(`${(corporate.effectiveDate ?? corporate.date).slice(0, 10)}T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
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
  // Save is never disabled (16 Dec 2026): a missing rate or reason shows on
  // its field, in red, once Save is tried.
  const [changeTried, setChangeTried] = React.useState(false);
  // Change rate's and Lock rate's details as an accordion (11 Dec 2026):
  // each opens and closes on its own, so both can be open at once.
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
    setLockOn(savedLocked);
    setLockError(false);
    setLockReason("");
    setLockFiles([]);
    setOpenDetails({ change: false, lock: false });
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
  // The reason only when the company's settings require one (11 Dec 2026);
  // the optional proof shows for any change.
  const changing = rateDirty && changedDraft;
  const needsReason = changing && COMPANY_RATE_CHANGE_REASON_REQUIRED;
  const variance = foreign && changedDraft && midQuote.rate ? ((rate - midQuote.rate) / midQuote.rate) * 100 : null;
  /* Warn at 5%, can't be saved past 10% (3 Dec 2026, as POs; it warned past 2%). */
  const pastLimit = variance != null && Math.abs(variance) >= RATE_WARN_PCT - 1e-9;
  const pastBlock = rateDirty && variance != null && Math.abs(variance) > RATE_BLOCK_PCT + 1e-9;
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
  /* Never disabled by what else is picked here (Mahreen, 7 Dec 2026): a
     currency, account or rate change saves with it, and the lock then holds
     the new rate. Only a posted invoice ends it. */
  // Only when the company has turned on rate locking (11 Dec 2026).
  const lockShown = foreign && COMPANY_RATE_LOCKING_ENABLED;
  const lockEditable = lockShown && lockOpen;
  const lockDirty = lockEditable && lockOn !== savedLocked;
  // Save stays on; what's missing shows on its field once Save is tried.
  const rateMissing = entered && typedRate == null;
  const reasonMissing = needsReason && reason.trim() === "";
  const changeValid = !reasonMissing && !rateMissing && !pastBlock;
  /* Locking needs a reason; Save stays enabled and says so (7 Dec 2026).
     Unlocking needs none (round 2): the history entry has no reason. */
  const lockReasonMissing = lockDirty && lockOn && lockReason.trim() === "";
  /* "Enter a reason." shows only after Save is tried. */
  const lockReasonShown = lockError && lockReasonMissing;
  const lockId = React.useId();
  // Locking (not yet saved) or unlocking, for the accordion.
  const lockDrafting = lockShown && lockOn && !savedLocked;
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
    const changeMissing = !readOnly && dirty && !changeValid;
    if (lockReasonMissing || changeMissing) {
      if (lockReasonMissing) setLockError(true);
      if (changeMissing) setChangeTried(true);
      setOpenDetails((cur) => ({ change: cur.change || (changeMissing && reasonMissing), lock: cur.lock || lockReasonMissing }));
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
                      : "Changes here apply to this sales order only."}
                </DialogDescription>
              </div>
            </div>
          </div>

          <div className="px-5 py-4 space-y-4 max-h-[70vh] overflow-y-auto" style={{ backgroundColor: "#FAFBFC" }}>
            <Section
              label="Customer pays"
              tip={
                fromQuote
                  ? `From quote ${fromQuote}. The currency carries over from the quote and doesn't change.`
                  : currency === customerDefault
                    ? "Defaults to the customer's currency."
                    : `Changed from ${customerDefault}, the customer's currency. Every line converts at the order date's rate.`
              }
            >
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
                  {/* Compare rates, the same as on POs (review of 1 Dec 2026,
                      point 7). Nothing for the base currency. */}
                  <span className="ml-auto inline-flex">
                    <CompareRatesLink currency={cross ? cross.from : currency} to={cross ? cross.to : undefined} selected={type} />
                  </span>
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
                    source={type === "mid" ? RATE_PROVIDER : "Set by your company"}
                    day={type === "mid" ? `Read on ${formatRateDate(localTodayIso())}` : "From today's corporate rates, or the daily market rate where none is set"}
                  />
                ) : (
                <>
                <RateCard
                  from={currency}
                  rate={rate}
                  type={type}
                  entered={entered}
                  day={!rateEdited && type === "corporate" && corpQuote.rate == null ? null : rateDay}
                  source={
                    rateEdited
                      ? null
                      : type === "mid"
                        ? RATE_PROVIDER
                        : corpQuote.rate != null
                          ? corpQuote.source
                          : `No corporate rate set for ${currency}. Finance sets one in Currency & Exchange Rates.`
                  }
                  baseTotal={{ amount: toBase(customerTotal, rate), approx: !rateHeld }}
                  lock={rateHeld ? so.rateLock : null}
                />
                {/* Change rate as radio buttons (11 Dec 2026), only for a role
                    with the permission (2 Dec 2026); off while the rate is locked. */}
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
                      aria-invalid={changeTried && (rateMissing || pastBlock) ? true : undefined}
                      className={`h-8 w-[140px] px-2.5 rounded-md border bg-white text-[12.5px] tabular-nums outline-none focus:ring-1 ${
                        changeTried && (rateMissing || pastBlock) ? "border-red-400 ring-2 ring-red-100" : "border-border focus:border-primary focus:ring-primary/20"
                      }`}
                    />
                    {changeTried && rateMissing && (
                      <span className="text-[11px] text-red-600" role="alert">Enter a rate.</span>
                    )}
                  </label>
                )}
                {/* More than 10% away: Save shows this and doesn't save (3 Dec 2026). Always in
                    view, as it says why Save won't save (Mahreen's copy, 11 Dec 2026). */}
                {pastBlock && variance != null && (
                  <Notice
                    tone="red"
                    role="alert"
                    title={`This rate is ${Math.abs(variance).toFixed(1)}% ${variance > 0 ? "higher" : "lower"} than the daily market rate, over your company’s ${RATE_BLOCK_PCT}% limit.`}
                  >
                    Enter a rate within the limit to save.
                  </Notice>
                )}
                {/* The warning, reason and documents in an accordion card, as the
                    Partners qualified-vendor cards (11 Dec 2026). */}
                {changing && (
                  <AccordionCard
                    id={`so-change-rate-${so.id}`}
                    icon={ArrowLeftRight}
                    tone="blue"
                    title="Rate change"
                    summary={RATE_CHANGE_TIP}
                    chip={attachments.length ? { text: `${attachments.length} attachment${attachments.length === 1 ? "" : "s"}`, tone: "slate" } : null}
                    open={openDetails.change}
                    onToggle={() => toggleDetails("change")}
                  >
                    {pastLimit && !pastBlock && variance != null && (
                      <Notice title={`This rate is ${Math.abs(variance).toFixed(1)}% ${variance > 0 ? "higher" : "lower"} than the daily market rate.`}>
                        Check it before you save.
                      </Notice>
                    )}
                    {/* Optional proof, as Partners attaches files (2 Dec 2026). */}
                    <ReasonAndDocs
                      id={`so-change-rate-${so.id}`}
                      reason={reason}
                      onReasonChange={needsReason ? setReason : undefined}
                      placeholder="Enter a reason..."
                      error={changeTried && reasonMissing}
                      files={attachments}
                      onFilesChange={setAttachments}
                    />
                  </AccordionCard>
                )}
                </>
                )}
              </section>
            )}

            {/* Rate lock (3 Dec 2026; Mahreen's copy 7 Dec 2026): one
                accordion card, the checkbox in its header, its copy in the
                title's tooltip (11 Dec 2026). Ticking asks for a reason and
                optional documents; a saved lock shows who, when and why.
                Changeable until the first invoice posts, read-only after. */}
            {lockShown && (
              <section className="space-y-1.5">
                <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Rate lock</p>
                <AccordionCard
                  id={`so-rate-lock-${so.id}`}
                  icon={!lockOn && savedLocked ? LockOpen : Lock}
                  tone="emerald"
                  lead={
                    <Checkbox
                      id={lockId}
                      checked={lockOn}
                      disabled={!lockEditable}
                      onCheckedChange={(v) => {
                        setLockOn(v === true);
                        setLockReason("");
                        setLockFiles([]);
                        setLockError(false);
                      }}
                      aria-label={LOCK_RATE_LABEL}
                    />
                  }
                  labelFor={lockEditable ? lockId : undefined}
                  title={LOCK_RATE_LABEL}
                  summary={
                    <>
                      {/* Mahreen's copy, 11 Dec 2026, word for word. */}
                      <span className="block">{LOCK_TIP_LINES[0]}</span>
                      <span className="block mt-1">{LOCK_TIP_LINES[1]}</span>
                      {postedInvoice && (
                        <span className="block mt-1">
                          {savedLocked ? "The rate is locked." : "The rate isn't locked."} Invoice {postedInvoice.number} has posted, so the rate lock can't change now.
                        </span>
                      )}
                    </>
                  }
                  chip={savedLocked && lockOn ? { text: "Locked", tone: "emerald" } : savedLocked && !lockOn ? { text: "Unlocking", tone: "amber" } : null}
                  open={(lockDrafting || (savedLocked && lockOn && !!so.rateLock)) && openDetails.lock}
                  onToggle={lockDrafting || (savedLocked && lockOn && !!so.rateLock) ? () => toggleDetails("lock") : undefined}
                >
                  {lockDrafting && (
                    <ReasonAndDocs
                      id={lockId}
                      reason={lockReason}
                      onReasonChange={(v) => {
                        setLockReason(v);
                        if (v.trim()) setLockError(false);
                      }}
                      placeholder={LOCK_REASON_PLACEHOLDER}
                      error={lockReasonShown}
                      files={lockFiles}
                      onFilesChange={setLockFiles}
                    />
                  )}
                  {savedLocked && lockOn && so.rateLock && (
                    <RateLockSummary lock={so.rateLock} rateText={lockRateText(fx.currency, fx.rate)} rateName={rateLabel(fx.rateType, savedEntered)} />
                  )}
                </AccordionCard>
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
