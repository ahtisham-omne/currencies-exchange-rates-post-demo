import { AlertTriangle, Lock } from "lucide-react";
import { Checkbox } from "../ui/checkbox";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { FONT } from "../designTokens";
import type { PurchaseOrderData } from "../poStore";
import { formatRateDate } from "@/app/currency/money";
import type { PORateLock } from "@/app/currency/poFx";
import { poReceivingDocs } from "./receivingDocs";
import { RateAttachments, type RateAttachment } from "./RateAttachments";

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

/** "🔒 Rate locked", green, with who, when and why on hover. */
export function RateLockedTag({ lock }: { lock: PORateLock }) {
  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <span
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap cursor-help shrink-0"
          style={{ color: "#047857", backgroundColor: "#ECFDF5", borderColor: "#A7F3D0", fontWeight: 600 }}
        >
          <Lock className="w-2.5 h-2.5" />
          {RATE_LOCK_COPY.tag}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[260px] text-[11px]">
        {rateLockTip(lock)}
      </TooltipContent>
    </Tooltip>
  );
}

export interface RateLockInput {
  reason: string;
  attachments?: { name: string; size: string; type: string }[];
}

/** The "Lock rate" checkbox and what goes with it (7 Dec 2026): unticked,
 *  the Not locked helper; ticked (not yet locked), the amber warning, the
 *  Reason field and optional attachments; locked, the Locked helper. Used
 *  when the PO is created (cart) and in Currency configuration. */
export function RateLockFields({
  id,
  checked,
  onCheckedChange,
  disabled,
  locked,
  reason,
  onReasonChange,
  error,
  files,
  onFilesChange,
  note,
}: {
  id: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
  /** The PO's rate is locked (saved), and the box is still ticked. */
  locked?: boolean;
  reason: string;
  onReasonChange: (next: string) => void;
  /** Saved or applied with an empty reason. */
  error?: boolean;
  files?: RateAttachment[];
  onFilesChange?: (next: RateAttachment[]) => void;
  /** A line under the helper, e.g. why the lock is read-only. */
  note?: string | null;
}) {
  const drafting = checked && !locked;
  return (
    <div className="space-y-2" style={{ fontFamily: FONT }}>
      <label htmlFor={id} className={`inline-flex items-center gap-2 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}>
        <Checkbox id={id} checked={checked} onCheckedChange={(v) => onCheckedChange(v === true)} disabled={disabled} />
        <span className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>{RATE_LOCK_COPY.checkbox}</span>
      </label>
      {!checked && <p className="text-[11px] text-slate-500 leading-relaxed">{RATE_LOCK_COPY.notLocked}</p>}
      {locked && checked && !note && <p className="text-[11px] text-slate-500 leading-relaxed">{RATE_LOCK_COPY.locked}</p>}
      {drafting && (
        <>
          <p className="flex items-start gap-1.5 text-[11px] text-amber-800 leading-relaxed">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
            {RATE_LOCK_COPY.warning}
          </p>
          <label className="block">
            <span className="block text-[11px] text-slate-600 mb-1" style={{ fontWeight: 600 }}>
              {RATE_LOCK_COPY.reasonLabel} <span className="text-red-500">*</span>
            </span>
            <textarea
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder={RATE_LOCK_COPY.reasonPlaceholder}
              rows={2}
              aria-invalid={error || undefined}
              className={`w-full px-2.5 py-1.5 rounded-md border bg-white text-[12px] outline-none resize-none focus:ring-1 ${
                error ? "border-red-400 focus:border-red-500 focus:ring-red-200" : "border-border focus:border-primary focus:ring-primary/20"
              }`}
            />
            {error && (
              <span className="block mt-1 text-[11px] text-red-600" role="alert">
                {RATE_LOCK_COPY.missingReason}
              </span>
            )}
          </label>
          {files && onFilesChange && <RateAttachments files={files} onChange={onFilesChange} />}
        </>
      )}
      {note && <p className="text-[10.5px] text-slate-400 leading-relaxed">{note}</p>}
    </div>
  );
}
