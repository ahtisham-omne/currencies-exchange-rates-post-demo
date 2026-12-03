import * as React from 'react';
import { BASE_CURRENCY, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney } from '@/app/currency/money';
import { returnSettlementFx, settlementMoneyFx } from '@/app/currency/returnSettlement';
import type { RMA } from '@/app/data/mockRMAs';
import { BaseMoney } from './Money';

/* ── The returns list's money (2 Dec 2026, the vendor returns spec 1–5) ──
 * Expected back stays in the vendor's currency, never converted. Base
 * equivalent sits beside it: at today's rate until the return ships, in
 * black like every converted amount (no "≈" after the exchange icon, Mahad, 2 Dec 2026),
 * then fixed at the ship date's (the credit is created then). Hovering it
 * gives the base amount, "From £1,200.00 GBP", the rate and its date. No
 * totals footer under the list (Mahad, 2 Dec 2026). */

/** What the vendor is expected to send back, in its currency: nothing on a
 *  cancelled or refused return. */
export function expectedBackOf(rma: RMA): number {
  const s = returnSettlementFx(rma);
  // What the vendor will credit or refund: at the receipt's price plus any
  // price difference on their credit note (3 Dec 2026).
  return rma.status === 'Cancelled' || s.parts.refused ? 0 : s.creditAmount;
}

/** Expected back in base, and whether that's an estimate (not shipped). */
export function returnBaseOf(rma: RMA): { base: number; estimate: boolean } {
  const s = returnSettlementFx(rma);
  if (expectedBackOf(rma) <= 0.004) return { base: 0, estimate: false };
  return { base: s.foreign ? s.settlesNow : s.creditAmount, estimate: s.foreign && !s.locked };
}

export function ExpectedBackCell({ rma }: { rma: RMA }) {
  const s = returnSettlementFx(rma);
  if (expectedBackOf(rma) <= 0.004) return null;
  return <span className="tabular-nums text-foreground whitespace-nowrap">{formatMoney(s.creditAmount, s.currency)}</span>;
}

export function ReturnBaseCell({ rma }: { rma: RMA }) {
  const s = returnSettlementFx(rma);
  if (expectedBackOf(rma) <= 0.004) return null;
  const { base, estimate } = returnBaseOf(rma);
  const text = formatMoney(base, BASE_CURRENCY);
  if (!s.foreign) return <span className="tabular-nums text-foreground whitespace-nowrap">{formatMoney(base, BASE_CURRENCY)}</span>;
  // The rate the base figure is at, so the card's lines agree with it.
  const fx = { ...settlementMoneyFx(s), rate: s.creditAmount > 0 ? base / s.creditAmount : s.settleRate };
  return (
    <BaseMoney
      value={s.creditAmount}
      currency={s.currency}
      fx={fx}
      role="From"
      baseValue={base}
      className="text-foreground whitespace-nowrap"
    >
      {text}
    </BaseMoney>
  );
}

export { isBaseCurrency };
