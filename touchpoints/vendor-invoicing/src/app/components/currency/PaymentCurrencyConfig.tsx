import * as React from 'react';
import { ArrowLeftRight as ArrowLeftRightIcon, CalendarClock, FileText, Paperclip, RotateCcw, Settings2 } from 'lucide-react';
import { Checkbox } from '@/app/components/ui/checkbox';
import { localTodayIso } from '@/app/lib/dueBucket';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/app/components/ui/dialog';
import type { PayFromAccount } from '@/app/data/mockPayments';
import { BASE_CURRENCY, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney, formatRate, formatRateDate, formatRateShort, moneyPrefix } from '@/app/currency/money';
import { RATE_PROVIDER, RATE_TYPE_LABEL, corporateRateOn, toBase } from '@/app/currency/rates';
import {
  OTHER_CURRENCY_NOTE,
  accountDayRateOn,
  bankRateNeedsReview,
  dayRateOn,
  convertsAtBank,
  isThirdCurrency,
  pairRateText,
  payFromBlockReason,
  fxSplitOf,
  rateFromBankTook,
  bankTookAt,
  rateGapPct,
  realizedFxOf,
  type CreditUsed,
  type SettledLine,
} from '@/app/currency/paymentRules';
import { sortPayFromAccounts } from '@/app/currency/payFrom';
import { AmountRow, ChangeRateRadios, LockedCurrency, Section, baseRate, changeRateTip, rateAsOfLine } from './InvoiceCurrencyConfig';
import { docRateQuote } from './changeRate';
import { FX_GAIN_LOSS_ACCOUNT_LABEL } from '@/app/data/glAccounts';
import { CurrencyBlock, EstimatedTag, PAYMENT_FX_VARIANCE_TITLE, shortBaseRate, signedVariance, varianceHex, type CurrencyBlockRow } from './CurrencyBlock';
import { gainLossOf } from '@/app/currency/fxVariance';
import { CompareRatesLink } from './CompareRates';
import { linkProvider } from './ProviderLink';
import { PayFromAccountPicker } from './PayFromAccountPicker';
import { SameCurrencyNote, bankRateFigures, parseRateInput, rateInputText } from './BankRateField';
import type { RateAttachment } from './RateAttachments';
import { AccordionCard, InfoTip, Notice, ReasonAndDocs } from './RateDetailsUi';

/* ── A payment's currency: the currency block and Currency Configuration ──
 * The payment counterpart of the invoice's (InvoiceCurrencyConfig), in the
 * Currency Touchpoints Map's shape (24 Nov 2026), on the payment rules
 * (currency/paymentRules.ts):
 *  - Laid out as the vendor invoice's (Mahreen, 7 Dec 2026): Vendor
 *    receives, You pay in, Exchange rate (rate card, type chip, Compare
 *    rates), then the payment's own fields under the rate.
 *  - "You pay in": any account (27 Nov 2026, D7: a third currency too), the
 *    invoices' currency first; the PO's "You pay in" (or the invoice's own
 *    pay-from account) picked the default.
 *  - "Vendor receives": the invoices' currency, fixed.
 *  - "You pay in": the account's currency (the account on hover). "Base
 *    equivalent", always shown: from a base account, what the bank took
 *    (the amount at the bank's rate); from an account in the invoices'
 *    currency, the amount at the payment date's rate.
 *  - "Bank's rate" when the bank converts (2 Dec 2026, Vendor payments
 *    12–18; it was "Our rate" and "Bank's rate", Mahreen 7a): the one rate
 *    entered, filled in with the payment date's daily market rate, with the
 *    currency gain or loss under it. From an account in the invoices'
 *    currency, "Same currency as the invoice. No conversion needed." The
 *    configuration is read-only once the payment posts.
 *  - "Currency gain or loss": what A/P carried at the invoice rates against
 *    what paying cost. + is a gain, − a loss.
 * In Record Payment the dialog edits the account, the bank's rate, the bank
 * fees and the proof (Save writes them back). The payment form keeps its
 * original layout (Mahreen, 7 Dec 2026): everything about the currency is
 * here, and Record Payment opens this dialog when something here is
 * missing. On a saved payment it is read-only. A payment of base-currency
 * invoices converts nothing. */

const round2 = (n: number) => Math.round(n * 100) / 100;
/** "a PKR account", "an AED account". */
const articleForCode = (code: string) => (/^[AEIO]/.test(code) && code !== 'EUR' ? 'an' : 'a');

/** "invoice rate 279.5200 → 280.2200" */
export function paymentRatesText(lines: Pick<SettledLine, 'rate'>[], paidRate: number): string {
  const rates = Array.from(new Set(lines.map((l) => l.rate))).sort((a, b) => a - b);
  const from =
    rates.length === 0
      ? 'invoice rate'
      : rates.length === 1
        ? `invoice rate ${formatRate(rates[0])}`
        : `invoice rates ${formatRate(rates[0])} to ${formatRate(rates[rates.length - 1])}`;
  return `${from} → ${formatRate(paidRate)}`;
}

/* ── The currency block (payment) ──────────────────────────────────── */

export interface PaymentCurrencyBlockProps {
  /** The invoices' currency: what the vendor receives. */
  currency: string;
  /** The cash the vendor receives, in it. */
  vendorReceives: number;
  /** The pay-from account. */
  account?: Pick<PayFromAccount, 'label' | 'currency'> | null;
  /** From an account in another currency: what the bank took, in base. */
  bankTook?: number | null;
  /** From a third currency: what the bank took, in the account's currency
   *  (the rate row then reads the direct pair, "1 USD = 1.3935 CAD"). */
  accountTook?: number | null;
  /** The payment's rate: worked out from the two amounts, or the day's. */
  rate: number;
  paymentDate: string;
  /** The invoices settled, for the variance's hover ("invoice rate X → Y"). */
  lines?: Pick<SettledLine, 'rate'>[];
  /** The FX variance (above zero a gain); null with nothing to compare. */
  realized?: number | null;
  /** The payment has posted. The block shows no lock (25 Nov 2026). */
  locked: boolean;
  /** A saved payment reads in the past tense: "Vendor received", "You paid". */
  past?: boolean;
  /** The Rate row's qualifier; by default "from the two amounts" or "payment date". */
  qualifier?: string;
  /** Scheduled (Mahreen, 16 Dec 2026): the cost and FX variance are at
   *  today's rate, both tagged "Estimated". */
  estimated?: boolean;
  onViewConfig?: () => void;
  className?: string;
}

/** Vendor receives / You pay in / You pay / [Currency gain or loss] / Exchange rate, as the vendor invoice reads. */
export function PaymentCurrencyBlock({
  currency,
  vendorReceives,
  account,
  bankTook,
  accountTook,
  rate,
  paymentDate,
  lines = [],
  realized,
  past = false,
  qualifier,
  estimated = false,
  onViewConfig,
  className = '',
}: PaymentCurrencyBlockProps) {
  const code = currency.toUpperCase();
  const accountCurrency = account?.currency ?? BASE_CURRENCY;
  const converts = convertsAtBank(accountCurrency, code);
  const third = isThirdCurrency(accountCurrency, code);
  // A third currency's rate is the direct pair, no PKR rate (D7).
  const pairText = third && accountTook != null && vendorReceives > 0 ? pairRateText(code, accountCurrency, accountTook / vendorReceives) : undefined;
  const cost = converts ? round2(bankTook ?? toBase(vendorReceives, rate)) : toBase(vendorReceives, rate);
  const rows: CurrencyBlockRow[] = [{ label: past ? 'Vendor received' : 'Vendor receives', code, amount: vendorReceives }];
  // Currency information (25 Nov 2026): the currency you pay in (the
  // account's, the account on hover), then the base equivalent, always
  // shown: from a base account, what the bank took.
  rows.push({
    label: past ? 'You paid in' : 'You pay in',
    code: accountCurrency,
    title: account ? `From ${account.label} (${account.currency})` : undefined,
  });
  // "You pay", as the vendor invoice's block reads (Mahreen, 7 Dec 2026; it
  // was "Base equivalent"): from a base account, what the bank took; from an
  // account in the invoices' currency, the amount itself; from a third
  // currency, what the bank took in that currency.
  const payLabel = past ? 'You paid' : 'You pay';
  if (third && accountTook != null) {
    rows.push({ label: payLabel, code: accountCurrency, amount: round2(accountTook), title: account ? `From ${account.label}` : undefined, estimated });
  } else if (!converts) {
    rows.push({ label: payLabel, code, amount: vendorReceives, title: account ? `From ${account.label}` : undefined });
  } else {
    rows.push({ label: payLabel, code: BASE_CURRENCY, amount: cost, title: estimated ? "At today's rate" : `What the bank took${account ? ` from ${account.label}` : ''}`, estimated });
  }
  // The rate as the invoice shows it: its type chip ("Daily market rate", or
  // "Entered rate" once the bank's rate differs from it) and its date.
  const dayRate = dayRateOn(code, paymentDate);
  const entered = converts && !third && Math.abs(rate - dayRate) > 1e-9;
  const rateTip = entered
    ? `The bank's rate, entered for this payment (${formatRateDate(paymentDate)}, the payment date)`
    : `The daily market rate on ${formatRateDate(paymentDate)}, the payment date · ${RATE_PROVIDER}`;
  return (
    <CurrencyBlock
      className={className}
      currency={code}
      rateType="mid"
      rateTip={rateTip}
      rateEntered={entered}
      rows={rows}
      variance={
        realized != null
          ? {
              amount: realized,
              // A payment's is its currency gain or loss (2 Dec 2026, Vendor payments 17).
              label: realized > 0.004 ? 'Currency gain' : realized < -0.004 ? 'Currency loss' : 'Currency gain or loss',
              title: third ? undefined : paymentRatesText(lines, rate),
              tip: PAYMENT_FX_VARIANCE_TITLE,
              estimated,
            }
          : null
      }
      rate={{ rate, text: pairText, qualifier: qualifier ?? `Payment date ${formatRateDate(paymentDate)}` }}
      onViewConfig={onViewConfig}
    />
  );
}

/** A prepayment settles no invoice yet (Mahreen, 14 Dec 2026): no FX
 *  variance, only this line. */
function PrepaymentRateNote() {
  return <p className="text-[11px] text-slate-500 leading-relaxed">This prepayment keeps this rate when you apply it to an invoice.</p>;
}

/** The invoices' one rate, or their average when they differ. */
function invoiceRateOf(lines: SettledLine[]): number {
  const settled = lines.reduce((s, l) => s + l.amount, 0);
  return settled > 0 ? lines.reduce((s, l) => s + l.amount * l.rate, 0) / settled : 0;
}

/** The FX variance with vendor credit applied (Mahreen, 14 Dec 2026): the
 *  credit at its own rate against the invoice's, the amount paid now at the
 *  payment's rate against the invoice's, then the net.
 *    Credit applied · $4,000 at Rs265 vs Rs270          +Rs20,000.00
 *    Paid now · $6,000 at Rs280 vs Rs270                −Rs60,000.00
 *    Net FX variance                                    −Rs40,000.00 */
function FxSplitCard({
  currency,
  invoiceRate,
  credits,
  cash,
  paidRate,
  split,
  estimate,
}: {
  currency: string;
  invoiceRate: number;
  credits: CreditUsed[];
  cash: number;
  paidRate: number | null;
  split: { credit: number; paidNow: number; total: number };
  estimate: boolean;
}) {
  const creditAmount = round2(credits.reduce((s, c) => s + c.amount, 0));
  const creditRates = Array.from(new Set(credits.map((c) => c.rate)));
  const creditRateText = creditRates.length === 1 ? baseRate(creditRates[0]) : 'their own rates';
  const Row = ({ label, sub, amount, strong = false }: { label: string; sub?: string; amount: number; strong?: boolean }) => (
    <div className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className={`block text-[12px] ${strong ? 'text-slate-800' : 'text-slate-700'}`} style={{ fontWeight: strong ? 600 : 500 }}>{label}</span>
        {sub && <span className="block text-[10.5px] text-slate-400 tabular-nums">{sub}</span>}
      </span>
      <span className="text-[12px] tabular-nums whitespace-nowrap" style={{ color: varianceHex(amount), fontWeight: 600 }}>
        {signedVariance(amount)}
      </span>
    </div>
  );
  const net = gainLossOf(split.total);
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 space-y-2">
      <Row
        label="Credit applied"
        sub={`${formatMoney(creditAmount, currency)} at ${creditRateText} vs the invoice's ${baseRate(invoiceRate)}`}
        amount={split.credit}
      />
      {cash > 0.004 && paidRate != null && (
        <Row
          label={estimate ? 'Paid now, at today\'s rate' : 'Paid now'}
          sub={`${formatMoney(cash, currency)} at ${baseRate(paidRate)} vs the invoice's ${baseRate(invoiceRate)}`}
          amount={split.paidNow}
        />
      )}
      <div className="pt-2 border-t border-[#EEF2F6]">
        <Row label="Net FX variance" amount={split.total} strong />
        {net !== 'none' && (
          <p className="mt-0.5 text-[11px] text-slate-500">{net === 'gain' ? 'This payment costs you less than the invoice was booked at.' : 'This payment costs you more than the invoice was booked at.'}</p>
        )}
      </div>
    </div>
  );
}

/* ── Currency Configuration ────────────────────────────────────────── */

export interface PaymentCurrencyChoice {
  accountId: string;
  /** From an account in another currency: the bank's rate as typed, in the
   *  account's currency per one unit; null keeps our rate. */
  bankRate: string | null;
  /** Bank fees as typed, in the account's currency (optional). */
  fees?: string;
  /** Proof of the bank's rate, such as the bank advice (optional). */
  proof?: RateAttachment[];
  /** Why the rate is far from the daily market rate (a run's payment, asked at 5%). */
  reason?: string;
  /** Saved with "Use this rate for the other USD payments in this run" ticked. */
  applyToOthers?: boolean;
  /** Mark as paid: the date it was paid (ISO). */
  paidOn?: string;
}

export interface PaymentCurrencyConfigDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "PMT-000121", or the next payment number in Record Payment. */
  documentLabel: string;
  /** "INV-000221", the invoices it pays, for the subtitle. */
  invoiceLabel?: string;
  vendorName: string;
  /** The invoices' currency, what the vendor receives. */
  currency: string;
  /** The cash, in the invoices' currency. */
  vendorReceives: number;
  /** The accounts to offer; only those that may pay are listed, the
   *  invoices' currency first. */
  accounts: PayFromAccount[];
  value: PaymentCurrencyChoice;
  /** The account currency the PO's You pay in asks for. */
  youPayIn: string;
  paymentDate: string;
  /** The daily market rate on the payment date, base per one unit. */
  dayRate: number;
  /** The invoices settled, each at its rate, for what A/P carried. */
  lines: SettledLine[];
  credits?: CreditUsed[];
  /** Settings: the allowed difference, and whether the role may record past it. */
  allowedPct: number;
  canRecordPastAllowed: boolean;
  /** A saved payment: nothing changes here. */
  readOnly?: boolean;
  /** A saved payment that posted: its configuration is read-only. */
  posted?: boolean;
  /** A scheduled payment before its payment date (Mahreen, 7 Dec 2026,
   *  evening): the rate is today's, an estimate, and nothing can be entered
   *  until the payment date. */
  estimate?: boolean;
  /** Today (the estimate's rate day). */
  today?: string;
  /** Mark as paid (Mahreen, 16 Dec 2026): asks for the date it was paid; the
   *  rate starts at that day's daily market rate and can be changed. */
  askPaidOn?: boolean;
  /** The primary button: "Save", or "Mark as Paid" from Mark as paid. */
  primaryLabel?: string;
  /** The primary button acts with nothing changed too (Mark as paid). */
  confirmUnchanged?: boolean;
  /** The account is set elsewhere (a payment run's row): shown, not picked. */
  accountLocked?: boolean;
  /** A run's payment (Mahreen, 7 Dec 2026, evening): at this far or more
   *  from the daily market rate (5%) it warns, never blocks. Without it,
   *  Settings' allowed difference applies. */
  reasonFromPct?: number;
  /** Whether this is a prepayment. Left out, a payment with no invoice lines
   *  counts as one; Record Payment says so, since a payment against invoices
   *  with nothing entered yet is not a prepayment (Mahreen, 14 Dec 2026). */
  isPrepayment?: boolean;
  /** A run's payment (Mahreen, 14 Dec 2026): past this far from the daily
   *  market rate (10%) it asks for the bank advice or receipt, never blocks. */
  proofFromPct?: number;
  /** The run's other payments in this currency the rate can go to. */
  applyToOthers?: { count: number };
  /** Read-only, and why (a reconciled bank account). */
  readOnlyNote?: string;
  /** A line under the title naming the payment ("Acme Supplies Co. ·
   *  RUN-000004"), where several open from one page. */
  subtitle?: string;
  onSave?: (next: PaymentCurrencyChoice) => void;
}

export function PaymentCurrencyConfigDialog(props: PaymentCurrencyConfigDialogProps) {
  const {
    open,
    onOpenChange,
    documentLabel,
    invoiceLabel,
    currency,
    vendorReceives,
    accounts,
    value,
    youPayIn,
    paymentDate: scheduledDate,
    dayRate: dayRateProp,
    lines,
    credits = [],
    allowedPct,
    canRecordPastAllowed,
    readOnly: readOnlyProp = false,
    posted = false,
    estimate = false,
    today = localTodayIso(),
    askPaidOn = false,
    primaryLabel = 'Save',
    confirmUnchanged = false,
    accountLocked = false,
    reasonFromPct,
    isPrepayment,
    proofFromPct,
    applyToOthers,
    readOnlyNote,
    subtitle,
    onSave,
  } = props;
  // Mark as paid: the date it was paid, the scheduled date to start (today
  // if that's still ahead). The rate is that day's.
  const firstPaidOn = scheduledDate.slice(0, 10) > today ? today : scheduledDate.slice(0, 10);
  const [paidOn, setPaidOn] = React.useState(firstPaidOn);
  const paidOnValid = !!paidOn && paidOn <= today;
  const paymentDate = askPaidOn && paidOnValid ? paidOn : scheduledDate;
  const dayRate = askPaidOn && paidOnValid ? dayRateOn(currency, paidOn) : dayRateProp;
  // Scheduled: view only, at today's rate.
  const readOnly = readOnlyProp || estimate;
  const rateDate = estimate ? today : paymentDate;

  const [accountId, setAccountId] = React.useState(value.accountId);
  const [bankRate, setBankRate] = React.useState<string | null>(value.bankRate);
  const [proof, setProof] = React.useState<RateAttachment[]>(value.proof ?? []);
  const [reason, setReason] = React.useState(value.reason ?? '');
  const [toOthers, setToOthers] = React.useState(false);
  // The amount paid while it's being typed; otherwise it follows the rate.
  const [paidText, setPaidText] = React.useState<string | null>(null);
  const [tried, setTried] = React.useState(false);
  // Change rate (11 Dec 2026, as the invoice): Daily market rate, Corporate
  // rate or Custom rate. The rate saved is still `bankRate`: null for the
  // daily market rate, else the corporate rate or the one typed.
  const [choice, setChoice] = React.useState<'mid' | 'corporate' | 'entered'>('mid');
  // The Rate change card (11 Dec 2026): open when a change starts.
  const [detailsOpen, setDetailsOpen] = React.useState(true);
  React.useEffect(() => {
    if (!open) return;
    setAccountId(value.accountId);
    setBankRate(value.bankRate);
    setProof(value.proof ?? []);
    setReason(value.reason ?? '');
    setToOthers(false);
    setTried(false);
    setDetailsOpen(true);
    setChoice(choiceOf(value.bankRate));
    setPaidOn(firstPaidOn);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const base = isBaseCurrency(currency);
  /** The corporate rate on the rate day, in the base per one unit. */
  const corporateRate = base ? null : docRateQuote(currency, rateDate, 'corporate').rate;
  const choiceOf = (text: string | null): 'mid' | 'corporate' | 'entered' => {
    const n = parseRateInput(text);
    if (text == null || n == null) return 'mid';
    return corporateRate != null && Math.abs(n - corporateRate) < 1e-9 ? 'corporate' : 'entered';
  };
  // Any account that may pay (rule 3, 27 Nov 2026), the invoices' currency first.
  const eligible = sortPayFromAccounts(accounts.filter((a) => !payFromBlockReason(a.currency, currency)), currency);
  const account = accounts.find((a) => a.id === accountId) ?? null;
  const accountCurrency = account?.currency ?? BASE_CURRENCY;
  const converts = convertsAtBank(accountCurrency, currency);
  const third = isThirdCurrency(accountCurrency, currency);
  // Our rate in the account's currency; the bank's as typed, else ours.
  const ourRate = converts ? accountDayRateOn(currency, accountCurrency, rateDate) : dayRate;
  const rateText = bankRate ?? rateInputText(ourRate);
  const typedRate = parseRateInput(rateText);
  const entered = bankRate != null && bankRate !== rateInputText(ourRate);
  // A base account picks a rate (the radios); a third currency's is the
  // direct pair, typed.
  const picksRate = converts && !third;
  const pickChoice = (c: 'mid' | 'corporate' | 'entered') => {
    setChoice(c);
    if (c === 'mid') setBankRate(null);
    else if (c === 'corporate') setBankRate(corporateRate != null ? rateInputText(corporateRate) : null);
    else setBankRate((t) => t ?? rateInputText(typedRate ?? ourRate));
  };
  const rateLabelShown = !entered ? RATE_TYPE_LABEL.mid : picksRate && choice === 'corporate' ? RATE_TYPE_LABEL.corporate : 'Custom rate';
  const rateHex = !entered ? '#7C3AED' : picksRate && choice === 'corporate' ? '#B45309' : '#475569';
  const corporateSet = picksRate && choice === 'corporate' && entered ? corporateRateOn(currency, rateDate) : undefined;
  // The rate the card shows: the bank's as entered, else the payment date's.
  const shownRate = converts && !third ? typedRate ?? ourRate : dayRate;
  const figures = converts
    ? bankRateFigures({ currency, accountCurrency, lines, credits, cash: vendorReceives, dayRate, bankRate: typedRate, paymentDate: rateDate })
    : null;
  const cost = base ? round2(vendorReceives) : figures ? figures.cost : toBase(vendorReceives, dayRate);
  // A prepayment settles no invoice yet: it is booked at what it cost, so it has no FX variance.
  const fx = base || lines.length === 0 ? null : realizedFxOf(lines, credits, cost);
  // Vendor credit (Mahreen, 14 Dec 2026): the FX variance in two parts, the
  // credit at its own rate and the cash paid now, each against the invoice's.
  const creditsUsed = credits.filter((c) => c.amount > 0.004);
  const split = fx && creditsUsed.length > 0 ? fxSplitOf(lines, creditsUsed, cost) : null;
  // The credit covers it all: nothing converts, only the credit's FX variance.
  const creditOnly = !base && creditsUsed.length > 0 && vendorReceives <= 0.004;
  const prepayment = !base && (isPrepayment ?? lines.length === 0);
  // A run's payment (7 Dec 2026, evening) warns at 5% or more, never
  // blocks; elsewhere Settings' allowed difference applies.
  const runCheck = reasonFromPct != null;
  const review =
    converts &&
    entered &&
    typedRate != null &&
    (runCheck ? Math.abs(rateGapPct(typedRate, ourRate)) >= reasonFromPct - 1e-9 : bankRateNeedsReview(typedRate, ourRate, allowedPct));
  const blocked = review && !runCheck && !canRecordPastAllowed && !readOnly;
  // A run's payment (Mahreen, 14 Dec 2026): from 5% a warning; past 10% the
  // bank advice or receipt, in place of a block or a reason.
  const gapPct = converts && entered && typedRate != null ? Math.abs(rateGapPct(typedRate, ourRate)) : 0;
  const proofAsked = runCheck && proofFromPct != null && gapPct > proofFromPct + 1e-9 && !readOnly;
  const reasonMissing = proofAsked && proof.length === 0;
  React.useEffect(() => {
    if (proofAsked) setDetailsOpen(true);
  }, [proofAsked]);
  const dirty =
    !readOnly &&
    (accountId !== value.accountId ||
      (bankRate ?? null) !== (value.bankRate ?? null) ||
      proof !== (value.proof ?? []) ||
      reason !== (value.reason ?? '') ||
      toOthers);
  const canSave =
    (dirty || confirmUnchanged) && (!askPaidOn || paidOnValid) && !blocked && !reasonMissing && !!account && !payFromBlockReason(accountCurrency, currency) && (!converts || typedRate != null);

  const save = () => {
    if (readOnly || (!dirty && !confirmUnchanged)) {
      onOpenChange(false);
      return;
    }
    setTried(true);
    if (!canSave) return;
    onSave?.({
      accountId,
      bankRate: converts && entered ? bankRate : null,
      // No bank fees field (Mahreen, 14 Dec 2026).
      fees: '',
      proof: converts ? proof : [],
      ...(runCheck ? { reason: '' } : {}),
      ...(applyToOthers ? { applyToOthers: converts && toOthers } : {}),
      ...(askPaidOn ? { paidOn } : {}),
    });
    onOpenChange(false);
  };
  const reset = () => {
    const def = eligible.find((a) => a.currency === youPayIn) ?? eligible.find((a) => isBaseCurrency(a.currency));
    if (def && !accountLocked) setAccountId(def.id);
    setBankRate(null);
    setChoice('mid');
    setProof([]);
    setReason('');
  };

  // The configuration is read-only once the payment posts; the rate itself
  // shows no lock (25 Nov 2026).
  const description = readOnlyNote
    ? readOnlyNote
    : askPaidOn
      ? "Enter the date it was paid and the exact rate. The rate starts at that day's daily market rate."
      : estimate
      ? `Scheduled for ${formatRateDate(paymentDate)}. The ${BASE_CURRENCY} cost and FX variance are estimated at today's rate. Nothing is recorded until it's marked paid.`
      : posted
        ? "This payment is posted, so its currency configuration can't be changed."
        : readOnly
          ? "This payment can't be changed now, so its currency configuration is read-only."
          : 'Changes here apply to this payment only.';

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
              {subtitle && (
                <p className="text-slate-700 truncate" style={{ fontSize: 12, fontWeight: 600, marginTop: 2 }}>
                  {subtitle}
                </p>
              )}
              <DialogDescription className="text-slate-500" style={{ fontSize: 12, marginTop: 4, lineHeight: 1.5 }}>
                {description}
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="px-5 py-4 space-y-4 max-h-[70vh] overflow-y-auto" style={{ backgroundColor: '#FAFBFC' }}>
          {/* As the vendor invoice's Currency configuration reads (Mahreen,
              7 Dec 2026): Vendor receives, You pay in, Exchange rate, then
              what a payment captures besides (the bank's rate, bank fees and
              the bank advice) under the rate. */}
          <Section
            label="Vendor receives"
            tip={
              creditsUsed.length > 0
                ? `What's paid now: the invoice minus the vendor credit. What you owe stays in ${currency}.`
                : `What you owe stays in ${currency}, so this payment reduces the ${currency} balance.`
            }
          >
            <AmountRow
              amount={vendorReceives}
              code={currency}
              sideWidth={248}
              side={<LockedCurrency code={currency} detail="· invoice currency" note={`Fixed: the invoices are in ${currency}. ${OTHER_CURRENCY_NOTE}`} />}
            />
          </Section>

          {/* The credit covers the whole invoice (Mahreen, 14 Dec 2026): nothing
              is converted, so no account and no rate; only the credit's FX variance. */}
          {creditOnly && (
            <p className="text-[11.5px] text-slate-500 leading-relaxed">
              The vendor credit covers the whole invoice, so nothing is paid now and nothing is converted.
            </p>
          )}

          {!creditOnly && (
          <Section label="You pay in">
            <PayFromAccountPicker
              value={accountId}
              accounts={eligible}
              onChange={(id) => {
                // Another account's currency has another rate: back to ours.
                if (accounts.find((a) => a.id === id)?.currency !== accountCurrency) {
                  setBankRate(null);
                  setChoice('mid');
                }
                setAccountId(id);
              }}
              readOnly={readOnly || accountLocked}
              documentCurrency={currency}
              ariaLabel="You pay in account"
            />
          </Section>
          )}

          {/* No Base equivalent here, as on the vendor invoice: the base
              amount shows in the payment's Currency information. */}

          {/* Mark as paid (Mahreen, 16 Dec 2026): the date it was paid; the
              rate below refills with that day's daily market rate. */}
          {askPaidOn && (
            <Section label="Paid on" tip="The date the payment left your bank. The rate starts at that day's daily market rate.">
              <input
                type="date"
                value={paidOn}
                max={today}
                onChange={(e) => {
                  setPaidOn(e.target.value);
                  setBankRate(null);
                  setChoice('mid');
                  setPaidText(null);
                }}
                aria-label="Paid on"
                aria-invalid={tried && !paidOnValid ? true : undefined}
                className={`h-9 w-[180px] px-2.5 rounded-lg border bg-white text-[12.5px] tabular-nums outline-none focus:ring-1 ${
                  tried && !paidOnValid ? 'border-red-400 ring-2 ring-red-100' : 'border-border focus:border-primary focus:ring-primary/20'
                }`}
              />
              {tried && !paidOnValid && (
                <p className="text-[11px] text-red-600" role="alert">
                  {paidOn ? "The date it was paid can't be in the future." : 'Enter the date it was paid.'}
                </p>
              )}
            </Section>
          )}

          {!base && !creditOnly && (
            <Section
              label="Exchange rate"
              right={
                /* The rate type shows once, in the card (11 Dec 2026). */
                <span className="inline-flex items-center gap-1">
                  <CompareRatesLink currency={currency} to={third ? accountCurrency : undefined} selected={picksRate && choice === 'corporate' && entered ? 'corporate' : 'mid'} />
                </span>
              }
            >
              {/* The rate card, as the invoice's: type and source, the rate
                  and its inverse, then the date line. A third currency's
                  rate is the direct pair, entered below. */}
              {/* The rate card (11 Dec 2026, as Purchase Orders has it): the
                  type once ("Custom rate" for the bank's rate entered), the
                  rate one way, what the payment costs in the base currency
                  under it, then the source and the date on one line. */}
              {!third && (
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] min-w-0">
                    <span className="inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: rateHex }} />
                    <span className="shrink-0" style={{ color: rateHex, fontWeight: 600 }}>
                      {rateLabelShown}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[12px] text-slate-700 tabular-nums leading-5" style={{ fontWeight: 500 }}>
                    1 {currency} = {moneyPrefix(BASE_CURRENCY).trim()}{formatRateShort(shownRate)}
                  </div>
                  {cost > 0 && (
                    <div className="text-[12px] text-slate-500 tabular-nums leading-5">
                      Payment in {BASE_CURRENCY}:{' '}
                      <span className="text-slate-700" style={{ fontWeight: 500 }}>
                        {estimate ? '≈ ' : ''}
                        {formatMoney(cost, BASE_CURRENCY)}
                      </span>
                      {estimate && (
                        <span className="inline-flex items-center gap-1 align-middle ml-1.5">
                          <EstimatedTag />
                          <InfoTip label="About this estimate">
                            Estimated at today's rate. When it's marked paid, you enter the date it was paid and the exact rate.
                          </InfoTip>
                        </span>
                      )}
                    </div>
                  )}
                  <div className="mt-1.5 text-[10.5px] text-slate-400 tabular-nums">
                    {corporateSet
                      ? `Set by ${corporateSet.setBy} · In effect since ${formatRateDate(corporateSet.effectiveDate)}`
                      : entered
                        ? 'Entered on this payment'
                        : linkProvider(RATE_PROVIDER)}
                    {' · '}
                    {estimate ? `Today's rate, ${formatRateDate(today)}` : entered ? `Payment date ${formatRateDate(paymentDate)}` : rateAsOfLine('mid', paymentDate)}
                  </div>
                </div>
              )}
              {/* Before the payment date (Mahreen, 7 Dec 2026, evening): today's
                  rate and the gain or loss at it, nothing to enter yet. */}
              {estimate && converts && figures ? (
                <div className="space-y-2">
                  {prepayment && <PrepaymentRateNote />}
                  <p className="flex items-start gap-1.5 text-[11px] text-slate-500 leading-snug">
                    <CalendarClock className="w-3.5 h-3.5 mt-px shrink-0 text-slate-400" />
                    <span>
                      Nothing is recorded yet. When you mark it paid, you enter the date it was paid and the exact rate.
                    </span>
                  </p>
                </div>
              ) : converts ? (
                <div className="space-y-2">
                  {/* Change rate as radio cards (11 Dec 2026), as the invoice's;
                      the Bank's rate field is gone. A third currency's rate is
                      the direct pair, typed. */}
                  {picksRate && !readOnly && (
                    <div className="space-y-1.5 pt-1">
                      <span className="flex items-center gap-1.5 text-[12px] text-slate-600" style={{ fontWeight: 500 }}>
                        Change rate
                        <InfoTip label="About changing the rate">{changeRateTip('payment')}</InfoTip>
                      </span>
                      <ChangeRateRadios currency={currency} rateDate={rateDate} choice={entered ? choice : 'mid'} onPick={pickChoice} />
                    </div>
                  )}
                  {/* Custom rate: the rate and the amount paid, linked (Mahreen, 14
                      Dec 2026); typing either works out the other. On the cash
                      part only. A third currency's rate is the direct pair. */}
                  {!readOnly && (third || (entered && choice === 'entered')) && (
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="block">
                        <span className="block text-[11px] text-slate-600 mb-1" style={{ fontWeight: 600 }}>Rate</span>
                        <span className="flex items-center gap-2 text-[12px] text-slate-600">
                          <span className="shrink-0 tabular-nums">
                            1 {currency} = {third ? '' : moneyPrefix(BASE_CURRENCY).trim()}
                          </span>
                          <input
                            inputMode="decimal"
                            value={rateText}
                            onChange={(e) => {
                              setPaidText(null);
                              setBankRate(e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1'));
                            }}
                            aria-label={`Rate, ${accountCurrency} per 1 ${currency}`}
                            className={`h-8 w-[140px] px-2.5 rounded-md border bg-white text-[12.5px] tabular-nums outline-none focus:ring-1 ${
                              typedRate == null ? 'border-red-400 focus:ring-red-100' : 'border-border focus:border-primary focus:ring-primary/20'
                            }`}
                          />
                          {third && <span className="shrink-0">{accountCurrency}</span>}
                        </span>
                      </label>
                      {vendorReceives > 0.004 && (
                        <label className="block">
                          <span className="flex items-center gap-1.5 text-[11px] text-slate-600 mb-1" style={{ fontWeight: 600 }}>
                            Amount paid
                            <InfoTip label="About the amount paid">
                              For {formatMoney(vendorReceives, currency)}, from your {accountCurrency} account. Enter the rate or the amount; the other is worked out.
                            </InfoTip>
                          </span>
                          <span className="flex items-center gap-2 text-[12px] text-slate-600">
                            <span className="shrink-0">{moneyPrefix(accountCurrency).trim()}</span>
                            <input
                              inputMode="decimal"
                              value={paidText ?? (typedRate != null ? bankTookAt(vendorReceives, typedRate).toFixed(2) : '')}
                              onChange={(e) => {
                                const t = e.target.value.replace(/[^\d.]/g, '');
                                setPaidText(t);
                                const r = rateFromBankTook(vendorReceives, Number(t));
                                if (r != null) setBankRate(String(r));
                              }}
                              onBlur={() => setPaidText(null)}
                              aria-label={`Amount paid, in ${accountCurrency}`}
                              className="h-8 w-[160px] px-2.5 rounded-md border border-border bg-white text-[12.5px] tabular-nums outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                            />
                            <span className="shrink-0 text-[11px] text-slate-400">{accountCurrency}</span>
                          </span>
                        </label>
                      )}
                    </div>
                  )}
                  {/* Far from the daily market rate (Settings' allowed difference, or
                      a run's 5%): a role that can't record it is stopped. */}
                  {!readOnly && review && typedRate != null && (
                    <Notice
                      tone={blocked ? 'red' : 'amber'}
                      role={blocked ? 'alert' : undefined}
                      title={`This rate is ${Math.abs(rateGapPct(typedRate, ourRate)).toFixed(1)}% ${typedRate > ourRate ? 'higher' : 'lower'} than the daily market rate.`}
                    >
                      {blocked
                        ? `Your role can't record a rate past ${allowedPct}% from it.`
                        : proofAsked
                          ? `It's more than ${proofFromPct}% off, so attach the bank advice or receipt to save.`
                          : 'Check it before you save.'}
                    </Notice>
                  )}
                  {readOnly && value.reason && <p className="text-[11px] text-slate-500 leading-snug">Reason: {value.reason}</p>}
                  {prepayment && <PrepaymentRateNote />}
                  {/* The reason (a run's payment 5% or more from the daily market
                      rate, 7 Dec 2026, evening) beside the bank advice, in an
                      accordion card (11 Dec 2026), as the Partners qualified-vendor
                      cards. */}
                  {!readOnly && (
                    <AccordionCard
                      id="payment-rate-details"
                      icon={entered ? ArrowLeftRightIcon : FileText}
                      tone="blue"
                      title={entered ? 'Rate change' : 'Supporting documents'}
                      summary={proofAsked ? 'Attach the bank advice or receipt.' : entered ? changeRateTip('payment') : 'Such as the bank advice or receipt.'}
                      chip={proof.length ? { text: `${proof.length} attachment${proof.length === 1 ? '' : 's'}`, tone: 'slate' } : null}
                      open={detailsOpen}
                      onToggle={() => setDetailsOpen((o) => !o)}
                    >
                      <ReasonAndDocs
                        id="payment-rate"
                        reason={reason}
                        placeholder="Enter a reason..."
                        files={proof}
                        onFilesChange={setProof}
                      />
                    </AccordionCard>
                  )}
                  {readOnly && (value.proof?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {value.proof!.map((f) => (
                        <span key={f.name} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600">
                          <Paperclip className="w-3 h-3 text-slate-400" />
                          {f.name}
                        </span>
                      ))}
                    </div>
                  )}
                  {/* The run's other payments in this currency (7 Dec 2026, evening). */}
                  {applyToOthers && applyToOthers.count > 0 && !readOnly && (
                    <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 cursor-pointer">
                      <Checkbox checked={toOthers} onCheckedChange={(c) => setToOthers(c === true)} className="mt-0.5" aria-label={`Use this rate for the other ${currency} payments in this run`} />
                      <span className="min-w-0">
                        <span className="block text-[12px] text-slate-700" style={{ fontWeight: 600 }}>
                          Use this rate for the other {currency} payments in this run
                        </span>
                        <span className="block text-[11px] text-slate-500 mt-0.5">
                          {applyToOthers.count} other payment{applyToOthers.count === 1 ? '' : 's'} paid in {currency} from {articleForCode(BASE_CURRENCY)} {BASE_CURRENCY} account. They show "Rate changed" too.
                        </span>
                      </span>
                    </label>
                  )}
                </div>
              ) : (
                <>
                  <SameCurrencyNote />
                  {prepayment && <PrepaymentRateNote />}
                </>
              )}
            </Section>
          )}

          {/* The vendor credit applied, each at the rate it was paid at
              (Mahreen, 2026-11-20), as on the invoice. */}
          {!base && credits.some((c) => c.amount > 0.004) && (
            <Section label="Vendor credit">
              {credits
                .filter((c) => c.amount > 0.004)
                .map((c, i) => (
                  <div key={`${c.account}-${i}`} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Vendor credit</span>
                      <span className="text-[12px] tabular-nums text-violet-700" style={{ fontWeight: 600 }}>
                        −{formatMoney(c.amount, currency)}
                      </span>
                    </div>
                    {/* Each credit keeps its own rate (Mahreen, 14 Dec 2026): "Paid
                        Jun 3, 2026 at 1 USD = Rs269.7489". It can't be changed. */}
                    <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 leading-relaxed tabular-nums">
                      Paid {c.paidOn ? `${formatRateDate(c.paidOn)} ` : ''}at 1 {currency} = {baseRate(c.rate)}
                      <InfoTip label="About the credit's rate">The credit keeps the rate it was paid at. It can't be changed.</InfoTip>
                    </p>
                  </div>
                ))}
            </Section>
          )}

          {split && (
            <Section label="FX variance" tip={PAYMENT_FX_VARIANCE_TITLE} right={estimate ? <EstimatedTag /> : undefined}>
              <FxSplitCard
                currency={currency}
                invoiceRate={invoiceRateOf(lines)}
                credits={creditsUsed}
                cash={vendorReceives}
                paidRate={creditOnly ? null : cost > 0 && vendorReceives > 0 ? cost / vendorReceives : null}
                split={split}
                estimate={estimate}
              />
            </Section>
          )}

          {/* FX variance between the invoice and the payment (Mahreen, 14 Dec
              2026), in the invoice's table pattern: each invoice at its rate,
              the payment at its rate, and the difference. */}
          {!base && fx && !split && !prepayment && Number.isFinite(fx.cost) && (
            <Section label="FX variance" tip={PAYMENT_FX_VARIANCE_TITLE} right={estimate ? <EstimatedTag /> : undefined}>
              <PaymentFxTable
                currency={currency}
                lines={lines}
                creditBase={fx.credit}
                cash={vendorReceives}
                cost={fx.cost}
                amount={fx.amount}
                paidLabel={estimate ? `Paid · Today's rate, ${formatRateDate(today)}` : `Paid · Payment date ${formatRateDate(paymentDate)}`}
                estimate={estimate}
              />
            </Section>
          )}

          {!base && !prepayment && lines.length === 0 && (
            <Section label="FX variance" tip={PAYMENT_FX_VARIANCE_TITLE}>
              <p className="text-[11.5px] text-slate-500 leading-relaxed">Enter an amount against an invoice to see the FX variance between it and this payment.</p>
            </Section>
          )}

          {base && (
            <p className="text-[11.5px] text-slate-500">{BASE_CURRENCY} is the base currency, so this payment converts nothing and posts no FX variance.</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#EEF2F6] bg-white px-5 py-3">
          {readOnly ? (
            <span />
          ) : (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500 hover:text-slate-800 cursor-pointer"
              style={{ fontWeight: 500 }}
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-4 text-[12.5px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:border-slate-300 cursor-pointer"
            >
              {readOnly ? 'Close' : 'Cancel'}
            </button>
            {!readOnly && (
              <button
                type="button"
                onClick={save}
                disabled={(dirty || confirmUnchanged) && !canSave && !reasonMissing && !(askPaidOn && !paidOnValid)}
                className="inline-flex h-9 items-center rounded-lg px-4 text-[12.5px] font-semibold text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                style={{ backgroundColor: confirmUnchanged ? '#047857' : '#0A77FF' }}
              >
                {primaryLabel}
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A payment's FX variance as a table (Mahreen, 14 Dec 2026), as the
 *  invoice's: Booked · Rate · In base, one row per invoice at its own rate,
 *  vendor credit at the rates it was paid, the payment at its rate, then the
 *  signed FX variance. */
function PaymentFxTable({
  currency,
  lines,
  creditBase,
  cash,
  cost,
  amount,
  paidLabel,
  estimate,
}: {
  currency: string;
  lines: { invoiceNumber: string; amount: number; rate: number; rateDate?: string }[];
  creditBase: number;
  cash: number;
  cost: number;
  amount: number;
  paidLabel: string;
  estimate?: boolean;
}) {
  const cur = currency.toUpperCase();
  const paidRate = cash > 0.004 ? cost / cash : null;
  const td = 'px-3 py-2 text-[12px] text-slate-700 tabular-nums';
  return (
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
          {lines.map((l) => (
            <tr key={l.invoiceNumber}>
              <td className={`${td} align-top`}>
                <span className="block" style={{ fontWeight: 500 }}>Invoiced · {l.invoiceNumber}</span>
                {l.rateDate && <span className="block text-[10.5px] text-slate-400">Posting date {formatRateDate(l.rateDate)}</span>}
              </td>
              <td className={`${td} align-top whitespace-nowrap`}>1 {cur} = {shortBaseRate(l.rate)}</td>
              <td className={`${td} align-top text-right whitespace-nowrap`}>{formatMoney(toBase(l.amount, l.rate), BASE_CURRENCY)}</td>
            </tr>
          ))}
          {creditBase > 0.004 && (
            <tr className="border-t border-[#E8ECF1]">
              <td className={td} style={{ fontWeight: 500 }}>Vendor credit</td>
              <td className={`${td} text-slate-500`}>At the rates it was paid</td>
              <td className={`${td} text-right whitespace-nowrap`}>−{formatMoney(creditBase, BASE_CURRENCY)}</td>
            </tr>
          )}
          {cash > 0.004 && (
            <tr className="border-t border-[#E8ECF1]">
              <td className={td} style={{ fontWeight: 500 }}>
                {paidLabel}
                {estimate && <span className="block text-[10.5px] text-slate-400" style={{ fontWeight: 400 }}>Estimated at today's rate</span>}
              </td>
              <td className={`${td} whitespace-nowrap`}>{paidRate != null ? <>1 {cur} = {shortBaseRate(paidRate)}</> : '—'}</td>
              <td className={`${td} text-right whitespace-nowrap`}>{formatMoney(cost, BASE_CURRENCY)}</td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr className="bg-[#FAFBFC] border-t border-[#E8ECF1]">
            <td colSpan={2} className="px-3 py-2 text-[12px] text-slate-800" style={{ fontWeight: 600 }}>
              FX variance
              <span className="block text-[10.5px] text-slate-400" style={{ fontWeight: 400 }}>Posts to {FX_GAIN_LOSS_ACCOUNT_LABEL}</span>
            </td>
            <td className="px-3 py-2 text-[12px] tabular-nums text-right whitespace-nowrap" style={{ fontWeight: 700, color: varianceHex(amount) }}>
              {signedVariance(amount)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
