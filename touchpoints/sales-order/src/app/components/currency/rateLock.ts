import type { SalesOrder, LinkedTransaction } from "@/app/components/so/types";
import { formatRateDate } from "@/app/currency/money";
import { rateOn } from "@/app/currency/rates";
import { localTodayIso, soFx } from "@/app/currency/soFx";

/* ── A sales order's rate lock (feedback of 3 Dec 2026) ──────────────────
 * A user can lock an order's exchange rate, so the invoice takes it rather
 * than the daily market rate on its posting date:
 *  - converted from a quote whose rate was locked: the order is locked with
 *    no choice, "Locked on quote QT-1042 by … on … Reason: …";
 *  - created directly: "Lock this rate" on the create screen, with a reason;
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

/** "Locked on quote QT-1042 by Sarah Chen on Nov 20, 2026. Reason: …" or
 *  "Locked by … on … Reason: …" (an unlocked one: "Unlocked by …"). */
export function rateLockSentence(lock: SORateLock): string {
  const verb = lock.locked ? "Locked" : "Unlocked";
  const where = lock.fromQuote ? ` on quote ${lock.fromQuote}` : "";
  return `${verb}${where} by ${lock.by} on ${formatRateDate(lock.at)}. Reason: ${lock.reason}`;
}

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
