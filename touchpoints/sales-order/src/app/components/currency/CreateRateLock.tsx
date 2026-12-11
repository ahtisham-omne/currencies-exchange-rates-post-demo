import * as React from "react";
import { Lock } from "lucide-react";
import { Checkbox } from "@/app/components/ui/checkbox";
import { formatRateDate } from "@/app/currency/money";
import { localTodayIso, todayRate } from "@/app/currency/soFx";
import {
  LOCK_NOT_LOCKED_HELP,
  LOCK_RATE_LABEL,
  LOCK_REASON_PLACEHOLDER,
  LOCK_TIP_LINES,
  lockRateText,
  lockWhichRate,
} from "./rateLock";
import type { RateAttachment } from "./RateAttachments";
import { InfoTip, ReasonAndDocs } from "./RateDetailsUi";

/* ── "Lock rate" when creating a sales order directly ──────────────────
 * A strip above the create screen's footer, on an order in a foreign
 * currency: the rate the order takes (today's daily market rate) and a
 * "Lock rate" checkbox (Mahreen's copy, 7 Dec 2026; "Lock this rate" on
 * 3 Dec). Unticked: "Customer invoices use the rate on their own date."
 * Ticked: a Reason field (no warning box since 11 Dec 2026: the copy is
 * in the info tooltip); creating with no reason
 * shows "Enter a reason." under it. The order then shows "Rate locked" on
 * its Exchange rate row, and its customer invoices take this rate.
 * Polish (7 Dec 2026, round 2): ticked, a muted line says which rate gets
 * locked ("Locks 1 USD = ₨277.44 (Daily market rate, Dec 07, 2026)."); the
 * Reason is a 2-row textarea, "Enter a reason." only after Create is tried,
 * tied to the field; a reason of only spaces counts as empty. */

export interface CreateRateLockValue {
  locked: boolean;
  reason: string;
  /** The lock's own Supporting Documents (7 Dec 2026). */
  files?: RateAttachment[];
}

export function CreateRateLock({
  currency,
  value,
  onChange,
  showError,
}: {
  currency: string;
  value: CreateRateLockValue;
  onChange: (next: CreateRateLockValue) => void;
  /** A create was tried with the lock on and no reason. */
  showError?: boolean;
}) {
  const rate = todayRate(currency);
  const missing = !!showError && value.locked && value.reason.trim() === "";
  const id = React.useId();
  return (
    <div
      className="shrink-0 border-t border-[#EEF2F6] bg-white px-5 py-2.5 space-y-2.5"
      style={{ fontFamily: "Inter, system-ui, sans-serif" }}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="text-[12px] text-slate-600 tabular-nums">
          <span className="text-slate-400" style={{ fontWeight: 500 }}>Exchange rate </span>
          {lockRateText(currency, rate)}
          <span className="text-slate-400"> · Daily market rate · Today, {formatRateDate(localTodayIso())}</span>
        </div>
        <span className="inline-flex items-center gap-2">
          <Checkbox
            id={id}
            checked={value.locked}
            onCheckedChange={(v) => {
              const on = v === true;
              onChange({ locked: on, reason: on ? value.reason : "", files: on ? value.files : [] });
            }}
          />
          <label htmlFor={id} className="inline-flex items-center gap-1.5 text-[12px] text-slate-700 cursor-pointer select-none" style={{ fontWeight: 500 }}>
            <Lock className="w-3 h-3 text-slate-400" />
            {LOCK_RATE_LABEL}
          </label>
          {/* The copy in a tooltip, no warning box (Mahreen, 11 Dec 2026). */}
          <InfoTip label="About locking the rate">
            <span className="block">{LOCK_TIP_LINES[0]}</span>
            <span className="block mt-1">{LOCK_TIP_LINES[1]}</span>
            <span className="block mt-1 tabular-nums">
              {value.locked ? lockWhichRate(currency, rate, "Daily market rate", localTodayIso()) : LOCK_NOT_LOCKED_HELP}
            </span>
          </InfoTip>
        </span>
      </div>
      {value.locked && (
        <ReasonAndDocs
          id={id}
          reason={value.reason}
          onReasonChange={(reason) => onChange({ ...value, reason })}
          placeholder={LOCK_REASON_PLACEHOLDER}
          error={missing}
          files={value.files ?? []}
          onFilesChange={(files) => onChange({ ...value, files })}
        />
      )}
    </div>
  );
}
