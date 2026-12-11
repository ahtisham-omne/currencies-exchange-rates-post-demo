import { BASE_CURRENCY, getCurrency, isBaseCurrency } from './currencies';
import { currencyDecimals } from './money';
import { DEFAULT_RATE_TYPE, RATE_PROVIDER, RATE_TYPE_LABEL, rateOn, toBase, type RateType } from './rates';

/* ── A PO's currency and rate (spec 4.3) ──────────────────────────────
 * A PO is written in one currency: the vendor's default (spec 4.2) unless
 * the buyer changes it from Order Summary. Every line, total, discount and
 * adjustment on it is in that currency. It carries the rate taken on its PO
 * date: mid-market (read-only) or corporate (editable on the PO). The
 * listing's base-currency KPIs, the cart's grand total and Vendor
 * Invoicing's rate comparison all convert through here. */

export interface PoFx {
  currency: string;
  /** Base currency per one unit of `currency` (1 for the base currency). */
  rate: number;
  rateType: RateType;
  /** The day the rate is for: the PO date. */
  rateDate: string;
  /** "Open Exchange Rates", "Corporate rate", "Corporate rate, changed on the PO". */
  source: string;
  /** Money.tsx's hover reads it; a PO always has its rate. */
  provisional: false;
  isBase: boolean;
  /** Changed with Change rate (2 Dec 2026): "Changed for this PO". */
  changed: boolean;
  /** A rate typed with Change rate. */
  entered: boolean;
}

/** Why a PO's rate was changed with Change rate (2 Dec 2026): the reason,
 *  who changed it and when, and the rate it replaced. */
export interface PORateChange {
  reason: string;
  by: string;
  /** ISO date-time of the change. */
  on: string;
  /** The rate before the change. */
  from: { rate: number; label: string };
  /** Optional proof attached with the change. */
  attachments?: { name: string; size: string; type: string }[];
}

/** The company's rate type (Company Setup): every PO starts on it. */
export const COMPANY_RATE_TYPE: RateType = DEFAULT_RATE_TYPE;

/** How far a changed rate may be from the daily market rate on the PO date
 *  before Change rate warns, in percent either side (5% or more warns,
 *  feedback of 3 Dec 2026; it was ±2% until then). */
export const PO_RATE_VARIANCE_LIMIT_PCT = 5;

/** A typed rate more than this far from the daily market rate on the PO
 *  date can't be used: Save is disabled (3 Dec 2026). */
export const PO_RATE_BLOCK_LIMIT_PCT = 10;

/** Company settings (11 Dec 2026): whether the company has turned on rate
 *  locking (Lock rate shows only then), and whether a changed rate needs a
 *  reason (the Reason field shows only then). */
export const COMPANY_RATE_LOCKING_ENABLED = true;
export const COMPANY_RATE_CHANGE_REASON_REQUIRED = true;

/** "Lock rate" (3 Dec 2026): the user locks the PO's rate so the
 *  receipt and bill use it instead of the rate on their own date. Offered
 *  when the PO is created, and lockable or unlockable later until the first
 *  receipt completes or bill posts. A field on the order, as SAP and
 *  Dynamics keep it. */
export interface PORateLock {
  locked: boolean;
  /** Who locked (or last unlocked) it. */
  by: string;
  /** ISO date-time. */
  at: string;
  reason: string;
  attachments?: { name: string; size?: string; type?: string }[];
}

/** "Daily market rate", "Corporate rate" or "Entered rate". */
export const poRateLabel = (fx: Pick<PoFx, 'rateType' | 'entered'>) => (fx.entered ? 'Entered rate' : RATE_TYPE_LABEL[fx.rateType]);

export interface PoFxFields {
  currency?: string;
  exchangeRate?: number;
  rateType?: RateType;
  rateDate?: string;
  rateEdited?: boolean;
  /** Set by Change rate: the rate was changed for this PO. */
  rateChange?: PORateChange | null;
  /** "Lock rate" (3 Dec 2026). */
  rateLock?: PORateLock | null;
  orderDate?: string;
  vendor?: { name?: string } | null;
}

export const localTodayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function rateSourceLabel(type: RateType, edited?: boolean): string {
  if (edited) return 'Entered on this PO';
  if (type === 'mid') return RATE_PROVIDER;
  return 'Corporate rate';
}

/** A PO's currency: its own, else its vendor's default. */
export function poCurrency(po: PoFxFields): string {
  return (po.currency || vendorCurrency(po.vendor?.name)).toUpperCase();
}

export function poFx(po: PoFxFields): PoFx {
  const currency = poCurrency(po);
  const rateType = po.rateType ?? DEFAULT_RATE_TYPE;
  const docDate = po.rateDate || po.orderDate || localTodayIso();
  if (isBaseCurrency(currency)) {
    return { currency, rate: 1, rateType, rateDate: docDate, source: 'Base currency', provisional: false, isBase: true, changed: false, entered: false };
  }
  if (po.exchangeRate && po.exchangeRate > 0) {
    return {
      currency,
      rate: po.exchangeRate,
      rateType,
      rateDate: docDate,
      source: rateSourceLabel(rateType, po.rateEdited),
      provisional: false,
      isBase: false,
      changed: !!po.rateChange,
      entered: !!po.rateEdited,
    };
  }
  // No rate stamped (a PO saved before it had one): the rate on its PO date.
  const quote = rateOn(currency, docDate, rateType);
  const usable = quote.rate != null ? quote : rateOn(currency, docDate, 'mid');
  return {
    currency,
    rate: usable.rate ?? 1,
    rateType: usable.type,
    rateDate: docDate,
    source: rateSourceLabel(usable.type),
    provisional: false,
    isBase: false,
    changed: false,
    entered: false,
  };
}

/** A PO amount (its total, a line, a discount…) in the base currency. */
export const toPOBase = (po: PoFxFields, amount: number) => toBase(amount, poFx(po).rate);

/** The currency fields to stamp on a PO, with the rate taken on its PO date.
 *  A corporate rate falls back to mid-market when finance has none set. */
export function stampPoRate(
  currency: string,
  orderDate: string,
  rateType: RateType = DEFAULT_RATE_TYPE,
): { currency: string; exchangeRate: number; rateType: RateType; rateDate: string; rateEdited: false } {
  const code = currency.toUpperCase();
  const quote = rateOn(code, orderDate, rateType);
  const usable = quote.rate != null ? quote : rateOn(code, orderDate, 'mid');
  return { currency: code, exchangeRate: usable.rate ?? 1, rateType: usable.type, rateDate: orderDate.slice(0, 10), rateEdited: false };
}

/** Today's rate (mid-market) for a currency: the cart, before a PO exists. */
export const todayRate = (code: string) => rateOn(code, localTodayIso(), 'mid').rate ?? 1;

/** An amount in a currency, in base at today's mid-market rate. */
export const toBaseToday = (amount: number, code: string) => toBase(amount, todayRate(code));

/** Today's rate for a Money hover, before a PO exists (cart, item modal). */
export const todayFx = (code: string) => ({
  rate: todayRate(code),
  rateType: 'mid' as const,
  rateDate: localTodayIso(),
  source: RATE_PROVIDER,
  provisional: true,
});

/** An amount in `from`, in the PO's currency at the PO's rate (a vendor's
 *  quote added to, or edited on, a PO in another currency). */
export function toPOCurrency(amount: number, from: string, po: PoFxFields): number {
  const fx = poFx(po);
  if (from.toUpperCase() === fx.currency) return amount;
  const fromRate = rateOn(from, fx.rateDate, 'mid').rate ?? 1;
  return roundTo(fx.currency, amount * crossRate(fromRate, fx.rate));
}

/** The reverse: a PO amount in another currency (`to`), at the PO's rate. */
export function fromPOCurrency(amount: number, to: string, po: PoFxFields): number {
  const fx = poFx(po);
  if (to.toUpperCase() === fx.currency) return amount;
  const toRate = rateOn(to, fx.rateDate, 'mid').rate ?? 1;
  return roundTo(to, amount * crossRate(fx.rate, toRate));
}

/** Under an amount paid from an account in a third currency (Mahreen's copy, 25 Nov 2026). */
export const PAY_FROM_ESTIMATE_NOTE = "Estimate at today's rate. Your bank uses its own rate when you pay.";

/** Round to a currency's minor units (¥ has none, KWD has three). */
export function roundTo(code: string, value: number): number {
  const f = 10 ** currencyDecimals(code);
  return Math.round(value * f) / f;
}

/** One unit of `from` in `to`, through base, at the two rates given. */
export const crossRate = (fromRate: number, toRate: number) => (toRate > 0 ? fromRate / toRate : 1);

/* ── Paying from an account in a third currency (25 Nov 2026) ─────────
 * Nophil review item 7: a USD PO paid from 1075 · CAD Settlement moves money
 * CAD to USD, so that is the one rate the buyer needs, not USD to PKR and CAD
 * to PKR. It is an estimate at today's rate (the bank uses its own when it
 * pays): today's base rates of the two currencies, of the PO's rate type
 * (mid-market when finance has no corporate rate for one). Mixing the PO
 * date's rate with another currency's history gave rates no bank would
 * quote (1 USD = C$2.02 on an older PO). The base currency
 * then shows only as the base equivalent. An account in the base currency or
 * in the PO's own currency keeps the usual rows. */
export interface PayFromCross {
  /** The account's currency. */
  account: string;
  /** Account currency per 1 unit of the PO's currency. */
  rate: number;
  /** The PO total in the account's currency, rounded to its minor units. */
  amount: number;
  /** The rate sentence, written the way that reads best: "1 USD = C$1.3935 CAD",
   *  or "1 CAD = ₨199.8700 PKR" for a base-currency PO (rather than 1 PKR = 0.0050). */
  from: string;
  to: string;
  shown: number;
}

export function payFromCross(
  doc: { currency: string; rate: number; rateType: RateType; rateDate: string },
  accountCurrency: string,
  total: number,
): PayFromCross | null {
  const code = doc.currency.toUpperCase();
  const acct = accountCurrency.toUpperCase();
  if (isBaseCurrency(acct) || acct === code) return null;
  const today = new Date().toISOString().slice(0, 10);
  const todayRate = (c: string) => rateOn(c, today, doc.rateType).rate ?? rateOn(c, today, 'mid').rate;
  const docRate = isBaseCurrency(code) ? 1 : todayRate(code);
  const acctRate = todayRate(acct);
  if (!acctRate || acctRate <= 0 || !docRate || !(docRate > 0)) return null;
  const rate = crossRate(docRate, acctRate);
  const flip = rate < 0.1;
  return {
    account: acct,
    rate,
    amount: roundTo(acct, total * rate),
    from: flip ? acct : code,
    to: flip ? code : acct,
    shown: flip ? 1 / rate : rate,
  };
}

/* ── Pricing-rule amounts ─────────────────────────────────────────────
 * Pricing rules are in the base currency (Currency Touchpoints Map,
 * Partners 5–6, 24 Nov): a rule has no currency of its own; its flat
 * amounts per unit and its order-value limits are PKR. The rule book's
 * amounts written in USD were restated ×280, the spec's factor ($15 →
 * ₨4,200). On a PO in another currency a flat amount is converted to the
 * PO's currency at the PO's own rate (today's in the cart), and an order
 * value limit is checked in base (the PO's lines × its rate). This replaces
 * the earlier rule (USD amounts converted at the PO date's mid-market cross
 * rate), so changing only a PO's rate now changes what a flat amount comes to
 * in the PO's currency. The multiplier below turns a base amount into one in
 * the document's currency: 1 ÷ its rate. */
export const RULE_AMOUNT_CURRENCY = BASE_CURRENCY;

export function ruleAmountFactor(fx: { currency: string; rate?: number; rateDate: string }): number {
  if (isBaseCurrency(fx.currency)) return 1;
  const rate = fx.rate && fx.rate > 0 ? fx.rate : rateOn(fx.currency, fx.rateDate, 'mid').rate ?? 1;
  return rate > 0 ? 1 / rate : 1;
}

/** The same multiplier for a vendor group in the cart (today's rate). */
export const ruleAmountFactorToday = (code: string) =>
  ruleAmountFactor({ currency: code, rate: todayRate(code), rateDate: localTodayIso() });

/* ── A vendor's default currency (spec 4.2) ───────────────────────────
 * The partner record's default currency, carried over from the earlier
 * Purchase Orders touchpoint (catalogData's VENDOR_CURRENCIES there) so the
 * same vendor keeps the same currency. Procurement Planning's suppliers are
 * listed too (audit p. 10), by where each is based, so a planned PO opens in
 * the currency the planner shows its price in. A vendor not listed (Acme
 * Supply Co, the planner's primary) is a local one and trades in the base
 * currency. */
export const VENDOR_CURRENCIES: Record<string, string> = {
  // North American OEMs
  'General Motors (GM)': 'USD',
  'Ford Motor Company': 'USD',
  'Tesla, Inc.': 'USD',
  'Rivian Automotive': 'PKR', // trades in the base currency (25 Nov 2026)
  'Lucid Motors': 'USD',
  'Chrysler (Stellantis N.V.)': 'EUR',
  // Japanese OEMs
  'Toyota Technical Center (TTC)': 'JPY',
  'Honda Motor Co., Ltd. (USA)': 'JPY',
  'Nissan North America': 'PKR', // trades in the base currency (25 Nov 2026)
  // European OEMs
  'BMW of North America': 'EUR',
  // Tier-1 suppliers, extended network
  'Bosch Rexroth': 'EUR',
  'Continental AG': 'EUR',
  'ZF Friedrichshafen': 'EUR',
  'Valeo SA': 'EUR',
  'Denso Corporation': 'JPY',
  'Aisin Corporation': 'JPY',
  'Schaeffler Group': 'EUR',
  'BorgWarner Inc.': 'USD',
  'Dana Incorporated': 'USD',
  'Magna International': 'PKR', // trades in the base currency (25 Nov 2026)
  'Aptiv PLC': 'USD',
  'Hyundai Mobis': 'PKR', // trades in the base currency (25 Nov 2026)
  'Sensata Technologies': 'USD',
  'Eaton Corporation': 'USD',
  'Parker Hannifin': 'USD',
  'Cummins Inc.': 'USD',
  'Timken Company': 'USD',
  'SKF Group': 'EUR',
  'Flex-N-Gate': 'USD',
  // Procurement Planning's suppliers (plannerData.ts)
  'Globex Industrial (GI)': 'EUR',
  'Stark Industries (SI)': 'USD',
  'Wayne Enterprises (WE)': 'GBP',
  '3M Personal Safety': 'USD',
  'Akebono Brake (AB)': 'JPY',
  'Akebono Brake Industry': 'JPY',
  'Apple Inc.': 'USD',
  'Applied Industrial': 'USD',
  'Bosch': 'EUR',
  'Bosch Mobility': 'EUR',
  'Bosch Rexroth (BR)': 'EUR',
  'Bossard Group (BG)': 'CHF',
  'Brembo SpA (BS)': 'EUR',
  'Cardone': 'USD',
  'CDW': 'USD',
  'Delphi': 'USD',
  'Denso': 'JPY',
  'Denso Corp (DN)': 'JPY',
  'Donaldson Co (DC)': 'USD',
  'Eibach': 'EUR',
  'Fastenal': 'USD',
  'Federal-Mogul (FM)': 'USD',
  'Ferguson Supply': 'USD',
  'Figma, Inc.': 'USD',
  'Gates': 'USD',
  'GKN Driveline (GK)': 'GBP',
  'Grainger Industrial': 'USD',
  'Honeywell': 'USD',
  'KYB': 'JPY',
  'MAHLE Behr': 'EUR',
  'Mann+Hummel (MH)': 'EUR',
  'McMaster-Carr': 'USD',
  'Misumi USA': 'USD',
  'Molex LLC (ML)': 'USD',
  'Monroe': 'USD',
  'Moog': 'USD',
  'Motion Industries': 'USD',
  'MSC Industrial': 'USD',
  'Nexteer Auto (NA)': 'USD',
  'NTN Corp (NTN)': 'JPY',
  'Parker Hannifin (PH)': 'USD',
  'RS Components': 'GBP',
  'Sachs Performance (SP)': 'EUR',
  'SKF Group (SKF)': 'EUR',
  'TE Connectivity (TE)': 'USD',
  'WESCO International': 'USD',
  'Zoro': 'USD',
};

export function vendorCurrency(vendorName: string | null | undefined): string {
  if (!vendorName) return BASE_CURRENCY;
  const code = VENDOR_CURRENCIES[vendorName.trim()];
  return code && getCurrency(code) ? code : BASE_CURRENCY;
}
