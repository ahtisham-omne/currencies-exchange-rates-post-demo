import * as React from 'react';
import { BASE_CURRENCY, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney } from '@/app/currency/money';
import { paymentFx, settledCurrencyOf } from '@/app/currency/paymentFx';
import { bankRateOf, paymentAccountCurrencyOf } from '@/app/currency/paymentLedger';
import { convertsAtBank, costInBase, dayRateOn, isThirdCurrency, pairRateText } from '@/app/currency/paymentRules';
import { DEFAULT_RATE_TYPE, RATE_TYPE_LABEL } from '@/app/currency/rates';
import type { Payment } from '@/app/data/mockPayments';
import { BaseMoney } from './Money';

/* ── A payment's base equivalent (2 Dec 2026, Vendor payments 2–6, 21) ──
 * The list keeps each payment's amount in its own currency, never
 * converted, with its base equivalent beside it: a paid payment's fixed
 * figure (what the bank took, or the payment date's rate when nothing
 * converted), a scheduled one's estimate with "Estimate until paid" under
 * it, both in black (no grey on converted amounts, Mahad, 2 Dec 2026). No "≈" after the exchange icon, anywhere (Mahad, 2 Dec 2026). Hovering it gives the base amount, "From $10,000.00 USD", the
 * rate and the payment date, then "Bank's rate" for a paid payment the bank
 * converted, or "Daily market rate · Estimate until paid" for a scheduled
 * one. No totals footer under the list (Mahad, 2 Dec 2026). */

/** What a payment is in the base currency, and whether that's an estimate
 *  (scheduled: the bank's rate is known when it's paid). */
export function paymentBaseOf(p: Payment): { base: number; estimate: boolean } {
  return { base: costInBase(p), estimate: p.status === 'Scheduled' && !isBaseCurrency(p.currency) };
}

/** The text the cell prints, for the table search. */
export const paymentBaseText = (p: Payment) => formatMoney(paymentBaseOf(p).base, BASE_CURRENCY);

/** The hover's rate line, in the card's rate-type recipe (FxRateType). */
function RateLine({ color, label, note }: { color: string; label: string; note?: string }) {
  return (
    <div className="flex items-center gap-[6px] whitespace-nowrap text-[11px] leading-[15px]">
      <span className="w-[6px] h-[6px] rounded-full shrink-0" style={{ background: color }} />
      <span style={{ color, fontWeight: 600 }}>{label}</span>
      {note && <span style={{ color: '#48566A' }}>· {note}</span>}
    </div>
  );
}

function paymentRateLine(p: Payment): React.ReactNode {
  const cur = settledCurrencyOf(p);
  const acc = paymentAccountCurrencyOf(p);
  const type = p.rateType ?? DEFAULT_RATE_TYPE;
  const typeColor = type === 'corporate' ? '#B45309' : '#7C3AED';
  if (p.status === 'Scheduled') return <RateLine color={typeColor} label={RATE_TYPE_LABEL[type]} note="Estimate until paid" />;
  if (convertsAtBank(acc, cur)) {
    // A third currency's bank rate is the direct pair (1 USD = C$1.3935).
    if (isThirdCurrency(acc, cur)) return <RateLine color="#475569" label="Bank's rate" note={pairRateText(cur, acc, bankRateOf(p))} />;
    // As the vendor invoice's hover and the payment's Currency information
    // read (7 Dec 2026): the daily market rate, or "Entered rate" once the
    // bank's rate differs from it.
    const entered = Math.abs(bankRateOf(p) - dayRateOn(cur, p.paymentDate)) > 1e-9;
    return entered ? <RateLine color="#475569" label="Entered rate" note="Bank's rate" /> : <RateLine color="#7C3AED" label={RATE_TYPE_LABEL.mid} />;
  }
  return undefined;
}

export function PaymentBaseCell({ payment, highlight }: { payment: Payment; highlight?: (text: string) => React.ReactNode }) {
  const code = (payment.currency || BASE_CURRENCY).toUpperCase();
  const { base, estimate } = paymentBaseOf(payment);
  const text = formatMoney(base, BASE_CURRENCY);
  if (isBaseCurrency(code)) return <span className="tabular-nums text-foreground whitespace-nowrap">{highlight ? highlight(text) : text}</span>;
  // The rate the base figure is at, so the card's lines agree with it.
  const fx = { ...paymentFx(payment), rate: payment.amount > 0 ? base / payment.amount : paymentFx(payment).rate };
  return (
    <span className="inline-flex flex-col items-end leading-tight max-w-full">
      <BaseMoney
        value={payment.amount}
        currency={code}
        fx={fx}
        role="From"
        dateLabel="payment date"
        rateLine={paymentRateLine(payment)}
        className="text-foreground whitespace-nowrap"
      >
        {highlight ? highlight(text) : text}
      </BaseMoney>
      {estimate && <span className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">Estimate until paid</span>}
    </span>
  );
}
