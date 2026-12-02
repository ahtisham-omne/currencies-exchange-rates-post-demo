import { describe, expect, it } from 'vitest';
import { buildInvoiceGl } from '../../lib/glPosting';
import { mockInvoices } from '../../data/mockInvoices';
import { postInvoiceGl } from '../glFx';
import { fxVarianceOf, invoiceFxVariance } from '../fxVariance';

/* The FX Variance cases (Currency & Exchange Rates), in PKR with the
 * module's own GBP rates: received Oct 5, 2025 at ₨344.1448, invoiced Oct 16
 * at ₨340.6802, a prepayment paid Oct 2 at ₨344.9548. */

const RECEIVED = { date: '2025-10-05', amount: 10000, rate: 344.1448 };
const INVOICE_RATE = 340.6802;
const PREPAID = { invoiceNumber: 'PRE-000003', amount: 5000, rate: 344.9548, rateDate: '2025-10-02' };

const gl = (prepaid = 0, billed = 10000) =>
  buildInvoiceGl({
    kind: 'received',
    lines: [{ glAccount: '1200 Inventory', amount: billed, accrualAmount: 10000, varianceAmount: 0, priceVarianceAmount: billed - 10000 }],
    freightAmount: 0,
    freightGlAccount: '5020 Freight Inbound',
    additionalChargesTotal: 0,
    additionalChargeGlAccount: '6000 General & Admin',
    apAccount: '2000 Accounts Payable',
    total: billed,
    sliceAdjustedTotal: billed,
    sliceFraction: 1,
    prepaymentApplied: prepaid,
  });

const line = (rows: { code: string; amount: number }[], code: string) => rows.find((r) => r.code === code)?.amount;

describe('FX Variance at invoice', () => {
  it('no prepayment: the rate difference on the goods is a gain', () => {
    const v = fxVarianceOf({ currency: 'GBP', invoiceRate: INVOICE_RATE, invoiceDate: '2025-10-16', receipts: [RECEIVED] })!;
    const posted = postInvoiceGl(gl(), { currency: 'GBP', rate: INVOICE_RATE, variance: v });
    expect(line(posted.debits, '2100')).toBe(3441448);
    expect(line(posted.credits, '2000')).toBe(3406802);
    expect(line(posted.credits, '5215')).toBe(34646);
  });

  /* 2 Dec 2026: receiving books all the goods at its rate; the prepaid part
   * clears at the prepayment's rate, so it makes a variance of its own. */
  it('a prepayment clears at its locked rate: Not prepaid and Prepaid variances', () => {
    const prepayments = [PREPAID];
    const v = fxVarianceOf({ currency: 'GBP', invoiceRate: INVOICE_RATE, invoiceDate: '2025-10-16', receipts: [RECEIVED], prepayments })!;
    const posted = postInvoiceGl(gl(5000), { currency: 'GBP', rate: INVOICE_RATE, variance: v, prepayments });
    // Not prepaid: 5,000 at 344.1448 − at 340.6802, a gain.
    expect(v.restAmount).toBe(17323);
    // Prepaid: 5,000 at 344.1448 − at 344.9548, a loss.
    expect(v.prepaidAmount).toBe(-4050);
    expect(v.amount).toBe(13273);
    expect(line(posted.debits, '2100')).toBe(3441448);
    expect(line(posted.credits, '1205')).toBe(1724774);
    expect(line(posted.credits, '2000')).toBe(1703401);
    expect(line(posted.credits, '5215')).toBe(13273);
  });

  it('a prepayment covering the whole invoice: only the prepaid part varies, nothing on A/P', () => {
    const prepayments = [{ ...PREPAID, amount: 10000 }];
    const v = fxVarianceOf({ currency: 'GBP', invoiceRate: INVOICE_RATE, invoiceDate: '2025-10-16', receipts: [RECEIVED], prepayments })!;
    const posted = postInvoiceGl(gl(10000), { currency: 'GBP', rate: INVOICE_RATE, variance: v, prepayments });
    expect(v.restAmount).toBe(0);
    expect(v.prepaidAmount).toBe(-8100);
    expect(posted.credits.find((r) => r.role === 'payable')).toBeUndefined();
    expect(line(posted.debits, '2100')).toBe(3441448);
    expect(line(posted.debits, '5215')).toBe(8100);
    expect(line(posted.credits, '1205')).toBe(3449548);
  });

  it('a price difference goes to Purchase Price Variance at the invoice rate, apart from the rate difference', () => {
    const v = fxVarianceOf({ currency: 'GBP', invoiceRate: INVOICE_RATE, invoiceDate: '2025-10-16', receipts: [RECEIVED] })!;
    const posted = postInvoiceGl(gl(0, 10500), { currency: 'GBP', rate: INVOICE_RATE, variance: v });
    expect(line(posted.debits, '5210')).toBe(170340.1);
    expect(line(posted.credits, '5215')).toBe(34646);
    const dr = posted.debits.reduce((s, r) => s + r.amount, 0);
    const cr = posted.credits.reduce((s, r) => s + r.amount, 0);
    expect(Math.round(dr * 100)).toBe(Math.round(cr * 100));
  });

  it('the seeded examples carry those journals', () => {
    const plain = mockInvoices.find((i) => i.invoiceNumber === 'INV-000217')!;
    const prepaid = mockInvoices.find((i) => i.invoiceNumber === 'INV-000218')!;
    expect(invoiceFxVariance(plain)?.amount).toBe(34646);
    expect(invoiceFxVariance(prepaid)?.amount).toBe(13273);
    expect(prepaid.outstandingBalance).toBe(5000);
    expect(prepaid.glEntries?.find((e) => e.accountCode === '1205')?.credit).toBe(1724774);
  });
});
