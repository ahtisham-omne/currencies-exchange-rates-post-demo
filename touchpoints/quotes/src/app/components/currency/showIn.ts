import { useSyncExternalStore } from "react";
import { isBaseCurrency } from "@/app/currency/currencies";
import { receiveCross, type ReceiveCross } from "@/app/currency/receiveCross";
import type { RateType } from "@/app/currency/rates";
import type { DocPayIn, DocView } from "./docCurrencyContext";

/* ── "Show in: Customer Currency | Receive-in Currency" (1 Dec 2026) ───
 * As Purchase Orders has it ("Show in: Vendor Currency | Pay-in Currency"):
 * the Line Items' switch shows the quote in the customer's currency (the
 * default) or in the currency you receive in, the account the customer pays
 * into ("You receive in"). It controls the whole quote page, the summary
 * included, and its print. No switch when the two are the same. Received
 * in the base currency it is the base view, at the quote's rate; received
 * into a third currency's account every amount is an estimate at today's
 * direct rate (receiveCross). Kept per quote for the session, so a view
 * change is never an edit or a version change. */

export type ShowIn = "customer" | "receive";

const shows = new Map<string, ShowIn>();
const listeners = new Set<() => void>();

export function setShowIn(key: string, show: ShowIn) {
  if ((shows.get(key) ?? "customer") === show) return;
  shows.set(key, show);
  listeners.forEach((l) => l());
}

export function useShowIn(key: string | undefined): ShowIn {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (key ? shows.get(key) ?? "customer" : "customer"),
  );
}

export interface ReceiveView {
  /** The customer's currency (the quote's). */
  customer: string;
  /** The receive-in account's currency. */
  receive: string;
  rateType: RateType;
  /** A third currency: one unit of the quote's in it at today's direct rate. */
  cross: ReceiveCross | null;
  /** The switch shows: the two differ, and there's a rate between them. */
  canSwitch: boolean;
}

/** The two currencies the switch offers, and the rate between them. */
export function receiveView(fx: { currency: string; rateType: RateType }, accountCurrency: string): ReceiveView {
  const customer = fx.currency.toUpperCase();
  const receive = accountCurrency.toUpperCase();
  const cross = receiveCross(fx, receive, 1);
  return { customer, receive, rateType: fx.rateType, cross, canSwitch: receive !== customer && (isBaseCurrency(receive) || !!cross) };
}

/** What the page's DocCurrencyProvider takes for a quote shown as `show`. */
export function pageViewFor(view: ReceiveView, show: ShowIn): { view: DocView; payIn: DocPayIn | null; shown: string } {
  const inReceive = view.canSwitch && show === "receive";
  if (!inReceive) return { view: "document", payIn: null, shown: view.customer };
  if (isBaseCurrency(view.receive)) return { view: "base", payIn: null, shown: view.receive };
  return {
    view: "document",
    payIn: view.cross ? { currency: view.receive, rate: view.cross.rate, rateType: view.rateType } : null,
    shown: view.receive,
  };
}
