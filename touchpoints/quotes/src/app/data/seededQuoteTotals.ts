import type { Quote } from '@/app/types/quote';
import { designAmountFactor, isoDay, quoteFx, ruleAmountFactor } from '@/app/currency/qFx';
import { MOCK_LINE_ITEMS } from '../components/quote-details/ItemsTabTableClean';
import { computeLineBreakdowns, getCustomerRules, lineIdsForRule } from '../components/quote-details/pricingRulesData';
import { scaleQuoteLine } from '../components/quote-details/quoteCurrency';
import { adjustmentsNet, seedInitial } from '../components/quote-details/useAdjustments';
import { mockQuotes } from './mockQuotes';

/* ── A seeded quote's value, as its page works it out ──────────────────
 * Review of 1 Dec 2026, point 9 (demo data): the listing and the board
 * showed each quote's random seeded value (Q-000-000-000 at ₨65,066,674)
 * until the quote was opened; the page then wrote its own Grand Total back
 * (₨1,225,805,954), so the value changed by itself. Every seeded quote now
 * starts at the figure its page shows: the design's line set in the quote's
 * currency (designLinesAt in QuoteDetails), less the customer's pricing
 * rules, plus the seeded one-time adjustments, the sum QuoteDetails writes
 * back as `listingTotal`. Keep the two in step. */
export function seededQuoteGrandTotal(q: Quote): number {
  const fx = quoteFx(q);
  const factor = designAmountFactor({ currency: fx.currency, rateDate: isoDay(q.createdDate ?? fx.rateDate) });
  const lines = MOCK_LINE_ITEMS.map((l) => scaleQuoteLine(l, factor, fx.currency));
  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
  const rules = getCustomerRules(q.customer?.name || 'Unknown Customer');
  const activation = new Map(rules.map((r) => [r.id, new Set(lineIdsForRule(r, lines))]));
  const breakdowns = computeLineBreakdowns(lines, rules, activation, ruleAmountFactor(fx));
  const discount = breakdowns.reduce((s, b) => s + b.discountAmount, 0);
  const premium = breakdowns.reduce((s, b) => s + b.premiumAmount, 0);
  return subtotal - (discount - premium) + adjustmentsNet(seedInitial(lines), lines);
}

mockQuotes.forEach((q) => {
  q.totalValue = seededQuoteGrandTotal(q);
});
