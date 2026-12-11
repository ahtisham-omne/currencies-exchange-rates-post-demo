import { describe, expect, it } from 'vitest';
import { mockInvoices } from '../../data/mockInvoices';
import { mockVendors } from '../../data/mockVendors';
import { FX_VARIANCE_ACCOUNT, FX_GAIN_LOSS_ACCOUNT } from '../../data/glAccounts';
import { RATE_CHANGE_BLOCK_PCT, RATE_CHANGE_WARN_PCT, poLabel, poLockedRate, rateChangeCheck } from '../../components/currency/changeRate';
import { sharedPoLock } from '../../components/currency/BankRateField';
import { appliesToBill, invoiceBaseEquivalent, invoiceTotalBase, prepaidSplitBase, sameCurrencyMessage } from '../invoiceFx';
import { bankFeeLines, bankFeesInBase, bankTookAt, buildPaymentGlFx, dayRateOn, rateFromBankTook } from '../paymentRules';
import { toBase } from '../rates';

/* The product owner's feedback of 3 Dec 2026 (Vendor Invoicing and Vendor
 * Payments): the calculations behind each change. */

const sum = (side: 'debit' | 'credit', rows: { debit?: number; credit?: number }[]) =>
  Math.round(rows.reduce((s, r) => s + (r[side] ?? 0), 0) * 100) / 100;

describe('Change rate: warn at 5%, block past 10% from the daily market rate', () => {
  it('is fine under 5%', () => {
    expect(rateChangeCheck(104.99, 100).level).toBe('ok');
    expect(rateChangeCheck(95.01, 100).level).toBe('ok');
  });
  it('warns from 5% (inclusive) up to 10%, either way', () => {
    expect(RATE_CHANGE_WARN_PCT).toBe(5);
    expect(rateChangeCheck(105, 100).level).toBe('warn');
    expect(rateChangeCheck(90, 100).level).toBe('warn');
    expect(rateChangeCheck(110, 100).level).toBe('warn');
    expect(rateChangeCheck(107, 100).pct).toBeCloseTo(7, 6);
  });
  it('blocks past 10%', () => {
    expect(RATE_CHANGE_BLOCK_PCT).toBe(10);
    expect(rateChangeCheck(110.01, 100).level).toBe('block');
    expect(rateChangeCheck(89.9, 100).level).toBe('block');
  });
  it("only warns where blocking doesn't apply (a future day's entered rate)", () => {
    expect(rateChangeCheck(130, 100, { blocks: false }).level).toBe('warn');
  });
  it('has nothing to say without both rates', () => {
    expect(rateChangeCheck(null, 100)).toEqual({ pct: null, level: 'ok' });
    expect(rateChangeCheck(120, null)).toEqual({ pct: null, level: 'ok' });
  });
});

describe("A bill from a PO with a locked rate takes the PO's rate", () => {
  const lock = { by: 'Ahtisham Ahmad', at: '2026-10-20T09:40:00.000Z', reason: 'Contract rate' };
  it("takes the PO's rate and date in the PO's currency", () => {
    expect(poLockedRate({ poNumber: '9106', poDate: '2026-10-20', currency: 'USD', exchangeRate: 280.1, poRateLock: lock }, 'USD')).toEqual({
      ...lock,
      poNumber: 'PO-9106',
      rate: 280.1,
      rateDate: '2026-10-20',
    });
  });
  it('has no lock without one, without a rate, or in another currency', () => {
    expect(poLockedRate({ poNumber: '9106', poDate: '2026-10-20', currency: 'USD', exchangeRate: 280.1 }, 'USD')).toBeNull();
    expect(poLockedRate({ poNumber: '9106', poDate: '2026-10-20', currency: 'USD', poRateLock: lock }, 'USD')).toBeNull();
    expect(poLockedRate({ poNumber: '9106', poDate: '2026-10-20', currency: 'USD', exchangeRate: 280.1, poRateLock: lock }, 'EUR')).toBeNull();
  });
  it('labels a PO once', () => {
    expect(poLabel('1002')).toBe('PO-1002');
    expect(poLabel('PO-1002')).toBe('PO-1002');
  });
  it('seeds a locked PO and a bill from one', () => {
    const acme = mockVendors.find((v) => v.vendorName === 'Acme Corp')!;
    // The first PO to bill locked, the second not (11 Dec 2026).
    expect(acme.purchaseOrders.find((p) => p.poNumber === '1004')?.poRateLock?.reason).toBeTruthy();
    expect(acme.purchaseOrders.find((p) => p.poNumber === '1003')?.poRateLock).toBeUndefined();
    const bill = mockInvoices.find((i) => i.invoiceNumber === 'INV-000222')!;
    expect(bill.poRateLock?.poNumber).toBe('PO-9106');
    expect(bill.exchangeRate).toBe(bill.poRateLock?.rate);
    expect(bill.rateDate).toBe('2026-10-20');
  });
  it('names the shared lock of the settled invoices for the payment', () => {
    const l = { poNumber: 'PO-9106', rate: 280.1 };
    expect(sharedPoLock([{ poRateLock: l }, { poRateLock: l }])).toEqual(l);
    expect(sharedPoLock([{ poRateLock: l }, {}])).toBeNull();
    expect(sharedPoLock([])).toBeNull();
  });
});

describe("IFRIC 22: the prepaid part keeps the prepayment's rate", () => {
  it('values the prepaid part at its rate and the rest at the posting date', () => {
    const split = prepaidSplitBase(10000, 340.6802, [{ amount: 5000, rate: 344.9548 }]);
    expect(split.prepaid).toBe(5000);
    expect(split.prepaidBase).toBe(1724774);
    expect(split.rest).toBe(5000);
    expect(split.restBase).toBe(1703401);
    expect(split.base).toBe(3428175);
  });
  it('caps the prepayments at the total, in order', () => {
    const split = prepaidSplitBase(1000, 2, [{ amount: 800, rate: 3 }, { amount: 500, rate: 4 }]);
    expect(split).toEqual({ prepaid: 1000, prepaidBase: 3200, rest: 0, restBase: 0, base: 3200 });
  });
  it("is the posted bill's base on the list, and what's owed stays in the vendor's currency", () => {
    const inv = mockInvoices.find((i) => i.invoiceNumber === 'INV-000218')!;
    // £10,000: £5,000 prepaid at ₨344.9548 and £5,000 at the posting date's ₨340.6802.
    expect(invoiceTotalBase(inv)).toBe(toBase(5000, 344.9548) + toBase(5000, inv.exchangeRate!));
    expect(invoiceBaseEquivalent(inv, inv.amount).base).toBe(invoiceTotalBase(inv));
    expect(inv.currency).toBe('GBP');
    expect(inv.outstandingBalance).toBe(5000);
    // The journal agrees: Advance Payments at the prepayment's rate, A/P at the bill's.
    const advance = inv.glEntries!.find((e) => e.accountCode === '1450' || /Advance/i.test(e.accountName ?? ''));
    expect(advance?.credit).toBe(1724774);
  });
});

describe('A bill, its pre-invoices and prepayments are in one currency', () => {
  it('applies only those in the bill currency', () => {
    expect(appliesToBill('USD', 'USD')).toBe(true);
    expect(appliesToBill('USD', 'usd')).toBe(true);
    expect(appliesToBill('USD', undefined)).toBe(true);
    expect(appliesToBill('USD', 'EUR')).toBe(false);
  });
  it('blocks a currency change with the message', () => {
    expect(sameCurrencyMessage('EUR', ['USD'])).toBe(
      'Prepayments and pre-invoices on this bill are in USD. A bill must be in the same currency.',
    );
    expect(sameCurrencyMessage('USD', ['USD'])).toBeNull();
    expect(sameCurrencyMessage('USD', [])).toBeNull();
  });
});

describe('The receipt-to-bill difference has its own account', () => {
  it('is apart from the payment gain or loss', () => {
    expect(FX_VARIANCE_ACCOUNT).toBe('5215 Receiving-to-invoice FX Variance');
    expect(FX_VARIANCE_ACCOUNT.split(' ')[0]).not.toBe(FX_GAIN_LOSS_ACCOUNT.split(' ')[0]);
    const inv = mockInvoices.find((i) => i.invoiceNumber === 'INV-000217')!;
    const line = inv.glEntries!.find((e) => e.accountCode === '5215');
    expect(line?.accountName).toBe('Receiving-to-invoice FX Variance');
    expect(inv.glEntries!.some((e) => e.accountCode === '7150')).toBe(false);
  });
});

describe("The bank's rate or the amount it took", () => {
  it('works out either from the other', () => {
    expect(bankTookAt(10000, 278.52)).toBe(2785200);
    expect(rateFromBankTook(10000, 2785213.47)).toBe(278.521347);
    expect(bankTookAt(10000, rateFromBankTook(10000, 2785213.47)!)).toBe(2785213.47);
    expect(rateFromBankTook(0, 100)).toBeNull();
    expect(rateFromBankTook(100, 0)).toBeNull();
  });
});

describe('Bank fees post to Bank Charges, not to the gain or loss', () => {
  const input = {
    currency: 'GBP',
    lines: [{ invoiceNumber: 'INV-000219', amount: 10000, rate: 340.6802, rateDate: '2025-10-16' }],
    apAccount: '2000 Accounts Payable',
    cash: 10000,
    bankGl: '1020 Corporate Checking',
    accountCurrency: 'PKR',
    bankAmount: 3503000,
    paymentRate: 350.3,
    paymentDate: '2025-10-24',
  };
  it('adds Dr 6900 Bank Charges and Cr the bank, the gain or loss unchanged', () => {
    const without = buildPaymentGlFx(input);
    const withFees = buildPaymentGlFx({ ...input, bankFees: 2500 });
    expect(withFees.fx).toEqual(without.fx);
    const charges = withFees.entries.find((e) => e.accountCode === '6900');
    expect(charges?.debit).toBe(2500);
    expect(charges?.accountName).toBe('Bank Charges');
    expect(withFees.entries.filter((e) => e.accountCode === '1020').map((e) => e.credit)).toEqual([3503000, 2500]);
    expect(sum('debit', withFees.entries)).toBe(sum('credit', withFees.entries));
  });
  it("values fees in another account's currency at that day's rate", () => {
    const base = bankFeesInBase(25, 'GBP', '2025-10-24');
    expect(base).toBe(toBase(25, dayRateOn('GBP', '2025-10-24')));
    const lines = bankFeeLines(25, 'GBP', '1060 GBP Settlement', '2025-10-24');
    expect(lines[0]).toMatchObject({ accountCode: '6900', debit: base, currency: 'GBP', foreignAmount: 25 });
    expect(lines[1]).toMatchObject({ accountCode: '1060', credit: base });
  });
  it('adds nothing without fees', () => {
    expect(bankFeeLines(0, 'PKR', '1020 Corporate Checking', '2025-10-24')).toEqual([]);
  });
});
