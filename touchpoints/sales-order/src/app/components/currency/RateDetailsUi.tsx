import * as React from "react";
import { AlertTriangle, ChevronDown, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/app/components/ui/tooltip";
import { RateAttachments, type RateAttachment } from "./RateAttachments";
import { LOCK_REASON_MISSING } from "./rateLock";

/* ── Currency configuration's building blocks (11 Dec 2026) ─────────────
 * Ported from Purchase Orders (RateLock.tsx), so the order's Currency
 * configuration reads the same: an info icon holding a line of copy, the
 * modules' notice box, the Partners qualified-vendor accordion card, and
 * Reason beside Supporting Documents at the same height. */

const FONT = "Inter, system-ui, sans-serif";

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
      <TooltipContent side="top" className="max-w-[280px] text-[11px] leading-snug z-[300]">
        {children}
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
 *  an icon tile, the title with its copy in an info tooltip, a status chip
 *  and a chevron; the body slides open. `lead` (a checkbox) sits before the
 *  tile, outside the toggle. Without `onToggle` the card has no body. */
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

/** Reason and Supporting Documents side by side, the same height (11 Dec
 *  2026), as the Partners Item Configuration lays out its two cards. */
export function ReasonAndDocs({
  id,
  reason,
  onReasonChange,
  placeholder,
  error,
  files,
  onFilesChange,
}: {
  id: string;
  reason?: string;
  /** Left out: no Reason field, the documents only. */
  onReasonChange?: (next: string) => void;
  placeholder: string;
  error?: boolean;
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
              {LOCK_REASON_MISSING}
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
