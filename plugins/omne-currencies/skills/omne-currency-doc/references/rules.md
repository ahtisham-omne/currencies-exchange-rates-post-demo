# Currencies and exchange rates: the settled rulings

The rules every OMNE module follows for currencies and exchange rates, as
settled in reviews up to 27 Nov 2026. The BA's document cites them by number
("R6") instead of repeating them, and the designer builds them with the
shared currency kit. Both skills carry this same file; keep the two copies
identical.

Where a module needs something these rules don't cover, the BA writes it in
the module's document as a ruling of its own, with who made it and when. A
rule here changes only with a dated ruling from the product team (Nophil),
the BA lead (Mahreen) or the spec owner (Eli).

Sources: Eli Rosenbloom's rate ruling, 26 Nov 2026; Mahreen Ghafoor's design
changes from the 25 Nov review, 27 Nov 2026; Nophil Anwer's review, 25 Nov
2026 (with Mahad Ejaz and Mahreen Ghafoor); the product team's *Currency
Touchpoints Map*, 24 Nov 2026;
Mahreen's rounds of 19 and 20 Nov 2026; the *Currency & Exchange Rates
Functional Spec* (Outline); the prototype repo's commit log.

## Contents

1. Base currency (R1 to R2)
2. Where each amount is shown (R3 to R8)
3. The document's currency and its configuration (R9 to R12)
4. Rates (R13 to R17)
5. Paying and receiving (R18 to R21)
6. Printing (R22)
7. Accounting (R23 to R25)
8. Copy (R26 to R28)
9. Still open: don't build (P1, P2, P5, P7)
10. Feedback of 3 Dec 2026 (R29), lock copy and polish of 7 Dec 2026 (R30, R31), FX variance tooltip (R32)

## 1. Base currency

**R1. The base currency is per company.** Company Setup sets it (General
Settings › Base Currency). It can change until the first posting to the
general ledger, then it locks (Mahreen, 20 Nov 2026). The demo company's base
is PKR. A module never writes "PKR", "Rs" or "₨" itself: it asks the kit
(`getBaseCurrency()`), so the same screens work for a company whose base is
USD. Copy says "base currency", not "PKR".

**R2. Every amount is kept in its own currency, with a rate to base.** A
document's amounts are in the document's currency; a record's (a partner's
credit limit, an item's vendor price) in its own. The base figure is worked
out at the record's own rate, never at today's rate unless the record has no
rate yet. Money is always written with its currency's symbol and decimals
(¥ has none, KWD has three), through the kit. An amount whose hover shows it
converted has a currency exchange icon before it, "⇆ $310,546.00" (1 Dec 2026;
it was after the amount until then); the info icon is only for
tooltips that explain (PO review, 30 Nov 2026; quotes and sales orders,
1 Dec 2026, where it replaced a dotted underline: Nophil asked how a user
would know the hover is there, so the icon shows on its own). On 1 Dec 2026
this went to every module that shows a vendor's, customer's or partner's
currency: Partners, Items, Purchase Orders, Quotes, Sales Orders, Vendor
Invoicing and Vendor Returns; no dotted underline is left on an amount.
- The hover is the converter card, the same in every module and for either
  face of the amount (shown in base, or in the party's currency): the base
  currency on top ("Pakistani Rupee (PKR) · base currency"), "In PKR" with
  the base figure, the party's amount under "Vendor currency", "Customer
  currency" or "Partner currency" (or the record's own, "Invoice currency",
  "Return currency"), then a grey block with the rate, its day, the rate type
  and its source (1 Dec 2026; it was the PO catalogue's price card). Cards
  that add up several currencies (a payment run's totals, a partner's
  amounts rolled up) or show several days' rates (the receiving picker) keep
  their own body, with the same icon. A total across vendors (the PO cart's
  Order Summary: Subtotal, Pricing rules, Total) is the converter card with a
  line per vendor in its own currency, then today's rate for each currency;
  with one vendor it is the plain card (1 Dec 2026). Procurement Planning keeps its dotted
  underline and card, as its screens are out of this scope. Chart of Accounts
  is about an account's currency, not a party's, and is unchanged.
- A page with a currency switch shows its amounts plainly, with no exchange
  icon and no converter card, not even on its KPIs: the switch already
  converts them (Mahad, 1 Dec 2026, every module). The one exception is the
  total in the summary on the right panel (Total Amount, Return value, Total
  Due), which keeps the icon and the card. The switches: a partner's profile
  ("Show amounts in: Base (PKR) | Partner (USD)"), an order's "Show in", an
  invoice's, payment's or return's "Base Currency | <Party> Currency", the
  receiving docs' Value column, and creating a vendor invoice. Everything
  that follows the switch counts: the page's tabs, its version history, and
  dialogs opened from it that show amounts in the page's currency (Add line
  items, the quote's product picker). A page with no switch keeps the card:
  lists (on Base equivalent), the create quote and sales order steps, the
  PO cart, Convert to sales order, a payment run.

## 2. Where each amount is shown

**R3. KPIs are in base, compact, with no hover.** "₨750.3M". Each record is
converted at its own rate before summing, so KPIs compare across partners.
No "In PKR, base currency" pill above KPIs (removed 25 Nov 2026).

**R4. A record's overview opens in base.** A foreign partner's (or account's)
overview KPIs and widgets open in the base currency; a switch over them,
"Show amounts in: Base (PKR) | Partner (MXN)", shows the partner's currency as
an extra (Nophil and Mahreen, 25 Nov 2026; matches Mahreen's 19 Nov note that
KPIs are always in base). In base, each converted figure shows the
partner's own amount under it, and a line under the KPIs says which rate:
"At today's daily market rate: 1 MXN = ₨16.4300" (Mahreen, 27 Nov 2026; Eli,
26 Nov 2026: estimates on screen use that day's rate). No "≈" on a KPI, in
any module (Mahad, 2 Dec 2026): it wore one until then.

**R5. Listings: a Currency column and "Show values as" per money column.**
- Every listing table has a Currency column with the Currency Library's pill
  (ISO code and name), in the default view (25 Nov 2026; on by default in
  every module, 1 Dec 2026).
- No currency tag (flag and code) after a name in a listing table, in any
  module: the Currency column says it (1 Dec 2026, restating an earlier
  ruling; the purchase orders list had put one after every vendor).
- The tag stays where there are no columns: card and board views, a detail
  page's header, pickers. There a foreign partner or document carries it
  after its name; a base one gets none, except on purchase orders, quotes
  and sales orders, where every vendor and customer has one and a base one's
  is plain grey (PO review, 30 Nov 2026; quotes and sales orders, 1 Dec
  2026). The tag's hover reads "Vendor's currency: US Dollar (USD)".
- Each money column's header menu has "Show values as: Base currency |
  <Party> currency", between Sort and Hide, as the Partners listing has it.
  Default base, per column, kept for the session. Party is Partner, Vendor,
  Customer or Account.
- Sorting, filtering and totals stay on base values, so mixed currencies
  compare.
- No Base | Party switch in a listing's toolbar (25 Nov 2026: replaced by the
  column menu everywhere, including tables of records inside a detail page,
  such as an item's vendor prices or an account's transactions).

**R6. Exception: vendor invoice amounts are always in the invoice's own
currency.** The amount columns on the invoice list (and payment runs) show
the real amount owed, in the invoice's currency, with no "Show values as".
Where a comparison is needed, a separate base column sits beside it, marked
as an estimate ("≈"). This matters most for payment runs, where the amount
due must be the real one (Nophil, 25 Nov 2026; his 23 Nov ruling that
invoices reflect the vendor's currency). No other module has this exception
unless its document gives a ruling for it.
- The invoice list's Amount reads plainly in the invoice's own currency; the
  converter card sits on the base column (1 Dec 2026, as on the POs list).
- The invoice list's base column is "Base equivalent" (sentence case, 1 Dec
  2026): a posted invoice shows
  its fixed base amount (at its posting date's rate); an invoice not posted
  yet shows an estimate at today's rate. Both are black (2 Dec 2026; the
  estimate was grey) and have the exchange
  icon and no "≈" (1 Dec 2026; the estimate wore "≈" until then); the hover
  says which rate and day. No totals footer under the list: it had "By
  currency: … · Total in base ≈ ₨…" from Mahreen's 27 Nov 2026 review until
  Mahad had it removed on 2 Dec 2026, for every listing in every module.
- Proposed for the purchase orders list (Mahreen, 27 Nov 2026): Amount in
  each PO's own currency, and a "Base Equivalent" column after it (a PO is
  an estimate); a base-currency PO shows its plain amount. A
  foreign Amount reads plainly; the converter card (R2) sits on Base
  Equivalent, with the exchange icon before "₨4,166,343.35" (no "≈", 1 Dec
  2026: the icon says it is converted) and, on hover,
  PKR on top, the base figure, the vendor's amount and the PO's rate
  (1 Dec 2026: it was on Amount until then).
- The quotes and sales orders lists do the same (1 Dec 2026): Quote Value
  and Order Value in the document's own currency, the customer's, plain,
  then a "Base Equivalent" column at the document's rate, in black (grey
  until 2 Dec 2026) with the exchange icon and the converter card on a foreign document (no "≈"),
  plain on a base one, as on the purchase orders list. Both
  sort on the base figure. Those two columns have no "Show values as"; a
  sales order's Invoiced Amount and Payments Made keep it.

**R7. Detail pages: the switch is in the line items toolbar, never the
header.**
- A document in a foreign currency gets "Base Currency | <Party> Currency" in
  its line items toolbar, or the first card that lists the document's money
  (a payment's Applied To card). Never in the page header (25 Nov 2026).
- Party: Vendor (purchase order, vendor return), Customer (quote, sales
  order), Invoice (vendor invoice), Payment (vendor payment).
- Tooltips: "Show amounts in your base currency." and "Show amounts in the
  currency set for this <document>."
- A purchase order's switch is "Show in: Vendor Currency | Pay-in Currency"
  instead (1 Dec 2026): the vendor's currency, selected by default, or the
  currency you pay in (the pay-from account's). The labels are generic, not
  the codes; each tooltip names its code. Hidden when the two are the same (a USD vendor paid
  from a USD account; a PKR PO paid in PKR). It controls the whole page,
  line items and Order Summary alike; the summary has no switch of its own.
  Paid in base it is the base view, at the PO's rate; paid from a third
  currency's account every amount is an estimate at today's direct rate,
  "C$8,684.44" (no "≈" after the icon, 2 Dec 2026). Tooltips: "Show amounts in USD, the vendor's currency."
  and "Show amounts in PKR, the currency you pay in (your base currency)."
- Quotes and sales orders have the same switch (1 Dec 2026): "Show in:
  Customer Currency | Receive-in Currency", the customer's currency or the
  currency of the account the customer pays into ("You receive in"). Same
  rules: customer's by default, hidden when the two are the same, the whole
  page (line items and the summary, which keeps the exchange icon only on its
  total), base at the document's rate, a third currency's account as
  estimates at today's direct rate. Their Currency information and
  Currency configuration follow the PO's (R10): "You receive in" names the
  account, "You receive ≈ ₨…" replaces "Base equivalent" for a base
  account, "Configure currency", no Base equivalent in the dialog, and a
  third currency's account gets the USD to CAD rate card and Compare rates.
- Orders (purchase orders, quotes, sales orders) open in the document's own
  currency, the vendor's or the customer's: Mahreen's 27 Nov 2026 designs show
  their lines that way, and Nophil found the vendor's currency invisible.
  Other documents open in base unless their document says otherwise. Either
  way the choice is remembered per document for the session. A view, never
  an edit.
- An order's line items name their currency: a "Prices in EUR" chip (globe
  icon, brand tint) after the "Line Items" title, and the shown currency in
  the price and total headers, "Price Per Unit (EUR)", "Total (EUR)". A sales
  order or quote also states its rate once, at the top right of the line
  items: "Exchange rate: daily market rate · 1 USD = ₨278.5200" (Mahreen,
  27 Nov 2026). A base-currency document gets neither, except that a
  purchase order's headers always name the currency, "(PKR)" too. On a
  purchase order the line's price field holding a foreign price takes the
  chip's tint (light-blue fill, blue currency sign); plain in base, including
  a foreign PO switched to show base (PO review, 30 Nov 2026).
- An order's line items end with a Total row. Where the page has no "Show
  in" switch (creating a quote) a small convert icon sits next to it, on the
  brand tint so it shows on its own (1 Dec 2026), whose hover gives the base
  estimate: "$1,860.00 ≈ ₨518,047.20", Rate type, Rate, Rate date, and
  "Estimate. Nothing posts from a sales order." A detail page's Total row
  has none (1 Dec 2026, R1: a page with a switch is plain).
  Each line total is quantity × price; pricing rules and one-time adjustments
  apply in the summary (Mahreen, 27 Nov 2026).
- On a detail page the line items' own amounts (price per unit, line total)
  read plainly, with no exchange icon or converter card (1 Dec 2026): the
  "Show in" switch already converts every line. The card stays on the
  summary's total only (1 Dec 2026, R1). A line's pricing breakdown hover
  (the dotted underline) is not a converter and stays.
- Everything that is the document's own money follows it: line items, rule
  and adjustment amounts, breakdown hovers, the summary, Paid and
  Outstanding, tabs that list the document's money. GL Impact stays in base
  (it posts in base). The Currency information block shows both.
- A base-currency document has no switch.
- Crowded toolbars put Full Screen and Condensed as icons beside it.

**R8. Mixed-currency tables inside a detail page follow R5, not R7.** An
item's vendor prices or an account's transactions mix currencies, so they
get "Show values as" in each money column's menu. A single-currency record
(a foreign bank account) uses R7 with "Account Currency".

## 3. The document's currency and its configuration

**R9. The document's currency defaults to the partner's.** It can be changed
on the document (unless the BA's document says it can't, as on an order made
from a quote). Changing it converts every line at the rate on the document's
rate date, after a confirmation that shows the rate and the totals before and
after.

**R10. The Currency information block.** At the end of the document's Order
Summary (or above Total Due / Total Payment on a create screen): the
uppercase "Currency information" label, rows (the document's own: Vendor
receives, Customer pays, You pay in, Base equivalent, FX variance), the
Exchange rate row with its rate type chip and what its day is ("PO date"),
then "Configure currency" (1 Dec 2026; it was "View currency
configuration"). No lock chip on the block (25 Nov 2026).
On a purchase order (1 Dec 2026): You pay in names the account, "1010 ·
JPMorgan Operating · PKR"; estimates read "≈ ₨47,278.77", no code after
them; the Exchange rate reads "1 USD = ₨278.52", two decimals and no code
(a rate under 1 keeps its four). Paid from a base-currency account, the
base figure is what you pay, so "Base equivalent" becomes "You pay
≈ ₨47,278.77"; from an account in the vendor's currency it stays "Base
equivalent".
Paying from a third currency's account, it reads (Mahreen, 27 Nov 2026):
Vendor receives "$10,000.00 [USD]" · You pay in "1075 · CAD Settlement" ·
You pay "≈ C$13,935.00" · Exchange rate "1 USD = 1.3935 CAD" with the rate
type chip under it · Base equivalent "≈ ₨2,785,200.00" with "Estimate at
today's rate" under it. No rates through the base. A vendor invoice's block
locks what the vendor billed: "Vendor invoiced AED 43,400.00" with a lock
icon and "From the vendor's invoice GF-7781" under it; the rate says
"Posting date Nov 25, 2026" and the base equivalent "Follows the posting
date's rate" (Mahreen, 27 Nov 2026). Since 2 Dec 2026 a vendor invoice's
block (create, edit and detail) has "You pay" as the PO's has it, and no
"Base equivalent" row: from a base account "You pay ≈ ₨2,762,918.40" (the
rest after prepayments, at the invoice's rate; an estimate until paid at
the bank's), from an account in the invoice's currency "You pay £5,000.00
GBP" (exact), from a third currency "≈ C$…" at today's direct rate.
A purchase order's Currency configuration had a Base equivalent section with
"Nothing posts from a PO. The receipt, bill, and payment each use the rate on
their own date." (PO review, 30 Nov 2026). It is gone (1 Dec 2026): the base
amount shows in the Order Summary's Currency information and on the POs
list. Paid from a third currency's account, the dialog is about the pair you
pay across: You pay in shows "≈ C$8,684.44 from 1075 · CAD Settlement" (no
code after the amount, no rate line) and "Your bank uses its own rate when
you pay."; the Exchange rate card shows "1 USD = C$1.3935" with "1 CAD =
$0.7176" under it; the Daily market rate | Corporate rate switch and Compare
rates apply to USD to CAD. A corporate pair takes each side's corporate rate,
or its daily market rate where none is set, and Compare rates says which
("No corporate rate is set for CAD, so its daily market rate is used."). No
corporate rate is typed for a pair.
A base-currency document shows one line instead: "PKR is the base currency,
so there's no conversion." No Currency button in the page header (25 Nov
2026).

**R11. The Currency configuration dialog is the one place to change
currency, rate type, rate and account.** Its sections are the BA's
document's (typically the partner's amount and currency; You pay or You
receive with the account picker; Rate with Daily market rate | Corporate rate
and the rate info icon (R17), the rate card and the lock line; FX variance
where there is one). Buttons: Reset to
default, Cancel, Apply. Once the rate is locked the dialog is read-only, with
"[Locked] locked when <event>". A popover inside the dialog is modal, so its
list scrolls.

**R12. Create and edit screens.** They use the same pieces as the detail
page. Prices are typed in the shown currency and kept in the document's,
rounded to its minor unit. A vendor invoice's create screen opens in the
invoice's currency with the switch enabled (25 Nov 2026), and so do order
create screens (R7, 27 Nov 2026); other create screens open in base unless
the document says otherwise.

## 4. Rates

**R13. Two rate types: the daily market rate and the corporate rate.** Eli,
26 Nov 2026: one rate per currency per day, and every entry dated that day
uses it. Not a buying or selling rate, and never a live rate that moves
during the day.
- Daily market rate: read once a day from the provider (Open Exchange Rates)
  and fixed for that date, read-only. Screens say "Read on Nov 27, 2026",
  never a time. Never "mid-market".
- Corporate rate: set by your company, in effect from a date. A company that
  wants its central bank's or its own bank's rate, or one planning rate for a
  year, sets it as its corporate rate; the warning when it drifts too far
  from the market stays.
- No buying and selling rates (Eli, 7 Apr 2026). Central bank rates may come
  later as a tab of their own.
- The company's default is the daily market rate (Company Setup › Default
  Exchange Rate). Purple for the daily market rate, amber for corporate. A
  day with no corporate rate falls back to the daily market rate.
- A corporate rate is set and changed only in Currency & Exchange Rates
  (1 Dec 2026). No touchpoint types one: a PO, quote, sales order, invoice,
  return or journal entry takes the corporate rate in effect, read-only, and
  says where it comes from ("Set by Ahtisham Ahmad"). Where none is set the
  screen says so ("No corporate rate set for USD. Finance sets one in
  Currency & Exchange Rates.") and the daily market rate is the choice. This
  replaces the earlier allowance to change a rate on a transaction when the
  company uses corporate rates (Eli, 8 Apr 2026, spec Part 3.5). A journal
  entry types a rate only on the company's manual setting, which has no
  rate feed; the bank's own rate on a payment is not a corporate rate (R20).
- Change rate on a PO (Mahad, 2 Dec 2026), in its Currency configuration.
  Every PO starts with the company's rate. A user with the permission
  "Change a PO's exchange rate" (PO permissions; Senior Buyer and Procurement
  Manager) sees "Change rate" in place of the rate type switch, and can
  change the rate on that one PO in two ways: switch to the other rate type
  ("Daily market rate (company rate)" · "Corporate rate", each with its rate)
  or "Enter rate". A PO dated before finance set any corporate rate takes
  the one in effect today, with its "Effective from" date. Either needs a "Reason" (placeholder "Enter a reason...") and offers "Attachments" (optional), in Partners' attachments pattern.
  Past ±2% from the PO date's daily market rate it warns: "This rate is 2.68%
  higher than the daily market rate for Sep 15, 2024." The PO shows "Changed
  for this PO" in Currency configuration and on the Order Summary's Exchange
  rate row (a typed rate reads "Entered rate"); the tag's hover says who
  changed it, when, from what and why, and the version history keeps the
  reason. Picking the company rate again undoes it. A typed rate is the PO's
  own, never a corporate rate. Everyone else sees the rate type, read-only.
- Quotes and sales orders have the same Change rate (2 Dec 2026), in their
  Currency configuration while Draft: the permission "Change a quote's
  exchange rate" / "Change a sales order's exchange rate" (neither module has
  a permissions panel yet, so it is on), the same dropdown, Reason,
  Attachments (optional) and warning, and the tags "Changed for this quote"
  and "Changed for this order", on the summary's Exchange rate row too. A
  changed rate stays when a new version is made unless today's is picked.
- Vendor invoices have the same Change rate (2 Dec 2026), in Currency
  configuration on the create and edit screen: for a role allowed to change
  an invoice's rate (Settings › Permissions), the same dropdown, Reason,
  Attachments (optional), and the warning past that role's ± limit from the
  daily market rate on the rate day (no limit, no warning). The invoice shows
  "Changed for this invoice" in the dialog and on Currency information, the
  saved invoice's too. The warning replaces the earlier "More than ±2% from
  the corporate rate, your limit" block. Under a changed rate: "Used on this
  invoice only. Your company's rates don't change."

**R14. Each document takes its rate on the day it posts.** Eli, 26 Nov 2026,
as GAAP has it: someone getting to an entry late doesn't get today's rate.
The BA's document names the day:

| Document | Rate day |
|---|---|
| Purchase order, quote, sales order | Its document date. An estimate only: nothing posts |
| Receiving doc | The day it completes (in progress: today). Inventory posts at that rate and never changes |
| Vendor invoice | Its posting date, which defaults to the vendor's invoice date. The gap from the receipt's rate goes to currency gain or loss |
| Vendor payment | Its payment date. The gap from the invoice's rate is a realized gain or loss, and so is the bank's own rate (R20) |
| Vendor return | Its ship date (until it ships: today, an estimate), when the credit is created. Stock leaves at its receipt's rate; a bill not paid yet drops at the bill's rate; a refund lands at the bank's rate (R24a) |

A bill dated Jan 31 that is typed in on Feb 5 and posted to Jan 31 gets Jan
31's rate.

A document not saved yet uses today's rate, marked "Today, <date>". A
posting-date change on an edited invoice asks "Keep the current rate" or
"Use <date>'s rate".

A posting date later than today has no rate yet. Since 2 Dec 2026 the
vendor invoice warns "The rate for <posting date> isn't available yet. Enter
the rate to use." and its Currency configuration opens the rate field filled
with today's rate, marked "Entered rate", for the user to keep or change.
It is not a Change rate: no reason, no "Changed for this invoice" tag, and
anyone editing the invoice can enter it. A rate far from today's daily market
rate shows the usual warning ("This rate is 4.12% higher than today's daily
market rate."), which doesn't block submitting. Moving the date back to today
or earlier drops the entered rate. A saved invoice with no entered rate still
shows today's as an estimate ("… Showing today's rate as an estimate."; 1 Dec
2026). Not decided: Eli to say whether a future posting date is allowed at
all.

**R15. Locks.** A rate locks with the document, at the event the BA's
document names: a PO when confirmed (Draft and Sent unlocked); a sales order
when it leaves Draft; a vendor invoice when it posts (Approved onward); a
payment when it posts (Scheduled stays unlocked); a receiving doc when it
completes. An order made from a quote starts with the quote's currency and
rate and locks when confirmed.

**R16. Versions take today's rate unless the user keeps the old one.** New
and restored versions ask "Keep version <n>'s rate" or "Use today's rate",
each with its rate, and today's has a Daily market rate | Corporate rate
switch when a corporate rate is set (25 Nov 2026).

**R17. The rate info icon: both rates wherever the rate type is chosen.**
An info icon right after the rate type choice: the Currency configuration of an order,
a quote or a vendor invoice (and the create screen where the rate type is
chosen there). Hover or focus opens a read-only card for the currency to
base on the record's rate day (Mahreen, 27 Nov 2026, replacing the 25 Nov
"Compare rates" card; Nophil asked for it):

    USD to PKR today
    ● Daily market rate      1 USD = ₨278.5200 PKR
    ● Corporate rate         1 USD = ₨281.5000 PKR
    Gap                      ₨2.98 (1.07%)
    Daily market rate read on Nov 27, 2026. Corporate rate set by your
    company on May 01, 2026.

No corporate rate: "Not set", no Gap, and "No corporate rate is set for
MXN." Nothing for the base currency. The kit's `RateTypeInfo`.

A partner and a partner group set no exchange rate (2 Dec 2026): Partners ›
Create or Edit partner › Configure › Billing & Shipping › Currency only sets
the partner's currency, from its group by default (Inherited, or Overridden
with Revert), and a group's Currency card (Create group, and group detail ›
Configuration) only sets the group's. No "Default exchange rate" switch, no
"Compare rates" link or modal, and no rate line or tooltip in their place;
the groups list's currency tooltip no longer names a rate. Billing &
Shipping's copy is back to its original wording, from before the rate was
added (Mahad, 2 Dec 2026): the group's "Only Currency is inherited from this
group template. Delivery destination, payment recipient, and funding source
are partner-specific and configured on each partner individually." and the
partner's "Pre-filled from <group>: Currency · …" banner, with no exchange
rate in either. The partner profile's Financial Summary
shows the currency only: its "Daily market rate by default" line and info
icon were removed the same day. The partner's documents use its group's
default exchange rate; a rate saved on a partner before is cleared on its
next save.

Until 2 Dec 2026, a partner's and a partner group's Currency card had the
Daily market rate | Corporate rate switch with a "Compare rates" link next
to it (30 Nov 2026). It opens a modal with both of today's rates side by side for the
currency against the base: each card says what its rate is ("Read once a
day from Open Exchange Rates and fixed for that day." and "A rate set by
your company.", the switch's own tooltips too), then the rate, "Last
updated", and "Set by Ahtisham Ahmad · May 01, 2026" (corporate) or "Open
Exchange Rates · read on Nov 30, 2026" (daily market, linked); the switch's
choice is tagged Default. Under them, "Difference: ₨2.98 per USD (1.07%)",
higher or lower, with a tooltip: "How far the corporate rate is from
today's daily market rate, for 1 USD." (copy of 30 Nov 2026). No corporate
rate: "Not set" and where finance sets one, no Difference. No link for the
base currency. Partners' `CompareRates.tsx`. A purchase order's Currency
configuration has the same link in place of the info icon, after its rate
type switch, and the modal tags the PO's rate type "In use" (PO review,
30 Nov 2026); Purchase Orders' `currency/CompareRates.tsx`. A quote's and
a sales order's Currency configuration have it too (1 Dec 2026), the rate
type in use tagged the same way; the create screens keep the rate hover, as
a PO's does.

## 5. Paying and receiving

**R18. "You pay" and "You receive" are accounts, in any currency.** A
document names the company bank or cash account it is paid from (or received
into). Any account, in any currency (25 Nov 2026). "You pay in" is one
dropdown of accounts, each with its currency chip ("1010 · JPMorgan Operating
[PKR]"), the vendor's default first and tagged "From vendor"; there is no
separate pay-currency choice (Mahreen, 27 Nov 2026). Then base, then the
document's currency, then the rest. Default: the vendor's account, else
1010 · JPMorgan Operating. No balances on a PO (P2). The account on an order
or invoice is only a default; the payment can change it. Recording a payment,
the list puts the invoice's currency first, shows each account's balance and
ends with "Add a bank account".

**R19. Paying from a third-currency account uses the direct rate.** Paying a
USD vendor from a CAD account moves CAD to USD, so the only rate shown is CAD
to USD ("1 USD = C$1.3935"), not USD to PKR and CAD to PKR. The base
appears only as an estimate where amounts are compared (lists, total spent)
(Nophil, 25 Nov 2026). The amount is an estimate, in Mahreen's copy:
"Estimated payment ≈ $X USD from 1040 · Global FX Settlement. Estimate at
today's rate. Your bank uses its own rate when you pay." From an account in
the document's currency nothing converts; from a base account the document's
own rate applies. Recording such a payment shows only the bank's rate as the
direct pair, "1 USD = C$[1.3935]" (Mahreen, 27 Nov 2026; the account's
symbol before the rate since 2 Dec 2026).

A purchase order's Order Summary had a switch at its top, on the Total
Amount row: the currency the page shows | the pay-from account's, "USD | CAD"
(PO review, 30 Nov 2026). Since 1 Dec 2026 the Line Items' "Show in" switch
(R7) does this for the whole page, and only the Total keeps the exchange icon;
Subtotal, pricing rules and one-time adjustments read plainly. In the account's currency the total, subtotal,
pricing rules and one-time adjustments read "≈ C$8,684.44" at today's direct
rate, the rate "You pay" uses; only the total has the exchange icon (and then
no "≈": "C$8,684.44") and, on
hover, the PO's amount, the rate and the estimate note; from a base account, at the PO's
rate, as the Base Currency view shows it. Hidden when the two are the same;
back to the page's currency when the page's view changes. Currency
information keeps each amount in its own currency.

**R20. Recording a foreign payment asks for the bank's rate.** Nophil,
25 Nov 2026; Mahreen's design, 27 Nov 2026; Eli, 26 Nov 2026: the bank's own
spread and fees show up when the payment is booked, and the difference goes
to currency gain or loss. Since 2 Dec 2026 (the vendor payments spec, points
2–28):
- Pay from is a dropdown of the accounts with their currency pills, the
  invoice's currency first, the vendor's own account tagged "Vendor default".
- Same currency (a USD account paying a USD invoice): no rate to enter, only
  "Same currency as the invoice. No conversion needed."
- Otherwise one required field, "Bank's rate *", "1 USD = ₨[278.52]" (the
  direct pair from a third currency, "1 USD = C$[1.3935]"), filled in with
  today's company rate type: "Enter the rate your bank used. Filled in with
  today's daily market rate." There is no "Our rate" field beside it any
  more. Far from the daily market rate (Settings' allowed difference) it
  warns "This rate is 2.33% higher than the daily market rate for Dec 02,
  2026."; a role that may not record that is stopped. Proof is optional
  ("Attach proof (optional). Such as the bank advice."); no reason, as it's
  the real rate.
- Under it the currency gain or loss: "Invoice at its rate · 1 USD =
  ₨261.1084" and its base, "Payment at the bank's rate · 1 USD = ₨278.52" and
  its base, then "Currency loss: ₨858,670.47" in red (gain in green) and
  "This payment cost more (or less) in your base currency than the invoice."
  A part payment has its own rate and its own gain or loss. A prepaid part
  keeps the prepayment's rate, so it has none ("The prepaid part keeps the
  prepayment's rate, so it has no gain or loss.").
- A prepayment asks for the bank's rate the same way; that rate stays fixed
  and the invoice uses it for the prepaid part later.
- Payment History: Amount stays in the payment's own currency, never
  converted, with Base equivalent beside it: a paid payment's fixed figure,
  a scheduled one's "₨9,239,065.44" with "Estimate until paid" under it (no
  "≈" after the icon; black, like the paid ones).
  Its hover: the base amount, "From $33,172.00 USD", the rate and the
  payment date, then "Bank's rate" (paid) or "Daily market rate · Estimate
  until paid" (scheduled). The Rate column keeps the rate only, and the
  status no longer says "Rate settles when paid". No totals footer (the
  spec's point 6 was built and removed the same day). The Currency column
  has no flags (R27).
- On the payment day a task: "Enter the bank's rate for 2 payments made on
  Dec 02, 2026." with Enter Rates, which opens Mark as paid for them. Mark as
  paid asks the same field, filled in with the estimate, with optional proof
  and the currency gain or loss. (No task inbox in the prototype: it sits on
  Payment History and the invoice's Payments tab.)
- A payment run groups its payments by currency and asks "Bank's rate by
  currency" once per currency paid from a base account; every payment in it
  takes that rate, and each currency shows its currency gain or loss, then
  the run's total.

**R20a. No totals footer under a listing.** In any module, a listing ends
with its pager: no "By currency: … · Total in base ≈ ₨…" bar, even where a
spec asks for one (Mahad, 2 Dec 2026: "Why do we have this below the
listing? Remove it! this goes for all listings in all modules").

**R21. Estimates wear "≈".** Any figure that isn't final (a third-currency
payment, a base column beside a real amount, a price converted because no
price is set for the market, an order's base total) is marked "≈" and its
hover says what it was converted at. A posted figure is final and wears no
"≈" (a posted invoice's base amount). A base equivalent with the exchange
icon wears no "≈" either (1 Dec 2026): the icon already says it is
converted, and its hover gives the rate and day. Plain text without the
icon keeps "≈" (Currency information's "Value today ≈"). Never "≈" after the exchange icon, in any module, even
where a spec writes one (Mahad, 2 Dec 2026, repeating 1 Dec): not on a
draft invoice's, a scheduled payment's or an unshipped return's base
equivalent, and not on a third currency's estimate ("C$8,684.44" with the
icon). An estimate there reads in black, like a fixed amount (Mahad,
2 Dec 2026: no grey on converted amounts, in any module or list), and its
hover says it's one. KPIs never wear "≈" either, in any module (Mahad,
2 Dec 2026): "₨509.0M invoiced", "₨648,139,196.79 due", not "≈ ₨…".

## 6. Printing

**R22. Print in the document's currency, with a switch to base.** The
printed or downloaded document defaults to the partner's currency (it is
their document). The preview has "Base Currency | <Party> Currency" (25 Nov
2026). Purchase orders, quotes and sales orders have the page's own switch
in the preview instead (1 Dec 2026): "Show in: Vendor Currency | Pay-in
Currency" or "Show in: Customer Currency | Receive-in Currency", opening on
what the page shows. Printed in a third currency (the account's) every
amount is an estimate at today's rate: the total wears "≈", the Exchange
rate line ends "· today's", and the footnote reads "All amounts in Canadian
Dollars (CAD), estimated from United States Dollars (USD) at 1 USD = 1.3935
CAD, today's rate. Your bank uses its own rate when you pay." (or "…when
the payment arrives." on a quote or sales order). In base, every amount prints in base at the document's rate, with an
Exchange rate line, a total that names its currency ("Grand Total (PKR)") and
the footnote "All amounts in Pakistani Rupees (PKR), converted from United
States Dollars (USD) at 1 USD = ₨278.5200 PKR." In the partner's currency the
footnote is "All amounts in United States Dollars (USD)." Sending to the
partner always uses the partner's currency: no switch in the send flow.

## 7. Accounting

**R23. Orders don't touch the books.** The invoice books an estimate in base
at that day's rate (daily market or corporate, as the company has set it up).
When the money moves, the actual amount is recorded and the difference posts
to FX Gain or FX Loss (Eli, 8 Sep 2026; confirmed 25 Nov 2026).

**R24. FX variance and FX gain or loss.** + is a gain (green), − a loss (red).
Today an invoice's receiving-to-invoice variance posts to 5215 FX Variance
and a payment's difference to 7150 Realized FX Gain/Loss; the screens say
"posts to FX Gain" or "posts to FX Loss". The vendor invoice's FX variance
tooltip: "The difference between the receipt date's rate and the posting
date's rate." Its Currency configuration shows both sides above the variance
(Mahreen's proposal, 27 Nov 2026; wording of 1 Dec 2026): "Received · Nov 18,
2026  1 AED = ₨75.20 · ₨745,984.00", then "Invoiced · Posting date Nov 25,
2026  1 AED = ₨75.84 · ₨752,332.80", then "FX variance −₨6,348.80", signed,
in red or green. (From 1 Dec 2026 it had no sign and a line under it, "This
invoice costs more (or less) in your base currency than when it was
received."; Mahad had the line removed on 2 Dec 2026, so the sign and the
helper's sentence on it are back.) Then the helper: "Includes the prepaid
part, which uses the prepayment's rate. A negative amount means this invoice
costs more in your base currency. Posts when the invoice posts." Dates read "Nov 18, 2026", rates "1 AED = ₨75.20".
Since 2 Dec 2026 the two sides are a table in Partners' table pattern
(PaymentTermCurrencyTable): columns Booked · Rate · In PKR; one row per
receipt ("Received · Nov 29, 2026", the receipt number under it, its rate
and its amount in PKR), the part not prepaid, never one per line item; more
than 3 fold into "{count} receipts" (the date span under it, the rate range,
the sum) that opens the list; the Invoiced row; and "FX variance" as the
footer, signed. No helper under the table (Mahad, 2 Dec 2026; it read "On
£5,000.00, the part not prepaid. A negative amount means this invoice costs
more in your base currency. Posts when the invoice posts."). The prepaid part is applied at its locked rate
and makes no variance; a prepayment covering all the goods leaves none
("The prepayment covers all the goods at the rate it was paid at, so
there's no FX variance."). A Prepaid row and a "Not prepaid · Prepaid"
split, with the prepaid part varying against the receiving rate, were
built and taken out again on 2 Dec 2026 at Mahad's request. Demo receipts are dated a few days before
today (PO 1003's on Nov 20, 23, 26 and 29 for a Dec 2 invoice), and the
module's daily rates move day to day from the 10 Apr 2026 read up to
today's, so a recent receipt has its own rate.
Compare rates opened from the dialog dims it (its overlay sits above the
dialog).
The dialog's rate type switch has Compare rates beside it, the same as POs
(it replaced the rate info hover), and the dialog is 720px wide.
Since 2 Dec 2026 the dialog is laid out as the PO's: no Base equivalent
section (the base amount shows in Currency information and on the list),
"You pay in" drawn as the PO's account picker (the account's icon, its label
and a currency pill; rows with the bank and "••4321" under them), and Reset
always in the footer, off when read-only. Prepayment and FX variance stay,
as only invoices have them.

**R24a. Vendor returns.** The vendor returns spec, 2 Dec 2026 (stock going
back, the bill and the settlement rules are proposed):
- List: "Expected back" stays in the vendor's currency, never converted;
  "Base equivalent" beside it, an estimate until the return ships (black,
  no "≈" after the icon), fixed after.
  Its hover: the base amount, "From €424.87 EUR", the rate and its date
  ("Dec 01, 2026 (ship date)"). A cancelled or refused return expects
  nothing back. No totals footer (the spec's point 5 was built and removed
  the same day). The Currency column has no flags (R27).
- Currency information: "Expected back €424.87 EUR"; "Original cost
  ₨130,719.16 PKR" with "From receipt Rec-1473" under it; "Value today
  ≈ ₨…" at today's daily market rate ("Value when shipped", fixed, once it
  ships); "≈ Currency gain" or loss with "Today's rate is higher (or lower)
  than when you received these goods." under it ("The ship date's rate
  was…" once shipped; "The bill's rate is…" where all of it clears a bill
  not paid yet).
- Rates: booked at the ship date's rate of the return's type (the PO's
  unless changed), today's until it ships. Stock leaves at the cost it came
  in at, the receipt's rate (as Oracle). A bill not paid yet drops in the
  vendor's currency at the bill's rate. A refund owed or a vendor credit at
  the ship date's rate. The gap to the stock's cost posts to FX Gain or
  FX Loss in the settlement entry (as PeopleSoft). A restocking fee is in
  the vendor's currency at the return's rate.
- Refund: Log settlement asks for the bank's rate, filled in with today's
  rate of the return's type; into an account in another currency, the rate
  between the two, "1 GBP = €[1.1632]" (Nophil, 20 Nov). Any account can
  take it. The gap against the ship date's rate is a currency gain or loss,
  each part refund at its own rate (one journal entry each). A rate past 1%
  from the daily market rate warns.
- A vendor credit stays in the vendor's currency; when it's used on a later
  invoice, any rate gap goes to gain or loss there (as NetSuite).
- Not built: goods prepaid going back at the prepayment's rate. The return
  data carries no prepayments to apply it to.

**R25. Pricing rules have no currency.** Their fixed amounts and value
thresholds are in base; on a document in another currency a fixed amount is
converted at the document's own rate. The rule form shows "Currency  PKR ·
base currency", locked (24 Nov 2026).

## 8. Copy

**R26. Words.** "base currency", "daily market rate" (never "mid-market":
Eli, 26 Nov 2026), "corporate rate", "exchange rate". The rate types read
"Daily market rate" and "Corporate rate" in full, on toggles, chips and
dropdowns. Sentence case in menus ("Show values as", "Base currency"),
title case on the switches' two options ("Base Currency | Vendor Currency")
as the prototype has them. Plain, short sentences. No em dashes in UI copy;
pairs read "to", not "→".

**R27. Numbers.** A rate has 4 decimals (6 under 0.01) and reads "1 USD =
₨278.5200 PKR". Both directions read "1 USD = ₨278.5200 · 1 PKR = $0.0036",
and a rate list names its columns "1 Unit in PKR" and "1 PKR in That
Currency", never "inverse" (Mahreen's proposal, 27 Nov 2026). An amount with
its code reads "$10,136.20 USD". Dates read "Nov 04, 2026". A credit uses a
real minus ("−€980.50").
No flag in a Currency column, in any module or the host app (Mahad, 2 Dec
2026): the code pill and the name only, even where a spec asks for a flag on
every row.
Vendor invoices write a rate "1 AED = ₨75.20" (Mahad, 2 Dec 2026): the
base symbol before it, no code after it, 2 to 4 decimals (6 under 0.01),
both ways ("1 PKR = $0.003552"). The vendor invoices list shows an
unposted invoice's Base equivalent in black, with no "≈" after the icon, and
the hover reads "From £10,000.00 GBP". A posting date of
today is never "not available yet" (that is judged on the local date).

**R28. The provider.** "Open Exchange Rates" links to openexchangerates.org
wherever it is on screen (Mahreen, 19 Nov 2026); printed documents keep it
as text.

## 9. Still open: don't build

Each of these waits on a ruling. The BA lists the ones that touch the module
under Open questions; the designer builds nothing for them.

**P1. Item prices per currency (waiting on Eli, for the 30 Nov review).**
Agreed already (Nophil, 25 Nov 2026, to confirm in writing): an item and an
item category carry no exchange rate setting. The Selling tab said so
under the prices ("The exchange rate comes from the customer and the order,
not the item.") until 30 Nov 2026; now the Custom price per unit tooltip
says a currency without its own price converts at the order's exchange
rate.
Waiting: Nophil wants an item to carry its own price in any currency. The
prototype (Mahad, 30 Nov 2026, simplifying Mahreen's 27 Nov "Other
currencies"): Items › Selling › Custom price per unit › Defined prices is one
list. The first row is the base price, in the base currency, with a Base
tag, and can't be removed; "Add price" adds a row with its own currency
(picked inside the price field), unit of measure and a bin ("Remove
price"). No figure in base beside a price ("≈ ₨3,342 today" was removed on
30 Nov 2026) and no lines under the list; the heading's info icon explains
it. The rows look like the Edit Vendors drawer's Defined prices rows (Mahad,
2 Dec 2026): 36px, the currency symbol in a grey cell, the unit picker with
its symbol ("Each EA"), no wider than a form column (640px). Only the rows
sit in the card, with no "Defined prices" label: "Add price" is at the right
of the Custom price per unit heading. No convert-or-set
choice and no partner groups: a currency without a price converts from the
base price. A sales order line takes the item's price for the order's
currency, with "Item's USD price" under it; without one, an "Est." chip and
the converted price, whose own exchange icon gives the converter card. The
chip's hover says where it came from: "This item has no USD price. Converted
from the base price ₨100.00 at today's daily market rate (1 USD =
₨278.5200)." No second icon after the unit ("/ Box ⇆" was removed on 1 Dec
2026; it had replaced an info icon). The rep can still change it. This clashes with Nophil's 23 Nov
ruling for phase one, Eli's 6 Oct backlog ruling (Level 6) and spec Part 4.1
(item prices are always in base). Data shape: the base-currency rows stay
`pricing`; `regionalPrices?: { currency, unitPrice, uom? }[]`, one per
currency and unit, never the base currency. Until Eli rules, build it only
where the module's BA document asks for it, and copy the prototype rather
than designing it again.

A qualified vendor's prices work exactly like the item's selling price
(Mahad, 30 Nov 2026): Items › Purchasing › Edit Vendors › Pricing &
Ordering has one Defined prices list per vendor. The first row is the base
price, in the base currency, with the Base tag, and is always there; "Add
price" adds a row with its own currency (the vendor's own offered first) and
unit, and a bin ("Remove price"). No figure in base beside a price, as
in Selling. One price per currency per unit. Min Order, Max Order and Multiples are per unit, in an Order limits
table under the list. A vendor has no rate setting (the Daily market rate |
Corporate rate switch is gone): a currency without its own price converts
from the base price at the PO's exchange rate. The item's vendor list shows
each unit's base price as entered. Data shape: `prices?: { id, currency,
price, uom }[]` (the first is the base price) and `unitLimits?` per unit
on the vendor's config; `pricePerUnit`, `uom`, the order limits and
`additionalPrices` are kept in step on save (the first unit's price in the
vendor's currency, or its base price at today's rate). A vendor saved before
opens with its base price worked out from its own price at today's daily
market rate. It replaces Items 1's per-unit cards with a base-currency box
linked to the vendor-currency box.

**P2. The pay-from account's book balance on a PO (waiting on Nophil).**
Nophil: a buyer needs it to choose, behind a "View bank balances"
permission. Mahreen: it is confidential and shows when the payment is
recorded. No ruling (27 Nov 2026). The kit's account picker hides balances
unless told to show them.

P3 (which date an invoice's FX variance uses) closed with Eli's ruling of
26 Nov 2026: the posting date, which defaults to the vendor's invoice date
(R14, R24). P4 (the bank's rate against spec 3.5) closed with the same
ruling: the bank's own rate posts to gain or loss (R20).

**P5. Separate FX Gain and FX Loss accounts.** The screens say "FX Gain" and
"FX Loss", the ledger has 5215 and 7150. Changing the chart of accounts is
left for a decision.

P6 (making the order's currency stand out) closed with Mahreen's design of
27 Nov 2026: the "Prices in EUR" chip and the currency in the line headers
(R7).

**P7. Sample data that agrees.** Every module's totals, summary and currency
must agree with its lines before a review (Nophil, 25 Nov 2026, on sales
orders). Not a design question, but check it. Agreed again on 1 Dec 2026: each
line total is quantity × price and a document is in one currency. A seeded
line is priced for its own unit (a Box of 12 is 12 units' price), stepping
down to a smaller unit when that passes $5,000, on sales orders (27 Nov) and
quotes (1 Dec). A quote's list value is its page's Grand Total from the start
(1 Dec: it changed the first time the quote was opened).

## 10. Feedback of 3 Dec 2026

**R29. Rate locks, limits and settlement (product feedback, 3 Dec 2026).**
Where this differs from an earlier rule, it replaces it: the ±2% warning in
R13, R10's "no lock chip", the per-role limit on vendor invoices, and R24a's
1% refund warning. R15's lock on confirm, post or complete still applies
alongside a user's own lock.
- **Limits.** A typed or changed rate on a PO, quote, sales order or vendor
  invoice warns at 5% or more from the rate day's daily market rate and is
  blocked past 10% ("… Rates more than 10% away can't be used."), for every
  role. Payments and refunds warn at 5% and never block (to decide).
- **A user's rate lock** (`rateLock { by, at, reason, attachments? }`).
  "Lock this rate" is offered when the document is created, with a reason
  (attachments optional on POs). It can be locked or unlocked later in
  Currency configuration, each time with a reason and a history entry: a PO
  until its first receipt completes (or bill posts); a quote until it
  becomes a sales order; a sales order until its first invoice posts. After
  that it is read-only and says why. While locked, Change rate and the
  currency are off, and new versions keep the rate. A green "Rate locked"
  tag on the Exchange rate row gives who, when and why on hover.
- **Quotes.** A company setting, "Allow locking a quote's exchange rate"
  (Quote settings, on by default), hides the lock when off. "Learn more":
  a lock fixes the deal's numbers, not what the bank pays.
- **Quote to sales order.** An unlocked quote converts at today's rate by
  default; keeping the quote's warns. A locked quote passes its rate with no
  choice, and the order starts locked; the hover names the quote. An order
  from a quote shows "From quote" on its rate.
- **Invoicing a locked sales order** re-checks the rate against today's
  daily market rate: warns at 5%, blocks past 10% with Unlock rate or Use
  today's rate.
- **Bill from a locked PO** takes the PO's rate, read-only, tagged "Locked on
  PO-xxxx". Paying it shows the PO's locked rate, the bank's rate and the
  gain or loss.
- **Prepayments.** A PO's prepayment is in the vendor's currency. A bill,
  its pre-invoices and its prepayments are in one currency. A bill's base
  total is the prepaid part at the prepayment's rate plus the rest at the
  posting date's rate (IFRIC 22); what's owed stays in the vendor's currency.
- **Accounts.** The receipt-to-bill difference posts to 5215 Receipt-to-bill
  FX Variance, apart from payment gains and losses (7150). Bank fees have
  their own field and post to 6900 Bank Charges, never to currency loss.
  A return's price or amount difference posts to 5210 Purchase Price
  Variance.
- **Payments and refunds.** Type the bank's rate or the amount the bank took
  (received) and the other is worked out. From a third currency's account the
  rate from that currency to base shows too ("1 CAD = ₨199.87 (to base, sets
  the gain or loss)").
- **Returns.** The gap splits: the rate's part to currency gain or loss, a
  price difference to purchase price variance. A credit from a bill uses the
  bill's rate, paid or not. Goods returned before billing use the receipt's
  rate, no gain or loss, and reduce what's left to bill. A return not linked
  to a receipt leaves at current average cost; its whole gap is price
  variance.
- **List tooltips.** Amount (Quote Value, Order Value, Expected back) and
  "Base equivalent" headers on POs, quotes, sales orders, vendor invoices,
  payments and returns carry info icons with the feedback's exact wording.
- **Still to decide (don't build):** lock covering both receipt and bill;
  pricing rules at the document's own rate; a customer invoice posting at a
  locked rate; received stock at the prepayment's rate; future posting
  dates; whether a payment past 10% blocks or needs a reason; fixing a
  return's base on the ship date. Backlog: pricing rules in other
  currencies.

**R30. Rate lock copy and list tooltips (Mahreen, 7 Dec 2026).** Replaces
R29's lock wording and its list tooltips on POs, quotes and sales orders.
- A "Lock rate" checkbox, at creation and in Currency configuration.
  Unticked: "Receiving and vendor invoices use the rate on their own date."
  Ticked: an amber warning, "Use only when the vendor contract fixes the
  rate. This doesn't follow IFRS or US GAAP.", and "Reason" (placeholder
  "Rate fixed in vendor contract"; empty: "Enter a reason."). Locked:
  "Receiving and vendor invoices will use this rate. You can edit it until
  either one posts." Tag "Rate locked"; hover "Locked by {name} on {date}.
  {reason}".
- Quotes and sales orders say "customer contract". A quote: "The sales
  order and its invoices use (will use) this rate", editable "until the
  quote becomes a sales order". A sales order: "Customer invoices use (will
  use) this rate", editable "until the first one posts"; locked on a quote,
  the hover adds "From quote {number}."
- List tooltips: Amount (Quote Value, Order Value) "The total in this
  {document}'s currency."; Base equivalent "The total in {base currency},
  so you can compare and add up rows." Vendor invoices, payments and
  returns keep R29's wording until told otherwise.

**R31. Lock rate polish and list tooltips (Mahreen, 7 Dec 2026, later the
same day).** On POs, quotes and sales orders; R30's copy otherwise stays.
- List tooltips replace R30's: Amount (Quote Value, Order Value) "The total
  in the document's own currency, so it matches what your customer or
  vendor sees."; Base equivalent "The same total in your base currency, so
  you can compare and add up rows in different currencies."
- Ticked, before saving: "Locks 1 USD = ₨277.44 (Daily market rate,
  Sep 16, 2024)." under the warning.
- Locked: a grey summary in the lock block with the rate and its type, then
  "Locked by {name} on {date}. {reason}" (and attachment chips). The dialog
  has no "Rate locked" tag by its heading; the tag stays on the summary's
  Exchange rate row and lists.
- Unlocking needs no reason, in all three; an amber line says what happens
  ("Unlocking: receiving and vendor invoices will use the rate on their own
  date."). "Enter a reason." shows only after Save or Create is tried.
- Attachments: an "Attach file (optional)" link with removable chips, not a
  drop zone.

**R32. The FX variance tooltip (Mahreen, 7 Dec 2026).** Wherever an FX
variance or a payment's currency gain or loss has an info icon: "The
difference in {base currency} because the exchange rate changed between
{earlier step} and this {document}. A positive amount is a gain, so it costs
you less. A negative amount is a loss, so it costs you more." A vendor
invoice reads "between receiving and this invoice"; a vendor payment
"between the invoice and this payment". It replaces R24's tooltip.
