import * as React from "react";
import { useSyncExternalStore } from "react";
import { AlertTriangle, ChevronDown, Info, Lock, LockOpen, Paperclip, Settings2 } from "lucide-react";
import { Checkbox } from "@/app/components/ui/checkbox";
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
export function RateLockedTag({ lock, size = "sm", label = "Rate locked" }: { lock: QuoteRateLock; size?: "sm" | "xs"; label?: string }) {
  const tag = (
    <span
      className={`inline-flex items-center gap-1 rounded border whitespace-nowrap ${size === "xs" ? "px-1 py-px text-[9.5px]" : "px-1.5 py-0.5 text-[10px]"}`}
      style={{ color: "#047857", backgroundColor: "#ECFDF5", borderColor: "#A7F3D0", fontWeight: 600 }}
    >
      <Lock className={size === "xs" ? "w-2.5 h-2.5" : "w-3 h-3"} />
      {label}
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

/* ── Shared pieces, as Purchase Orders has them (11 Dec 2026) ── */

const FONT = "Inter, system-ui, sans-serif";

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

/** An info icon whose tooltip holds a line of copy (11 Dec 2026). */
export function InfoTip({ children, label = "More information" }: { children: React.ReactNode; label?: string }) {
  return (
    <Tooltip delayDuration={150}>
      <TooltipTrigger asChild>
        <span
          role="img"
          aria-label={label}
          tabIndex={0}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center justify-center text-slate-400 hover:text-slate-600 cursor-help shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
        >
          <Info className="w-3.5 h-3.5" />
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[280px] text-[11px] leading-snug z-[13000]">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}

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
      <span className="min-w-0 flex-1 flex items-center gap-1.5">
        <span className="text-[13px] text-foreground leading-tight" style={{ fontWeight: 600 }}>{title}</span>
        {/* The card's copy in a tooltip (11 Dec 2026). */}
        {summary && <InfoTip>{summary}</InfoTip>}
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
        <div className="flex flex-col h-full">
          <label htmlFor={reasonId} className="block text-[11px] text-slate-600 mb-1" style={{ fontWeight: 600 }}>
            Reason <span className="text-red-500" aria-hidden>*</span>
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
            className={`flex-1 min-h-[92px] h-full w-full px-3 py-2 rounded-lg border bg-white text-[12px] text-slate-700 outline-none resize-none focus:ring-1 ${
              error ? "border-red-400 ring-2 ring-red-100" : "border-border focus:border-primary focus:ring-primary/20"
            }`}
          />
          {error && (
            <p id={errorId} className="mt-1 text-[11px] text-red-600" role="alert">
              {errorText ?? LOCK_RATE_REASON_MISSING}
            </p>
          )}
        </div>
      )}
      <div className="min-w-0">
        <RateAttachments files={files} onChange={onFilesChange} compact fill />
      </div>
    </div>
  );
}

/* ── "Lock rate" (Mahreen's copy, 7 Dec 2026) ── */

export const LOCK_RATE_LABEL = "Lock rate";
export const LOCK_RATE_NOT_LOCKED = "The sales order and its invoices use the rate on their own date.";
/** The Lock rate tooltip (11 Dec 2026), word for word, in place of the
 *  amber "customer contract" warning, which is gone. */
export const LOCK_RATE_TIP = [
  "The sales order and its customer invoices will use this rate.",
  "IFRS and US GAAP use the rate on each document’s own date, so lock only when a fixed rate has been agreed.",
] as const;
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
 *  configuration (Mahreen's copy; restyled 11 Dec 2026 as Purchase Orders):
 *  - The copy is in a tooltip by the label; no amber warning.
 *  - Ticked, not saved yet: Reason beside Supporting Documents ("Enter a
 *    reason." only once Save or Create has been tried).
 *  - Locked (saved): the summary (rate, who, when, why).
 *  - Unticked on a locked rate: "Unlocking", no reason.
 *  - Read-only: the checkbox disabled, the note in the tooltip.
 *  In Currency configuration (`details`), one accordion card with the
 *  checkbox in its header. With locking blocked by the company (and nothing
 *  locked), the line saying so. */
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
  details,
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
  /** Why it is read-only, for the tooltip. */
  note?: React.ReactNode;
  idSuffix?: string;
  popoverClassName?: string;
  /** Currency configuration: an accordion card, opened and shut from outside. */
  details?: { open: boolean; onToggle: () => void };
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
  const lockedNow = !!savedLock && value.lock;
  const unlocking = !!savedLock && !value.lock;
  const drafting = value.lock && !savedLock;
  const missing = drafting && value.reason.trim() === "";
  const showMissing = !!showErrors && missing;
  const tip = (
    <>
      <span className="block">{LOCK_RATE_TIP[0]}</span>
      <span className="block mt-1">{LOCK_RATE_TIP[1]}</span>
      {unlocking && <span className="block mt-1">{LOCK_RATE_UNLOCKING}</span>}
      {note && <span className="block mt-1">{note}</span>}
    </>
  );
  const checkbox = (
    <Checkbox
      id={id}
      checked={value.lock}
      disabled={disabled}
      aria-label={LOCK_RATE_LABEL}
      onCheckedChange={(v) => onChange({ ...value, lock: v === true })}
    />
  );
  const body = drafting ? (
    <ReasonAndDocs
      id={id}
      reason={value.reason}
      onReasonChange={(reason) => onChange({ ...value, reason })}
      placeholder={LOCK_RATE_REASON_PLACEHOLDER}
      error={showMissing}
      files={value.files ?? []}
      onFilesChange={(files) => onChange({ ...value, files })}
    />
  ) : lockedNow && savedLock ? (
    <LockedRateSummary lock={savedLock} rate={rate} />
  ) : null;
  const chip: AccordionChip | null = lockedNow ? { text: "Locked", tone: "emerald" } : unlocking ? { text: "Unlocking", tone: "amber" } : null;

  if (details) {
    return (
      <AccordionCard
        id={`${id}-card`}
        icon={unlocking ? LockOpen : Lock}
        tone="emerald"
        lead={checkbox}
        labelFor={disabled ? undefined : id}
        title={LOCK_RATE_LABEL}
        summary={tip}
        chip={chip}
        open={!!body && details.open}
        onToggle={body ? details.onToggle : undefined}
      >
        {body}
      </AccordionCard>
    );
  }
  // The create flow's footer: the checkbox, its label and tooltip, Learn
  // more, and Reason beside Supporting Documents once ticked.
  return (
    <div className="space-y-2.5" style={{ fontFamily: FONT }}>
      <div className="flex items-center gap-2">
        {checkbox}
        <label htmlFor={id} className={`text-[12.5px] text-slate-800 select-none ${disabled ? "cursor-default" : "cursor-pointer"}`} style={{ fontWeight: 600 }}>
          {LOCK_RATE_LABEL}
        </label>
        <InfoTip label="About locking the rate">{tip}</InfoTip>
        {chip && (
          <span className={`inline-flex items-center px-1.5 py-px rounded-full border text-[10px] whitespace-nowrap ${CHIP[chip.tone]}`} style={{ fontWeight: 600 }}>
            {chip.text}
          </span>
        )}
        <span className="ml-auto">
          <RateLockLearnMore contentClassName={popoverClassName} />
        </span>
      </div>
      {body && <div className="pl-6">{body}</div>}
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
