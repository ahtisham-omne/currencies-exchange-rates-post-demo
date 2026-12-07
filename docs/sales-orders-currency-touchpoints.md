# Sales Orders: currency & exchange-rate touchpoints

> **27 Nov 2026:** "Mid-market" is now the **daily market rate** everywhere (Eli's ruling, 26 Nov 2026: one rate per currency per day, read once a day from Open Exchange Rates and fixed for that date). This record uses the new name; the code keeps the identifier `mid`. Mahreen's design changes of the same day are in [currency-review-27-nov-plan.md](currency-review-27-nov-plan.md).

Sales Orders was redesigned. The new app comes from [`ahtisham-omne/Sales-Order-V5`](https://github.com/ahtisham-omne/Sales-Order-V5), at commit `a3a5940` (5 Nov 2026). This record does three things:

1. Lists the currency touchpoints the earlier Sales Orders touchpoint had (§1).
2. Maps each one onto the redesign (§2).
3. Says where everything is defined now (§3–§6), including the base-currency view, the toggle, the currency configuration and the version rate choice brought back afterwards (§3a), and the Currency Touchpoints Map's changes, which removed the toggle again (§3c).

The redesign replaced the earlier touchpoint in `touchpoints/sales-order` as a squashed git subtree. The slug, port (8103) and mount (`/sales`) are unchanged.

Sources:

- *Currencies & Exchange Rates: where each module changes* (design touchpoint audit, 4 Nov 2026), Sales Orders, pages 13–14: "Inherits currency and rate from the quote, or from the customer when created directly." Five changes, from spec 4.3 and 4.4.
- *Currency & Exchange Rates Functional Spec v1.1*, sections 4.3 and 4.4 (as the audit cites them).

## 1. The earlier touchpoint (what it had, where)

The earlier touchpoint came from `ahtisham-omne/currency-exchange-rate-sales-order-touchpoint`, at commit `0ce0cf2`. It was a Lovable remix of `Sales-Order-V5` at `1da34e1` (30 Apr 2026). The currency work itself was commits `e75d127`, `bdd2a14` and `0ce0cf2`. Paths are as of commit `440df75` in this repo, under `touchpoints/sales-order/src/app/`.

| Touchpoint | Where it was | What it did |
|---|---|---|
| Currency library | `data/currencyLibrary.ts`, `data/rateDateFormat.ts` | Its own ISO list, Market and Corporate snapshots, base PKR |
| Rate context | `context/RateContext.tsx` | A global Market / Corporate switch |
| Money with hover | `components/ui/CurrencyAmount.tsx`, `currency/OrderMoney.tsx`, `MoneyConvertTooltip.tsx`, `formatOrderMoney.ts`, `CurrencyFlag.tsx` | Amounts with a light hover giving the other currency and the rate |
| Order currency config | `currency/OrderCurrencyConfigModal.tsx`, `OrderCurrencyPicker.tsx`, `MarketCorporateToggle.tsx` | Currency and rate type per order; "Customer Pays" |
| Rate KPIs | `currency/MarketRateKpiCard.tsx`, `RateKpiValue.tsx`, `InsightsPanel.tsx` | Daily market rate Rate and Corporate Rate cards in Performance Insights |
| Listing | `SOList.tsx`, `SOColumnHeaderMenu.tsx` | Base ↔ Customer switch on Order Value, Invoiced Amount and Payments Made |
| SO detail | `SODetail.tsx`, `SOSidebar.tsx`, `SOLineGrid.tsx`, `VersionHistoryTab.tsx`, `VersionHistoryModal.tsx`, `LinkedTransactionsTab.tsx`, `InvoicingTab.tsx`, `SourcingProductionTab.tsx` | A page-wide base/customer view; Order Summary with "Customer pays in" and "Base equivalent" rows and a Locked chip; revert with "Restore locked rate" or "Refresh to today's rate" |
| Create SO | `CreateSOModal.tsx`, `CreateSOStep2.tsx` | Line items in base PKR with the hover |
| Duplicate, print | `DuplicateSOModal.tsx`, `SendToCustomerModal.tsx` | A duplicate flow; a print-currency picker with an FX footer |
| Data | `store.tsx` | The first order in PKR, the rest in USD |

## 2. Mapping onto the redesign

Paths are under `touchpoints/sales-order/src/app/`.

| Earlier touchpoint | In the redesign | Notes |
|---|---|---|
| Currency library, rate snapshots | `currency/currencies.ts`, `rates.ts`, `money.ts` | The same files as the other modules: the module's Currency Library, its daily market rate history (same seeds, last sync Apr 10, 2026) and its corporate rates |
| Rate context (global switch) | Dropped | The rate type is per order now (spec 4.3), in Order Summary |
| Money with hover | `components/currency/Money.tsx`, `DocCurrency.tsx`, `docCurrencyContext.ts`, `SODocCurrency.tsx` | As in Purchase Orders. The SO page puts its currency, rate and view in `DocCurrencyProvider`, so rows, hover cards and modals show base or the customer's currency (§3a) |
| Order currency config modal | `components/currency/SOCurrencyConfig.tsx` `SOCurrencyConfigDialog` | Brought back (§3a), from the header's Currency button and the CURRENCY card's View configuration. It hosts the redesign's picker, rate type and corporate rate, and its convert confirmation (`SOCurrencyFields.tsx`), which first replaced it inline in Order Summary |
| Rate KPI cards | Dropped | The audit asks for revenue in base, labelled; rates live in Currency & Exchange Rates |
| Base ↔ Customer switches | `components/currency/SOCurrencyHeaderControls.tsx` | Brought back on the SO page (§3a): Base Currency (the default) or Customer Currency, for the whole order. Removed again on 24 Nov (§3c): the header has a currency tag and the Currency button, and the order is always in base. The listing has no switch; its amounts are in base (§3, item 2) |
| SO detail | `SOSidebar.tsx`, `SOLineGrid.tsx`, `InvoicingTab.tsx` `InvoiceSidebarSummary`, `components/currency/SOCurrencyConfig.tsx` `SOCurrencySummary` | Every amount in base by default, the customer's on hover (§3a). Order Summary ends with the CURRENCY card: Customer pays / You receive / Base equivalent, the rate(s), the rate type and a Locked chip |
| Version revert rate choice | `components/currency/VersionRateChoice.tsx`, `AutoVersionConfirmModal.tsx`, `VersionHistoryModal.tsx`, `store.tsx` | Brought back (§3a) in Purchase Orders' words, "Use locked rate from V{n}" or "Apply current rate", when a version is started and when one is reverted to |
| Create SO | `CreateSOModal.tsx`, `CreateSOStep2.tsx` | The new order is in the customer's currency; catalog prices convert into it at today's rate. Shown in base, the customer's amount on hover (§3a) |
| Duplicate, print | `duplicateSO.ts`, `PrintSalesOrder.tsx`, `SendToCustomerModal.tsx`, `soDocumentData.ts`, `shared/pdfDocument.tsx` | A duplicate for the same customer keeps the currency; for another customer it opens in that customer's currency, prices converted. Either way it takes today's rate. The document prints in the order's currency |
| Data | `store.tsx` `inCustomerCurrency`, `currency/soFx.ts` `CUSTOMER_CURRENCIES` | §5 |
| Embedding | `src/embedding.ts`, `routes.tsx`, `components/so/AppLayout.tsx`, `AppSidebar.tsx` | §6 |

## 3. The audit's 5 changes (pp. 13–14) and where they are

| # | Change | Where |
|---|---|---|
| 1 | Listing: Total Projected Revenue converted to base before summing, labelled | `SOList.tsx` `stats` / `insightCardData`: each order's grand total in PKR at its own rate (`toSOBase`), then added up. The same for Average Order Value, Open Order Value, Revenue at Risk, Pipeline Value and Cleared Value. "In PKR · base currency" pill beside Performance Insights (`components/currency/BaseCurrencyNote.tsx`) |
| 2 | Listing: Order Value, Invoiced Amount, Payments Made in each order's currency | Since §3a, in PKR: `SOList.tsx` cells with `BaseMoney`, each order at its own rate, the order's own amount, the rate and its type on hover. The Currency column shows the flag. Sorting by Order Value and the value-range filter compare PKR (`SOFilterBar.tsx` labels the range PKR). The board's cards (`SOKanbanBoard.tsx`) are the same |
| 3 | Order Summary: currency selector and rate | Since §3a, the CURRENCY card in Order Summary and the Currency Configuration (`SOCurrencyConfig.tsx`), which uses the picker, rate-type toggle and confirmation from `SOCurrencyFields.tsx`. The currency comes from the quote or the customer's default and can be changed while the order is a Draft: a confirmation shows the rate, the cross rate and the totals before and after; confirming converts every line and freight charge (`so/soCurrency.ts` `withSOCurrency`) and the fixed one-time adjustments (`handleCurrencyChange`), and logs it in Activity. The confirmation's totals are worked out the way the order will be (flat USD rule amounts at the new cross rate). The daily market rate is read-only; Corporate is editable, with a reset to finance's rate. Changing a Draft's Requested On date re-takes the rate on the new date, unless a corporate rate was typed. Locked once the order leaves Draft |
| 4 | Invoiced, Paid, Outstanding in the order currency | `InvoicingTab.tsx` `InvoiceSidebarSummary`, through `DocMoney`: in base by default with the order's amount on hover, or in the order's currency with the toggle (§3a). Paid notes that a payment settled at another rate is where realized FX gain or loss comes from (Customer Payments books it) |
| 5 | Price per unit uses $ | `SOLineGrid.tsx` `PriceCapsule`: the shown currency's symbol or code and minor unit (¥ has none); line totals, the price breakdown hover, the line configurator (`quote-creation/LineItemConfigModal.tsx`) and the price-scope modal follow. The configurator's own price input stays in the order's currency, labelled with its code |

## 3a. Base currency first, the toggle, the configuration and version rates (18 Nov 2026)

Asked for after the audit's changes, as for Purchase Orders ("In POs, the prices should always be in the base currency. And on the hover, it should show vendor currency if different. Add the toggle and currency configuration for PO. … add these for versioning"), with "Same pointers for Sales Orders & Quotes". This brings back the earlier touchpoint's model (§1) on the redesign's data, which is unchanged: an order's amounts are still kept in its currency with a rate to base, so what changes is what's shown. Paths are under `touchpoints/sales-order/src/app/`.

- **Base by default.** Every amount on the order is shown in PKR, the customer's amount and the rate in the hover (`components/currency/Money.tsx` `BaseMoney` / `BaseMoneyCard`: the base currency on top, "In PKR", "Customer currency", the rate, its type and day). On the SO page the rate is the order's; creating an order uses today's. The view sits on the document-currency context (`docCurrencyContext.ts` `view`, `docInBase`, `useDocView`, `useDocMoney`, `useDocWhole`, `useDocOtherText`, `useDesignMoney`; `DocCurrency.tsx` `DocMoney`; `useRuleMoney.ts` `money` / `baseText`), so line rows, Order Summary, invoicing, linked documents, hover cards, the rule, adjustment and freight modals, the line configurator and the release, cancel and archive confirmations all follow it.
- **The toggle and the Currency button.** The SO header has Base Currency | Customer Currency (only on an order in a foreign currency) and a Currency button, before the Full Screen and Actions buttons (`components/currency/SOCurrencyHeaderControls.tsx`, placed in `SODetail.tsx`). The view is kept per order for the session (`components/currency/soView.ts`) and is never an edit or a version change.
- **Prices typed in the shown currency.** In base view the price-per-unit capsule takes PKR; the price is converted at the order's rate and rounded to the order currency's minor unit (`SOLineGrid.tsx` `PriceCapsule`). An untouched input keeps the stored price. Line totals and the price breakdown hover are in the shown currency, with the other one under the breakdown's Total.
- **Order Summary** keeps the Grand Total in the shown currency (the other one on hover and in the caption) and, after the breakdown, the CURRENCY card (`SOCurrencyConfig.tsx` `SOCurrencySummary`): the rate-type chip, a Locked chip once the order leaves Draft, Customer pays / You receive / Base equivalent, the rate(s) and View configuration.
- **Currency Configuration** (`SOCurrencyConfig.tsx` `SOCurrencyConfigDialog`, rendered by `SOSidebar.tsx`): Customer pays (the order's currency; changing it converts every line, through the same confirmation as before), You receive (the settlement currency, PKR unless set; `SalesOrder.settlementCurrency`), the rate type and a corporate rate that can be changed with a reset to finance's, the rate cards, the amber lock note, and Reset to default. As the inline fields were, it can be changed while the order is a Draft and is read-only (Locked) after; a change is logged in Activity.
- **Versions.** Starting a version (`AutoVersionConfirmModal.tsx`, from a material change on a Released, Partially Shipped or Partially Cancelled order, "Edit as V{n}", and reverts from the Versions tab and the version dropdown) and reverting from the listing's or board's Version History (`VersionHistoryModal.tsx`) ask, on a foreign order, "Use locked rate from V{n}" or "Apply current rate" (`components/currency/VersionRateChoice.tsx`). Applying it restamps the order with today's rate of its type (`so/soCurrency.ts` `currentRateFor` / `withCurrentRate`; `store.tsx` `createVersionDraft` / `revertToVersion` take the choice) and logs an "Exchange rate Changed" entry in Activity; the customer's amounts don't move, the base totals do. Each version records the rate it took (`SOVersion` currency fields, `stampVersionRate`), so a revert with the locked rate restores V{n}'s (`versionRateFields`). The Versions tab and the Version History dialog show base at each version's own rate, or the order's currency when the page is toggled; compare adds an Exchange rate row.
- **Outside the SO page** amounts are base at the order's rate: the listing's Order Value, Invoiced Amount and Payments Made, the board's cards, the bulk release and submit modals, and modals opened from a row (wrapped in `SODocCurrency`). Creating an order shows catalog prices, line totals and the subtotal in base at today's rate, the customer's figure on hover and under the subtotal (`CreateSOStep2.tsx`). The listing's totals were already in base and are unchanged.
- **Not changed:** the printed order and its PDF (`PrintSalesOrder.tsx`, `SendToCustomerModal.tsx`, `soDocumentData.ts`) stay in the order's currency, the customer's document; so do the export file, the import preview, the change notes in version history and Activity (what the order recorded), and inputs labelled with the order's currency (one-time adjustment amounts, freight, the configurator's price).

## 3b. Configuration copy, version rates and orders from a quote (20 Nov 2026)

Mahreen's changes to the Currencies & Exchange Rates file (as for Quotes, with "order" for "quote"):

- **Price hovers before an order.** The orange line "Not on an order yet; an order takes the rate on its order date." is gone (`components/currency/Money.tsx`).
- **Currency Configuration copy** (`SOCurrencyConfig.tsx`): "Applies to order {n} only. The customer's default currency (USD) doesn't change."; "Defaults to the customer's currency. Changing it converts every line at the order date's rate."; "The currency you receive payment in. Defaults to your base currency."; "The rate is set on the order date and locks once the order leaves Draft, so the total doesn't move with the market. New versions keep it unless you switch to today's rate."
- **Version rates** (`components/currency/VersionRateChoice.tsx`): each option names its rate, "Daily market rate · 1 USD = 278.5200 PKR · Nov 19, 2026", then the base total. "Apply current rate" has a Daily market rate | Corporate rate switch when a corporate rate is set for the currency today, starting on the order's own type. The choice carries the type (`VersionRateChoice` is `"locked" | "current-mid" | "current-corporate"`, `todaysRateType` in `so/soCurrency.ts`), and `currentRateFor(so, type)` / `withCurrentRate(so, type)` (from `store.tsx` `createVersionDraft` / `revertToVersion`) stamp today's rate of that type.
- **Orders from a quote** (`sourceQuoteRef`) keep the quote's currency configuration. Their Currency Configuration is locked from the start, with "From quote {ref}. The order keeps the quote's currency configuration.", "From quote {ref}" under You receive, "Rate on {date}, from quote {ref}" on the rate card and an amber note that the rate comes from the quote. The CURRENCY card shows Locked with the same reason. The seeded orders' quote refs aren't quotes in the Quotes app, so their currency and rate stand in for the quote's. New versions can still take today's rate. (Changed on 24 Nov, §3c: a Draft from a quote is unlocked.)

## 3c. Currency Touchpoints Map (24 Nov 2026)

The product team's *Currency Touchpoints Map*, "Quote to sales order" (1: converting a quote, done in Quotes; 2: the sales order after conversion), and its pricing-rule items, which apply to every module with its own copy of the rules. Where it differs from an earlier decision the map wins; the conflicts are listed at the end. The map's figures (SO-000-112, $14,280.00, 276.1000) are illustrations: the demo keeps its own orders and rates. Paths are under `touchpoints/sales-order/src/app/`.

- **No toggle; a currency tag in the header.** The Base Currency | Customer Currency toggle is gone and the order is always shown in base, the customer's amount and the rate on hover. `so/SODetail.tsx` pins the view (`soView = "base"`) and keeps the `DocCurrencyProvider` plumbing; `components/currency/soView.ts` is removed. Line 1 of the header, after the state pills, reads "from Q-… · {customer} [USD]" (`components/currency/SOCurrencyHeaderControls.tsx` `SOHeaderCustomer`): the quote the order came from, the customer and, on an order in a foreign currency, its `CurrencyPill`. A PKR order gets no tag. The Currency button stays where it was, before Full Screen and Actions (`SOCurrencyHeaderControls`).
- **Listing and board.** A foreign-currency order carries the same tag after the customer's name (`so/SOList.tsx` Customer cell, `so/SOKanbanBoard.tsx` card). Its amounts were already in base with the hover; PKR orders stay plain.
- **Order Summary.** Subtotal, Pricing Rules Applied and One-Time Discounts/Premiums now have the hover the Grand Total and the invoice rows have (`so/SOSidebar.tsx`, `DocMoney`). The CURRENCY block (`components/currency/SOCurrencyConfig.tsx` `SOCurrencySummary`): the rate-type chip and a lock chip that is always there on a foreign order, Unlocked (amber, `LockOpen`) on a Draft and Locked (green) once confirmed, its tooltip saying when it locks; Customer pays / You receive (always, in the account's currency) / Base equivalent (only when the account isn't in base); a hairline, then "Rate · 1 USD = ₨278.5200 PKR"; View configuration. A PKR order keeps Customer pays and "PKR is the base currency, so there's no conversion."
- **"You receive" is an account.** `currency/companyAccounts.ts` copies the Vendor Invoicing `PAY_FROM_ACCOUNTS` entries the map names, with the same ids: 1010 JPMorgan Operating, 1020 Corporate Checking, 1030 AP Disbursements and 1000 Petty Cash Drawer in PKR; 1040 Global FX Settlement (USD), 1050 EUR, 1060 GBP and 1070 AED Settlement. An order is received into one in PKR or in its own currency (`eligibleAccounts`); the default is 1010. The choice is `SalesOrder.payToAccount`, and `settlementCurrency` is that account's currency (`so/soCurrency.ts` `soReceiveAccount`, `withSOCurrency`, `soRateFields`). An order saved with a bare "You receive" currency resolves to the first account in that currency when it can take it, else 1010 (`resolveReceiveAccount`). Versions record the account with the rate (`SOVersion.payToAccount`, `versionRateFields`); a duplicate for the same customer keeps it (`so/duplicateSO.ts`). CAD and JPY orders have no account in their currency, so they are received in PKR.
- **Currency Configuration** (`SOCurrencyConfig.tsx` `SOCurrencyConfigDialog`, the order number beside the title): Customer pays (the amount and the currency, read-only on an order from a quote); You receive ("≈ ₨…" when the account is in base, the order's amount when it is in the order's currency, with "Base equivalent ≈ ₨… PKR" under it) and the account picker (`components/currency/SOCurrencyFields.tsx` `AccountPicker`: flag, account, currency code); Rate (Daily market rate | Corporate rate, the rate card with "Nov 23, 2026 · order date", or "· from quote Q-…", then the lock chip and "locks when the order is confirmed", or "since the order was confirmed"). The amber note is gone; the lock line says the same. Picking another currency drops an account in the old one for 1010. The previewed total follows the rate as well as the currency, since fixed rule amounts do (below). Activity logs an account change as "You receive: 1010 · JPMorgan Operating → 1040 · Global FX Settlement" (`SOSidebar.tsx` `handleCurrencyChange`).
- **Locking.** Draft: unlocked. Confirmed, i.e. any status after Draft (submitted for review, released, shipped, …): locked. That is the point the configuration already turned read-only, so the edit guard and the version prompts are unchanged (`so/soCurrency.ts` `soRateLocked`, `soLockTitle`, `SO_LOCK_EVENT`).
- **Orders from a quote.** They start with the quote's currency, rate, rate type and pay-to account. The currency stays fixed; as a Draft the rate type, a corporate rate and the account can change, and they lock when the order is confirmed (until now such an order was locked from the start). `so/store.tsx` `createSO` reads what a conversion hands over, defensively: `payToAccount` (or a bare `settlementCurrency`), and the rate choice as `rateChoice` or `quoteRateChoice` ("quote" keeps the quote's rate, "today" takes today's of the same type; `SOFromQuoteFields`). Nothing hands it over yet: the Quotes app has no route into this one (its Convert to Sales Order stays in Quotes), so the seeded quote refs stand in. Changing a from-quote Draft's Requested On date no longer re-takes the rate, so the quote's rate stays (`SOSidebar.tsx`).
- **Version rate choice** in the map's words (`components/currency/VersionRateChoice.tsx`): "Keep version {n}'s rate" / "Use today's rate" and "Keep version {n}'s rate or use today's?", each with its rate; today's keeps its Daily market rate | Corporate rate switch.
- **Pricing rules in base.** A rule has no currency of its own: fixed amounts and value thresholds are PKR (`currency/soFx.ts` `RULE_AMOUNT_CURRENCY = BASE_CURRENCY`). A fixed amount converts to the order's currency at the order's own rate (`ruleAmountFactor(fx)` is 1 / rate), so it follows the order's rate type; it was USD at the order date's daily market rate cross rate. Seeded amounts written in USD are restated at the map's ×280 (`RULE_USD_RESTATE_FACTOR`): "Lighting Package Volume" is ₨56,000 off per lightbar (was $200; `so/pricingRulesData.ts`), and the library's templates and seeded rules (`so/PricingRulesLibrary.tsx`) read ₨210,000 / ₨700,000 / ₨840,000 / ₨2,800,000 where they read $750 / $2,500 / $3,000 / $10,000. The create form shows "Currency  PKR · base currency  locked" read-only, labels Amount (PKR) and Min/Max Order Value (PKR) with a ₨ prefix, and swaps the Value-Based "$" icon for a banknote. Rule chips read "₨56,000.00 (≈ $201.06)" (`components/currency/useRuleMoney.ts`). The line configurator works a fixed rule out as an amount per unit rather than a percentage, shown "₨56,000/unit" (`quote-creation/LineItemConfigModal.tsx` `ruleLineAmount`), and the library and the manage modal read "₨…" tiers as fixed amounts (`pricingRulesData.ts` `isFixedAmountText`). Percentages and quantity tiers don't change. The SO rule book has only quantity tiers, so no value threshold is checked on an order; the library's value-based templates are display only.
- **Printed order.** It prints in the order's currency, the total labelled with the code, "Total (USD)", and "All amounts in United States Dollars (USD)." under it (`so/soDocumentData.ts` `docCurrencyLabels`, used by `so/PrintSalesOrder.tsx`, the `so/SendToCustomerModal.tsx` preview and `components/shared/pdfDocument.tsx`). The name comes from the currency list ("United States Dollar"), so it reads "United States Dollars" where the map writes "US Dollars".

**Conflicts with earlier decisions (the map wins):**

- §3a: the toggle and the Customer Currency view are gone; the page is always in base.
- §3b (Mahreen, 20 Nov): an order from a quote was locked from the start; now its Draft is unlocked apart from the currency. The amber note ("The rate is set on the order date and locks once the order leaves Draft …") gives way to the map's lock line. The version choice was "Use locked rate from V{n}" / "Apply current rate".
- §5: "You receive" was any currency; now it is an account in PKR or the order's currency. Fixed rule amounts were USD at the daily market rate cross rate, so changing only the rate never moved the total; now they are PKR at the order's rate, so a new rate (a type switch, a typed corporate rate, today's rate on a version) moves what the customer pays on an order with a fixed-amount rule.

## 4. Shared currency code

| File | What it holds |
|---|---|
| `currency/currencies.ts`, `rates.ts`, `money.ts` | As in the other modules |
| `currency/soFx.ts` | `soFx` (an order's currency and rate), `stampSoRate`, `toSOBase`, `convertOn`, `todayFx`, `ruleAmountFactor` (base rule amounts at the order's rate, §3c), `RULE_AMOUNT_CURRENCY`, `RULE_USD_RESTATE_FACTOR`, `CUSTOMER_CURRENCIES` / `customerCurrency`, `isoDay` (SO dates are `YYYY/MM/DD`) |
| `currency/companyAccounts.ts` | The bank and cash accounts "You receive" picks from (§3c): `COMPANY_ACCOUNTS`, `eligibleAccounts`, `resolveReceiveAccount`, `DEFAULT_ACCOUNT_ID` |
| `components/so/soCurrency.ts` | `withSOCurrency`: the fields an order changes to when its currency, rate or "You receive" changes; `soReceiveAccount`, `soRateFields`, `describeRateChange`; when the rate locks: `soRateLocked`, `soLockTitle`, `SO_LOCK_EVENT`; the version rate: `VersionRateChoice`, `currentRateFor`, `withCurrentRate`, `stampVersionRate`, `versionRateFields` |
| `components/so/soMoney.ts` | `formatWhole` (Order Summary's whole amounts), `txInOrderCurrency`, `itemListPrice` (an item master price in base, as Items keeps it), `restateDesign` / `restateDesignText` |
| `components/currency/Money.tsx`, `CurrencyChip.tsx`, `FlagImage.tsx`, `BaseCurrencyNote.tsx` | Money with its rate hover; flags; the base-currency pill |
| `components/currency/DocCurrency.tsx`, `docCurrencyContext.ts`, `SODocCurrency.tsx` | The order's currency, rate and view for everything the SO page, or a modal opened from the listing, renders: `DocMoney`, `useDocView`, `useDocMoney`, `useDocWhole`, `useDocOtherText`, `useDesignMoney` |
| `components/currency/SOCurrencyHeaderControls.tsx` | The header's "from Q-… · customer [USD]" (`SOHeaderCustomer`) and Currency button. The Base Currency \| Customer Currency toggle and `soView.ts` were removed on 24 Nov (§3c) |
| `components/currency/SOCurrencyConfig.tsx` | Order Summary's CURRENCY block, the Unlocked / Locked chip (`LockChip`) and the Currency Configuration dialog |
| `components/currency/SOCurrencyFields.tsx` | The currency picker, the pay-to account picker (`AccountPicker`), the Daily market rate \| Corporate toggle and the convert confirmation the configuration uses. Its inline Order Summary fields (`SOCurrencyFields`) are no longer on the page |
| `components/currency/VersionRateChoice.tsx` | "Keep version {n}'s rate" / "Use today's rate" and `versionRateOptions` |
| `components/currency/useRuleMoney.ts` | Pricing-rule tiers in money: "₨56,000.00 (≈ $201.06)" |
| `components/so/soDocumentData.ts` `docCurrencyLabels` | The printed order's "Total (USD)" and "All amounts in … (USD)." |

## 5. Data decisions

- **Customer currencies.** The design's customers are all US agencies, priced in USD. Six are seeded with another default currency so the listing shows orders in different currencies (`soFx.ts` `CUSTOMER_CURRENCIES`): Lakewood Community Hospital EUR, Summit Regional Medical Center GBP, Pacific Northwest Ambulance CAD, Heartland Air Ambulance AED, Coastal Search & Rescue JPY, and Valley Health Systems PKR (the base currency). Any other customer trades in USD. Change the map to change the demo.
- **Seeded orders** in another currency are restated once at the daily market rate on their order date (`store.tsx` `inCustomerCurrency`): line prices, freight, the order total, linked documents and the total quoted in the generated description. Each order is stamped with that rate. USD orders keep the design's numbers, so SO-000-000-000 matches the audit's screenshot ($132,186).
- **New orders** take the customer's currency and the daily market rate on the order date (`stampSoRate`); an order made from a quote with a rate keeps the quote's currency and rate (`createSO`), and its configuration is locked to the quote's (§3b). Catalog list prices, written in USD, convert at the same rate.
- **Pricing-rule flat amounts** ("$200 off per lightbar") stay written in USD, as Partners and Purchase Orders treat them, and convert at the daily market rate cross rate on the order's rate date (`ruleAmountFactor`), not at the order's own rate, so changing only the rate never changes the total. The rule library's create form labels its amounts USD. *Superseded on 24 Nov (§3c): rules are in PKR, restated ×280 (₨56,000 off per lightbar), and a fixed amount converts at the order's own rate.*
- **Demo seeds written in USD** (one-time adjustments, the mock version history and change notes, the insights catalog samples, customer revenue in the hover card) are restated in the order's, customer's or base currency where they show.
- **One-time adjustments** live on the SO page, not the order record (the design's model), so a reopened demo order re-seeds them, restated in its currency. An imported order's adjustments are kept in the new currency when its currency changes.
- **Linked documents** keep their own currency when it differs (a document raised before the order's currency changed); totals convert them into the order's.
- **You receive** (`SalesOrder.settlementCurrency`) is PKR unless set in the Currency Configuration. A duplicate for the same customer keeps it; for another customer it starts from PKR. *Since 24 Nov (§3c) it is an account, `SalesOrder.payToAccount` (1010 by default), in PKR or the order's currency; `settlementCurrency` follows it.*
- **Version rates.** A version records the currency and rate it took when it is started, reverted to or left (`SOVersion` currency fields). Seeded versions have none and read the order's. A duplicate with all versions drops them, since the copy takes today's rate.
- **Import and export** carry each order's currency. An imported order with no currency takes its customer's default.

## 6. Running inside the shell

As for Partners and Purchase Orders, it lives in `src/embedding.ts`:

- The router basename is set in `routes.tsx`, and plain in-app link clicks go through the router.
- `components/so/AppLayout.tsx` hides the app's own sidebar and moves the Sales View / Approver View toggle into the header (`AppSidebar.tsx` `PersonaToggle`).
- New tabs open the shell's page, except the Partner Management tab (`openPartnerTab`, `/partners?…`), which posts its result back to the window that opened it and so opens this app's own page.
- `touchpoints/touchpoints.json` points at the new repo. The shell's Sales links (`/sales/sales-orders`, …) are unchanged.

## 7. Not in this step

- **Quotes** are their own touchpoint (audit pp. 11–12). "A converted quote keeps its currency and rate" is honoured by `createSO` when a quote's currency and rate are passed; the redesign has no convert-from-quote flow of its own.
- **Carrier rate cards** (`ShipmentMethodModal.tsx` carrier methods, "$45.00") are carriers' tariffs, not the order's freight charge. They keep `$`. The freight charged to the customer is in the order's currency.
- **Sourcing & Procurement** (`SourcingProductionTab.tsx`) lists purchase orders to vendors; those are Purchase Orders' amounts. They keep `$`.
- **The rule book** (`PricingRulesLibrary.tsx`, `pricingRulesData.ts`) is written in USD; its cards keep `$`, which is USD. *Since 24 Nov (§3c) it is in PKR, ₨. Customers' credit limits in the library's partner lists still read `$`; they are partner data, not rule amounts.*
- **Unused design code** keeps `$`: the legacy Invoicing tab (the redesign shows "coming soon"), `LineEditDrawer.tsx`, `CreatePricingRuleModal.tsx`.
- **The outdated-configuration demo** (`data/outdatedConfigs.ts`) quotes a USD customer's credit limit in `$`.
- **Gaps in the design itself:** the listing's Order Value comes from `summarizeSO`, which leaves out rules and one-time adjustments, so it differs from Order Summary's Grand Total for the same order. The sidebar's mock invoices also show on new orders.
- **Upstream baseline:** `tsc` reports 32 errors, all in the design's own code; the one test passes. Both are the same in `Sales-Order-V5` itself.

## Feedback of 3 Dec 2026

The product owner's feedback on Sales Orders. Paths are under `touchpoints/sales-order/src/app/`.

**Rate lock (new data).** An order carries `SalesOrder.rateLock?: { locked, by, at, reason, attachments?, fromQuote? }` (`components/currency/rateLock.ts` `SORateLock`) and, on an order from a quote, `quoteRate: "quote" | "today"` (whether converting kept the quote's rate). A locked rate is the one the invoice takes; unlocked, the invoice takes the daily market rate on its posting date. Base-currency orders have no lock. Every lock or unlock is an Activity entry ("Exchange rate Locked" / "Exchange rate Unlocked", with who, when, why and the number of attachments). The Activity tab itself is still the design's "Coming soon", so the entries are on the record only, as Change rate's are.

| Feedback | Status | Where |
|---|---|---|
| Done: converting an unlocked quote, today's rate by default, keeping the quote's warns | Convert dialog is the Quotes app's. On this side an order from a quote now says where its rate came from: a "From quote" tag on the Exchange rate row (hover "From quote QT-1042" and the quote's rate and day), "· from quote QT-1042" (or "· today's rate when quote … was converted") under the rate card in Currency configuration, and the rate chip's hover | `SOCurrencyConfig.tsx` `FromQuoteTag`, `RateOriginTag`, `rateTip`, `rateDay`; `store.tsx` `buildSalesOrder` (`quoteRate`) |
| Done: a locked quote passes its rate on with no choice | Built. `QuoteConversion.rateLock?: { by, at, reason }` (same field as the Quotes app's); with it the order takes the quote's rate whatever `rateChoice` says and starts locked, `fromQuote` = the quote number | `so/quoteConversions.ts`, `store.tsx` `buildSalesOrder` |
| Done: an order created directly can be locked | Built. "Lock this rate" on the create screen's Add Line Items step (foreign currency only), with today's rate and a required Reason; Create SO is stopped with "Enter a reason to lock the rate." until one is given | `components/currency/CreateRateLock.tsx`, `so/CreateSOModal.tsx` (`rateLock` on `SOCreationPayload`), `so/SOList.tsx` `createSO` call |
| Done: "Rate locked" tag on the Exchange rate row, who/when/why on hover, naming the quote | Built. "Locked on quote QT-1042 by Sarah Chen on Nov 20, 2026. Reason: …" or "Locked by … on … Reason: …" | `SOCurrencyConfig.tsx` `RateLockedTag` (Order Summary's Currency information, Currency configuration, Create invoice) |
| Done: list column tooltips | Built, on an info icon after the header name, wording exact; the base column header now reads "Base equivalent". Base currency from the kit (`BASE_CURRENCY`) | `so/SOList.tsx` `HEADER_TIPS`, `HeaderTip` (both table headers) |
| Change: lock or unlock until the first invoice posts | Built. Currency configuration has a "Rate lock" section: "Lock this rate" checkbox, Reason (required) and Attachments (optional) when it changes, the current lock's sentence. It works on a confirmed order too (the rest of the dialog stays read-only; Save shows for the lock). While locked, the rate and the currency can't change ("Unlock the rate to change it."). After an invoice posts: read-only, "The rate is locked. Invoice INV-… has posted, so the rate lock can't change now." A locked Draft keeps its rate when Requested On changes | `SOCurrencyConfig.tsx` `SOCurrencyConfigDialog`; `SOSidebar.tsx` `handleCurrencyChange` (subject "Rate lock"); `rateLock.ts` `firstPostedInvoice` (an Invoice linked transaction not Draft or Voided) |
| Change: re-check the limits when a locked order is invoiced | Built. The app had no live invoice step (the Invoicing tab is "Coming soon", the fulfilment modal's invoice box is never opened), so Actions › Create Invoice (Cleared, Partially Shipped, Shipped, Partially Cancelled) opens a Create invoice dialog: amount (what is left to invoice), the rate it posts at, base equivalent. Locked: the order's rate, checked against today's daily market rate: 5% or more, "This order's locked rate is 5.44% lower than today's daily market rate."; more than 10%, blocked: "… That's more than 10%, so this order can't be invoiced at its locked rate. Unlock the rate, or invoice at today's rate." with Unlock rate (opens Currency configuration) and Use today's rate. Unlocked: today's daily market rate. Creating posts an "Invoiced" Invoice linked transaction and an Activity entry with the rate, so the lock turns read-only | `components/currency/SOCreateInvoiceDialog.tsx`, `rateLock.ts` `invoiceLockCheck` (`INVOICE_LOCK_WARN_PCT` 5, `INVOICE_LOCK_BLOCK_PCT` 10), `so/SODetail.tsx` |
| Change: Change rate limits | Changed from a ±2% warning to a warning at 5% or more and a block past 10% ("… A rate more than 10% from the daily market rate can't be used.", Save disabled) | `changeRate.ts` `RATE_WARN_PCT`, `RATE_BLOCK_PCT`; `SOCurrencyConfig.tsx` |
| To decide: the order's own rate for pricing rules; whether the customer invoice may post at the locked rate | Not built. Pricing rules keep §3c. Create invoice follows the limits given and posts at the locked rate within them | |
| Backlog: pricing rules in other currencies | Not built | |

**Seeded locks** (`store.tsx` `SEEDED_RATE_LOCKS`, `withSeededRateLocks`, applied before `withSeededAmounts`; every seed is dated back from today, so the gaps hold):

- SO-000-000-003 (Released, USD): from a locked quote, its rate the quote's of 240 days back, about 11% under today's: invoicing at it is blocked.
- SO-000-000-005 (Released, USD): from a locked quote, about 5.4% under today's: a warning.
- SO-000-000-013 (Released, USD): locked directly; no warning.
- Unlocked orders from a quote (e.g. SO-000-000-000, a Draft) show "From quote".

### Mahreen's copy, 7 Dec 2026

The BA lead set the rate-lock copy and controls (written for POs, carried over to orders on the customer side). They replace the 3 Dec wording above; the 5% / 10% invoice check and the "From quote" tag on unlocked orders from a quote are unchanged.

| Where | Copy |
|---|---|
| Checkbox (create screen and Currency configuration) | Lock rate |
| Unticked | Customer invoices use the rate on their own date. |
| Ticked (amber warning, before saving) | Use only when the customer contract fixes the rate. This doesn't follow IFRS or US GAAP. |
| Reason field | Label "Reason", placeholder "Rate fixed in customer contract" |
| Saving or creating with no reason | Enter a reason. (under the field; Save / Create stays enabled) |
| Once locked | Customer invoices will use this rate. You can edit it until the first one posts. |
| Tag / hover | Rate locked / "Locked by {name} on {date}. {reason}"; on an order locked on a quote " From quote {number}." follows (a reason with no full stop gets one first) |
| Order Value header tooltip | The total in this order's currency. |
| Base equivalent header tooltip | The total in PKR, so you can compare and add up rows. (`BASE_CURRENCY`) |

- Unticking a locked rate unlocks it; it still asks for a reason (no placeholder), and attachments stay optional when locking. After the first invoice posts the section is read-only, as before.
- Removed: "Lock this rate", "Enter a reason..." placeholders, "Enter a reason to lock the rate.", the old helper and the "Locked on quote … Reason: …" sentence under the checkbox, "Unlock the rate to change it.", the attachments line in the hover, and the 3 Dec header tooltips. The "From quote" tag's hover now ends "Customer invoices use the rate on their own date."; lock/unlock toasts read "Rate locked" / "Rate unlocked" with the Locked / Unticked lines.
- The copy lives in one place: `components/currency/rateLock.ts` (`LOCK_*` constants, `rateLockSentence`), used by `CreateRateLock.tsx`, `SOCurrencyConfig.tsx` and `SOSidebar.tsx`; tooltips in `so/SOList.tsx` `HEADER_TIPS`. Activity entries use the same sentence.

### Lock rate polish, 7 Dec 2026

Same in Purchase Orders, Quotes and Sales Orders. All of Mahreen's strings above stay as they are.

- **Which rate gets locked.** Ticked, before saving, a muted line under the warning: "Locks 1 USD = ₨277.44 (Daily market rate, Sep 16, 2024)." It uses the rate type's label ("Daily market rate", "Corporate rate", "Entered rate"). On the create screen it reads today's daily market rate.
- **Locked state.** Under "Lock rate", a light grey box shows "1 USD = ₨277.44 · Daily market rate" and the hover's sentence "Locked by {name} on {date}. {reason}". On an order locked on a quote, " From quote {number}." follows, as on the hover. Attachment names show as chips. The locked line stays under the box.
- **No "Rate locked" tag beside the dialog's "Rate lock" title.** The tag stays on the Order Summary's Exchange rate row and elsewhere.
- **Unlocking needs no reason** (Sales Orders asked for one until now). An amber line shows instead: "Unlocking: customer invoices will use the rate on their own date." The activity entry reads "Unlocked by {name} on {date}." with no reason.
- **Reason.** "Enter a reason." shows only after Save or Create is tried, and it is tied to the field (`aria-describedby`). A reason of only spaces counts as empty. The field is a 2-row textarea, on the create screen too.
- **Attachments when locking.** A compact "Attach file (optional)" link with a paperclip replaces the drop zone, and files show as small removable chips (`RateAttachments compact`). The data is unchanged. The Change rate section keeps its drop zone.
- **Read-only** (first invoice posted, or a cancelled or archived order): the checkbox is disabled. A locked order keeps the summary box and the "can't change now" line.
- **List tooltips.** Order Value: "The total in the document's own currency, so it matches what your customer or vendor sees." Base equivalent: "The same total in your base currency, so you can compare and add up rows in different currencies."
- Code: `rateLock.ts` (`LOCK_UNLOCKING`, `lockRateText`, `lockWhichRate`), `SOCurrencyConfig.tsx` (`RateLockSummary`), `CreateRateLock.tsx`, `RateAttachments.tsx`, `so/CreateSOModal.tsx` (unticking clears the error), `so/SOList.tsx` `HEADER_TIPS`.

## 8. Updating from the design repo

```bash
git subtree pull --squash --prefix touchpoints/sales-order https://github.com/ahtisham-omne/Sales-Order-V5.git main
npm run touchpoints:build -- sales-order
```

Files the currency work changed (§2–§5) can conflict with upstream changes. Keep both sides, then rebuild the copy.
