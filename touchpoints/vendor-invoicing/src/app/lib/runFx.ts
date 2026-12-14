import type { Invoice } from '@/app/data/mockInvoices';
import { DEFAULT_PREPAYMENT_ASSET_ACCOUNT } from '@/app/data/glAccounts';
import { groupCurrency, groupKeyOf, type PaymentRun, type RunVendorGroup } from '@/app/data/paymentRuns';
import { BASE_CURRENCY, isBaseCurrency } from '@/app/currency/currencies';
import { invoiceFx } from '@/app/currency/invoiceFx';
import { formatMoney } from '@/app/currency/money';
import { derivedRate, rateGapPct, realizedFxOf, type CreditUsed, type RealizedFx, type SettledLine } from '@/app/currency/paymentRules';
import { toBase } from '@/app/currency/rates';
import { localTodayIso } from './dueBucket';
import { RATE_CHANGE_BLOCK_PCT } from '@/app/components/currency/changeRate';
import { groupBankRate, groupBankTook, groupConverts, groupCredit, groupLines, groupNet, groupPayRate, groupRate } from './runMath';

/* ── A payment run's rates, one payment at a time (Mahreen, 7 Dec 2026,
 * evening) ─────────────────────────────────────────────────────────────
 *  - One payment per vendor and currency (deriveGroups). Each one paid in
 *    a foreign currency from an account in another currency has its own
 *    Configure currency window, the single payment's: the rate, what it
 *    costs in base, its FX variance and proof. The rate starts at the daily
 *    market rate; an edited one reads "Rate changed".
 *  - The window can pass its rate to the run's other payments in the same
 *    currency ("Use this rate for the other USD payments in this run").
 *  - A payment from an account in the invoices' own currency converts
 *    nothing: "No conversion", no window. Vendor credit keeps the rate it
 *    was paid at.
 *  - Until the payment date the rate is today's, an estimate (as a
 *    scheduled payment's); from the payment date it can be edited, also
 *    after the run is sent, until the bank account is reconciled.
 *  - The run adds its FX variance up per currency, then a net total and
 *    what the run costs against the invoices in base.
 *
 * Mahreen, 14 Dec 2026:
 *  - Vendor credit in the payment's own currency only, each draw at the
 *    rate it was paid. A payment the credit covers in full reads "Paid with
 *    credit": no Configure currency, nothing converts.
 *  - The row's FX variance is the credit part plus the cash part; opened,
 *    it splits per invoice: credit × (invoice rate − the credit's rate),
 *    and cash × (invoice rate − the run's rate).
 *  - A rate more than 10% off the daily market rate needs the bank advice
 *    or receipt attached before the run is processed (5% only warns). */

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A scheduled payment's rate before its payment date is today's, an
 *  estimate; on the day (or after) it is the payment date's and can be
 *  changed to the bank's. */
export function scheduledRateState(paymentDate: string, today: string = localTodayIso()): 'estimate' | 'due' {
  return paymentDate.slice(0, 10) > today ? 'estimate' : 'due';
}

/** Whether a run's rates can be set now: 'estimate' before the payment
 *  date, 'editable' from it until the bank account is reconciled. */
export type RunRateState = 'estimate' | 'editable' | 'reconciled' | 'closed';

export function runRateState(run: Pick<PaymentRun, 'paymentDate' | 'status' | 'reconciled'>, today: string = localTodayIso()): RunRateState {
  if (run.reconciled) return 'reconciled';
  if (run.status === 'Cancelled') return 'closed';
  return scheduledRateState(run.paymentDate, today) === 'estimate' ? 'estimate' : 'editable';
}

/** The payment converts at the bank: it has a rate to configure. */
export const groupHasRate = (group: RunVendorGroup): boolean => !isBaseCurrency(groupCurrency(group)) && groupConverts(group);

/** Vendor credit covers the whole payment (Mahreen, 14 Dec 2026): "Paid
 *  with credit", no cash, so no rate to configure and nothing converts. */
export function groupPaidWithCredit(run: PaymentRun, group: RunVendorGroup): boolean {
  return !isBaseCurrency(groupCurrency(group)) && groupLines(run, group).length > 0 && groupCredit(group) > 0.004 && groupNet(run, group) <= 0.004;
}

/** Paid from an account in the invoices' own currency: "No conversion". */
export const groupNoConversion = (group: RunVendorGroup): boolean => !isBaseCurrency(groupCurrency(group)) && !groupConverts(group);

/** The payment's rate differs from the daily market rate: "Rate changed". */
export function groupRateChanged(run: PaymentRun, group: RunVendorGroup): boolean {
  const bank = groupBankRate(run, group);
  return bank != null && Math.abs(bank - groupRate(run, group)) > 1e-9;
}

/** The invoices the payment settles, each at the rate A/P carried it. */
export function groupSettledLines(run: PaymentRun, group: RunVendorGroup, invoices: Invoice[] = []): SettledLine[] {
  const payRate = groupPayRate(run, group);
  return groupLines(run, group).map((l) => {
    const inv = l.invoiceRate ? null : invoices.find((i) => i.id === l.invoiceId);
    return {
      invoiceNumber: l.invoiceNumber,
      amount: l.payAmount,
      // An advance (pre-invoice) is booked at what it costs, so no variance.
      rate: l.isPreInvoice ? payRate : l.invoiceRate ?? (inv ? invoiceFx(inv).rate : payRate),
      rateDate: l.invoiceRateDate,
      apAccount: l.apAccount,
    };
  });
}

/** Vendor credit on the payment, each draw at the rate it was paid. */
export function groupCreditsUsed(run: PaymentRun, group: RunVendorGroup): CreditUsed[] {
  const payRate = groupPayRate(run, group);
  return group.creditApplied
    .filter((d) => d.amount > 0.004)
    .map((d) => ({
      amount: d.amount,
      rate: d.rate && d.rate > 0 ? d.rate : payRate,
      account: DEFAULT_PREPAYMENT_ASSET_ACCOUNT,
      ...(d.paidOn ? { paidOn: d.paidOn } : {}),
    }));
}

/** Each invoice's share of the vendor credit, draw by draw so every part
 *  keeps its own rate (Mahreen, 14 Dec 2026). The same order as
 *  creditAllocation: a draw recorded against an invoice lands there first,
 *  then on-account credit covers the oldest due invoice in full and rolls
 *  the rest forward. */
export function groupCreditByInvoice(run: PaymentRun, group: RunVendorGroup): Map<string, CreditUsed[]> {
  const lines = groupLines(run, group);
  const used = groupCreditsUsed(run, group);
  const draws = group.creditApplied.filter((d) => d.amount > 0.004);
  const map = new Map<string, CreditUsed[]>();
  const taken = new Map<string, number>();
  const room = (invoiceId: string, payAmount: number) => round2(Math.max(0, payAmount - (taken.get(invoiceId) ?? 0)));
  const put = (invoiceId: string, credit: CreditUsed, amount: number) => {
    map.set(invoiceId, [...(map.get(invoiceId) ?? []), { ...credit, amount }]);
    taken.set(invoiceId, round2((taken.get(invoiceId) ?? 0) + amount));
  };
  draws.forEach((d, i) => {
    if (!d.anchoredInvoiceNumber) return;
    const line = lines.find((l) => l.invoiceNumber === d.anchoredInvoiceNumber);
    if (!line) return;
    const take = round2(Math.min(d.amount, room(line.invoiceId, line.payAmount)));
    if (take > 0.004) put(line.invoiceId, used[i], take);
  });
  const byDue = [...lines].sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0));
  draws.forEach((d, i) => {
    if (d.anchoredInvoiceNumber) return;
    let left = round2(d.amount);
    for (const l of byDue) {
      if (left <= 0.004) break;
      const take = round2(Math.min(left, room(l.invoiceId, l.payAmount)));
      if (take <= 0.004) continue;
      put(l.invoiceId, used[i], take);
      left = round2(left - take);
    }
  });
  return map;
}

/** One invoice's part of the payment's FX variance (above zero a gain). */
export interface InvoiceFxPart {
  invoiceId: string;
  invoiceNumber: string;
  /** The invoice's rate, base per one unit. */
  invoiceRate: number;
  /** Vendor credit on it, in its currency, and that part's variance:
   *  credit × (invoice rate − the credit's rate). */
  credit: number;
  creditFx: number;
  /** Cash on it, in its currency, and that part's variance: cash ×
   *  (invoice rate − the run's rate). */
  cash: number;
  cashFx: number;
  /** creditFx + cashFx. */
  fx: number;
}

/** The payment's FX variance per invoice, split into the credit part and
 *  the cash part (Mahreen, 14 Dec 2026). The parts add up to groupFxOf: the
 *  last cash part takes the cents left by rounding. Empty for a base
 *  currency payment. */
export function groupFxByInvoice(run: PaymentRun, group: RunVendorGroup, invoices: Invoice[] = []): InvoiceFxPart[] {
  const total = groupFxOf(run, group, invoices);
  if (!total) return [];
  const lines = groupLines(run, group);
  const settled = groupSettledLines(run, group, invoices);
  const credits = groupCreditByInvoice(run, group);
  const cashTotal = groupNet(run, group);
  const rows = lines.map((l, i) => {
    const invoiceRate = settled[i].rate;
    const parts = credits.get(l.invoiceId) ?? [];
    const credit = round2(parts.reduce((s, c) => s + c.amount, 0));
    const creditFx = round2(parts.reduce((s, c) => s + toBase(c.amount, invoiceRate) - toBase(c.amount, c.rate), 0));
    const cash = round2(Math.max(0, l.payAmount - credit));
    return { invoiceId: l.invoiceId, invoiceNumber: l.invoiceNumber, invoiceRate, credit, creditFx, cash, cashFx: 0, fx: 0 };
  });
  // The cash cost goes to the invoices in proportion to their cash, so the
  // parts add up to what the bank took.
  let fxLeft = round2(total.amount - rows.reduce((s, r) => s + r.creditFx, 0));
  const lastCash = rows.map((r) => r.cash > 0.004).lastIndexOf(true);
  rows.forEach((r, i) => {
    if (r.cash <= 0.004) return;
    if (i === lastCash) {
      r.cashFx = fxLeft;
    } else {
      const cost = cashTotal > 0.004 ? round2((total.cost * r.cash) / cashTotal) : 0;
      r.cashFx = round2(toBase(r.cash, r.invoiceRate) - cost);
      fxLeft = round2(fxLeft - r.cashFx);
    }
  });
  return rows.map((r) => ({ ...r, fx: round2(r.creditFx + r.cashFx) }));
}

/** How far the payment's rate is from the daily market rate, in percent
 *  (signed); null while it is the daily market rate or nothing converts.
 *  `cash` is what this pass pays, for a bank figure entered as an amount. */
export function groupRateGapPct(run: PaymentRun, group: RunVendorGroup, cash: number = groupNet(run, group)): number | null {
  if (!groupConverts(group) || groupPaidWithCredit(run, group)) return null;
  const rate = group.bankAmount != null ? derivedRate(cash, group.bankAmount) : groupBankRate(run, group);
  if (rate == null) return null;
  return rateGapPct(rate, groupRate(run, group));
}

/** Limits in a run (Mahreen, 14 Dec 2026): a rate more than 10% off the
 *  daily market rate needs the bank advice or receipt attached in its
 *  Configure currency window before the run is processed. It holds the
 *  run, it doesn't block the rate. */
export function groupNeedsRateProof(run: PaymentRun, group: RunVendorGroup, cash?: number): boolean {
  const gap = groupRateGapPct(run, group, cash);
  return gap != null && Math.abs(gap) > RATE_CHANGE_BLOCK_PCT + 1e-9 && !(group.rateProof?.length ?? 0);
}

/** The payment's FX variance at the rate it uses (above zero a gain); null
 *  for a base-currency payment or one with nothing left in it. */
export function groupFxOf(run: PaymentRun, group: RunVendorGroup, invoices: Invoice[] = []): RealizedFx | null {
  if (isBaseCurrency(groupCurrency(group)) || groupLines(run, group).length === 0) return null;
  const cash = groupNet(run, group);
  // Paid with credit: no cash, nothing converts (Mahreen, 14 Dec 2026).
  const cost = cash <= 0.004 ? 0 : groupConverts(group) ? groupBankTook(run, group, cash) : toBase(cash, groupPayRate(run, group, cash));
  return realizedFxOf(groupSettledLines(run, group, invoices), groupCreditsUsed(run, group), cost);
}

/** One currency's payments in the run. */
export interface RunCurrencyFx {
  currency: string;
  /** How many payments are in it. */
  payments: number;
  /** The cash the vendors receive, in it. */
  amount: number;
  /** What A/P carried for them, in base. */
  carried: number;
  /** What paying them costs, in base, at each payment's rate. */
  cost: number;
  /** carried − credit − cost: above zero a gain. */
  fx: number;
}

export interface RunFxSummary {
  /** Foreign currencies only, by code. */
  rows: RunCurrencyFx[];
  /** The net FX variance, in base. */
  net: number;
  /** The run's cash out in base, each payment at its own rate ("PKR at
   *  this run's rates"). */
  totalBase: number;
}

/** The run's FX variance per currency, its net, and its cash out in base. */
export function runFxSummary(run: PaymentRun, invoices: Invoice[] = [], groups: RunVendorGroup[] = run.groups): RunFxSummary {
  const live = groups.filter((g) => groupLines(run, g).length > 0);
  const byCurrency = new Map<string, RunCurrencyFx>();
  let totalBase = 0;
  live.forEach((g) => {
    const cur = groupCurrency(g);
    const fx = groupFxOf(run, g, invoices);
    if (!fx) {
      totalBase += groupNet(run, g);
      return;
    }
    totalBase += fx.cost;
    const row = byCurrency.get(cur) ?? { currency: cur, payments: 0, amount: 0, carried: 0, cost: 0, fx: 0 };
    byCurrency.set(cur, {
      currency: cur,
      payments: row.payments + 1,
      amount: round2(row.amount + groupNet(run, g)),
      carried: round2(row.carried + fx.carried),
      cost: round2(row.cost + fx.cost),
      fx: round2(row.fx + fx.amount),
    });
  });
  const rows = [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency));
  return { rows, net: round2(rows.reduce((s, r) => s + r.fx, 0)), totalBase: round2(totalBase) };
}

/** "This run costs ₨12,340.00 more than the invoices in PKR." (a loss), or
 *  "less" (a gain), or "the same as". */
export function runCostSentence(net: number): string {
  if (Math.abs(net) < 0.005) return `This run costs the same as the invoices in ${BASE_CURRENCY}.`;
  return `This run costs ${formatMoney(Math.abs(net), BASE_CURRENCY)} ${net < 0 ? 'more' : 'less'} than the invoices in ${BASE_CURRENCY}.`;
}

/** The run's other payments the window can pass its rate to: the same
 *  currency, converted at the bank, with cash left in them (one paid with
 *  credit has no rate). */
export function otherGroupsInCurrency(run: PaymentRun, group: RunVendorGroup): RunVendorGroup[] {
  const key = groupKeyOf(group);
  const cur = groupCurrency(group);
  return run.groups.filter(
    (g) => groupKeyOf(g) !== key && groupCurrency(g) === cur && groupHasRate(g) && groupLines(run, g).length > 0 && !groupPaidWithCredit(run, g),
  );
}

/** What the window saves for one payment. */
export interface GroupRateChoice {
  /** The bank's rate, base per one unit; null goes back to the daily market rate. */
  rate: number | null;
  reason?: string;
  proof?: RunVendorGroup['rateProof'];
  /** "Use this rate for the other USD payments in this run". */
  applyToOthers?: boolean;
}

/** The run with one payment's rate set (and, asked, the other payments'
 *  in its currency). The keys of every payment whose rate changed come
 *  back too, so posted payments can be re-rated with it. */
export function setGroupRate(run: PaymentRun, key: string, choice: GroupRateChoice): { run: PaymentRun; changed: string[] } {
  const source = run.groups.find((g) => groupKeyOf(g) === key);
  if (!source) return { run, changed: [] };
  const cur = groupCurrency(source);
  const others = choice.applyToOthers ? new Set(otherGroupsInCurrency(run, source).map(groupKeyOf)) : new Set<string>();
  // A run saved with one rate per currency (bankRates) keeps it on each of
  // that currency's payments, then the per-currency rate goes.
  const legacy = run.bankRates?.[cur];
  const bankRates = legacy != null ? Object.fromEntries(Object.entries(run.bankRates ?? {}).filter(([c]) => c !== cur)) : run.bankRates;
  const rate = choice.rate != null && choice.rate > 0 ? choice.rate : undefined;
  const reason = choice.reason?.trim() || undefined;
  const groups = run.groups.map((g) => {
    const k = groupKeyOf(g);
    const base = legacy != null && groupCurrency(g) === cur && g.bankRate == null && groupHasRate(g) ? { ...g, bankRate: legacy } : g;
    if (k === key) {
      return { ...base, bankRate: rate, rateReason: rate != null ? reason : undefined, rateProof: choice.proof?.length ? choice.proof : undefined, rateFrom: undefined, bankAmount: undefined };
    }
    if (others.has(k)) {
      return { ...base, bankRate: rate, rateReason: rate != null ? reason : undefined, rateFrom: rate != null ? source.vendor : undefined, bankAmount: undefined };
    }
    return base;
  });
  return { run: { ...run, groups, bankRates }, changed: [key, ...others] };
}

/** Cash out per currency, each payment's base at the rate it uses (its
 *  bank's rate, else the daily market rate): the run's total reads
 *  "PKR at this run's rates". */
export function runNetAtRunRates(run: PaymentRun, groups: RunVendorGroup[] = run.groups): { currency: string; amount: number; base: number }[] {
  const map = new Map<string, { currency: string; amount: number; base: number }>();
  groups
    .filter((g) => groupLines(run, g).length > 0)
    .forEach((g) => {
      const cur = groupCurrency(g);
      const cash = groupNet(run, g);
      const base = isBaseCurrency(cur) ? cash : groupConverts(g) ? groupBankTook(run, g, cash) : toBase(cash, groupPayRate(run, g, cash));
      const row = map.get(cur) ?? { currency: cur, amount: 0, base: 0 };
      map.set(cur, { currency: cur, amount: round2(row.amount + cash), base: round2(row.base + base) });
    });
  return [...map.values()].sort((a, b) => b.base - a.base || a.currency.localeCompare(b.currency));
}
