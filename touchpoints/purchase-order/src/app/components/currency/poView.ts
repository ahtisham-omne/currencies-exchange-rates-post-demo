import { useSyncExternalStore } from "react";
import { isBaseCurrency } from "@/app/currency/currencies";
import { resolvePayFrom } from "@/app/currency/companyAccounts";
import { payFromCross, poFx, type PayFromCross, type PoFx, type PoFxFields } from "@/app/currency/poFx";
import type { DocPayIn, DocView } from "./docCurrencyContext";

/* ── Which currency each PO is shown in ───────────────────────────────
 * The Line Items' "Show in" switch (1 Dec 2026): the vendor's
 * currency (the default, D1 of 27 Nov 2026) or the currency you pay in, the
 * pay-from account's. It controls the whole PO page, the Order Summary
 * included (the summary's own switch is gone). No switch when the two are
 * the same. Kept for the session, apart from the PO itself, so a view change
 * is never an edit or a version change, and leaving the PO and coming back
 * keeps the choice. */

export type POShow = "vendor" | "pay";

const shows = new Map<string, POShow>();
const listeners = new Set<() => void>();

export function setPOShow(poId: string, show: POShow) {
  if ((shows.get(poId) ?? "vendor") === show) return;
  shows.set(poId, show);
  listeners.forEach((l) => l());
}

export function usePOShow(poId: string | undefined): POShow {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (poId ? shows.get(poId) ?? "vendor" : "vendor"),
  );
}

type POPayFields = PoFxFields & {
  payFromAccount?: string | null;
  settlementCurrency?: string | null;
  vendor: { name: string };
};

export interface POPayView {
  fx: PoFx;
  /** The vendor's currency (the PO's). */
  vendor: string;
  /** The pay-from account's currency. */
  pay: string;
  /** A third currency: one unit of the PO's in it at today's direct rate. */
  cross: PayFromCross | null;
  /** The switch shows: the two currencies differ, and there's a rate between them. */
  canSwitch: boolean;
}

/** The two currencies the switch offers, and the rate between them. `fx`
 *  is a printed version's, when it isn't the PO's own. */
export function poPayView(po: POPayFields, fx: PoFx = poFx(po)): POPayView {
  const pay = resolvePayFrom(fx.currency, po.payFromAccount, po.settlementCurrency, po.vendor.name).currency.toUpperCase();
  const cross = payFromCross(fx, pay, 1);
  return { fx, vendor: fx.currency, pay, cross, canSwitch: pay !== fx.currency && (isBaseCurrency(pay) || !!cross) };
}

/** What the page's DocCurrencyProvider takes for a PO shown as `show`: the
 *  base view when you pay in the base currency (at the PO's rate), or
 *  estimates in a third currency at today's direct rate (PayInMoney). */
export function poPageView(view: POPayView, show: POShow): { view: DocView; payIn: DocPayIn | null; shown: string } {
  const inPay = view.canSwitch && show === "pay";
  if (!inPay) return { view: "document", payIn: null, shown: view.vendor };
  if (isBaseCurrency(view.pay)) return { view: "base", payIn: null, shown: view.pay };
  return { view: "document", payIn: view.cross ? { currency: view.pay, rate: view.cross.rate, rateType: view.fx.rateType } : null, shown: view.pay };
}
