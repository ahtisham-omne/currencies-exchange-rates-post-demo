import * as React from 'react';
import { ArrowLeftRight, Eye, Info, Settings2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/components/ui/tooltip';
import { PaymentCurrencyConfigDialog } from '@/app/components/currency/PaymentCurrencyConfig';
import { parseRateInput, rateInputText } from '@/app/components/currency/BankRateField';
import { PAYMENT_FX_VARIANCE_TITLE, signedVariance, varianceHex } from '@/app/components/currency/CurrencyBlock';
import { RATE_CHANGE_BLOCK_PCT, RATE_CHANGE_WARN_PCT } from '@/app/components/currency/changeRate';
import type { Invoice } from '@/app/data/mockInvoices';
import { PAY_FROM_ACCOUNTS } from '@/app/data/mockPayments';
import { groupCurrency, groupKeyOf, type PaymentRun, type RunVendorGroup } from '@/app/data/paymentRuns';
import type { PaymentRunsApi } from '@/app/hooks/usePaymentRuns';
import { BASE_CURRENCY } from '@/app/currency/currencies';
import { formatMoney, formatRateDate, rateSentence } from '@/app/currency/money';
import { localTodayIso } from '@/app/lib/dueBucket';
import { groupBankRate, groupLines, groupNet, groupPayRate, groupRate, groupYouPayIn } from '@/app/lib/runMath';
import {
  groupCreditsUsed,
  groupFxByInvoice,
  groupFxOf,
  groupHasRate,
  groupNeedsRateProof,
  groupNoConversion,
  groupPaidWithCredit,
  groupRateGapPct,
  groupRateChanged,
  groupSettledLines,
  otherGroupsInCurrency,
  runCostSentence,
  runFxSummary,
  runRateState,
  type InvoiceFxPart,
  type RunRateState,
} from '@/app/lib/runFx';

/* ── A payment run's rates, one payment at a time (Mahreen, 7 Dec 2026,
 * evening) ─────────────────────────────────────────────────────────────
 * Each payment in a foreign currency that the bank converts has a
 * "Configure currency" button that opens the single payment's Currency
 * configuration window: its rate (the bank's, or the amount the bank took),
 * what it costs in base, its FX variance, proof, the 5% warning and its
 * reason, and "Use this rate for the other USD payments in this run". The
 * row shows the rate it uses (the daily market rate until edited, then
 * "Rate changed") and its own FX variance. A payment from an account in the
 * invoices' currency reads "No conversion". Until the payment date the rate
 * is today's, an estimate; after sending, the button stays until the bank
 * account is reconciled, then the window is read-only. The run adds its FX
 * variance up per currency (RunFxSummary).
 *
 * Mahreen, 14 Dec 2026: a payment the vendor credit covers in full reads
 * "Paid with credit" (no button, nothing converts). The row's FX variance
 * covers the credit part and the cash part, split on hover and per invoice
 * when the row is opened. Limits: 5% off the daily market rate warns; past
 * 10% the window asks for the bank advice or receipt, and the run is held
 * until it is attached (it no longer asks a reason to process). */

/** Who may change the rate now, and the window's read-only line. */
function stateNote(state: RunRateState): string | undefined {
  if (state === 'reconciled') return "The bank account is reconciled, so this payment's rate can't change.";
  if (state === 'closed') return "This run is cancelled, so this payment's rate can't change.";
  return undefined;
}

/** The row's Exchange rate cell: the rate it uses, its tag, and the button. */
export function RunRateCell({
  run,
  group,
  onConfigure,
  compact = false,
}: {
  run: PaymentRun;
  group: RunVendorGroup;
  onConfigure: (group: RunVendorGroup) => void;
  compact?: boolean;
}) {
  const cur = groupCurrency(group);
  if (groupPaidWithCredit(run, group)) {
    return (
      <Tooltip delayDuration={200}>
        <TooltipTrigger asChild>
          <span className="inline-flex items-center gap-1 text-[12px] text-purple-700 cursor-default whitespace-nowrap" style={{ fontWeight: 500 }}>
            <Wallet className="w-3 h-3" />
            Paid with credit
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[240px] text-[11px] z-[300]">
          Vendor credit covers this payment in full, so no cash goes out and nothing converts. The credit keeps the rate it was paid at.
        </TooltipContent>
      </Tooltip>
    );
  }
  if (groupNoConversion(group)) {
    const account = PAY_FROM_ACCOUNTS.find((a) => a.id === group.payFromAccountId);
    return (
      <Tooltip delayDuration={200}>
        <TooltipTrigger asChild>
          <span className="text-[12px] text-slate-500 cursor-default whitespace-nowrap">No conversion</span>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[240px] text-[11px] z-[300]">
          Paid from {account?.label ?? 'an account'} ({cur}), the invoices' currency, so nothing converts.
        </TooltipContent>
      </Tooltip>
    );
  }
  if (!groupHasRate(group) || groupLines(run, group).length === 0) return <span className="text-slate-300">·</span>;
  const state = runRateState(run);
  const rate = groupPayRate(run, group);
  const changed = groupRateChanged(run, group);
  const day = groupRate(run, group);
  const sub =
    state === 'estimate'
      ? `Today's rate · estimate until ${formatRateDate(run.paymentDate)}`
      : changed
        ? "Bank's rate"
        : 'Daily market rate';
  const tip = changed ? (
    <span className="block space-y-0.5">
      <span className="block">Changed from the daily market rate, {rateSentence(cur, day)}.</span>
      {group.rateFrom && <span className="block">Taken from {group.rateFrom}'s payment in this run.</span>}
      {group.rateReason && <span className="block">Reason: {group.rateReason}</span>}
    </span>
  ) : null;
  const readOnly = state === 'reconciled' || state === 'closed';
  // Limits (Mahreen, 14 Dec 2026): 5% off warns, past 10% needs the bank
  // advice or receipt before the run is processed.
  const gap = groupRateGapPct(run, group);
  const needsProof = groupNeedsRateProof(run, group);
  const warns = !needsProof && gap != null && Math.abs(gap) >= RATE_CHANGE_WARN_PCT - 1e-9;
  return (
    <div className="min-w-0" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-[12px] text-slate-700 tabular-nums whitespace-nowrap" style={{ fontWeight: 500 }}>
          {rateSentence(cur, rate)}
        </span>
        {changed && (
          <Tooltip delayDuration={200}>
            <TooltipTrigger asChild>
              <span
                className="inline-flex items-center px-1.5 py-px rounded border text-[10px] whitespace-nowrap cursor-help"
                style={{ color: '#B45309', backgroundColor: '#FFFBEB', borderColor: '#FDE68A', fontWeight: 600 }}
              >
                Rate changed
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" className="max-w-[260px] text-[11px] z-[300]">
              {tip}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
      {!compact && <span className="block text-[10.5px] text-slate-400 mt-0.5 whitespace-nowrap">{sub}</span>}
      {needsProof ? (
        <span className="block text-[10.5px] text-rose-600 mt-0.5" style={{ fontWeight: 500 }}>
          {Math.abs(gap!).toFixed(1)}% off the daily market rate. Attach the bank advice or receipt.
        </span>
      ) : warns ? (
        <span className="block text-[10.5px] text-amber-700 mt-0.5" style={{ fontWeight: 500 }}>
          {Math.abs(gap!).toFixed(1)}% off the daily market rate
        </span>
      ) : null}
      <button
        type="button"
        onClick={() => onConfigure(group)}
        className="mt-1 inline-flex items-center gap-1 h-6 px-2 rounded-md border border-border bg-white text-[11px] text-slate-600 hover:border-primary/45 hover:bg-blue-50/60 hover:text-primary transition-colors cursor-pointer whitespace-nowrap"
        style={{ fontWeight: 500 }}
        title={readOnly ? stateNote(state) : `The rate, cost and FX variance of ${group.vendor}'s ${cur} payment`}
      >
        {readOnly ? <Eye className="w-3 h-3" /> : <Settings2 className="w-3 h-3" />}
        {readOnly ? 'View currency' : 'Configure currency'}
      </button>
    </div>
  );
}

/** The row's FX variance: + gain in green, − loss in red. */
const fxText = (n: number) => (Math.abs(n) < 0.005 ? formatMoney(0, BASE_CURRENCY) : signedVariance(n));

/** The row's FX variance: + gain in green, − loss in red. With vendor
 *  credit on it, the hover splits it into the credit part and the part
 *  paid now (Mahreen, 14 Dec 2026). */
export function RunFxCell({ run, group, invoices }: { run: PaymentRun; group: RunVendorGroup; invoices: Invoice[] }) {
  const fx = groupFxOf(run, group, invoices);
  if (!fx) return <span className="text-slate-300">·</span>;
  const figure = (
    <span className="text-[12px] tabular-nums whitespace-nowrap" style={{ fontWeight: 600, color: varianceHex(fx.amount) }}>
      {fxText(fx.amount)}
    </span>
  );
  const parts = groupFxByInvoice(run, group, invoices);
  if (!parts.some((p) => p.credit > 0.004)) return figure;
  const creditFx = parts.reduce((s, p) => s + p.creditFx, 0);
  const cashFx = parts.reduce((s, p) => s + p.cashFx, 0);
  const paidNow = parts.some((p) => p.cash > 0.004);
  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <span className="cursor-help">{figure}</span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] text-[11px] z-[300]">
        <span className="block">Vendor credit {fxText(creditFx)}</span>
        {paidNow && <span className="block">Paid now {fxText(cashFx)}</span>}
        <span className="block" style={{ fontWeight: 600 }}>Net {fxText(fx.amount)}</span>
      </TooltipContent>
    </Tooltip>
  );
}

/** One invoice's FX variance in the opened row: the net, with the credit
 *  part and the part paid now under it (Mahreen, 14 Dec 2026). */
export function RunInvoiceFxCell({ part }: { part: InvoiceFxPart | undefined }) {
  if (!part) return <span className="text-slate-300">·</span>;
  const both = part.credit > 0.004 && part.cash > 0.004;
  return (
    <span className="inline-flex flex-col items-end tabular-nums whitespace-nowrap">
      <span className="text-[12px]" style={{ fontWeight: 600, color: varianceHex(part.fx) }}>{fxText(part.fx)}</span>
      {part.credit > 0.004 && (
        <span className="text-[10.5px] text-slate-500">
          Credit <span style={{ color: varianceHex(part.creditFx) }}>{fxText(part.creditFx)}</span>
        </span>
      )}
      {both && (
        <span className="text-[10.5px] text-slate-500">
          Paid now <span style={{ color: varianceHex(part.cashFx) }}>{fxText(part.cashFx)}</span>
        </span>
      )}
    </span>
  );
}

/** One payment's Configure currency window, the single payment's. */
export function RunGroupCurrencyDialog({
  run,
  group,
  invoices,
  runsApi,
  onOpenChange,
}: {
  run: PaymentRun;
  /** The payment to configure; null keeps it closed. */
  group: RunVendorGroup | null;
  invoices: Invoice[];
  runsApi: Pick<PaymentRunsApi, 'setRunGroupRate'>;
  onOpenChange: (open: boolean) => void;
}) {
  // Read the payment fresh from the run: a save re-renders it.
  const live = group ? run.groups.find((g) => groupKeyOf(g) === groupKeyOf(group)) ?? group : null;
  const [shown, setShown] = React.useState<RunVendorGroup | null>(live);
  React.useEffect(() => {
    if (live) setShown(live);
  }, [live]);
  const g = live ?? shown;
  if (!g) return null;
  const state = runRateState(run);
  const cur = groupCurrency(g);
  const bank = groupBankRate(run, g);
  const others = otherGroupsInCurrency(run, g);
  return (
    <PaymentCurrencyConfigDialog
      open={!!live}
      onOpenChange={onOpenChange}
      documentLabel={run.id}
      subtitle={`${g.vendor} · ${run.id}`}
      invoiceLabel={groupLines(run, g).map((l) => l.invoiceNumber).join(', ')}
      vendorName={g.vendor}
      currency={cur}
      vendorReceives={groupNet(run, g)}
      accounts={PAY_FROM_ACCOUNTS}
      value={{
        accountId: g.payFromAccountId,
        bankRate: bank != null ? rateInputText(bank) : null,
        proof: g.rateProof?.map((f) => ({ ...f, id: f.name })),
        reason: g.rateReason ?? '',
      }}
      youPayIn={groupYouPayIn(run, g)}
      paymentDate={run.paymentDate}
      today={localTodayIso()}
      dayRate={groupRate(run, g)}
      lines={groupSettledLines(run, g, invoices)}
      credits={groupCreditsUsed(run, g)}
      allowedPct={RATE_CHANGE_WARN_PCT}
      canRecordPastAllowed
      reasonFromPct={RATE_CHANGE_WARN_PCT}
      proofFromPct={RATE_CHANGE_BLOCK_PCT}
      estimate={state === 'estimate'}
      readOnly={state === 'reconciled' || state === 'closed'}
      readOnlyNote={stateNote(state)}
      accountLocked
      showFees={false}
      applyToOthers={others.length > 0 ? { count: others.length } : undefined}
      onSave={(next) => {
        const rate = parseRateInput(next.bankRate);
        const { changed } = runsApi.setRunGroupRate(run.id, groupKeyOf(g), {
          rate,
          reason: next.reason,
          proof: next.proof?.map(({ name, size, type }) => ({ name, size, type })),
          applyToOthers: next.applyToOthers,
        });
        const more = changed.length - 1;
        toast.success(rate != null ? 'Rate changed' : 'Back to the daily market rate', {
          description: `${g.vendor}${more > 0 ? ` and ${more} other ${cur} payment${more === 1 ? '' : 's'}` : ''}: ${rateSentence(cur, rate ?? groupRate(run, g))}.`,
        });
      }}
    />
  );
}

/** The run's FX variance per currency, the net, what it costs against the
 *  invoices, and its total in base at its own rates. */
export function RunFxSummary({
  run,
  invoices,
  layout = 'stack',
  className = '',
}: {
  run: PaymentRun;
  invoices: Invoice[];
  /** 'stack' in the sidebar; 'row' over the record step's table. */
  layout?: 'stack' | 'row';
  className?: string;
}) {
  const s = runFxSummary(run, invoices);
  if (s.rows.length === 0) return null;
  const state = runRateState(run);
  const estimate = state === 'estimate';
  // After sending (Mahreen, 14 Dec 2026): the FX variance posts when the
  // run is processed; the rate can change until the bank account is
  // reconciled.
  const processed = run.status === 'Executed' || run.status === 'Partially Executed' || run.status === 'Completed';
  const postingNote =
    state === 'reconciled'
      ? 'The bank account is reconciled, so these rates are final.'
      : state === 'closed'
        ? undefined
        : processed
          ? 'The FX variance posted when the run was processed. Rates can still change until the bank account is reconciled.'
          : 'The FX variance posts when the run is processed. Rates can change until the bank account is reconciled.';
  const heading = (
    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500" style={{ fontWeight: 600 }}>
      FX variance by currency
      <Tooltip delayDuration={200}>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="inline-flex cursor-help text-slate-400 hover:text-slate-600" aria-label="What is FX variance?">
            <Info className="w-3 h-3" />
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[260px] text-[11px] z-[300]">
          {PAYMENT_FX_VARIANCE_TITLE}
        </TooltipContent>
      </Tooltip>
    </span>
  );
  const total = (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-slate-700 tabular-nums" style={{ fontWeight: 600 }}>
      <ArrowLeftRight className="w-3 h-3 text-slate-400" />
      {formatMoney(s.totalBase, BASE_CURRENCY)}
    </span>
  );
  if (layout === 'row') {
    return (
      <div className={`flex items-center gap-x-5 gap-y-1.5 flex-wrap ${className}`}>
        {heading}
        {s.rows.map((r) => (
          <span key={r.currency} className="text-[12px] text-slate-600 tabular-nums whitespace-nowrap">
            {r.currency} · {r.payments} payment{r.payments === 1 ? '' : 's'}{' '}
            <span style={{ fontWeight: 600, color: varianceHex(r.fx) }}>{fxText(r.fx)}</span>
          </span>
        ))}
        <span className="text-[12px] text-slate-700 whitespace-nowrap" style={{ fontWeight: 600 }}>
          Net <span className="tabular-nums" style={{ color: varianceHex(s.net) }}>{fxText(s.net)}</span>
        </span>
        <span className="text-[11.5px] text-slate-500">{runCostSentence(s.net)}</span>
        <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-slate-500 whitespace-nowrap">
          {BASE_CURRENCY} at this run's rates {total}
        </span>
      </div>
    );
  }
  return (
    <div className={`space-y-1.5 ${className}`}>
      {heading}
      {s.rows.map((r) => (
        <div key={r.currency} className="flex items-center justify-between gap-2 text-[12px]">
          <span className="text-slate-600 whitespace-nowrap">
            {r.currency} · {r.payments} payment{r.payments === 1 ? '' : 's'}
          </span>
          <span className="tabular-nums" style={{ fontWeight: 600, color: varianceHex(r.fx) }}>{fxText(r.fx)}</span>
        </div>
      ))}
      <div className="flex items-center justify-between gap-2 text-[12px] pt-1.5 border-t border-muted">
        <span className="text-slate-700" style={{ fontWeight: 600 }}>Net FX variance</span>
        <span className="tabular-nums" style={{ fontWeight: 700, color: varianceHex(s.net) }}>{fxText(s.net)}</span>
      </div>
      <p className="text-[11px] text-slate-500 leading-snug">{runCostSentence(s.net)}</p>
      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-muted">
        <span className="text-[11px] text-slate-500">{BASE_CURRENCY} at this run's rates</span>
        {total}
      </div>
      {estimate && (
        <p className="text-[10.5px] text-slate-400 leading-snug">At today's rates, an estimate until the payment date, {formatRateDate(run.paymentDate)}.</p>
      )}
      {postingNote && <p className="text-[10.5px] text-slate-400 leading-snug">{postingNote}</p>}
    </div>
  );
}
