import * as React from "react";
import { AlertTriangle, FileText, Lock, OctagonAlert } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/app/components/ui/dialog";
import type { SalesOrder } from "@/app/components/so/types";
import { txInOrderCurrency } from "@/app/components/so/soMoney";
import { BASE_CURRENCY } from "@/app/currency/currencies";
import { formatMoney, formatRate, formatRateDate, moneyPrefix } from "@/app/currency/money";
import { RATE_TYPE_LABEL, toBase } from "@/app/currency/rates";
import { localTodayIso, roundTo, soFx } from "@/app/currency/soFx";
import { RateLockedTag } from "./SOCurrencyConfig";
import { INVOICE_LOCK_BLOCK_PCT, gapFromToday, invoiceLockCheck, lockGapSentence, soRateIsLocked } from "./rateLock";

/* ── Create invoice from a sales order (feedback of 3 Dec 2026) ─────────
 * The order's invoice step. It posts an invoice for what is left to bill
 * (a linked Invoice, "Invoiced"), at:
 *  - the order's locked rate, when the rate is locked. A weeks-old rate may
 *    be far from today's market, so it is checked against today's daily
 *    market rate: 5% or more away shows a warning ("This order's locked
 *    rate is 6.20% lower than today's daily market rate."); more than 10%
 *    blocks invoicing at it, and asks the user to unlock the rate (in
 *    Currency configuration) or invoice at today's rate;
 *  - today's daily market rate otherwise (R14: an invoice takes its
 *    posting date's rate).
 * Once an invoice posts, the order's rate lock can't change. Whether the
 * customer invoice may post at the locked rate at all is still to decide
 * (Nophil's feedback of 3 Dec 2026); this follows the limits given. */

export interface SOInvoicePosted {
  amount: number;
  rate: number;
  /** "locked": at the order's locked rate; "today": today's daily market rate. */
  rateKind: "locked" | "today";
  /** The activity line. */
  detail: string;
}

/** "1 USD = ₨278.52": two decimals, a rate under 1 keeps its four. */
const rateText = (code: string, rate: number) =>
  `1 ${code} = ${moneyPrefix(BASE_CURRENCY)}${Math.abs(rate) >= 1 ? rate.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : formatRate(rate)}`;

export function SOCreateInvoiceDialog({
  so,
  orderTotal,
  open,
  onOpenChange,
  onCreate,
  onUnlock,
}: {
  so: SalesOrder;
  /** The order's total in its currency. */
  orderTotal: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (posted: SOInvoicePosted) => void;
  /** Open the order's Currency configuration, to unlock the rate. */
  onUnlock: () => void;
}) {
  const fx = soFx(so);
  const invoiced = so.linkedTransactions.filter((t) => t.type === "Invoice").reduce((s, t) => s + txInOrderCurrency(t, so), 0);
  const remaining = Math.max(0, roundTo(fx.currency, orderTotal - invoiced));
  const [amountText, setAmountText] = React.useState(String(remaining));
  const [useToday, setUseToday] = React.useState(false);
  React.useEffect(() => {
    if (!open) return;
    setAmountText(String(remaining));
    setUseToday(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const locked = soRateIsLocked(so);
  const check = invoiceLockCheck(so);
  const gap = gapFromToday(so);
  const todays = gap?.today ?? fx.rate;
  const blocked = check?.level === "block" && !useToday;
  const atLocked = locked && !useToday;
  const rate = fx.isBase ? 1 : atLocked ? fx.rate : todays;
  const amount = Number(amountText) || 0;
  const canCreate = amount > 0 && !blocked;

  const create = () => {
    if (!canCreate) return;
    const parts = [
      formatMoney(amount, fx.currency),
      fx.isBase
        ? null
        : atLocked
          ? `at the locked rate ${rateText(fx.currency, fx.rate)} (${RATE_TYPE_LABEL[fx.rateType].toLowerCase()}, ${formatRateDate(fx.rateDate)})`
          : `at today's daily market rate ${rateText(fx.currency, todays)}${locked ? ", not the locked rate" : ""}`,
      check && check.level !== "ok" ? lockGapSentence(check.pct) : null,
    ].filter(Boolean);
    onCreate({ amount: roundTo(fx.currency, amount), rate, rateKind: atLocked ? "locked" : "today", detail: parts.join(" · ") });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-[560px] p-0 gap-0 overflow-hidden !rounded-2xl border-0"
        style={{ fontFamily: "Inter, system-ui, sans-serif", boxShadow: "0 24px 48px -12px rgba(0,0,0,0.18), 0 0 0 1px rgba(0,0,0,0.05)" }}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="border-b border-[#EEF2F6] bg-white px-5 pt-4 pb-3">
          <div className="flex items-start gap-2.5 pr-6">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md" style={{ backgroundColor: "#EFF6FF" }}>
              <FileText className="h-4 w-4" style={{ color: "#0A77FF" }} />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-slate-900" style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3 }}>
                Create invoice
              </DialogTitle>
              <DialogDescription className="text-slate-500" style={{ fontSize: 12, marginTop: 4, lineHeight: 1.5 }}>
                {so.soNumber} · {so.customer}. The invoice posts when it's created.
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="px-5 py-4 space-y-4" style={{ backgroundColor: "#FAFBFC" }}>
          <section className="space-y-1.5">
            <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Invoice amount</p>
            <div className="flex items-center h-10 rounded-lg border border-slate-200 bg-white px-3 gap-1.5">
              <span className="text-[13px] text-slate-400">{moneyPrefix(fx.currency) || fx.currency}</span>
              <input
                inputMode="decimal"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1"))}
                aria-label={`Invoice amount, ${fx.currency}`}
                className="flex-1 bg-transparent outline-none text-[14px] tabular-nums text-slate-800"
                style={{ fontWeight: 500 }}
              />
              <span className="text-[11px] text-slate-400">{fx.currency}</span>
            </div>
            <p className="text-[11px] text-slate-500">
              Left to invoice: {formatMoney(remaining, fx.currency)} of {formatMoney(orderTotal, fx.currency)}.
            </p>
          </section>

          {!fx.isBase && (
            <section className="space-y-1.5">
              <div className="flex items-center gap-2">
                <p className="text-[12px] text-slate-700" style={{ fontWeight: 600 }}>Exchange rate</p>
                {locked && so.rateLock && <RateLockedTag lock={so.rateLock} />}
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
                <p className="text-[12px] text-slate-700 tabular-nums" style={{ fontWeight: 500 }}>
                  {rateText(fx.currency, rate)}
                  <span className="text-slate-500" style={{ fontWeight: 400 }}>
                    {atLocked
                      ? ` · This order's locked rate (${RATE_TYPE_LABEL[fx.rateType].toLowerCase()}, ${formatRateDate(fx.rateDate)})`
                      : ` · Today's daily market rate, ${formatRateDate(localTodayIso())}`}
                  </span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  Base equivalent ≈ {formatMoney(toBase(amount, rate), BASE_CURRENCY)}
                  {atLocked && gap && ` · Today's daily market rate: ${rateText(fx.currency, gap.today)}`}
                  {!locked && " · The rate isn't locked, so the invoice takes the posting date's rate."}
                  {locked && useToday && " · Not the locked rate."}
                </p>
              </div>

              {check?.level === "warn" && (
                <p className="flex items-start gap-1.5 text-[11px] text-amber-800 leading-relaxed">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                  <span>{lockGapSentence(check.pct)}</span>
                </p>
              )}

              {check?.level === "block" && !useToday && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 space-y-2">
                  <p className="flex items-start gap-1.5 text-[11.5px] text-red-800 leading-relaxed">
                    <OctagonAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      {lockGapSentence(check.pct)} That's more than {INVOICE_LOCK_BLOCK_PCT}%, so this order can't be invoiced at its locked rate.
                      Unlock the rate, or invoice at today's rate.
                    </span>
                  </p>
                  <div className="flex items-center gap-2 pl-5">
                    <button
                      type="button"
                      onClick={onUnlock}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[12px] text-slate-700 hover:bg-slate-50 cursor-pointer"
                      style={{ fontWeight: 500 }}
                    >
                      <Lock className="w-3 h-3" />
                      Unlock rate
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseToday(true)}
                      className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-[12px] text-primary hover:bg-primary/5 cursor-pointer"
                      style={{ fontWeight: 600 }}
                    >
                      Use today's rate
                    </button>
                  </div>
                </div>
              )}
              {check?.level === "block" && useToday && (
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {lockGapSentence(check.pct)} This invoice uses today's daily market rate instead.{" "}
                  <button type="button" onClick={() => setUseToday(false)} className="text-primary hover:underline cursor-pointer" style={{ fontWeight: 500 }}>
                    Undo
                  </button>
                </p>
              )}
            </section>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#EEF2F6] bg-white px-5 py-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-4 text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={create}
            disabled={!canCreate}
            className="inline-flex h-9 items-center rounded-lg px-4 text-[12.5px] font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            style={{ backgroundColor: "#0A77FF" }}
          >
            Create invoice
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
