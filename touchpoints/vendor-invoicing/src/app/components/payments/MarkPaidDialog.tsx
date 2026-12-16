import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/app/components/ui/dialog';
import {
  BankRateBreakdown,
  BankRateField,
  addBankRateFigures,
  bankRateFigures,
  parseRateInput,
  rateInputText,
  sharedPoLock,
} from '@/app/components/currency/BankRateField';
import type { Invoice } from '@/app/data/mockInvoices';
import type { Payment } from '@/app/data/mockPayments';
import { PAY_FROM_ACCOUNTS } from '@/app/data/mockPayments';
import { formatMoney } from '@/app/currency/money';
import { settledCurrencyOf } from '@/app/currency/paymentFx';
import { bankRatePairOf, marketRateOn, needsBankRate, paymentAccountCurrencyOf, paymentLedger } from '@/app/currency/paymentLedger';
import { dayRateOn, rateGapPct } from '@/app/currency/paymentRules';
import { RATE_CHANGE_BLOCK_PCT, RATE_CHANGE_WARN_PCT } from '@/app/components/currency/changeRate';
import { localTodayIso } from '@/app/lib/dueBucket';
import { RateAttachments, type RateAttachment } from '@/app/components/currency/RateAttachments';
import { PaymentCurrencyConfigDialog } from '@/app/components/currency/PaymentCurrencyConfig';
import { useApPermissions, useApSettings } from '@/app/hooks/useApSettings';

/** Proof of the bank's rate, per currency pair (2 Dec 2026). */
export type RateProof = { name: string; size: string; type: string }[];

/* ── Mark as paid, with the rate the bank used (25 Nov 2026, Nophil item 9)
 * Opens only when a scheduled payment goes out from an account in another
 * currency (a PKR account paying USD, or a CAD one, D7): the rate was an
 * estimate when it was scheduled, so the confirm asks for the bank's rate,
 * pre-filled with that estimate (the payment date's daily market rate).
 * The same field, helper and breakdown as Record Payment (27 Nov 2026,
 * Mahreen 7a, BankRateField): our rate, the bank's rate, then what A/P
 * carried at the invoice's rate against what the bank took, split into the
 * rate change since the invoice and the bank's rate against ours; the sum
 * posts to FX Gain or FX Loss. Several payments marked together get one
 * rate per currency pair (USD to PKR, USD to CAD…). Same-currency payments
 * never open this: they're marked paid straight away, as before. The
 * confirm-modal family (ReleaseHoldDialog): emerald hero, title, one line,
 * full-width CTAs.
 * Since 2 Dec 2026 (Vendor payments 12–22): one field, "Bank's rate", filled
 * in with the estimate, no "Our rate" beside it; optional proof such as the
 * bank advice; then the currency gain or loss.
 * Since 16 Dec 2026 (Mahreen): it asks for the date it was paid and the exact
 * rate, filled in with that day's daily market rate, which can be changed.
 * 5% or more from it warns; past 10% the bank advice or receipt is needed. */

/** The date it was paid starts at the scheduled date, or today if that's ahead. */
const firstPaidOn = (payments: Payment[], today: string) => {
  const d = (payments[0]?.paymentDate ?? today).slice(0, 10);
  return d > today ? today : d;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

interface PairGroup {
  /** "USD/PKR": where its rate is read (bankRatePairOf). */
  key: string;
  currency: string;
  accountCurrency: string;
  payments: Payment[];
  /** What the vendors receive, in `currency`. */
  amount: number;
  /** The one account they go out from, when it's one. */
  accountLabel?: string;
}

function pairGroupsOf(payments: Payment[]): PairGroup[] {
  const map = new Map<string, Payment[]>();
  payments.filter(needsBankRate).forEach((p) => {
    const k = bankRatePairOf(p);
    map.set(k, [...(map.get(k) ?? []), p]);
  });
  return Array.from(map.entries()).map(([key, list]) => {
    const currency = settledCurrencyOf(list[0]);
    const accountCurrency = paymentAccountCurrencyOf(list[0]);
    const amount = round2(list.reduce((s, p) => s + p.amount, 0));
    const accounts = Array.from(new Set(list.map((p) => p.bankAccount)));
    return {
      key,
      currency,
      accountCurrency,
      payments: list,
      amount,
      accountLabel: accounts.length === 1 ? PAY_FROM_ACCOUNTS.find((a) => a.id === accounts[0])?.label : undefined,
    };
  });
}

/** One scheduled payment the bank converts opens its own Currency
 *  configuration window to be marked paid (Mahreen, 7 Dec 2026, evening:
 *  "use this modal for vendor payments"): the payment date's rate, the
 *  bank's rate or the amount it took, the gain or loss and the proof, with
 *  Mark as Paid. Several payments keep one rate per currency pair below. */
function MarkOnePaidWindow({
  open,
  onOpenChange,
  payment,
  invoices,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: Payment;
  invoices: Invoice[];
  onConfirm: (rates: Record<string, number>, proofs: Record<string, RateProof>, paidOn?: string) => void;
}) {
  const allowedPct = useApSettings().allowedDifferencePct;
  const perms = useApPermissions();
  const ledger = useMemo(() => paymentLedger(payment, invoices), [payment, invoices]);
  const currency = settledCurrencyOf(payment);
  const dayRate = dayRateOn(currency, payment.paymentDate);
  return (
    <PaymentCurrencyConfigDialog
      open={open}
      onOpenChange={onOpenChange}
      documentLabel={payment.paymentNumber}
      invoiceLabel={payment.appliedInvoices.map((a) => a.invoiceNumber).join(', ') || undefined}
      vendorName={payment.vendor}
      currency={currency}
      vendorReceives={payment.amount}
      accounts={PAY_FROM_ACCOUNTS}
      value={{ accountId: payment.bankAccount, bankRate: null }}
      youPayIn={ledger.youPayIn}
      paymentDate={payment.paymentDate}
      dayRate={dayRate}
      lines={ledger.lines}
      credits={ledger.credits}
      allowedPct={allowedPct}
      canRecordPastAllowed={perms.canChangePaymentRate}
      accountLocked
      askPaidOn
      reasonFromPct={RATE_CHANGE_WARN_PCT}
      proofFromPct={RATE_CHANGE_BLOCK_PCT}
      primaryLabel="Mark as Paid"
      confirmUnchanged
      onSave={(next) => {
        const pair = bankRatePairOf(payment);
        const paidOn = next.paidOn ?? payment.paymentDate;
        // Left as it was: the daily market rate on the day it was paid.
        const rate = parseRateInput(next.bankRate) ?? marketRateOn(payment, paidOn);
        const files = next.proof ?? [];
        onConfirm({ [pair]: rate }, files.length ? { [pair]: files.map(({ name, size, type }) => ({ name, size, type })) } : {}, paidOn);
      }}
    />
  );
}

export function MarkPaidDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payments: Payment[];
  invoices?: Invoice[];
  onConfirm: (rates: Record<string, number>, proofs: Record<string, RateProof>, paidOn?: string) => void;
}) {
  const one = props.payments.length === 1 && needsBankRate(props.payments[0]) ? props.payments[0] : null;
  if (one) return <MarkOnePaidWindow open={props.open} onOpenChange={props.onOpenChange} payment={one} invoices={props.invoices ?? []} onConfirm={props.onConfirm} />;
  return <MarkPaidPairsDialog {...props} />;
}

function MarkPaidPairsDialog({
  open,
  onOpenChange,
  payments,
  invoices = [],
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The scheduled payments being marked paid. */
  payments: Payment[];
  /** The invoices they settle, for the rate each was booked at. */
  invoices?: Invoice[];
  /** The bank's rate per currency pair (bankRatePairOf), in the account's
   *  currency per one unit. A pair left at its estimate is absent: each
   *  payment keeps its own estimate, confirmed as the bank's rate. Proof,
   *  where attached, per pair too. And the date they were paid. */
  onConfirm: (rates: Record<string, number>, proofs: Record<string, RateProof>, paidOn?: string) => void;
}) {
  const groups = useMemo(() => pairGroupsOf(payments), [payments]);
  const today = localTodayIso();
  const [paidOn, setPaidOn] = useState(() => firstPaidOn(payments, today));
  const paidOnValid = !!paidOn && paidOn <= today;
  const day = paidOnValid ? paidOn : firstPaidOn(payments, today);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [proof, setProof] = useState<Record<string, RateAttachment[]>>({});
  const [tried, setTried] = useState(false);
  // Fresh every time it opens: each field starts at that day's daily market rate.
  useEffect(() => {
    if (open) {
      setPaidOn(firstPaidOn(payments, today));
      setTyped({});
      setProof({});
      setTried(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  /** The daily market rate on the day it was paid, in the account's currency. */
  const marketOf = (g: PairGroup) => +marketRateOn(g.payments[0], day).toFixed(4);
  // A settled invoice had a prepayment applied: its part keeps that rate.
  const prepaidOf = (g: PairGroup) =>
    g.payments.some((p) => (p.appliedInvoices ?? []).some((a) => (invoices.find((i) => i.invoiceNumber === a.invoiceNumber)?.appliedPrepayments ?? []).length > 0));

  // Invoices from a PO with a locked rate (3 Dec 2026): the breakdown names it.
  const poLockOf = (g: PairGroup) =>
    sharedPoLock(
      g.payments.flatMap((p) => (p.appliedInvoices ?? []).map((a) => invoices.find((i) => i.invoiceNumber === a.invoiceNumber) ?? {})),
    );
  const textOf = (g: PairGroup) => typed[g.key] ?? rateInputText(marketOf(g));
  const rateOf = (g: PairGroup) => parseRateInput(textOf(g));
  // 5% or more from the daily market rate warns; past 10% needs the bank advice or receipt.
  const gapOf = (g: PairGroup) => {
    const r = rateOf(g);
    return r != null ? Math.abs(rateGapPct(r, marketOf(g))) : 0;
  };
  const proofNeeded = (g: PairGroup) => gapOf(g) > RATE_CHANGE_BLOCK_PCT + 1e-9 && (proof[g.key] ?? []).length === 0;
  const allValid = paidOnValid && groups.every((g) => rateOf(g) != null && !proofNeeded(g));
  const single = payments.length === 1 ? payments[0] : null;
  // A group's breakdown: every payment's invoices at their own rates, its
  // cash at our rate and at the bank's (left at the estimate, each payment
  // keeps its own).
  const figuresOf = (g: PairGroup) => {
    const rate = rateOf(g);
    const sum = addBankRateFigures(
      g.payments.map((p) => {
        const ledger = paymentLedger(p, invoices);
        return bankRateFigures({
          currency: g.currency,
          accountCurrency: g.accountCurrency,
          lines: ledger.lines,
          credits: ledger.credits,
          cash: p.amount,
          dayRate: dayRateOn(g.currency, day),
          bankRate: rate,
          paymentDate: day,
        });
      }),
    );
    return { ...sum, bankRate: rate };
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="p-0 overflow-hidden gap-0 rounded-2xl border-0 max-w-[calc(100%-2rem)] sm:max-w-[460px] bg-white max-h-[92vh] flex flex-col"
        style={{ boxShadow: '0 24px 80px -12px rgba(0,0,0,0.25)' }}
        showCloseButton={false}
      >
        <div
          className="relative flex flex-col items-center pt-6 pb-4 shrink-0"
          style={{ background: 'linear-gradient(180deg, #ECFDF5 0%, rgba(236,253,245,0.3) 70%, transparent 100%)' }}
        >
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[200px] h-[90px] rounded-full opacity-25 pointer-events-none" style={{ backgroundColor: '#047857', filter: 'blur(50px)' }} />
          <div className="relative w-[56px] h-[56px] rounded-2xl flex items-center justify-center" style={{ backgroundColor: '#D1FAE5' }}>
            <CheckCircle2 className="w-7 h-7" style={{ color: '#047857', strokeWidth: 2 }} />
          </div>
          <span className="mt-2.5 px-3 py-1 rounded-full text-[11px]" style={{ fontWeight: 600, backgroundColor: '#ECFDF5', color: '#047857' }}>
            Mark as Paid
          </span>
        </div>
        <div className="flex flex-col items-center text-center px-6 shrink-0">
          <DialogTitle className="text-[20px] tracking-[-0.02em] text-foreground" style={{ fontWeight: 600, lineHeight: 1.3 }}>
            {single ? 'Mark this payment as paid?' : `Mark ${payments.length} payments as paid?`}
          </DialogTitle>
          <DialogDescription className="text-[13px] mt-1.5 mx-auto text-muted-foreground" style={{ lineHeight: 1.6, maxWidth: '380px' }}>
            {single
              ? `${single.paymentNumber} to ${single.vendor}, ${formatMoney(single.amount, single.currency)}. Its invoices settle now.`
              : 'Their invoices settle now.'}
          </DialogDescription>
        </div>

        <div className="px-5 sm:px-6 pt-4 space-y-4 text-left overflow-y-auto min-h-0">
          {/* The date it was paid (Mahreen, 16 Dec 2026): each rate refills with that day's. */}
          <label className="block">
            <span className="block text-[12px] text-slate-700 mb-1" style={{ fontWeight: 600 }}>Paid on</span>
            <input
              type="date"
              value={paidOn}
              max={today}
              onChange={(e) => {
                setPaidOn(e.target.value);
                setTyped({});
              }}
              aria-label="Paid on"
              aria-invalid={tried && !paidOnValid ? true : undefined}
              className={`h-9 w-full px-2.5 rounded-lg border bg-white text-[12.5px] tabular-nums outline-none focus:ring-1 ${
                tried && !paidOnValid ? 'border-red-400 ring-2 ring-red-100' : 'border-border focus:border-primary focus:ring-primary/20'
              }`}
            />
            {tried && !paidOnValid && (
              <span className="block mt-1 text-[11px] text-red-600" role="alert">
                {paidOn ? "The date it was paid can't be in the future." : 'Enter the date it was paid.'}
              </span>
            )}
          </label>
          {groups.map((g) => {
            const pairName = groups.length > 1 ? `, ${g.currency} to ${g.accountCurrency}` : '';
            return (
              <div key={g.key} className="space-y-3">
                <div className="space-y-3">
                  <BankRateField
                    variant="dialog"
                    label={`Bank's rate${pairName}`}
                    currency={g.currency}
                    accountCurrency={g.accountCurrency}
                    value={textOf(g)}
                    onChange={(text) => setTyped((prev) => ({ ...prev, [g.key]: text }))}
                    ourRate={marketOf(g)}
                    check={gapOf(g) >= RATE_CHANGE_WARN_PCT - 1e-9 ? 'review' : 'ok'}
                    allowedPct={RATE_CHANGE_WARN_PCT}
                    paymentDate={day}
                    filledWith="that day's daily market rate"
                    amount={Math.round(g.payments.reduce((s, p) => s + p.amount, 0) * 100) / 100}
                  />
                  {gapOf(g) > RATE_CHANGE_BLOCK_PCT + 1e-9 && (
                    <p className={`text-[11px] leading-snug ${tried && proofNeeded(g) ? 'text-red-600' : 'text-slate-600'}`} role={tried && proofNeeded(g) ? 'alert' : undefined}>
                      It's more than {RATE_CHANGE_BLOCK_PCT}% off, so attach the bank advice or receipt to mark it paid.
                    </p>
                  )}
                  <RateAttachments
                    title="Attach proof"
                    hint="Such as the bank advice."
                    files={proof[g.key] ?? []}
                    onChange={(files) => setProof((prev) => ({ ...prev, [g.key]: files }))}
                  />
                  <BankRateBreakdown currency={g.currency} accountCurrency={g.accountCurrency} figures={figuresOf(g)} prepaidNote={prepaidOf(g)} poLock={poLockOf(g)} />
                  {g.accountLabel && <p className="text-[10.5px] text-slate-400 truncate">From {g.accountLabel}</p>}
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-5 sm:px-6 pt-4 pb-5 flex flex-col gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setTried(true);
              if (!allValid) return;
              const rates: Record<string, number> = {};
              groups.forEach((g) => {
                const r = rateOf(g);
                if (r != null) rates[g.key] = r;
              });
              const proofs: Record<string, RateProof> = {};
              groups.forEach((g) => {
                const files = proof[g.key] ?? [];
                if (files.length) proofs[g.key] = files.map(({ name, size, type }) => ({ name, size, type }));
              });
              onConfirm(rates, proofs, paidOn);
            }}
            className="w-full h-11 text-[14px] rounded-xl border-0 cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ fontWeight: 600, backgroundColor: '#047857', color: '#fff' }}
          >
            Mark as Paid
          </button>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="w-full h-11 text-[14px] rounded-xl border-0 cursor-pointer transition-colors mt-0"
            style={{ fontWeight: 500, backgroundColor: '#F8FAFC', color: '#334155' }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#F1F5F9'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#F8FAFC'; }}
          >
            Cancel
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
