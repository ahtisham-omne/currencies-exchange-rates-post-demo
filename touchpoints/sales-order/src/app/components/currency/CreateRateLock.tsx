import * as React from "react";
import { AlertTriangle, Lock } from "lucide-react";
import { formatRateDate } from "@/app/currency/money";
import { localTodayIso, todayRate } from "@/app/currency/soFx";
import {
  LOCK_NOT_LOCKED_HELP,
  LOCK_RATE_LABEL,
  LOCK_REASON_MISSING,
  LOCK_REASON_PLACEHOLDER,
  LOCK_WARNING,
  lockRateText,
  lockWhichRate,
} from "./rateLock";
import { RateAttachments, type RateAttachment } from "./RateAttachments";

/* ── "Lock rate" when creating a sales order directly ──────────────────
 * A strip above the create screen's footer, on an order in a foreign
 * currency: the rate the order takes (today's daily market rate) and a
 * "Lock rate" checkbox (Mahreen's copy, 7 Dec 2026; "Lock this rate" on
 * 3 Dec). Unticked: "Customer invoices use the rate on their own date."
 * Ticked: the amber warning and a Reason field; creating with no reason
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
  const missing = showError && value.locked && value.reason.trim() === "";
  const reasonId = React.useId();
  return (
    <div
      className="shrink-0 border-t border-[#EEF2F6] bg-white px-5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2"
      style={{ fontFamily: "Inter, system-ui, sans-serif" }}
    >
      <div className="text-[12px] text-slate-600 tabular-nums">
        <span className="text-slate-400" style={{ fontWeight: 500 }}>Exchange rate </span>
        {lockRateText(currency, rate)}
        <span className="text-slate-400"> · Daily market rate · Today, {formatRateDate(localTodayIso())}</span>
      </div>
      <label className="inline-flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer" style={{ fontWeight: 500 }}>
        <input
          type="checkbox"
          checked={value.locked}
          onChange={(e) => onChange({ locked: e.target.checked, reason: e.target.checked ? value.reason : "", files: e.target.checked ? value.files : [] })}
          className="w-3.5 h-3.5 accent-primary cursor-pointer"
        />
        <Lock className="w-3 h-3 text-slate-400" />
        {LOCK_RATE_LABEL}
      </label>
      {!value.locked && <p className="basis-full text-[11px] text-slate-500">{LOCK_NOT_LOCKED_HELP}</p>}
      {value.locked && (
        <p className="basis-full flex items-start gap-1.5 text-[11px] text-amber-800 leading-relaxed">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
          {LOCK_WARNING}
        </p>
      )}
      {value.locked && (
        <p className="basis-full text-[11px] text-slate-500 tabular-nums">
          {lockWhichRate(currency, rate, "Daily market rate", localTodayIso())}
        </p>
      )}
      {value.locked && (
        <div className="basis-full">
          <div className="flex items-start gap-2">
            <label htmlFor={reasonId} className="text-[11px] text-slate-600 shrink-0 pt-1.5" style={{ fontWeight: 600 }}>
              Reason <span className="text-red-500">*</span>
            </label>
            <div className="flex-1 min-w-[260px]">
              <textarea
                id={reasonId}
                value={value.reason}
                onChange={(e) => onChange({ ...value, reason: e.target.value })}
                placeholder={LOCK_REASON_PLACEHOLDER}
                rows={2}
                aria-invalid={missing || undefined}
                aria-describedby={missing ? `${reasonId}-error` : undefined}
                className={`w-full px-2.5 py-1.5 rounded-md border bg-white text-[12px] outline-none resize-none focus:ring-1 ${
                  missing ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-border focus:border-primary focus:ring-primary/20"
                }`}
              />
              {missing && <p id={`${reasonId}-error`} className="mt-1 text-[11px] text-red-600">{LOCK_REASON_MISSING}</p>}
            </div>
          </div>
        </div>
      )}
      {value.locked && (
        <div className="basis-full">
          <RateAttachments compact files={value.files ?? []} onChange={(files) => onChange({ ...value, files })} />
        </div>
      )}
    </div>
  );
}
