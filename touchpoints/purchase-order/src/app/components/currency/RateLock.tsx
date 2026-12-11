import * as React from "react";
import { AlertTriangle, ChevronDown, Info, Lock, LockOpen } from "lucide-react";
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

/** An info icon with the section's explanation on hover (11 Dec 2026):
 *  Currency configuration keeps its UX copy in tooltips, not on screen. */
export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip delayDuration={150}>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="inline-flex items-center justify-center w-4 h-4 rounded-full text-slate-400 hover:text-slate-600 cursor-help focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
        >
          <Info className="w-3.5 h-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[280px] text-[11px] leading-relaxed">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}

/** What the Rate lock tooltip says (11 Dec 2026): Mahreen's helper lines,
 *  moved off the card. */
export function rateLockHelp(ticked: boolean, locked: boolean): string {
  if (locked && !ticked) return RATE_LOCK_COPY.unlocking;
  if (ticked) return RATE_LOCK_COPY.locked;
  return RATE_LOCK_COPY.notLocked;
}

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

/** A notice box (11 Dec 2026): the modules' amber (or red) notice, with an
 *  icon, a title and an optional line under it. */
export function Notice({ tone = "amber", title, children, role }: { tone?: "amber" | "red"; title: React.ReactNode; children?: React.ReactNode; role?: "alert" }) {
  const t =
    tone === "red"
      ? { box: "border-red-200 bg-red-50", icon: "text-red-600", title: "text-red-900", body: "text-red-800" }
      : { box: "border-amber-200 bg-amber-50", icon: "text-amber-600", title: "text-amber-900", body: "text-amber-800" };
  return (
    <div className={`rounded-xl border ${t.box} px-3.5 py-2.5 flex items-start gap-2.5`} role={role}>
      <AlertTriangle className={`w-4 h-4 ${t.icon} shrink-0 mt-px`} aria-hidden />
      <div className="min-w-0">
        <p className={`text-[12px] ${t.title} leading-snug`} style={{ fontWeight: 600 }}>{title}</p>
        {children && <p className={`text-[11.5px] ${t.body} mt-0.5 leading-snug`}>{children}</p>}
      </div>
    </div>
  );
}

const TILE = {
  blue: { tile: "bg-[#EFF6FF] border-blue-200", icon: "text-[#0A77FF]" },
  emerald: { tile: "bg-emerald-50 border-emerald-200", icon: "text-emerald-700" },
} as const;
const CHIP = {
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  emerald: "bg-emerald-50 text-emerald-800 border-emerald-200",
  red: "bg-red-50 text-red-700 border-red-200",
  slate: "bg-slate-50 text-slate-600 border-slate-200",
} as const;
export type AccordionChip = { text: string; tone: keyof typeof CHIP };

/** An accordion card (11 Dec 2026), as the Partners qualified-vendor cards:
 *  an icon tile, the title and a summary line, a status chip and a chevron;
 *  the body slides open. `lead` (a checkbox) sits before the tile, outside
 *  the toggle. Without `onToggle` the card has no body to open. */
export function AccordionCard({
  id,
  icon: Icon,
  tone,
  title,
  summary,
  chip,
  lead,
  labelFor,
  open = false,
  onToggle,
  children,
}: {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: keyof typeof TILE;
  title: React.ReactNode;
  summary?: React.ReactNode;
  chip?: AccordionChip | null;
  lead?: React.ReactNode;
  /** With no body to open, the title ticks this control (the lead's id). */
  labelFor?: string;
  open?: boolean;
  onToggle?: () => void;
  children?: React.ReactNode;
}) {
  const panelId = `${id}-panel`;
  const head = (
    <>
      <span className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border shrink-0 ${TILE[tone].tile}`}>
        <Icon className={`w-3.5 h-3.5 ${TILE[tone].icon}`} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-foreground leading-tight" style={{ fontWeight: 600 }}>{title}</span>
        {summary && <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug tabular-nums">{summary}</span>}
      </span>
      {chip && (
        <span className={`inline-flex items-center px-1.5 py-px rounded-full border text-[10px] whitespace-nowrap shrink-0 ${CHIP[chip.tone]}`} style={{ fontWeight: 600 }}>
          {chip.text}
        </span>
      )}
    </>
  );
  return (
    <div className="rounded-xl border border-[#E8ECF1] bg-white overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]" style={{ fontFamily: FONT }}>
      <div className="flex items-center gap-3 px-4 py-3">
        {lead}
        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={panelId}
            className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer rounded-md -my-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
          >
            {head}
            <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
        ) : labelFor ? (
          <label htmlFor={labelFor} className="flex-1 min-w-0 flex items-center gap-2.5 cursor-pointer select-none">{head}</label>
        ) : (
          <div className="flex-1 min-w-0 flex items-center gap-2.5">{head}</div>
        )}
      </div>
      {onToggle && (
        <div
          id={panelId}
          aria-hidden={!open}
          className="grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
          style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
        >
          <div className="min-h-0 overflow-hidden">
            <div
              className="border-t border-[#EEF2F6] px-4 py-4 space-y-3 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
              style={{ opacity: open ? 1 : 0, transform: open ? "translateY(0)" : "translateY(-6px)" }}
              {...(!open ? { inert: "" } : {})}
            >
              {children}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Reason and Supporting Documents side by side (11 Dec 2026), as the
 *  Partners Item Configuration lays out its two cards. */
export function ReasonAndDocs({
  id,
  reason,
  onReasonChange,
  placeholder,
  error,
  errorText,
  files,
  onFilesChange,
}: {
  id: string;
  reason?: string;
  onReasonChange?: (next: string) => void;
  placeholder: string;
  error?: boolean;
  errorText?: string;
  files: RateAttachment[];
  onFilesChange: (next: RateAttachment[]) => void;
}) {
  const reasonId = `${id}-reason`;
  const errorId = `${id}-reason-error`;
  const withReason = onReasonChange != null;
  return (
    <div className={`grid grid-cols-1 ${withReason ? "sm:grid-cols-2" : ""} gap-3 items-stretch`}>
      {withReason && (
        <div className="flex flex-col">
          <label htmlFor={reasonId} className="block text-[11px] text-slate-600 mb-1" style={{ fontWeight: 600 }}>
            {RATE_LOCK_COPY.reasonLabel} <span className="text-red-500" aria-hidden>*</span>
          </label>
          <textarea
            id={reasonId}
            value={reason ?? ""}
            onChange={(e) => onReasonChange!(e.target.value)}
            placeholder={placeholder}
            required
            aria-required="true"
            aria-invalid={error || undefined}
            aria-describedby={error ? errorId : undefined}
            className={`flex-1 min-h-[92px] w-full px-3 py-2 rounded-lg border bg-white text-[12px] text-slate-700 outline-none resize-none focus:ring-1 ${
              error ? "border-red-400 ring-2 ring-red-100" : "border-border focus:border-primary focus:ring-primary/20"
            }`}
          />
          {error && (
            <p id={errorId} className="mt-1 text-[11px] text-red-600" role="alert">
              {errorText ?? RATE_LOCK_COPY.missingReason}
            </p>
          )}
        </div>
      )}
      <div className="min-w-0 flex flex-col">
        <RateAttachments files={files} onChange={onFilesChange} compact fill={withReason} />
      </div>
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
  // Currency configuration (11 Dec 2026): one accordion card, the checkbox
  // in its header, as the Partners qualified-vendor cards.
  if (details) {
    const lockedNow = !!locked && checked && !!lock;
    const expandable = drafting || lockedNow;
    const [warnTitle, ...warnRest] = RATE_LOCK_COPY.warning.split(". ");
    return (
      <div className="space-y-1.5">
        <AccordionCard
          id={`${id}-card`}
          icon={unlocking ? LockOpen : Lock}
          tone="emerald"
          lead={
            <Checkbox
              id={id}
              checked={checked}
              onCheckedChange={(v) => onCheckedChange(v === true)}
              disabled={disabled}
              aria-label={RATE_LOCK_COPY.checkbox}
              aria-describedby={helpId}
            />
          }
          labelFor={disabled ? undefined : id}
          title={RATE_LOCK_COPY.checkbox}
          summary={
            /* The helper lines live in the Rate lock tooltip (11 Dec 2026). */
            drafting ? (
              <span id={helpId}>{rateLockLocksLine(rate)}</span>
            ) : lockedNow ? (
              <span id={helpId}>{`${blockRateShort(rate.code, rate.rate)} · ${rate.label}`}</span>
            ) : undefined
          }
          chip={
            drafting
              ? error
                ? { text: RATE_LOCK_COPY.missingReason.replace(/\.$/, ""), tone: "red" }
                : reason.trim()
                  ? { text: "Reason added", tone: "emerald" }
                  : null
              : lockedNow
                ? { text: "Locked", tone: "emerald" }
                : unlocking
                  ? { text: "Unlocking", tone: "amber" }
                  : null
          }
          open={expandable && details.open}
          onToggle={expandable ? details.onToggle : undefined}
        >
          {drafting && (
            <>
              <Notice title={`${warnTitle}.`}>{warnRest.join(". ")}</Notice>
              <ReasonAndDocs
                id={id}
                reason={reason}
                onReasonChange={onReasonChange}
                placeholder={RATE_LOCK_COPY.reasonPlaceholder}
                error={error}
                files={files ?? []}
                onFilesChange={onFilesChange ?? (() => {})}
              />
            </>
          )}
          {lockedNow && lock && (
            <>
              <RateLockSummary lock={lock} rate={rate} />
            </>
          )}
        </AccordionCard>
        {note && <p className="text-[10.5px] text-slate-400 leading-relaxed">{note}</p>}
      </div>
    );
  }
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
        {drafting && notices}
      </div>
      {drafting && inputs}
      {note && <p className="text-[10.5px] text-slate-400 leading-relaxed">{note}</p>}
    </div>
  );
}
