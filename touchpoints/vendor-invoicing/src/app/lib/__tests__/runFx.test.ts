import { describe, expect, it } from 'vitest';
import { SEED_RUNS, groupKeyOf, type PaymentRun, type PaymentRunLine, type RunVendorGroup } from '../../data/paymentRuns';
import { groupBankRate, groupRate, runGlRows } from '../runMath';
import {
  groupCreditByInvoice,
  groupCreditsUsed,
  groupFxByInvoice,
  groupFxOf,
  groupHasRate,
  groupNeedsRateProof,
  groupNoConversion,
  groupPaidWithCredit,
  groupRateChanged,
  otherGroupsInCurrency,
  runCostSentence,
  runFxSummary,
  runRateState,
  scheduledRateState,
  setGroupRate,
} from '../runFx';

/* Mahreen's payment points, 7 Dec 2026 (evening): each run payment sets
 * its own rate in its window, can pass it to the other payments in its
 * currency, and the run adds its FX variance up per currency. */

const r2 = (n: number) => Math.round(n * 100) / 100;
const DATE = '2025-10-24';

const line = (n: number, vendor: string, currency: string, amount: number, invoiceRate: number): PaymentRunLine => ({
  invoiceId: `inv-${n}`,
  invoiceNumber: `INV-9${String(n).padStart(5, '0')}`,
  vendor,
  currency,
  invoiceRate,
  invoiceRateDate: '2025-10-01',
  dueDate: '2025-10-20',
  balanceAtAdd: amount,
  payAmount: amount,
});
const group = (vendor: string, currency: string, payFromAccountId: string, extra: Partial<RunVendorGroup> = {}): RunVendorGroup => ({
  vendor,
  currency,
  methodId: '',
  methodType: 'Wire',
  payFromAccountId,
  creditApplied: [],
  ...extra,
});

function testRun(): PaymentRun {
  return {
    ...SEED_RUNS[0],
    id: 'RUN-FX',
    status: 'Approved',
    paymentDate: DATE,
    reconciled: undefined,
    bankRates: undefined,
    lines: [
      line(1, 'Alpha', 'USD', 1000, 270),
      line(2, 'Bravo', 'USD', 2000, 280),
      line(3, 'Charlie', 'USD', 500, 275),
      line(4, 'Delta', 'EUR', 800, 300),
      line(5, 'Echo', 'PKR', 50000, 1),
    ],
    groups: [
      group('Alpha', 'USD', '1020-Payroll'),
      group('Bravo', 'USD', '1010-Operating'),
      // Paid from the USD account: nothing converts.
      group('Charlie', 'USD', '1040-FX Settlement'),
      group('Delta', 'EUR', '1200-PNC Bank'),
      group('Echo', 'PKR', '1200-PNC Bank'),
    ],
  };
}

describe('A run payment in a foreign currency', () => {
  it('has a rate to configure only when the bank converts', () => {
    const run = testRun();
    const [alpha, , charlie, , echo] = run.groups;
    expect(groupHasRate(alpha)).toBe(true);
    expect(groupHasRate(charlie)).toBe(false);
    expect(groupNoConversion(charlie)).toBe(true);
    expect(groupHasRate(echo)).toBe(false);
    expect(groupNoConversion(echo)).toBe(false);
  });

  it('starts at the daily market rate and reads Rate changed once edited', () => {
    const run = testRun();
    const alpha = run.groups[0];
    expect(groupBankRate(run, alpha)).toBeNull();
    expect(groupRateChanged(run, alpha)).toBe(false);
    const day = groupRate(run, alpha);
    const next = setGroupRate(run, groupKeyOf(alpha), { rate: day + 2 }).run;
    expect(groupBankRate(next, next.groups[0])).toBe(day + 2);
    expect(groupRateChanged(next, next.groups[0])).toBe(true);
    // Back to the daily market rate.
    const back = setGroupRate(next, groupKeyOf(alpha), { rate: null }).run;
    expect(groupRateChanged(back, back.groups[0])).toBe(false);
  });

  it('its FX variance is the invoices at their rates against the cash at its rate', () => {
    const run = setGroupRate(testRun(), 'Alpha::USD', { rate: 285 }).run;
    const fx = groupFxOf(run, run.groups[0])!;
    expect(fx.carried).toBe(270000);
    expect(fx.cost).toBe(285000);
    expect(fx.amount).toBe(-15000);
    // A base-currency payment has none.
    expect(groupFxOf(run, run.groups[4])).toBeNull();
  });

  it('vendor credit keeps the rate it was paid at', () => {
    const base = testRun();
    const run = {
      ...base,
      groups: base.groups.map((g) =>
        g.vendor === 'Alpha' ? { ...g, bankRate: 285, creditApplied: [{ paymentId: 'pp-1', paymentNumber: 'PMT-1', amount: 200, rate: 268 }] } : g,
      ),
    };
    const fx = groupFxOf(run, run.groups[0])!;
    // A/P 1,000 at 270; credit 200 at 268; cash 800 at the bank's 285.
    expect(fx.credit).toBe(53600);
    expect(fx.cost).toBe(228000);
    expect(fx.amount).toBe(r2(270000 - 53600 - 228000));
    // The run's journal still balances with the credit at its own rate.
    const gl = runGlRows(run);
    expect(r2(gl.reduce((s, x) => s + x.debit, 0))).toBe(r2(gl.reduce((s, x) => s + x.credit, 0)));
  });
});

describe('Use this rate for the other USD payments in this run', () => {
  it('offers only the other payments in the currency the bank converts', () => {
    const run = testRun();
    expect(otherGroupsInCurrency(run, run.groups[0]).map((g) => g.vendor)).toEqual(['Bravo']);
    expect(otherGroupsInCurrency(run, run.groups[3])).toEqual([]);
  });

  it('applies the rate to them, and they read Rate changed too', () => {
    const { run, changed } = setGroupRate(testRun(), 'Alpha::USD', { rate: 286.5, reason: 'Bank advice', applyToOthers: true });
    expect(changed).toEqual(['Alpha::USD', 'Bravo::USD']);
    const [alpha, bravo, charlie, delta] = run.groups;
    expect(alpha.bankRate).toBe(286.5);
    expect(alpha.rateReason).toBe('Bank advice');
    expect(bravo.bankRate).toBe(286.5);
    expect(bravo.rateFrom).toBe('Alpha');
    expect(groupRateChanged(run, bravo)).toBe(true);
    // The USD account's payment and the EUR one are untouched.
    expect(charlie.bankRate).toBeUndefined();
    expect(delta.bankRate).toBeUndefined();
  });

  it('without the box ticked only this payment changes', () => {
    const { run, changed } = setGroupRate(testRun(), 'Alpha::USD', { rate: 286.5 });
    expect(changed).toEqual(['Alpha::USD']);
    expect(run.groups[1].bankRate).toBeUndefined();
  });

  it("moves a run's older per-currency rate onto its payments", () => {
    const old = { ...testRun(), bankRates: { USD: 281 } };
    const { run } = setGroupRate(old, 'Alpha::USD', { rate: 290 });
    expect(run.bankRates).toEqual({});
    expect(run.groups[0].bankRate).toBe(290);
    expect(run.groups[1].bankRate).toBe(281);
  });
});

describe("The run's FX variance per currency", () => {
  it('adds each currency up, then the net and the cash out in base', () => {
    let run = testRun();
    run = setGroupRate(run, 'Alpha::USD', { rate: 285, applyToOthers: true }).run;
    run = setGroupRate(run, 'Delta::EUR', { rate: 295 }).run;
    const charlieRate = groupRate(run, run.groups[2]);
    const s = runFxSummary(run);
    expect(s.rows.map((r) => r.currency)).toEqual(['EUR', 'USD']);
    const usd = s.rows.find((r) => r.currency === 'USD')!;
    expect(usd.payments).toBe(3);
    expect(usd.amount).toBe(3500);
    // Alpha 270,000 − 285,000; Bravo 560,000 − 570,000; Charlie at the day's rate.
    const charlieCost = r2(500 * charlieRate);
    expect(usd.fx).toBe(r2(-15000 - 10000 + (137500 - charlieCost)));
    const eur = s.rows.find((r) => r.currency === 'EUR')!;
    expect(eur.fx).toBe(r2(240000 - 236000));
    expect(s.net).toBe(r2(usd.fx + eur.fx));
    expect(s.totalBase).toBe(r2(285000 + 570000 + charlieCost + 236000 + 50000));
  });

  it('says whether the run costs more or less than the invoices', () => {
    expect(runCostSentence(-12340)).toBe('This run costs ₨12,340.00 more than the invoices in PKR.');
    expect(runCostSentence(500)).toBe('This run costs ₨500.00 less than the invoices in PKR.');
    expect(runCostSentence(0)).toBe('This run costs the same as the invoices in PKR.');
  });
});

describe('Scheduled payments and runs show today’s rate until the payment date', () => {
  it('is an estimate before the date and can be changed from it', () => {
    expect(scheduledRateState('2026-12-10', '2026-12-07')).toBe('estimate');
    expect(scheduledRateState('2026-12-07', '2026-12-07')).toBe('due');
    expect(scheduledRateState('2026-12-01', '2026-12-07')).toBe('due');
  });

  it('a run is editable from its payment date until reconciled', () => {
    const run = testRun();
    expect(runRateState({ ...run, paymentDate: '2026-12-10' }, '2026-12-07')).toBe('estimate');
    expect(runRateState({ ...run, paymentDate: '2026-12-07', status: 'Completed' }, '2026-12-07')).toBe('editable');
    expect(runRateState({ ...run, reconciled: { by: 'A', at: '2026-12-07' } }, '2026-12-07')).toBe('reconciled');
  });
});

/* Mahreen's run points, 14 Dec 2026: vendor credit in the payment's own
 * currency keeps its own rate; the row's FX variance is the credit part
 * plus the cash part, split per invoice; a payment the credit covers reads
 * "Paid with credit"; past 10% off the daily market rate the run asks for
 * the bank advice or receipt. */

/** One vendor, its invoices in USD from the PKR account, at the rate `bankRate`. */
function creditRun(lines: PaymentRunLine[], creditApplied: RunVendorGroup['creditApplied'], bankRate = 280): PaymentRun {
  return {
    ...SEED_RUNS[0],
    id: 'RUN-CR',
    status: 'Approved',
    paymentDate: DATE,
    reconciled: undefined,
    bankRates: undefined,
    lines,
    groups: [group('Alpha', 'USD', '1020-Payroll', { bankRate, creditApplied })],
  };
}

describe('Vendor credit in a run, and the FX variance it carries', () => {
  it("Mahreen's example: $10,000 at Rs270, $4,000 credit at Rs265, $6,000 paid at Rs280", () => {
    const run = creditRun([line(1, 'Alpha', 'USD', 10000, 270)], [{ paymentId: 'pp-1', paymentNumber: 'PMT-1', amount: 4000, rate: 265, paidOn: '2025-09-15' }]);
    const g = run.groups[0];
    const fx = groupFxOf(run, g)!;
    expect(fx.carried).toBe(2700000);
    expect(fx.credit).toBe(1060000);
    expect(fx.cost).toBe(1680000);
    expect(fx.amount).toBe(-40000);
    const [part] = groupFxByInvoice(run, g);
    expect(part.credit).toBe(4000);
    expect(part.creditFx).toBe(20000);
    expect(part.cash).toBe(6000);
    expect(part.cashFx).toBe(-60000);
    expect(part.fx).toBe(-40000);
    // The credit keeps the day it was paid.
    expect(groupCreditsUsed(run, g)[0].paidOn).toBe('2025-09-15');
  });

  it('splits per invoice, each credit at its own rate, and adds up to the row', () => {
    // Oldest due first: INV-1 (due Oct 10) takes the first credit in full
    // and part of the second; INV-2 takes the rest of it.
    const l1 = { ...line(1, 'Alpha', 'USD', 3000, 270), dueDate: '2025-10-10' };
    const l2 = { ...line(2, 'Alpha', 'USD', 5000, 275), dueDate: '2025-10-15' };
    const run = creditRun(
      [l2, l1],
      [
        { paymentId: 'pp-1', paymentNumber: 'PMT-1', amount: 2000, rate: 265 },
        { paymentId: 'pp-2', paymentNumber: 'PMT-2', amount: 2500, rate: 268 },
      ],
      282,
    );
    const g = run.groups[0];
    const byInvoice = groupCreditByInvoice(run, g);
    expect(byInvoice.get('inv-1')!.map((c) => [c.amount, c.rate])).toEqual([[2000, 265], [1000, 268]]);
    expect(byInvoice.get('inv-2')!.map((c) => [c.amount, c.rate])).toEqual([[1500, 268]]);
    const parts = groupFxByInvoice(run, g);
    const p1 = parts.find((p) => p.invoiceId === 'inv-1')!;
    const p2 = parts.find((p) => p.invoiceId === 'inv-2')!;
    expect(p1.creditFx).toBe(r2(2000 * (270 - 265) + 1000 * (270 - 268)));
    expect(p1.cash).toBe(0);
    expect(p1.cashFx).toBe(0);
    expect(p2.creditFx).toBe(r2(1500 * (275 - 268)));
    expect(p2.cash).toBe(3500);
    expect(p2.cashFx).toBe(r2(3500 * (275 - 282)));
    expect(r2(parts.reduce((s, p) => s + p.fx, 0))).toBe(groupFxOf(run, g)!.amount);
  });

  it('a credit recorded against an invoice lands on it first', () => {
    const l1 = { ...line(1, 'Alpha', 'USD', 1000, 270), dueDate: '2025-10-10' };
    const l2 = { ...line(2, 'Alpha', 'USD', 1000, 272), dueDate: '2025-10-15' };
    const run = creditRun([l1, l2], [{ paymentId: 'pp-1', paymentNumber: 'PMT-1', amount: 400, rate: 266, anchoredInvoiceNumber: l2.invoiceNumber }]);
    const byInvoice = groupCreditByInvoice(run, run.groups[0]);
    expect(byInvoice.has('inv-1')).toBe(false);
    expect(byInvoice.get('inv-2')!.map((c) => c.amount)).toEqual([400]);
  });

  it('reads "Paid with credit" when the credit covers it: no rate, no cash, the credit part only', () => {
    const run = creditRun([line(1, 'Alpha', 'USD', 1000, 270)], [{ paymentId: 'pp-1', paymentNumber: 'PMT-1', amount: 1000, rate: 265 }]);
    const g = run.groups[0];
    expect(groupPaidWithCredit(run, g)).toBe(true);
    const fx = groupFxOf(run, g)!;
    expect(fx.cost).toBe(0);
    expect(fx.amount).toBe(5000);
    // Not offered "Use this rate for the other USD payments".
    const two: PaymentRun = {
      ...run,
      lines: [...run.lines, line(2, 'Bravo', 'USD', 500, 270)],
      groups: [...run.groups, group('Bravo', 'USD', '1010-Operating')],
    };
    expect(otherGroupsInCurrency(two, two.groups[1])).toEqual([]);
    // Its rate never holds the run.
    expect(groupNeedsRateProof({ ...run, groups: [{ ...g, bankRate: 400 }] }, { ...g, bankRate: 400 })).toBe(false);
  });
});

describe('Limits in a run: past 10% it asks for the bank advice or receipt', () => {
  it('holds only a rate more than 10% off with nothing attached', () => {
    const run = testRun();
    const alpha = run.groups[0];
    const day = groupRate(run, alpha);
    const at = (pct: number, proof?: RunVendorGroup['rateProof']) => {
      const g = { ...alpha, bankRate: r2(day * (1 + pct / 100)), rateProof: proof };
      return groupNeedsRateProof({ ...run, groups: [g, ...run.groups.slice(1)] }, g);
    };
    expect(at(0)).toBe(false);
    // 5% to 10% only warns.
    expect(at(7)).toBe(false);
    expect(at(10.5)).toBe(true);
    expect(at(-12)).toBe(true);
    expect(at(12, [{ name: 'bank-advice.pdf', size: '120 KB', type: 'application/pdf' }])).toBe(false);
  });
});
