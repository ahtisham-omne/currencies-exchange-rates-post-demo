import { AlertTriangle, Lock } from "lucide-react";
import { BASE_CURRENCY } from "@/app/currency/currencies";
import { formatRate, formatRateDate, moneyPrefix } from "@/app/currency/money";
import { localTodayIso, todayRate } from "@/app/currency/soFx";
import {
  LOCK_NOT_LOCKED_HELP,
  LOCK_RATE_LABEL,
  LOCK_REASON_MISSING,
  LOCK_REASON_PLACEHOLDER,
  LOCK_WARNING,
} from "./rateLock";

/* ── "Lock rate" when creating a sales order directly ──────────────────
 * A strip above the create screen's footer, on an order in a foreign
 * currency: the rate the order takes (today's daily market rate) and a
 * "Lock rate" checkbox (Mahreen's copy, 7 Dec 2026; "Lock this rate" on
 * 3 Dec). Unticked: "Customer invoices use the rate on their own date."
 * Ticked: the amber warning and a Reason field; creating with no reason
 * shows "Enter a reason." under it. The order then shows "Rate locked" on
 * its Exchange rate row, and its customer invoices take this rate. */

export interface CreateRateLockValue {
  locked: boolean;
  reason: string;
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
  return (
    <div
      className="shrink-0 border-t border-[#EEF2F6] bg-white px-5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2"
      style={{ fontFamily: "Inter, system-ui, sans-serif" }}
    >
      <div className="text-[12px] text-slate-600 tabular-nums">
        <span className="text-slate-400" style={{ fontWeight: 500 }}>Exchange rate </span>
        1 {currency} = {moneyPrefix(BASE_CURRENCY)}
        {Math.abs(rate) >= 1 ? rate.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : formatRate(rate)}
        <span className="text-slate-400"> · Daily market rate · Today, {formatRateDate(localTodayIso())}</span>
      </div>
      <label className="inline-flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer" style={{ fontWeight: 500 }}>
        <input
          type="checkbox"
          checked={value.locked}
          onChange={(e) => onChange({ locked: e.target.checked, reason: e.target.checked ? value.reason : "" })}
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
        <div className="basis-full">
          <label className="flex items-center gap-2">
            <span className="text-[11px] text-slate-600 shrink-0" style={{ fontWeight: 600 }}>
              Reason <span className="text-red-500">*</span>
            </span>
            <input
              value={value.reason}
              onChange={(e) => onChange({ ...value, reason: e.target.value })}
              placeholder={LOCK_REASON_PLACEHOLDER}
              aria-label="Reason"
              aria-invalid={missing || undefined}
              className={`flex-1 min-w-[260px] h-8 px-2.5 rounded-md border bg-white text-[12px] outline-none focus:ring-1 ${
                missing ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-border focus:border-primary focus:ring-primary/20"
              }`}
            />
          </label>
          {missing && <p className="mt-1 text-[11px] text-red-600">{LOCK_REASON_MISSING}</p>}
        </div>
      )}
    </div>
  );
}
