import * as React from "react";
import { RotateCcw, Settings2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/app/components/ui/dialog";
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

export function RateTypeChip({ type }: { type: RateType }) {
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px]"
      style={{ color: RATE_HEX[type], backgroundColor: RATE_TINT[type], fontWeight: 600 }}
    >
      <span className="inline-block w-1 h-1 rounded-full" style={{ backgroundColor: RATE_HEX[type] }} />
      {RATE_TYPE_LABEL[type]}
    </span>
  );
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
        sub: fx.isBase ? RECEIVE_ESTIMATE_NOTE : <RateTypeChip type={fx.rateType} />,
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

  const rateTip = fromQuote
    ? `The ${RATE_TYPE_LABEL[fx.rateType].toLowerCase()} from quote ${fromQuote} (${formatRateDate(fx.rateDate)}).`
    : fx.rateType === "mid"
      ? `The daily market rate on ${formatRateDate(fx.rateDate)}, the order date · ${RATE_PROVIDER}`
      : so.rateEdited
        ? `A corporate rate entered on this order (${formatRateDate(fx.rateDate)})`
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
                    <RateTypeChip type={fx.rateType} />
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[240px] text-[11px]">
                  {rateTip}
                </TooltipContent>
              </Tooltip>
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
  if (type === "mid") return `Read on ${formatRateDate(date)}`;
  if (entered) return `Entered on this order · effective from ${formatRateDate(date)}`;
  return `Effective from ${formatRateDate(effectiveDate ?? date)}`;
}

function RateCard({ from, to, rate, type, source, day }: { from: string; to?: string; rate: number; type: RateType; source: string; day: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px]">
        <span className="inline-block w-1.5 h-1.5 rounded-full" style={{ backgroundColor: RATE_HEX[type] }} />
        <span style={{ color: RATE_HEX[type], fontWeight: 600 }}>{RATE_TYPE_LABEL[type]}</span>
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
  const currencyFixed = readOnly || !!fromQuote;

  const [currency, setCurrency] = React.useState(fx.currency);
  const [accountId, setAccountId] = React.useState(savedAccount);
  const [type, setType] = React.useState<RateType>(fx.rateType);
  const [rateText, setRateText] = React.useState<string | null>(null);
  const [confirming, setConfirming] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setCurrency(fx.currency);
    setAccountId(savedAccount);
    setType(fx.rateType);
    setRateText(null);
    setConfirming(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const corpQuote = rateOn(currency, fx.rateDate, "corporate");
  const midQuote = rateOn(currency, fx.rateDate, "mid");
  const foreign = !isBaseCurrency(currency);
  const sameCurrency = currency === fx.currency;
  // The rate the draft would use: the order's own while nothing about it changes.
  const quotedRate = !foreign
    ? 1
    : sameCurrency && type === fx.rateType
      ? fx.rate
      : type === "corporate"
        ? corpQuote.rate ?? midQuote.rate ?? 1
        : midQuote.rate ?? 1;
  const typedRate = rateText != null && Number(rateText) > 0 ? Number(rateText) : null;
  const rate = type === "corporate" && typedRate != null ? typedRate : quotedRate;
  const rateEdited = type === "corporate" && (typedRate != null ? typedRate !== corpQuote.rate : sameCurrency && !!so.rateEdited && type === fx.rateType);
  const rateChanged = foreign && (type !== fx.rateType || Math.abs(rate - fx.rate) > 1e-9);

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

  const finish = (next: SOCurrencyChoice, subject: string) => {
    onChange({ next, subject });
    onOpenChange(false);
  };

  const save = () => {
    if (readOnly || !dirty) {
      onOpenChange(false);
      return;
    }
    if (currency !== fx.currency) {
      setConfirming(true);
      return;
    }
    finish(
      { currency, rateType: type, exchangeRate: rate, rateEdited, payToAccount: accountId },
      rateChanged ? "Exchange rate" : "You receive",
    );
  };

  /* Another currency: any account can still take it (25 Nov 2026). */
  const pickCurrency = (c: string) => {
    setCurrency(c);
    setRateText(null);
    if (!isEligibleAccount(account, c)) setAccountId(DEFAULT_ACCOUNT_ID);
  };

  const reset = () => {
    // An order from a quote keeps the quote's currency.
    setCurrency(fromQuote ? fx.currency : customerDefault);
    setAccountId(DEFAULT_ACCOUNT_ID);
    setType("mid");
    setRateText(null);
  };

  /* The configuration is read-only once the order is confirmed; the rate
     itself shows no lock (25 Nov 2026). */
  const locked = soRateLocked(so);
  /* Under the rate: the day the daily market rate was read (the order's
     rate date), or from when the corporate rate is in effect. */
  const rateDay = rateAsOfLine(type, fx.rateDate, corpQuote.effectiveDate, rateEdited);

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
                    ? "This order is confirmed, so its currency configuration can't be changed."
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
                  {readOnly ? (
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
                {/* No typed corporate rate (1 Dec 2026): corporate rates are set only in
                    Currency & Exchange Rates; the document uses the one in effect. */}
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
                <RateCard
                  from={currency}
                  rate={rate}
                  type={type}
                  day={rateDay}
                  source={
                    type === "mid"
                      ? RATE_PROVIDER
                      : rateEdited
                        ? "Entered on this order"
                        : corpQuote.rate != null
                          ? corpQuote.source.replace(/^Set by/, "set by")
                          : `No corporate rate set for ${currency}. Finance sets one in Currency & Exchange Rates.`
                  }
                />
                )}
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
                {readOnly ? "Close" : "Cancel"}
              </button>
              {!readOnly && (
                <button
                  type="button"
                  onClick={save}
                  disabled={!dirty}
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
            finish({ ...next, payToAccount: accountId }, "Currency");
          }}
        />
      )}
    </>
  );
}
