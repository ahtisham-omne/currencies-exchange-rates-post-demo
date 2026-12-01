/* ═══════════════════════════════════════════════════════════════════════════
 *  PriceBreakdownHoverCard — SO module
 *  Mirrors the Quote-module twin file-for-file; field names map to SO's
 *  `itemCode` / `orderedQty` instead of Quote's `productId` / `quantity`.
 *  Replaces the inline "Subtotal $X" sub-line on the SOLineGrid TOTAL
 *  column with a white-overlay hover card: the line's Total (qty × unit
 *  price) and every active pricing rule and one-time adjustment on the
 *  line. Since 27 Nov 2026 (D4, Mahreen 4b) rules and adjustments apply
 *  only in the Order summary, so they are listed under "Applied in the
 *  Order summary" and the line's Total leaves them out; the lines then
 *  add up to the Subtotal.
 * ═══════════════════════════════════════════════════════════════════════════ */
import { useState, useRef, useEffect, useCallback, type ReactNode } from 'react';
import { BASE_CURRENCY as BASE } from "@/app/currency/currencies";
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { evaluateRuleForLine } from './pricingRulesData';
import type { PricingRulesAPI } from './usePricingRules';
import type { AdjustmentsAPI } from './useAdjustments';
import { useRuleMoney } from "@/app/components/currency/useRuleMoney";
import { useDocCurrency, useDocView } from "@/app/components/currency/docCurrencyContext";

type Placement = 'top' | 'bottom';

interface PriceBreakdownHoverCardProps {
  line: { id: string; itemCode: string; orderedQty: number; unitPrice: number };
  pricingAPI?: PricingRulesAPI;
  adjustmentsAPI?: AdjustmentsAPI;
  formatCurrency: (n: number) => string;
  children: ReactNode;
}

export function PriceBreakdownHoverCard({ line, pricingAPI, adjustmentsAPI, formatCurrency, children }: PriceBreakdownHoverCardProps) {
  /* Fixed ("$") rule tiers are in base, PKR; they convert into the order's
     currency at its rate. The total in the currency the page isn't showing
     rides under the Total row. */
  const ruleMoney = useRuleMoney();
  const ruleFactor = ruleMoney.factor;
  const { currency } = useDocCurrency();
  const { converted: inBase } = useDocView();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number; placement: Placement } | null>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const baseSubtotal = line.orderedQty * line.unitPrice;

  const ruleRows: { name: string; amount: number; type: 'discount' | 'premium' }[] = [];
  if (pricingAPI) {
    for (const rule of pricingAPI.state.attached) {
      if (pricingAPI.state.deactivatedRuleIds.has(rule.id)) continue;
      const activeOnThisLine = pricingAPI.state.activatedLineIdsByRule.get(rule.id)?.has(line.id) ?? false;
      if (!activeOnThisLine) continue;
      const { applies, amount } = evaluateRuleForLine(rule, line, ruleFactor);
      if (!applies || amount === 0) continue;
      ruleRows.push({ name: rule.name, amount, type: rule.type });
    }
  }

  const adjRows: { label: string; amount: number; type: 'discount' | 'premium' }[] = [];
  if (adjustmentsAPI) {
    for (const adj of adjustmentsAPI.adjustments) {
      if (!adj.isApplied) continue;
      if (adj.scope !== 'item') continue;
      if (!adj.appliedTo?.includes(line.id)) continue;
      const dollar = adj.amountType === '%' ? (baseSubtotal * adj.amount) / 100 : adj.amount;
      if (dollar === 0) continue;
      adjRows.push({ label: adj.label, amount: dollar, type: adj.type });
    }
  }

  // The line's Total is qty × unit price (D4); the rows below it apply in the Order summary.
  const lineTotal = baseSubtotal;

  const calcPos = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const rowCount = 1 + ruleRows.length + adjRows.length + 1;
    const estimatedH = 56 + rowCount * 22 + 36;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: Placement = spaceBelow > estimatedH + 12 ? 'bottom' : 'top';
    setPos({
      x: rect.right,
      y: placement === 'bottom' ? rect.bottom + 6 : rect.top - 6,
      placement,
    });
  }, [ruleRows.length, adjRows.length]);

  const handleEnter = useCallback(() => {
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
    openTimer.current = setTimeout(() => { calcPos(); setOpen(true); }, 240);
  }, [calcPos]);
  const handleLeave = useCallback(() => {
    if (openTimer.current) { clearTimeout(openTimer.current); openTimer.current = null; }
    closeTimer.current = setTimeout(() => setOpen(false), 160);
  }, []);
  const handleCardEnter = useCallback(() => {
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
  }, []);
  const handleCardLeave = useCallback(() => {
    closeTimer.current = setTimeout(() => setOpen(false), 160);
  }, []);

  useEffect(() => () => {
    if (openTimer.current) clearTimeout(openTimer.current);
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  const hasOverlay = ruleRows.length > 0 || adjRows.length > 0;

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={handleEnter}
        onMouseLeave={handleLeave}
        /* Dotted bottom border signals "hover for breakdown" on every
           line. Stronger tint when rules / adjustments are active.
           Renders reliably under inline-flex layout where
           text-decoration on the inner block-level number span could
           drop through in some browsers. */
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          cursor: 'help',
          borderBottom: `1.5px dotted ${hasOverlay ? 'rgba(15, 23, 42, 0.45)' : 'rgba(15, 23, 42, 0.22)'}`,
          paddingBottom: 1,
          lineHeight: 1.2,
        }}
      >
        {children}
      </span>

      {open && pos && createPortal(
        <div
          onMouseEnter={handleCardEnter}
          onMouseLeave={handleCardLeave}
          style={{
            position: 'fixed',
            left: pos.x,
            top: pos.placement === 'bottom' ? pos.y : undefined,
            bottom: pos.placement === 'top' ? window.innerHeight - pos.y : undefined,
            transform: 'translateX(-100%)',
            zIndex: 99999,
            fontFamily: 'Inter, system-ui, sans-serif',
            animation: 'pbhcSoIn 180ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <style>{`
            @keyframes pbhcSoIn {
              from { opacity: 0; transform: translateX(-100%) translateY(${pos.placement === 'bottom' ? '-4px' : '4px'}) scale(0.97); }
              to   { opacity: 1; transform: translateX(-100%) translateY(0) scale(1); }
            }
          `}</style>

          <div style={{
            width: 272,
            backgroundColor: '#FFFFFF',
            border: '1px solid #E5E7EB',
            borderRadius: 8,
            boxShadow: '0 8px 24px rgba(0,0,0,0.10), 0 2px 6px rgba(0,0,0,0.04)',
            overflow: 'hidden',
          }}>
            {/* Header — mirrors Partner InventoryTooltip exactly. */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '10px 14px 8px',
              borderBottom: '1px solid #F3F4F6',
            }}>
              <Info style={{ width: 13, height: 13, color: '#9CA3AF', flexShrink: 0 }} />
              <span style={{ fontSize: 11, fontWeight: 600, color: '#1F2937', letterSpacing: 0.3, textTransform: 'uppercase' }}>
                Price Breakdown
              </span>
            </div>

            {/* The line's Total first, highlighted (Partner's ATP pattern):
                qty × unit price (D4). Then what applies to the line in the
                Order summary. No separate footer panel. */}
            <div style={{ padding: '6px 0' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '4px 14px',
                backgroundColor: '#F0FDF4',
              }}>
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#1F2937', lineHeight: 1.4 }}>Total</span>
                  <span style={{ fontSize: 10, color: '#6B7280', lineHeight: 1.3, marginTop: 1 }}>
                    {line.orderedQty} × {formatCurrency(line.unitPrice)}
                  </span>
                </span>
                <span style={{ fontSize: 12, fontWeight: 600, color: '#059669', fontVariantNumeric: 'tabular-nums', lineHeight: 1.4 }}>
                  {formatCurrency(lineTotal)}
                </span>
              </div>
              {ruleMoney.baseText(lineTotal) && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '2px 14px 0' }}>
                  <span style={{ fontSize: 11, color: '#6B7280', fontVariantNumeric: 'tabular-nums', lineHeight: 1.4 }}>
                    {ruleMoney.baseText(lineTotal)} {inBase ? `${currency} · customer currency` : `${BASE} · base currency`}
                  </span>
                </div>
              )}

              {hasOverlay && (
                <>
                  <Divider />
                  <div style={{ padding: '2px 14px', fontSize: 10.5, fontWeight: 500, color: '#6B7280', lineHeight: 1.4 }}>
                    Applied in the Order summary
                  </div>
                </>
              )}

              {ruleRows.length > 0 && (
                <>
                  {ruleRows.map((r) => (
                    <BreakdownRow
                      key={r.name}
                      label={r.name}
                      kind="Pricing Rule"
                      kindColor="#1B6EF3"
                      kindBg="#EFF6FF"
                      kindBorder="#BFDBFE"
                      value={`${r.type === 'discount' ? '−' : '+'}${formatCurrency(r.amount)}`}
                      valueColor={r.type === 'discount' ? '#059669' : '#B45309'}
                      indent
                    />
                  ))}
                </>
              )}

              {adjRows.length > 0 && (
                <>
                  {adjRows.map((r) => (
                    <BreakdownRow
                      key={r.label}
                      label={r.label}
                      kind="One-Time"
                      kindColor="#7C3AED"
                      kindBg="#F5F3FF"
                      kindBorder="#DDD6FE"
                      value={`${r.type === 'discount' ? '−' : '+'}${formatCurrency(r.amount)}`}
                      valueColor={r.type === 'discount' ? '#059669' : '#B45309'}
                      indent
                    />
                  ))}
                </>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

function BreakdownRow({ label, sub, value, valueColor, bold, indent, kind, kindColor, kindBg, kindBorder }: {
  label: string; sub?: string; value: string; valueColor?: string; bold?: boolean; indent?: boolean;
  kind?: string; kindColor?: string; kindBg?: string; kindBorder?: string;
}) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: `3px 14px 3px ${indent ? 26 : 14}px`,
      gap: 12,
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
        <div className="flex items-center" style={{ gap: 6, minWidth: 0 }}>
          <span style={{
            fontSize: 12,
            fontWeight: bold ? 600 : 400,
            color: indent ? '#4B5563' : '#374151',
            lineHeight: 1.4,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            minWidth: 0,
          }}>
            {label}
          </span>
          {kind && (
            <span style={{
              fontSize: 9, fontWeight: 600,
              color: kindColor ?? '#6B7280',
              backgroundColor: kindBg ?? '#F3F4F6',
              border: `1px solid ${kindBorder ?? '#E5E7EB'}`,
              padding: '1px 5px', borderRadius: 3, lineHeight: 1,
              letterSpacing: 0.2, textTransform: 'uppercase',
              flexShrink: 0, whiteSpace: 'nowrap',
            }}>
              {kind}
            </span>
          )}
        </div>
        {sub && (
          <span style={{ fontSize: 10, color: '#9CA3AF', lineHeight: 1.3, marginTop: 1 }}>{sub}</span>
        )}
      </div>
      <span style={{
        fontSize: 12,
        fontWeight: bold ? 600 : 500,
        color: valueColor ?? '#1F2937',
        fontVariantNumeric: 'tabular-nums',
        lineHeight: 1.4,
        flexShrink: 0,
      }}>
        {value}
      </span>
    </div>
  );
}

function Divider() {
  /* 4px vertical margin matches Partner InventoryTooltip's section
     divider exactly. */
  return <div style={{ height: 1, backgroundColor: '#F3F4F6', margin: '4px 14px' }} />;
}
