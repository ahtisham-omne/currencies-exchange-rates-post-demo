import type { SalesOrder, LinkedTransaction } from "@/app/components/so/types";
import { formatRateDate } from "@/app/currency/money";
import { rateOn } from "@/app/currency/rates";
import { localTodayIso, soFx } from "@/app/currency/soFx";

/* ── A sales order's rate lock (feedback of 3 Dec 2026) ──────────────────
 * A user can lock an order's exchange rate, so the invoice takes it rather
 * than the daily market rate on its posting date:
 *  - converted from a quote whose rate was locked: the order is locked with
 *    no choice, "Locked by … on …. {reason} From quote QT-1042.";
 *  - created directly: "Lock rate" on the create screen, with a reason;
 *  - later: lock or unlock in the order's Currency configuration, with a
 *    reason, until the first invoice posts. After that it is read-only.
 * Invoicing a locked order checks the locked rate against today's daily
 * market rate: a warning at 5% or more, blocked past 10%. */

export interface SORateLock {
  locked: boolean;
  /** Who locked (or unlocked) it, and when (ISO date-time). */
  by: string;
  at: string;
  reason: string;
  attachments?: { name: string; size?: string; type?: string }[];
  /** The quote the lock came from, when the order was converted from a locked quote. */
  fromQuote?: string;
}

/** Invoicing a locked order: warn at this gap from today's daily market rate, in percent. */
export const INVOICE_LOCK_WARN_PCT = 5;
/** Invoicing a locked order: blocked past this gap, in percent. */
export const INVOICE_LOCK_BLOCK_PCT = 10;

/** Is the order's rate locked? Never on a base-currency order: it has no rate. */
export function soRateIsLocked(so: Pick<SalesOrder, "rateLock" | "currency"> & Partial<SalesOrder>): boolean {
  return !!so.rateLock?.locked && !soFx(so as SalesOrder).isBase;
}

/** The first invoice on the order that has posted (anything but a draft or a voided one). */
export function firstPostedInvoice(so: Pick<SalesOrder, "linkedTransactions">): LinkedTransaction | null {
  return so.linkedTransactions.find((t) => t.type === "Invoice" && !/^(draft|voided?)$/i.test(t.status)) ?? null;
}

/** The "Rate locked" tag's hover (Mahreen's copy, 7 Dec 2026):
 *  "Locked by {name} on {date}. {reason}", and on an order locked on a
 *  quote " From quote {number}." after it. An unlocked one (activity log
 *  only): "Unlocked by … on …. {reason}". */
export function rateLockSentence(lock: SORateLock): string {
  const verb = lock.locked ? "Locked" : "Unlocked";
  const reason = lock.reason.trim();
  const from = lock.fromQuote ? ` From quote ${lock.fromQuote}.` : "";
  /* A reason with no full stop gets one before " From quote …", so the two sentences read apart. */
  const said = reason && from && !/[.!?]$/.test(reason) ? `${reason}.` : reason;
  return `${verb} by ${lock.by} on ${formatRateDate(lock.at)}.${said ? ` ${said}` : ""}${from}`;
}

/* Rate lock copy (Mahreen, 7 Dec 2026), shared by the create screen and
 * Currency configuration. */
export const LOCK_RATE_LABEL = "Lock rate";
export const LOCK_NOT_LOCKED_HELP = "Customer invoices use the rate on their own date.";
export const LOCK_WARNING = "Use only when the customer contract fixes the rate. This doesn't follow IFRS or US GAAP.";
export const LOCK_REASON_PLACEHOLDER = "Rate fixed in customer contract";
export const LOCK_REASON_MISSING = "Enter a reason.";
export const LOCK_LOCKED_HELP = "Customer invoices will use this rate. You can edit it until the first one posts.";

/** How far the order's rate is from today's daily market rate, in percent
 *  (negative: lower), with today's rate. Null on a base-currency order. */
export function gapFromToday(so: SalesOrder): { pct: number; today: number; rate: number } | null {
  const fx = soFx(so);
  if (fx.isBase) return null;
  const today = rateOn(fx.currency, localTodayIso(), "mid").rate;
  if (!today) return null;
  return { pct: ((fx.rate - today) / today) * 100, today, rate: fx.rate };
}

/** "This order's locked rate is 6.20% lower than today's daily market rate." */
export const lockGapSentence = (pct: number) =>
  `This order's locked rate is ${Math.abs(pct).toFixed(2)}% ${pct > 0 ? "higher" : "lower"} than today's daily market rate.`;

/** What invoicing a locked order at its rate may do: go ahead, warn, or block. */
export function invoiceLockCheck(so: SalesOrder): { level: "ok" | "warn" | "block"; pct: number; today: number; rate: number } | null {
  if (!soRateIsLocked(so)) return null;
  const gap = gapFromToday(so);
  if (!gap) return null;
  const abs = Math.abs(gap.pct);
  const level = abs > INVOICE_LOCK_BLOCK_PCT + 1e-9 ? "block" : abs >= INVOICE_LOCK_WARN_PCT - 1e-9 ? "warn" : "ok";
  return { level, ...gap };
}
