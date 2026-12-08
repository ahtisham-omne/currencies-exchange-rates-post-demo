/* ── Which POs are in which currency (the seed) ───────────────────────
 * Kept apart from returnCurrency.ts, which reads the vendors, so the vendor
 * data can read it too (a vendor trading wholly in pounds says so) without
 * the two importing each other. */

/** Every PO of these vendors is in this currency, and so is the vendor's
 *  default (Vendor.currency). */
export const VENDOR_CURRENCY: Record<string, string> = {
  'V-01001': 'GBP', // Vantage Fabrication Works
  'V-01005': 'EUR', // Redstone Machining Co.
  'V-01013': 'GBP', // Arbor Precision Engineering
  'V-01023': 'EUR', // Oakmoor Transport
};

/** POs in a currency of their own. Crestwood Carriers trades in three:
 *  11151 and 11152 (received together on one document) in pounds, 11153 in
 *  euros, the rest in dollars, which is what Create New RMA step 4's rule is
 *  for. */
export const PO_CURRENCY: Record<string, string> = {
  '11151': 'GBP',
  '11152': 'GBP',
  '11153': 'EUR',
};

/** The rate type a PO was placed at, where it isn't mid-market (Company
 *  Setup's default). A return settles at today's rate of its PO's type
 *  (Currency Touchpoints Map, 2026-11-24: "Rate type follows the PO").
 *  Crestwood's pound orders are on finance's corporate rate, so RMA-01016
 *  opens on Corporate. */
export const PO_RATE_TYPE: Record<string, 'mid' | 'corporate'> = {
  '11151': 'corporate',
  '11152': 'corporate',
};

/** POs whose rate a user locked (Purchase Orders' "Lock rate", 3 Dec 2026):
 *  the receipt, the bill and a return from the PO all use the PO date's

 *  daily market rate (locked on the PO date, as Vendor Invoicing seeds it), so a return from one has no currency gain or loss
 *  (Mahreen's vendor returns pointers, 7 Dec 2026, point 13). Arbor's order
 *  11137 is locked, so RMA-01014 shows it. */
export const PO_RATE_LOCK: Record<string, { by: string; reason: string }> = {
  '11137': { by: 'Ahtisham Ahmad', reason: 'Rate fixed in vendor contract' },
};
