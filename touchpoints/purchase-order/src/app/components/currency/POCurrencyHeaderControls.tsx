import * as React from "react";
import { FONT } from "../designTokens";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { isBaseCurrency } from "@/app/currency/currencies";
import { CurrencyPill } from "./CurrencyChip";
import type { POShow } from "./poView";

/* ── The PO header's currency controls ─────────────────────────────────
 * Currency Touchpoints Map, Purchase Orders 4: "PO-000002 · Toyota Technical
 * Center [USD]". The vendor's name and the PO's currency tag, on every PO (a
 * PKR one too: PO review, 30 Nov 2026). The configuration opens from the
 * Order Summary's currency card.
 *
 * POShowInSwitch (1 Dec 2026): "Show in: Vendor Currency | Pay-in Currency", the vendor's currency
 * or the one you pay in (the pay-from account's). Not in the document header
 * (25 Nov): it sits on the Line Items card's toolbar row, beside Add Items.
 * It controls every amount on the PO page, the Order Summary included; a
 * read-only view, kept per PO for the session (poView.ts). It replaced the
 * Base Currency | Vendor Currency switch and the summary's own USD | PKR. */

export function POCurrencyHeaderControls({
  vendorName,
  currency,
  compact,
  shownIn,
  onOpenConfig: _onOpenConfig,
}: {
  vendorName: string;
  /** The PO's currency (the vendor's, unless changed on the PO). */
  currency: string;
  /** The header's scrolled (compact) state. */
  compact?: boolean;
  /** The currency the page shows amounts in, for the tag's note. */
  shownIn?: string;
  onOpenConfig: () => void;
}) {
  const foreign = !isBaseCurrency(currency);
  const shown = (shownIn ?? currency).toUpperCase();
  const note =
    shown === currency.toUpperCase()
      ? "This PO's currency. Amounts show in it; hover one for the converted amount."
      : `This PO's currency. Amounts show in ${shown}, the currency you pay in; hover one for the vendor's.`;
  return (
    <div className="flex items-center min-w-0" style={{ gap: compact ? 6 : 8, fontFamily: FONT }}>
      <span className="text-slate-300 shrink-0" aria-hidden style={{ fontSize: compact ? 11 : 12 }}>·</span>
      <span
        className="truncate text-slate-600"
        title={vendorName}
        style={{ fontSize: compact ? 11.5 : 13, fontWeight: 500, lineHeight: compact ? "16px" : "18px", maxWidth: 260 }}
      >
        {vendorName}
      </span>
      <CurrencyPill code={currency} note={foreign ? note : "This PO's currency, your base currency."} />
    </div>
  );
}

function Segment({ active, onClick, label, tip }: { active: boolean; onClick: () => void; label: string; tip: string }) {
  return (
    <Tooltip delayDuration={300}>
      <TooltipTrigger asChild>
        <button
          type="button"
          role="radio"
          aria-checked={active}
          onClick={onClick}
          className={`px-2 py-0.5 rounded-md text-[11px] whitespace-nowrap transition-colors cursor-pointer ${
            active ? "bg-[#EDF4FF] text-[#0A77FF]" : "text-muted-foreground hover:bg-muted"
          }`}
          style={{ fontWeight: active ? 500 : 400, fontFamily: FONT }}
        >
          {label}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-[260px] text-[11.5px] leading-[1.5] z-[300]">
        {tip}
      </TooltipContent>
    </Tooltip>
  );
}

/** "Show in: Vendor Currency | Pay-in Currency" (1 Dec 2026): the vendor's
 *  currency, selected by default, or the currency you pay in. The labels are
 *  generic, as every module's switch is; each one's tooltip names its code.
 *  Renders nothing when the two are the same, or when there is no rate
 *  between them. */
export function POShowInSwitch({
  vendor,
  pay,
  payEstimate,
  value,
  onChange,
}: {
  /** The vendor's currency (the PO's). */
  vendor: string;
  /** The pay-from account's currency. */
  pay: string;
  /** Pay-in amounts are estimates at today's rate (a third currency). */
  payEstimate: boolean;
  value: POShow;
  onChange: (value: POShow) => void;
}) {
  const a = vendor.toUpperCase();
  const b = pay.toUpperCase();
  if (a === b) return null;
  return (
    <div className="inline-flex items-center gap-1.5 shrink-0" style={{ fontFamily: FONT }}>
      <span className="text-muted-foreground whitespace-nowrap" style={{ fontSize: 11, fontWeight: 500 }}>Show in:</span>
      <div
        className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-white p-0.5"
        role="radiogroup"
        aria-label="Show amounts in"
      >
        <Segment
          active={value === "vendor"}
          onClick={() => onChange("vendor")}
          label="Vendor Currency"
          tip={`Show amounts in ${a}, the vendor's currency.`}
        />
        <Segment
          active={value === "pay"}
          onClick={() => onChange("pay")}
          label="Pay-in Currency"
          tip={`Show amounts in ${b}, the currency you pay in${isBaseCurrency(b) ? " (your base currency)" : ""}.${payEstimate ? " Estimates at today's rate." : ""}`}
        />
      </div>
    </div>
  );
}
