import * as React from "react";
import { AlertTriangle, ChevronRight, Lock, LockOpen } from "lucide-react";
import { Checkbox } from "../ui/checkbox";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { FONT } from "../designTokens";
import type { PurchaseOrderData } from "../poStore";
import { formatRateDate } from "@/app/currency/money";
import type { PORateLock } from "@/app/currency/poFx";
import { poReceivingDocs } from "./receivingDocs";
import { AttachmentChip, RateAttachments, type RateAttachment } from "./RateAttachments";
import { blockRateShort } from "./CurrencyBlock";

/* ── Lock rate (3 Dec 2026; Mahreen's copy and controls, 7 Dec 2026) ────
 * A user locks a PO's rate so its receipt and bill use it, instead of the
 * rate on their own date. The lock is a field on the order, as SAP and
 * Dynamics keep it: offered when the PO is created (the cart's Create PO)
 * and lockable or unlockable later from the PO's Currency configuration,
 * until the PO has a completed receipt or a posted bill. After that it is
 * read-only, with a line saying why. Ticking "Lock rate" asks for a reason,
 * with optional attachments; unticking a locked rate unlocks it without
 * one (7 Dec 2026). Both go into the PO's version history. Whether the
 * lock covers both the receipt and the bill is still to be decided (not
 * built differently here). */

/* ── Mahreen's copy (7 Dec 2026), word for word ──────────────────────── */
export const RATE_LOCK_COPY = {
  checkbox: "Lock rate",
  notLocked: "Receiving and vendor invoices use the rate on their own date.",
  warning: "Use only when the vendor contract fixes the rate. This doesn't follow IFRS or US GAAP.",
  reasonLabel: "Reason",
  reasonPlaceholder: "Rate fixed in vendor contract",
  missingReason: "Enter a reason.",
  locked: "Receiving and vendor invoices will use this rate. You can edit it until either one posts.",
  tag: "Rate locked",
  /** Unticking a locked rate (7 Dec 2026, round 2): no reason, this line. */
  unlocking: "Unlocking: receiving and vendor invoices will use the rate on their own date.",
} as const;

/** Why the lock can't change any more, or null while it can: the first
 *  completed receipt. The PO module has no bills of its own; a posted bill
 *  needs a receipt first in this demo, so the receipt is the earlier event. */
export function rateLockFrozen(po: PurchaseOrderData): string | null {
  const done = poReceivingDocs(po)
    .filter((d) => d.status === "completed")
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!done) return null;
  return `Receipt ${done.number} completed on ${formatRateDate(done.date)}, so the rate lock can't be changed.`;
}

/** The tag's hover (7 Dec 2026): "Locked by {name} on {date}. {reason}" */
export function rateLockTip(lock: PORateLock): string {
  return `Locked by ${lock.by} on ${formatRateDate(lock.at)}. ${lock.reason}`.trim();
}

/** "🔒 Rate locked", green, with who, when and why on hover. The rate card
 *  in Currency configuration says just "Locked" (11 Dec 2026). */
export function RateLockedTag({ lock, label = RATE_LOCK_COPY.tag }: { lock: PORateLock; label?: string }) {
  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap cursor-help shrink-0"
          style={{ color: "#047857", backgroundColor: "#ECFDF5", borderColor: "#A7F3D0", fontWeight: 600 }}
        >
          <Lock className="w-2.5 h-2.5" />
          {label}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] text-[11px]">
        {rateLockTip(lock)}
      </TooltipContent>
    </Tooltip>
  );
}

/** One accordion item (11 Dec 2026): the reason, warnings and attachments
 *  of Change rate or Lock rate fold under a header, so with both on only
 *  one is open at a time. The header keeps what matters while it's shut:
 *  a warning icon and whether the reason is in. */
export function DetailsAccordionItem({
  id,
  title,
  open,
  onToggle,
  warn,
  status,
  children,
}: {
  id: string;
  title: string;
  open: boolean;
  onToggle: () => void;
  /** A warning sits inside. */
  warn?: boolean;
  status?: { text: string; tone?: "muted" | "error" } | null;
  children: React.ReactNode;
}) {
  const panelId = `${id}-panel`;
  return (
    <div className="rounded-md border border-slate-200 bg-white" style={{ fontFamily: FONT }}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="w-full flex items-center gap-1.5 px-2.5 py-2 text-left text-[11.5px] text-slate-700 rounded-md cursor-pointer transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/30"
      >
        <ChevronRight
          className="w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150"
          style={{ transform: open ? "rotate(90deg)" : "none" }}
          aria-hidden
        />
        <span style={{ fontWeight: 600 }}>{title}</span>
        {warn && !open && <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-label="Has a warning" />}
        {status && (
          <span className={`ml-auto shrink-0 text-[11px] ${status.tone === "error" ? "text-red-600" : "text-slate-400"}`} style={{ fontWeight: 500 }}>
            {status.text}
          </span>
        )}
      </button>
      {open && (
        <div id={panelId} className="px-2.5 pb-2.5 pt-2 space-y-2 border-t border-slate-100">
          {children}
        </div>
      )}
    </div>
  );
}

export interface RateLockInput {
  reason: string;
  attachments?: { name: string; size: string; type: string }[];
}

/** The rate a lock holds (or would hold): "1 USD = ₨277.44", its label
 *  ("Daily market rate", "Corporate rate", "Entered rate") and its date. */
export interface RateLockRate {
  code: string;
  rate: number;
  label: string;
  /** ISO date of the rate. */
  date: string;
}

/** Ticked, before saving (7 Dec 2026, round 2): "Locks 1 USD = ₨277.44
 *  (Daily market rate, Sep 16, 2024)." */
export const rateLockLocksLine = (r: RateLockRate) =>
  `Locks ${blockRateShort(r.code, r.rate)} (${r.label}, ${formatRateDate(r.date)}).`;

/** A locked rate's details, inline (7 Dec 2026, round 2): the rate and its
 *  type, the hover's sentence, and the attachments as chips. Light grey, as
 *  the rate card. */
export function RateLockSummary({ lock, rate }: { lock: PORateLock; rate: RateLockRate }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 space-y-1" data-testid="rate-lock-summary">
      <p className="flex items-center gap-1.5 text-[12px] text-slate-700 tabular-nums" style={{ fontWeight: 500 }}>
        <Lock className="w-3 h-3 text-emerald-700 shrink-0" aria-hidden />
        <span>
          {blockRateShort(rate.code, rate.rate)}
          <span className="text-slate-500" style={{ fontWeight: 400 }}> · {rate.label}</span>
        </span>
      </p>
      <p className="text-[11px] text-slate-500 leading-relaxed">{rateLockTip(lock)}</p>
      {!!lock.attachments?.length && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {lock.attachments.map((a, i) => (
            <AttachmentChip key={`${a.name}-${i}`} name={a.name} size={a.size} />
          ))}
        </div>
      )}
    </div>
  );
}

/** The "Lock rate" checkbox and what goes with it (7 Dec 2026; polished in
 *  round 2 the same day): unticked, the Not locked helper; ticked (not yet
 *  locked), the amber warning, which rate it locks, the Reason field and
 *  optional attachments; locked, the details inline and the Locked helper;
 *  unticked while locked, an amber Unlocking line and no reason. Used when
 *  the PO is created (cart) and in Currency configuration. */
export function RateLockFields({
  id,
  checked,
  onCheckedChange,
  disabled,
  locked,
  lock,
  rate,
  reason,
  onReasonChange,
  error,
  files,
  onFilesChange,
  note,
  details,
}: {
  id: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
  /** The PO's rate is locked (saved). */
  locked?: boolean;
  /** The saved lock, for the inline details. */
  lock?: PORateLock | null;
  /** The rate the lock holds, or would hold once saved. */
  rate: RateLockRate;
  reason: string;
  onReasonChange: (next: string) => void;
  /** Save or Create was tried with an empty (or blank) reason. */
  error?: boolean;
  files?: RateAttachment[];
  onFilesChange?: (next: RateAttachment[]) => void;
  /** A line under the helper, e.g. why the lock is read-only. */
  note?: string | null;
  /** In Currency configuration (11 Dec 2026): the warning, reason and
   *  attachments fold into an accordion item. Left out (the cart), they
   *  show open, as before. */
  details?: { open: boolean; onToggle: () => void };
}) {
  const drafting = checked && !locked;
  const unlocking = !checked && !!locked;
  const reasonId = `${id}-reason`;
  const errorId = `${id}-reason-error`;
  const helpId = `${id}-help`;
  const notices = (
    <>
      <p className="flex items-start gap-1.5 text-[11px] text-amber-800 leading-relaxed">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
        {RATE_LOCK_COPY.warning}
      </p>
      <p className="text-[11px] text-slate-500 leading-relaxed tabular-nums">{rateLockLocksLine(rate)}</p>
    </>
  );
  const inputs = (
    <>
          <div>
            <label htmlFor={reasonId} className="block text-[11px] text-slate-600 mb-1" style={{ fontWeight: 600 }}>
              {RATE_LOCK_COPY.reasonLabel} <span className="text-red-500" aria-hidden>*</span>
            </label>
            <textarea
              id={reasonId}
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder={RATE_LOCK_COPY.reasonPlaceholder}
              rows={2}
              required
              aria-required="true"
              aria-invalid={error || undefined}
              aria-describedby={error ? errorId : undefined}
              className={`w-full px-2.5 py-1.5 rounded-md border bg-white text-[12px] outline-none resize-none focus:ring-1 ${
                error ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-border focus:border-primary focus:ring-primary/20"
              }`}
            />
            {error && (
              <p id={errorId} className="mt-1 text-[11px] text-red-600" role="alert">
                {RATE_LOCK_COPY.missingReason}
              </p>
            )}
          </div>
          {files && onFilesChange && <RateAttachments files={files} onChange={onFilesChange} />}
    </>
  );
  return (
    <div className="space-y-2" style={{ fontFamily: FONT }}>
      <div className="flex items-center gap-2">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(v) => onCheckedChange(v === true)}
          disabled={disabled}
          aria-describedby={helpId}
        />
        <label
          htmlFor={id}
          className={`text-[12px] text-slate-700 select-none ${disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}
          style={{ fontWeight: 600 }}
        >
          {RATE_LOCK_COPY.checkbox}
        </label>
      </div>
      <div id={helpId} className="space-y-2">
        {!checked && !unlocking && <p className="text-[11px] text-slate-500 leading-relaxed">{RATE_LOCK_COPY.notLocked}</p>}
        {unlocking && (
          <p className="flex items-start gap-1.5 text-[11px] text-amber-800 leading-relaxed">
            <LockOpen className="w-3.5 h-3.5 shrink-0 mt-px" />
            {RATE_LOCK_COPY.unlocking}
          </p>
        )}
        {locked && checked && lock && <RateLockSummary lock={lock} rate={rate} />}
        {locked && checked && !note && <p className="text-[11px] text-slate-500 leading-relaxed">{RATE_LOCK_COPY.locked}</p>}
        {drafting && !details && notices}
      </div>
      {drafting && !details && inputs}
      {drafting && details && (
        <DetailsAccordionItem
          id={`${id}-details`}
          title="Lock rate details"
          open={details.open}
          onToggle={details.onToggle}
          warn
          status={error ? { text: RATE_LOCK_COPY.missingReason, tone: "error" } : reason.trim() ? { text: "Reason added" } : { text: "Reason required" }}
        >
          {notices}
          {inputs}
        </DetailsAccordionItem>
      )}
      {note && <p className="text-[10.5px] text-slate-400 leading-relaxed">{note}</p>}
    </div>
  );
}
