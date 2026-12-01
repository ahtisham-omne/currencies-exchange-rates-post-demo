import * as React from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/app/components/ui/tooltip";
import { isBaseCurrency } from "@/app/currency/currencies";
import type { ShowIn } from "./showIn";

/* ── "Show in: Customer Currency | Receive-in Currency" (1 Dec 2026) ───
 * Purchase Orders' "Show in: Vendor Currency | Pay-in Currency" for a
 * sales order: the customer's currency, selected by default, or the currency you
 * receive in (the account the customer pays into). The labels are generic;
 * each tooltip names its code. In the Line Items toolbar and in the print
 * preview's header; it controls the whole sales order (showIn.ts). Renders
 * nothing when the two are the same. It replaced the Base Currency |
 * Customer Currency switch. */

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
          style={{ fontWeight: active ? 500 : 400 }}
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

export function ShowInSwitch({
  customer,
  receive,
  receiveEstimate,
  value,
  onChange,
}: {
  /** The customer's currency (the sales order's). */
  customer: string;
  /** The receive-in account's currency. */
  receive: string;
  /** Receive-in amounts are estimates at today's rate (a third currency). */
  receiveEstimate: boolean;
  value: ShowIn;
  onChange: (value: ShowIn) => void;
}) {
  const a = customer.toUpperCase();
  const b = receive.toUpperCase();
  if (a === b) return null;
  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      <span className="text-muted-foreground whitespace-nowrap" style={{ fontSize: 11, fontWeight: 500 }}>Show in:</span>
      <div
        className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-white p-0.5"
        role="radiogroup"
        aria-label="Show amounts in"
      >
        <Segment
          active={value === "customer"}
          onClick={() => onChange("customer")}
          label="Customer Currency"
          tip={`Show amounts in ${a}, the customer's currency.`}
        />
        <Segment
          active={value === "receive"}
          onClick={() => onChange("receive")}
          label="Receive-in Currency"
          tip={`Show amounts in ${b}, the currency you receive in${isBaseCurrency(b) ? " (your base currency)" : ""}.${receiveEstimate ? " Estimates at today's rate." : ""}`}
        />
      </div>
    </div>
  );
}
