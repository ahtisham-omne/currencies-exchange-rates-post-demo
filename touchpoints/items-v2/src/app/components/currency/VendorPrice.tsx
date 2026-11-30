import * as React from 'react';
import { BASE_CURRENCY, isBaseCurrency } from '@/app/currency/currencies';
import { formatMoney } from '@/app/currency/money';
import type { VendorRate } from '@/app/currency/vendorFx';
import { RowMoney, useRowView } from './RowCurrencyView';

/* ── A vendor's price on the item's vendor list ───────────────────────
 * In the base currency, so vendors quoting in different currencies compare
 * at a glance (Currency Touchpoints Map, Items 2, 24 Nov 2026): "₨361,727.85
 * / km". A foreign vendor's price has the rate card on hover: the vendor's
 * own price in its currency, the base figure, and the rate it converts at
 * (the vendor's rate type, today). A base-currency vendor's price is plain.
 * On the column's "Show values as: Vendor currency" (25 Nov 2026) it shows in
 * the vendor's own currency instead, the base figure on hover (RowCurrencyView). */

/** The qualified vendor price hover's last line (Mahreen, 27 Nov 2026): the
 *  rate here is for comparing vendors; the PO picks its own. On this hover
 *  only, not on the Credit Limit, Last PO or Sales hovers. */
export const VENDOR_PRICE_NOTE = 'For reference only: the PO sets the rate it uses.';

export function VendorPrice({
  price,
  basePrice = null,
  fx,
  uom,
  className = '',
}: {
  /** In the vendor's currency; null where the vendor has no price in it. */
  price: number | null;
  /** The base price as entered on the vendor's Defined prices (30 Nov 2026). */
  basePrice?: number | null;
  fx: VendorRate;
  /** "m (Meter)" → "₨142,857.00 / m (Meter)". */
  uom?: string;
  className?: string;
}) {
  const isBase = isBaseCurrency(fx.currency);
  const view = useRowView();
  // An entered base price shows as it is: on the base view, or where the vendor
  // has no price in its own currency. Otherwise the vendor's price, converted.
  const showBase = basePrice != null && (view !== 'row' || price == null || isBase);
  return (
    <span className={`inline-flex min-w-0 truncate ${className}`}>
      <span className="truncate">
        {showBase ? (
          <span
            className="text-foreground font-medium tabular-nums"
            title={price != null && !isBase ? `${formatMoney(price, fx.currency)} in ${fx.currency}, the vendor's own price` : undefined}
          >
            {formatMoney(basePrice, BASE_CURRENCY)}
          </span>
        ) : price != null ? (
          <RowMoney value={price} currency={fx.currency} fx={isBase ? null : fx} className="text-foreground font-medium" note={VENDOR_PRICE_NOTE} />
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
        {uom && <span className="text-muted-foreground"> / {uom}</span>}
      </span>
    </span>
  );
}
