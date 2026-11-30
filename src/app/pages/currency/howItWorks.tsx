import type { ReactNode } from 'react'
import type { ReadingRoomConfig, ReadingRoomSection } from '../../coa/components/ReadingRoom'
import { API_PROVIDER } from '../../data/exchangeRates'
import {
  BASE, LAST_SYNC_DATE, fmtAmountIn, fmtBaseInUnit, fmtUnitInBase, fmtVariance, withSymbol,
} from '../exchange/rateModel'

/* ──────────────────────────────────────────────────────────────────
 * HOW IT WORKS, FOR CURRENCY & EXCHANGE RATES
 *
 * Built the way Chart of Accounts builds its chart page's guide (Mahad, 30 Nov
 * 2026: *"follow the same path as we did in chart of accounts"*): the "i"
 * button in the page header, last before the primary action, opens the
 * Reading Room (`coa/components/ReadingRoom.tsx`) with this copy. One guide
 * for both tabs, in four groups: Currency library, Exchange rates, Daily
 * market rate and Corporate rate. Each tab opens on its own first heading.
 *
 * Copy only, like CoA's `BuildEducation.tsx`. Sentence case, no em dashes,
 * "daily market rate" and never "mid-market" (rules R26). Every fact here is
 * the module's own rule (plugins/omne-currencies references/rules.md R1, R2,
 * R13, R14, R15, R27) or its screens' copy. The worked examples read the
 * demo's own USD rates, so they match what the lists show today.
 * ────────────────────────────────────────────────────────────────── */

function P({ children }: { children: ReactNode }) {
  return <p className="mb-2 last:mb-0">{children}</p>
}

/* A worked example, set off from the prose around it. */
function Example({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="my-2.5 rounded-lg border border-border bg-white overflow-hidden">
      {title && <div className="px-3 py-1.5 text-2xs uppercase tracking-[0.06em] text-fg-subtle font-semibold border-b border-border">{title}</div>}
      <div className="px-3 py-2 text-13">{children}</div>
    </div>
  )
}

/* A table of any width: header row, then rows. A column of prose can be given
   a larger share than its neighbours. */
function Table({ head, rows, shares }: { head: string[]; rows: ReactNode[][]; shares?: number[] }) {
  const cols = { gridTemplateColumns: head.map((_, i) => `minmax(0, ${shares?.[i] ?? 1}fr)`).join(' ') }
  return (
    <div className="text-13">
      <div className="grid gap-2 pb-1 border-b border-border text-2xs text-fg-subtle font-semibold" style={cols}>
        {head.map(h => <div key={h}>{h}</div>)}
      </div>
      {rows.map((r, i) => (
        <div key={i} className="grid gap-2 py-1 border-b border-border last:border-0" style={cols}>
          {r.map((c, j) => <div key={j}>{c}</div>)}
        </div>
      ))}
    </div>
  )
}

function Points({ children }: { children: ReactNode }) {
  return <ul className="list-disc pl-5 space-y-1 mb-2 last:mb-0 marker:text-fg-subtle">{children}</ul>
}

/* A numbered sequence of steps. */
function Steps({ children }: { children: ReactNode }) {
  return <ol className="list-decimal pl-5 space-y-1 mb-2 last:mb-0 marker:text-fg-subtle">{children}</ol>
}

/* The figures the examples read, from the demo's own data. */
export interface GuideFigures {
  /** How many currencies the library lists. */
  currencyCount: number
  /** Today's USD daily market rate, base per 1 USD. */
  usdMid: number
  /** The USD corporate rate in effect today, if one is set. */
  usdCorporate: number | null
}

const usd = (n: number) => `$${fmtAmountIn(n, 'USD')} USD`
const inBase = (n: number) => `${withSymbol(BASE, fmtAmountIn(n, BASE))} ${BASE}`

const sections = ({ currencyCount, usdMid, usdCorporate }: GuideFigures): ReadingRoomSection[] => {
  // Without a USD corporate rate, the variance example uses one 1% above the market.
  const corp = usdCorporate ?? +(usdMid * 1.01).toFixed(4)
  return [
    /* ── Currency library ── */
    {
      group: 'Currency library',
      title: 'What is the currency library?',
      body: <>
        <P>The currency library lists the {currencyCount} currencies in ISO 4217, the international standard for currency codes. Each one has a three-letter code, a name, a symbol, its decimal places, and the countries that use it.</P>
        <P>You can&apos;t add or edit currencies. You choose the ones your company uses by activating them.</P>
        <Example>
          <Table head={['Code', 'Name', 'Symbol', 'Decimal places']} shares={[0.6, 1.6, 0.7, 0.9]} rows={[
            ['USD', 'United States Dollar', '$', '2'],
            ['EUR', 'Euro', '€', '2'],
            ['JPY', 'Japanese Yen', '¥', '0'],
            ['KWD', 'Kuwaiti Dinar', 'د.ك', '3'],
          ]} />
        </Example>
        <P>Amounts always show with their currency&apos;s symbol and decimal places. A yen amount has no decimals, and a Kuwaiti dinar amount has three.</P>
      </>,
    },
    {
      group: 'Currency library',
      title: 'What is the base currency?',
      body: <>
        <P>Your base currency is the currency your books are kept in. Every exchange rate is quoted against it, and totals across currencies, like KPIs and reports, are shown in it.</P>
        <P>It&apos;s set in <b>General settings</b>. You can change it until the first posting to the General Ledger. After that, it&apos;s locked.</P>
        <P>The library lists your base currency first, with a <b>Base</b> tag. It can&apos;t be deactivated.</P>
        <P><b>Every amount keeps its own currency.</b> An invoice for {usd(1000)} stays in USD. Its amount in your base currency is worked out at the invoice&apos;s own rate, not today&apos;s.</P>
      </>,
    },
    {
      group: 'Currency library',
      title: 'What do Active and Inactive mean?',
      body: <>
        <Points>
          <li><b>Active:</b> you can use it on new transactions.</li>
          <li><b>Inactive:</b> you can&apos;t use it on new transactions. Past transactions aren&apos;t affected, and its rates and history are kept. You can activate it again anytime.</li>
        </Points>
        <P>Change a currency&apos;s status from its <b>Status</b> column or its row&apos;s actions menu. To change several at once, select them and choose <b>Activate</b> or <b>Deactivate</b>.</P>
        <P>A currency on open transactions can&apos;t be deactivated. Close or settle them first. The <b>In Use</b> column shows each currency&apos;s active and total transactions.</P>
      </>,
    },

    /* ── Exchange rates ── */
    {
      group: 'Exchange rates',
      title: 'What is an exchange rate?',
      body: <>
        <P>An exchange rate is what 1 unit of a currency is worth in your base currency. Omne uses it to convert amounts in other currencies into your base currency.</P>
        <Example>
          <P>1 USD = {fmtUnitInBase(usdMid)} {BASE}</P>
          <P>An invoice for {usd(1000)} is {inBase(1000 * usdMid)} in your base currency.</P>
        </Example>
        <P>Rates have four decimal places, or six when the rate is under 0.01.</P>
        <P>The rate lists show both directions: <b>1 Unit in {BASE}</b>, and <b>1 {BASE} in That Currency</b>. At the rate above, 1 {BASE} is {fmtBaseInUnit('USD', usdMid)}.</P>
      </>,
    },
    {
      group: 'Exchange rates',
      title: 'What are the two rate types?',
      body: <>
        <P>Each currency has two rates against your base currency.</P>
        <Example>
          <Table head={['Rate type', 'Who sets it', 'When it changes']} shares={[1, 1.3, 1.2]} rows={[
            ['Daily market rate', `Read from ${API_PROVIDER}`, 'Once a day'],
            ['Corporate rate', 'Your company', 'When you set a new one'],
          ]} />
        </Example>
        <P>Each is one rate per currency per day. There are no buying or selling rates, and no live rate that moves during the day.</P>
        <P>Where both are shown, a purple dot marks the daily market rate and an amber dot the corporate rate.</P>
      </>,
    },
    {
      group: 'Exchange rates',
      title: 'Which rate type does a transaction use?',
      body: <>
        <P>Your company&apos;s default is set in <b>General settings</b>, under <b>Default Exchange Rate</b>. It starts as the daily market rate.</P>
        <P>A partner or partner group can have its own default exchange rate. An order, quote, or vendor invoice can switch rate type in its currency configuration. Hover the info icon next to the rate type to compare both rates for that day.</P>
        <P>On a day with no corporate rate for the currency, the daily market rate is used.</P>
      </>,
    },
    {
      group: 'Exchange rates',
      title: "Which day's rate does a transaction use?",
      body: <>
        <P>A transaction uses the rate of the day it&apos;s dated, not the day someone entered it.</P>
        <Example>
          <Table head={['Transaction', 'Uses the rate of']} shares={[1, 1.6]} rows={[
            ['Purchase order, quote, sales order', 'Its document date. The amount in your base currency is an estimate, because nothing posts to your books.'],
            ['Receiving', 'The day it’s completed.'],
            ['Vendor invoice', 'Its posting date, which starts as the vendor’s invoice date.'],
            ['Vendor payment', 'Its payment date.'],
          ]} />
        </Example>
        <P><i>Example:</i> a bill dated January 31 is entered on February 5 and posted to January 31. It uses January 31&apos;s rate.</P>
        <P>A transaction that isn&apos;t saved yet shows today&apos;s rate. The rate locks when the transaction does, for example when a purchase order is confirmed or a vendor invoice is posted.</P>
        <P>When an invoice is paid at a different rate from the one it was posted at, the difference is recorded as an FX gain or loss.</P>
      </>,
    },

    /* ── Daily market rate ── */
    {
      group: 'Daily market rate',
      title: 'What is the daily market rate?',
      body: <>
        <P>The daily market rate is read once a day from {API_PROVIDER} for every currency, and stays fixed for that date. Every transaction dated that day uses the same rate.</P>
        <P>You can&apos;t edit it. The <b>Daily Market Rates</b> tab shows the day the rates were read, like &ldquo;Read on {LAST_SYNC_DATE}&rdquo;.</P>
        <P>The <b>Change</b> column shows how much each rate moved since the previous day&apos;s read.</P>
      </>,
    },
    {
      group: 'Daily market rate',
      title: "What if a day's rate couldn't be read?",
      body: <>
        <P>If a day&apos;s read doesn&apos;t return a rate for a currency, its row shows <b>Sync Failed</b> and keeps the last rate that was read. Hover the tag to see which day&apos;s read failed and which day the rate is from.</P>
        <P>The rate updates at the next successful read.</P>
      </>,
    },

    /* ── Corporate rate ── */
    {
      group: 'Corporate rate',
      title: 'What is a corporate rate?',
      body: <>
        <P>A corporate rate is a fixed rate your company sets for a currency. It applies from its effective date until a new rate takes effect.</P>
        <P>Use one when you want a rate other than the market&apos;s, like your central bank&apos;s rate, your bank&apos;s rate, or one planning rate for the year.</P>
        <P>Each currency has one corporate rate in effect at a time.</P>
      </>,
    },
    {
      group: 'Corporate rate',
      title: 'How do I set a corporate rate?',
      body: <>
        <Steps>
          <li>Select <b>Add Corporate Rate</b>.</li>
          <li>Choose the <b>source currency</b>.</li>
          <li>Enter the <b>corporate exchange rate</b>: what 1 unit of the currency is worth in your base currency. The form shows the daily market rate and the variance from it.</li>
          <li>Choose the <b>effective date</b>.</li>
          <li>Add a note if you want, then select <b>Save Rate</b>.</li>
        </Steps>
        <P>You can also start from a currency: open its row&apos;s actions menu on the <b>Daily Market Rates</b> tab, or its page, and select <b>Set Corporate Rate</b>.</P>
      </>,
    },
    {
      group: 'Corporate rate',
      title: 'What is the variance?',
      body: <>
        <P>The variance is the difference between the corporate rate and the daily market rate, in your base currency and as a percentage. It updates each day when the daily market rate is read.</P>
        <Example>
          <Table head={['Daily market rate', 'Corporate rate', 'Variance']} rows={[
            [fmtUnitInBase(usdMid), fmtUnitInBase(corp), fmtVariance(corp, usdMid) ?? '–'],
          ]} />
        </Example>
        <P>A positive variance means the corporate rate is higher, and a negative one means it&apos;s lower. The figure is green within 1% of the market, amber from 1% to 3%, and red beyond 3%.</P>
      </>,
    },
    {
      group: 'Corporate rate',
      title: 'How do I change or archive a corporate rate?',
      body: <>
        <P><b>Update it.</b> Select <b>Update Corporate Rate</b>, then enter the new rate and its effective date. A rate dated later shows as <b>Upcoming</b>, and the current rate stays in effect until that day. The new date can&apos;t be before the current rate&apos;s effective date.</P>
        <P><b>Archive it.</b> An archived rate stays in rate history, but it can&apos;t be selected on new transactions. A rate that active transactions are priced at can&apos;t be archived. Close or settle them first.</P>
        <P><b>Restore it.</b> An archived rate can be restored if the currency has no other active corporate rate.</P>
        <P>Every change is kept in the rate&apos;s history.</P>
      </>,
    },
  ]
}

/* The page's guide, named for its page as CoA's chart guide is. */
export const currencyExchangeGuide = (figures: GuideFigures): ReadingRoomConfig => ({
  title: 'Currencies and exchange rates',
  subtitle: 'How currencies and rates work, and which rate a transaction uses.',
  sections: sections(figures),
})

/* The heading each tab opens on. */
export const GUIDE_OPENS_AT = {
  currencies: 'What is the currency library?',
  rates: 'What is an exchange rate?',
} as const
