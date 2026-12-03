import * as React from "react";
import { Lock, LockOpen } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { FONT } from "../designTokens";
import type { PurchaseOrderData } from "../poStore";
import { formatRateDate } from "@/app/currency/money";
import type { PORateLock } from "@/app/currency/poFx";
import { poReceivingDocs } from "./receivingDocs";
import { RateAttachments, type RateAttachment } from "./RateAttachments";

/* ── Lock this rate (feedback of 3 Dec 2026) ──────────────────────────
 * A user locks a PO's rate so its receipt and bill use it, instead of the
 * rate on their own date. The lock is a field on the order, as SAP and
 * Dynamics keep it: offered when the PO is created (the cart's Create PO)
 * and lockable or unlockable later from the PO's Currency configuration,
 * until the PO has a completed receipt or a posted bill. After that it is
 * read-only, with a line saying why. Locking asks for a reason, with
 * optional attachments; unlocking asks for a reason too. Both go into the
 * PO's version history. Whether the lock covers both the receipt and the
 * bill is still to be decided (not built differently here). */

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

/** Who locked the rate, when and why: the tag's hover. */
export function rateLockTip(lock: PORateLock): React.ReactNode {
  return (
    <span className="block space-y-1">
      <span className="block">
        Locked by {lock.by} on {formatRateDate(lock.at)}.
      </span>
      <span className="block">Reason: {lock.reason}</span>
      {!!lock.attachments?.length && <span className="block">Attachments: {lock.attachments.map((a) => a.name).join(", ")}</span>}
      <span className="block text-slate-300">The receipt and bill use this rate.</span>
    </span>
  );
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
          Rate locked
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

/** Lock or unlock: a reason (required) and, to lock, optional attachments. */
export function RateLockDialog({
  open,
  mode,
  rateText,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  mode: "lock" | "unlock";
  /** "1 USD = ₨278.52 · Daily market rate" */
  rateText: string;
  onCancel: () => void;
  onConfirm: (input: RateLockInput) => void;
}) {
  const [reason, setReason] = React.useState("");
  const [files, setFiles] = React.useState<RateAttachment[]>([]);
  React.useEffect(() => {
    if (open) {
      setReason("");
      setFiles([]);
    }
  }, [open]);
  const locking = mode === "lock";
  const Icon = locking ? Lock : LockOpen;
  const confirm = () => {
    if (!reason.trim()) return;
    onConfirm({
      reason: reason.trim(),
      ...(locking && files.length ? { attachments: files.map(({ name, size, type }) => ({ name, size, type })) } : {}),
    });
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent
        className="sm:max-w-[480px] p-0 gap-0 overflow-hidden !rounded-2xl border-0 z-[210]"
        style={{ fontFamily: FONT, boxShadow: "0 24px 48px -12px rgba(0,0,0,0.18), 0 0 0 1px rgba(0,0,0,0.05)" }}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="border-b border-[#EEF2F6] bg-white px-5 pt-4 pb-3">
          <div className="flex items-start gap-2.5 pr-6">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md" style={{ backgroundColor: locking ? "#ECFDF5" : "#FFFBEB" }}>
              <Icon className="h-4 w-4" style={{ color: locking ? "#047857" : "#B45309" }} />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-slate-900" style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3 }}>
                {locking ? "Lock this rate" : "Unlock this rate"}
              </DialogTitle>
              <DialogDescription className="text-slate-500" style={{ fontSize: 12, marginTop: 4, lineHeight: 1.5 }}>
                {locking
                  ? "The receipt and bill will use this rate instead of the rate on their own date."
                  : "The receipt and bill will use the rate on their own date again."}
              </DialogDescription>
            </div>
          </div>
        </div>
        <div className="px-5 py-4 space-y-3" style={{ backgroundColor: "#FAFBFC" }}>
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[12px] text-slate-700 tabular-nums" style={{ fontWeight: 500 }}>
            {rateText}
          </div>
          <label className="block">
            <span className="block text-[11px] text-slate-600 mb-1" style={{ fontWeight: 600 }}>
              Reason <span className="text-red-500">*</span>
            </span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter a reason..."
              rows={2}
              autoFocus
              className="w-full px-2.5 py-1.5 rounded-md border border-border bg-white text-[12px] outline-none resize-none focus:border-primary focus:ring-1 focus:ring-primary/20"
            />
          </label>
          {locking && <RateAttachments files={files} onChange={setFiles} />}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[#EEF2F6] bg-white px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-4 text-[12.5px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:border-slate-300 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={!reason.trim()}
            className="inline-flex h-9 items-center rounded-lg px-4 text-[12.5px] font-semibold text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            style={{ backgroundColor: "#0A77FF" }}
          >
            {locking ? "Lock rate" : "Unlock rate"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The Rate lock section of a PO's Currency configuration: its state, and
 *  Lock this rate or Unlock until the first receipt or bill posts. */
export function RateLockSection({
  po,
  frozen,
  canChange,
  onLock,
  onUnlock,
}: {
  po: PurchaseOrderData;
  /** rateLockFrozen(po) */
  frozen: string | null;
  /** The user may lock or unlock it (permission, PO not cancelled). */
  canChange: boolean;
  onLock: () => void;
  onUnlock: () => void;
}) {
  const lock = po.rateLock?.locked ? po.rateLock : null;
  const action = !frozen && canChange;
  return (
    <section className="space-y-1.5">
      <div className="flex items-center gap-2">
        <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Rate lock</p>
        {lock && <RateLockedTag lock={lock} />}
        {action && (
          <button
            type="button"
            onClick={lock ? onUnlock : onLock}
            className="ml-auto inline-flex items-center gap-1 text-[11.5px] text-primary hover:underline underline-offset-2 cursor-pointer shrink-0"
            style={{ fontWeight: 600 }}
          >
            {lock ? <LockOpen className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
            {lock ? "Unlock rate" : "Lock this rate"}
          </button>
        )}
      </div>
      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[11.5px] text-slate-600 leading-relaxed">
        {lock ? (
          <>
            <p>The receipt and bill use this PO's rate.</p>
            <p className="text-slate-400 text-[10.5px] mt-0.5">
              Locked by {lock.by} on {formatRateDate(lock.at)} · Reason: {lock.reason}
            </p>
          </>
        ) : (
          <p>Not locked. The receipt and bill each use the rate on their own date.</p>
        )}
        {frozen && <p className="text-slate-400 text-[10.5px] mt-1">{frozen}</p>}
      </div>
    </section>
  );
}
