import * as React from "react";
import { useSyncExternalStore } from "react";
import { AlertTriangle, Lock, LockOpen, Paperclip, Settings2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/app/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/app/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/app/components/ui/tooltip";
import { Switch } from "@/app/components/ui/switch";
import { formatRate, formatRateDate, moneyPrefix } from "@/app/currency/money";
import { BASE_CURRENCY } from "@/app/currency/currencies";
import { RateAttachments, type RateAttachment } from "./RateAttachments";

/* ── Locking a quote's rate (product owner's feedback, 3 Dec 2026;
 * Mahreen's copy and controls, 7 Dec 2026) ──
 * A rep can tick "Lock rate" on a foreign-currency quote when it is created,
 * or later in its Currency configuration, until the quote becomes a sales
 * order. Locking needs a reason; unticking a locked rate unlocks it without
 * one. Each leaves a history entry. A locked quote passes its rate on to the
 * sales order with no choice; an unlocked one is converted at today's rate
 * by default (Convert to sales order). A company setting ("Allow locking a
 * quote's exchange rate", on by default) allows or blocks it; Quotes has no
 * company settings surface yet, so the setting lives in Quote settings on
 * the list's header. */

/** The quote's rate is locked: who locked it, when (ISO) and why. */
export interface QuoteRateLock {
  locked: true;
  by: string;
  at: string;
  reason: string;
  attachments?: { name: string }[];
}

/** One lock or unlock, for the quote's history. */
export interface QuoteRateLockEvent {
  action: "locked" | "unlocked";
  by: string;
  at: string;
  reason: string;
}

/** A lock that is in force, or null. */
export const activeRateLock = (lock: QuoteRateLock | null | undefined): QuoteRateLock | null =>
  lock && lock.locked ? lock : null;

/* ── The company setting, kept for the session (and in local storage) ── */
const ALLOW_KEY = "quotes:settings:allow_rate_lock";
let allowLock = (() => {
  try {
    return localStorage.getItem(ALLOW_KEY) !== "false";
  } catch {
    return true;
  }
})();
const listeners = new Set<() => void>();

export function setAllowQuoteRateLock(next: boolean) {
  allowLock = next;
  try {
    localStorage.setItem(ALLOW_KEY, String(next));
  } catch {
    /* storage unavailable: the setting still applies for the session */
  }
  listeners.forEach((l) => l());
}

/** "Allow locking a quote's exchange rate" (default on). */
export function useAllowQuoteRateLock(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => allowLock,
    () => true,
  );
}

export const RATE_LOCK_DISALLOWED = "Your company doesn't allow locking quote rates.";

/* ── The tag and its hover ── */

/** "Locked by {name} on {date}. {reason}" (Mahreen's copy, 7 Dec 2026). */
export function rateLockTip(lock: QuoteRateLock): string {
  return `Locked by ${lock.by} on ${formatRateDate(lock.at)}. ${lock.reason}`.trim();
}

/** "Rate locked": the quote's rate is locked. Its hover says who, when and why. */
export function RateLockedTag({ lock, size = "sm" }: { lock: QuoteRateLock; size?: "sm" | "xs" }) {
  const tag = (
    <span
      className={`inline-flex items-center gap-1 rounded border whitespace-nowrap ${size === "xs" ? "px-1 py-px text-[9.5px]" : "px-1.5 py-0.5 text-[10px]"}`}
      style={{ color: "#047857", backgroundColor: "#ECFDF5", borderColor: "#A7F3D0", fontWeight: 600 }}
    >
      <Lock className={size === "xs" ? "w-2.5 h-2.5" : "w-3 h-3"} />
      Rate locked
    </span>
  );
  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <span className="cursor-help inline-flex shrink-0">{tag}</span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] text-[11px] z-[13000]">
        {rateLockTip(lock)}
      </TooltipContent>
    </Tooltip>
  );
}

/* ── "Learn more" ── */

export function RateLockLearnMore({ contentClassName = "z-[200]" }: { contentClassName?: string }) {
  return (
    <Popover modal>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="text-[11.5px] text-primary hover:underline underline-offset-2 cursor-pointer shrink-0"
          style={{ fontWeight: 500 }}
          onClick={(e) => e.stopPropagation()}
        >
          Learn more
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className={`w-[320px] p-3.5 rounded-lg ${contentClassName}`} style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
        <p className="text-[12.5px] text-slate-900" style={{ fontWeight: 600 }}>
          Locking a quote's rate
        </p>
        <div className="mt-1.5 space-y-1.5 text-[11.5px] text-slate-600 leading-relaxed">
          <p>
            Locking keeps this quote's exchange rate when it becomes a sales order, so the prices, totals and margins you agreed with the customer
            don't move.
          </p>
          <p>
            The sales order and its invoices then use this rate. Payments still use the rate on their own date, and any difference posts to
            currency gain or loss.
          </p>
          <p>You can edit it until the quote becomes a sales order.</p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ── "Lock rate" (Mahreen's copy, 7 Dec 2026) ── */

export const LOCK_RATE_LABEL = "Lock rate";
export const LOCK_RATE_NOT_LOCKED = "The sales order and its invoices use the rate on their own date.";
export const LOCK_RATE_WARNING = "Use only when the customer contract fixes the rate. This doesn't follow IFRS or US GAAP.";
export const LOCK_RATE_REASON_PLACEHOLDER = "Rate fixed in customer contract";
export const LOCK_RATE_REASON_MISSING = "Enter a reason.";
export const LOCK_RATE_LOCKED = "The sales order and its invoices will use this rate. You can edit it until the quote becomes a sales order.";

/** Unticking a locked rate (7 Dec 2026, round 2): no reason, this line instead. */
export const LOCK_RATE_UNLOCKING = "Unlocking: the sales order and its invoices will use the rate on their own date.";

export interface DraftRateLock {
  lock: boolean;
  reason: string;
  /** The lock's own Supporting Documents (7 Dec 2026), apart from a rate
   *  change's. */
  files?: RateAttachment[];
}

/** The rate a lock keeps: the quote's rate, its label ("Daily market rate",
 *  "Corporate rate", "Entered rate") and its date (ISO). */
export interface LockRateInfo {
  currency: string;
  rate: number;
  label: string;
  date: string;
}

/** "1 USD = ₨277.44": the rate as Currency information writes it, two
 *  decimals with the base currency's symbol; a rate under 1 keeps its four. */
export const lockRateText = (code: string, rate: number) =>
  `1 ${code} = ${moneyPrefix(BASE_CURRENCY)}${
    Math.abs(rate) >= 1 ? rate.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : formatRate(rate)
  }`;

/** "Locks 1 USD = ₨277.44 (Daily market rate, Sep 16, 2024)." */
export const lockRateLine = (info: LockRateInfo) =>
  `Locks ${lockRateText(info.currency, info.rate)} (${info.label}, ${formatRateDate(info.date)}).`;

/** A locked rate, inline (7 Dec 2026, round 2): a light grey box with the
 *  rate and its type, the hover's sentence, and any attachments as chips. */
export function LockedRateSummary({ lock, rate, className = "" }: { lock: QuoteRateLock; rate?: LockRateInfo | null; className?: string }) {
  return (
    <div className={`rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 space-y-1 ${className}`}>
      {rate && (
        <p className="flex items-center gap-1.5 text-[12px] text-slate-700 tabular-nums" style={{ fontWeight: 500 }}>
          <Lock className="w-3 h-3 text-emerald-700 shrink-0" />
          <span>
            {lockRateText(rate.currency, rate.rate)}
            <span className="text-slate-500" style={{ fontWeight: 400 }}> · {rate.label}</span>
          </span>
        </p>
      )}
      <p className="text-[11.5px] text-slate-500 leading-relaxed">{rateLockTip(lock)}</p>
      {lock.attachments && lock.attachments.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {lock.attachments.map((a, i) => (
            <span
              key={`${a.name}-${i}`}
              className="inline-flex items-center gap-1 max-w-[220px] rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10.5px] text-slate-600"
            >
              <Paperclip className="w-3 h-3 shrink-0 text-slate-400" />
              <span className="truncate">{a.name}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** The "Lock rate" checkbox, used on the create flow and in Currency
 *  configuration (Mahreen's copy; polish of 7 Dec 2026, round 2):
 *  - Unticked, nothing locked: the "not locked" helper.
 *  - Ticked, not saved yet: the warning, the rate it locks, and the Reason
 *    field ("Enter a reason." only once Save or Create has been tried).
 *  - Locked (saved): the summary (rate, who, when, why) and the "locked" helper.
 *  - Unticked on a locked rate: the amber "Unlocking" line, no reason.
 *  - Read-only: the same, the checkbox disabled, with the note under it.
 *  With locking blocked by the company (and nothing locked), the line saying so. */
export function LockRateField({
  value,
  onChange,
  savedLock = null,
  rate,
  disabled = false,
  showErrors,
  note,
  idSuffix = "",
  popoverClassName,
}: {
  value: DraftRateLock;
  onChange: (next: DraftRateLock) => void;
  /** The lock in force (saved), if any. */
  savedLock?: QuoteRateLock | null;
  /** The rate a lock keeps (or kept). */
  rate?: LockRateInfo | null;
  /** Read-only: the edit window has closed. */
  disabled?: boolean;
  /** Save or Create was tried: show "Enter a reason." on an empty reason. */
  showErrors?: boolean;
  /** A line under the helper (read-only reasons). */
  note?: React.ReactNode;
  idSuffix?: string;
  popoverClassName?: string;
}) {
  const allowed = useAllowQuoteRateLock();
  if (!allowed && !savedLock) {
    return (
      <p className="flex items-center gap-1.5 text-[11.5px] text-slate-500">
        <LockOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        {RATE_LOCK_DISALLOWED}
      </p>
    );
  }
  const id = `lock-rate${idSuffix}`;
  const reasonId = `${id}-reason`;
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;
  const locked = !!savedLock && value.lock;
  const unlocking = !!savedLock && !value.lock;
  const drafting = value.lock && !savedLock;
  const missing = drafting && value.reason.trim() === "";
  const showMissing = !!showErrors && missing;
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <input
          id={id}
          type="checkbox"
          checked={value.lock}
          disabled={disabled}
          aria-describedby={helperId}
          onChange={(e) => onChange({ ...value, lock: e.target.checked })}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[#0A77FF] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <label htmlFor={id} className={`text-[12.5px] text-slate-800 select-none ${disabled ? "cursor-default" : "cursor-pointer"}`} style={{ fontWeight: 600 }}>
              {LOCK_RATE_LABEL}
            </label>
            <span className="ml-auto">
              <RateLockLearnMore contentClassName={popoverClassName} />
            </span>
          </div>
          <div id={helperId}>
            {locked && savedLock && <LockedRateSummary lock={savedLock} rate={rate} className="mt-1.5 mb-1.5" />}
            {unlocking ? (
              <p className="mt-0.5 flex items-start gap-1.5 text-[11.5px] text-amber-800 leading-relaxed">
                <LockOpen className="w-3.5 h-3.5 shrink-0 mt-px" />
                {LOCK_RATE_UNLOCKING}
              </p>
            ) : (
              /* Read-only and locked: the note says it can't change, so no "You can edit it" helper. */
              !drafting &&
              !(locked && disabled && note) && (
                <p className="text-[11.5px] text-slate-500 leading-relaxed">{locked ? LOCK_RATE_LOCKED : LOCK_RATE_NOT_LOCKED}</p>
              )
            )}
          </div>
          {note}
        </div>
      </div>
      {drafting && (
        <div className="pl-6 space-y-2">
          <div className="space-y-0.5">
            <p className="flex items-start gap-1.5 text-[11px] text-amber-800 leading-relaxed">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
              {LOCK_RATE_WARNING}
            </p>
            {rate && <p className="pl-5 text-[11px] text-slate-500 tabular-nums leading-relaxed">{lockRateLine(rate)}</p>}
          </div>
          <div>
            <label htmlFor={reasonId} className="block text-[11px] text-slate-600 mb-1" style={{ fontWeight: 600 }}>
              Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              id={reasonId}
              value={value.reason}
              onChange={(e) => onChange({ ...value, reason: e.target.value })}
              placeholder={LOCK_RATE_REASON_PLACEHOLDER}
              rows={2}
              aria-required="true"
              aria-invalid={showMissing || undefined}
              aria-describedby={showMissing ? errorId : undefined}
              className={`w-full px-2.5 py-1.5 rounded-md border bg-white text-[12px] outline-none resize-none focus:ring-1 ${
                showMissing ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-border focus:border-primary focus:ring-primary/20"
              }`}
            />
            {showMissing && (
              <p id={errorId} role="alert" className="mt-1 text-[11px] text-red-600">
                {LOCK_RATE_REASON_MISSING}
              </p>
            )}
          </div>
          <RateAttachments files={value.files ?? []} onChange={(files) => onChange({ ...value, files })} />
        </div>
      )}
    </div>
  );
}

/* ── Quote settings: the company setting ── */

export function QuoteSettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const allowed = useAllowQuoteRateLock();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] p-0 gap-0 overflow-hidden !rounded-2xl border-0" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
        <div className="border-b border-[#EEF2F6] bg-white px-5 pt-4 pb-3">
          <div className="flex items-start gap-2.5 pr-6">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md" style={{ backgroundColor: "#EFF6FF" }}>
              <Settings2 className="h-4 w-4" style={{ color: "#0A77FF" }} />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-slate-900" style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3 }}>
                Quote settings
              </DialogTitle>
              <DialogDescription className="text-slate-500" style={{ fontSize: 12, marginTop: 4, lineHeight: 1.5 }}>
                Applies to every quote in your company.
              </DialogDescription>
            </div>
          </div>
        </div>
        <div className="px-5 py-4" style={{ backgroundColor: "#FAFBFC" }}>
          <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 bg-white px-3.5 py-3">
            <div className="min-w-0">
              <label htmlFor="allow-rate-lock" className="text-[12.5px] text-slate-800 cursor-pointer" style={{ fontWeight: 600 }}>
                Allow locking a quote's exchange rate
              </label>
              <p className="mt-0.5 text-[11.5px] text-slate-500 leading-relaxed">
                Reps can lock a quote's rate so the sales order keeps it. When off, the lock option is hidden. Rates already locked stay locked.
              </p>
            </div>
            <Switch id="allow-rate-lock" checked={allowed} onCheckedChange={setAllowQuoteRateLock} className="mt-0.5" />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[#EEF2F6] bg-white px-5 py-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-4 text-[12.5px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:border-slate-300 cursor-pointer"
          >
            Close
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
