// The currency's Linked Transactions tab, laid out as Vendor Invoicing's Linked
// Records tab (Mahad, 30 Nov 2026: "like done in Vendor Invoicing's linked
// records tab, UI wise"; touchpoints/vendor-invoicing invoice-details/
// LinkedRecordsTab.tsx): a toolbar card with the search, Filters and the count
// over one pill per transaction type, then one collapsible card per type, each
// with its icon tile, count, total and a compact table of its own.
//
// What the tab holds stays the currency's: every transaction booked in it, by
// its own module's statuses, opening on the active ones so it agrees with the
// tab's count. VI's Filters button is a placeholder; here it opens the kit's
// Filters panel with Status and (for vendor invoices) Payment Status, the two
// filters the tab had as pills. A reference opens the transaction's quick view.
//
// Kept from VI: the section order's logic (buying, then selling), unique
// colours per type, the status pill colours, newest first in each card, a
// cancelled, void or reversed transaction struck through and left out of its
// card's total. Not taken: VI's Description, Last Updated By and Created By
// columns (a linked transaction here has no description or audit trail), its
// Download item, and its base/vendor amount hover (amounts here are already
// in the currency the page is about).
import { useMemo, useState } from 'react'
import {
  Banknote, ChevronDown, ExternalLink, Eye, FileText, Inbox, MoreHorizontal, Receipt, Search,
  ShoppingBag, ShoppingCart, Wallet, X, type LucideIcon,
} from 'lucide-react'
import type { Currency } from '../../data/currencies'
import { EmptyState, Marked, Menu, MenuItem } from '../../coa/components/ui'
import { TableEmptyState } from '../../coa/components/TableCard'
import { AllPill, FilterPill, FiltersButton, FiltersModal, PillGrid, QuickFilterPill, Section } from '../../coa/components/Filters'
import { cn, fmtDate, fmtNumber } from '../../coa/lib/utils'
import { DOC_STATUSES, VENDOR_INVOICE_PAYMENT_STATUSES } from '../../data/currencies'
import { FULL_TRANSACTION_URL, TransactionQuickView } from './TransactionQuickView'
import { docStatusTone, docTypeMeta, fmtAmount, isActiveDoc, money, type DocTypeKey, type LinkedDoc } from './model'

/** Every module's statuses in one list, roughly in the order a transaction moves
 *  through them: not started, waiting, in play, part-way, late, done, stopped. */
const STATUS_ORDER = [
  'Draft', 'Pending Approval', 'Pending Review', 'Exception', 'Rejected', 'Approved', 'Sent', 'Confirmed', 'Released',
  'Unpaid', 'Scheduled', 'Unapplied', 'Partially Paid', 'Partially Received', 'Partially Shipped', 'Partially Cancelled',
  'Partially Applied', 'Active with Cancellation', 'Overdue', 'Paid', 'Applied', 'Fully Received', 'Shipped',
  'Closed with Cancellations', 'Written Off', 'Reversed', 'Void', 'Cancelled', 'Archived',
].filter(s => Object.values(DOC_STATUSES).some(t => (t.all as readonly string[]).includes(s)))
/** A vendor invoice's Payment Status, in Vendor Invoicing's order. */
const PAYMENT_STATUS_ORDER: readonly string[] = VENDOR_INVOICE_PAYMENT_STATUSES.all

/* One colour family per type, as VI keeps its types apart: the icon tile. */
type Tint = { bg: string; text: string; border: string }
const BLUE: Tint = { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' }
const SKY: Tint = { bg: '#F0F9FF', text: '#0369A1', border: '#BAE6FD' }
const INDIGO: Tint = { bg: '#EEF2FF', text: '#4338CA', border: '#C7D2FE' }
const TEAL: Tint = { bg: '#F0FDFA', text: '#0F766E', border: '#99F6E4' }
const VIOLET: Tint = { bg: '#F5F3FF', text: '#6D28D9', border: '#DDD6FE' }
const GREEN: Tint = { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' }

/* The cards in order: buying (order, invoice, payment), then selling. VI's
   purchase order and payment keep their icons and colours here. */
const SECTIONS: { type: DocTypeKey; icon: LucideIcon; tint: Tint }[] = [
  { type: 'purchaseOrder', icon: ShoppingCart, tint: BLUE },
  { type: 'vendorInvoice', icon: Receipt, tint: SKY },
  { type: 'vendorPayment', icon: Banknote, tint: INDIGO },
  { type: 'salesOrder', icon: ShoppingBag, tint: TEAL },
  { type: 'customerInvoice', icon: FileText, tint: VIOLET },
  { type: 'customerPayment', icon: Wallet, tint: GREEN },
]

/* VI's status pill colours, by what the status means (docStatusTone gives
   only these five). */
const PILL: Partial<Record<ReturnType<typeof docStatusTone>, Tint>> & { neutral: Tint } = {
  success: { bg: '#ECFDF5', text: '#065F46', border: '#A7F3D0' },
  info: { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' },
  warning: { bg: '#FFFBEB', text: '#92400E', border: '#FDE68A' },
  danger: { bg: '#FEF2F2', text: '#991B1B', border: '#FECACA' },
  neutral: { bg: '#F1F5F9', text: '#475569', border: '#E2E8F0' },
}

/** No longer counts: struck through and left out of its card's total (VI's rule). */
const EXCLUDED = new Set(['Cancelled', 'Void', 'Reversed'])

type Chip = 'all' | DocTypeKey

function StatusPill({ status, q }: { status: string; q: string }) {
  const t = PILL[docStatusTone(status)] ?? PILL.neutral
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] border whitespace-nowrap"
      style={{ fontWeight: 500, backgroundColor: t.bg, color: t.text, borderColor: t.border }}
    >
      <Marked text={status} q={q} />
    </span>
  )
}

export function LinkedTransactionsTab({ currency: c, docs }: { currency: Currency; docs: LinkedDoc[] }) {
  const dp = c.decimalPlaces
  const [query, setQuery] = useState('')
  const [chip, setChip] = useState<Chip>('all')
  const [collapsed, setCollapsed] = useState<Partial<Record<DocTypeKey, boolean>>>({})
  const [quick, setQuick] = useState<LinkedDoc | null>(null)
  // Opens on the active ones: what is still in play, as the tab always has. An
  // Approved vendor invoice is active only while money is owed, so Payment
  // Status opens on the owing ones too.
  const [statuses, setStatuses] = useState<string[]>(() => STATUS_ORDER.filter(s => docs.some(d => d.status === s && isActiveDoc(d))))
  const [payStatuses, setPayStatuses] = useState<string[]>(() => PAYMENT_STATUS_ORDER.filter(s => docs.some(d => d.paymentStatus === s && isActiveDoc(d))))
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [draft, setDraft] = useState<{ statuses: string[]; pay: string[] }>({ statuses: [], pay: [] })

  const q = query.trim().toLowerCase()
  // Payment Status narrows vendor invoices only; other rows have none and pass.
  const passes = (d: LinkedDoc, st: string[], pay: string[]) =>
    (!st.length || st.includes(d.status)) && (!pay.length || !d.paymentStatus || pay.includes(d.paymentStatus))
  const inChip = (d: LinkedDoc, k: Chip = chip) => k === 'all' || d.type === k
  const matches = (d: LinkedDoc) => !q || [
    d.number, d.party, d.status, d.paymentStatus ?? '', docTypeMeta(d.type).label, fmtDate(d.date),
    // Found however the amount is typed: 85,000.00, 85000 or 85000.00.
    money(c.symbol, d.amount, dp), fmtAmount(d.amount, dp), String(d.amount), d.amount.toFixed(dp),
  ].some(t => t.toLowerCase().includes(q))

  /* The filters, then the search, then the pill. The pills count what the
     filters leave, before the search, so they hold still while typing (VI). */
  const filtered = useMemo(() => docs.filter(d => passes(d, statuses, payStatuses)), [docs, statuses, payStatuses]) // eslint-disable-line react-hooks/exhaustive-deps
  const counts = (k: Chip) => filtered.filter(d => inChip(d, k)).length
  const searched = useMemo(() => filtered.filter(matches), [filtered, q, dp]) // eslint-disable-line react-hooks/exhaustive-deps
  const groups = SECTIONS
    .filter(s => chip === 'all' || s.type === chip)
    .map(s => {
      const items = searched.filter(d => d.type === s.type).sort((a, b) => b.date.localeCompare(a.date))
      return { ...s, items, total: items.reduce((sum, d) => sum + (EXCLUDED.has(d.status) ? 0 : d.amount), 0) }
    })
    .filter(g => g.items.length > 0)
  const shown = groups.reduce((n, g) => n + g.items.length, 0)

  /* ── Filters panel: a draft, applied on "Show N". With a type picked, only
     its statuses are offered; a status ticked for another type stays ticked,
     out of sight, so picking All brings it back (as the pills did). ── */
  const scope = docs.filter(d => inChip(d))
  const statusOptions = STATUS_ORDER.filter(s => scope.some(d => d.status === s))
  const payOptions = PAYMENT_STATUS_ORDER.filter(s => scope.some(d => d.paymentStatus === s))
  const openFilters = () => { setDraft({ statuses, pay: payStatuses }); setFiltersOpen(true) }
  const toggleIn = (list: string[], v: string) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])
  const draftShown = scope.filter(d => passes(d, draft.statuses, draft.pay) && matches(d)).length
  const shownDraftStatuses = draft.statuses.filter(s => statusOptions.includes(s))
  const shownDraftPay = draft.pay.filter(s => payOptions.includes(s))
  const filterCount = (statuses.length ? 1 : 0) + (payStatuses.length ? 1 : 0)
  const clearFilters = () => { setStatuses([]); setPayStatuses([]) }

  const openFull = () => window.open(FULL_TRANSACTION_URL, '_blank', 'noopener,noreferrer')
  const toggle = (k: DocTypeKey) => setCollapsed(prev => ({ ...prev, [k]: !prev[k] }))

  if (docs.length === 0) {
    return (
      <div className="card flex-1 flex items-center justify-center min-h-[calc(100vh-260px)]">
        <EmptyState icon={<Inbox size={20} />} title="No transactions found" description="Transactions in this currency will appear here." />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3" role="region" aria-label="Linked Transactions">
      {/* ── Toolbar card: search, Filters and the count, over the type pills. ── */}
      <div className="border border-border rounded-xl bg-white overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-2">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <div className="relative flex-1 max-w-xs">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search ID, party, status, amount…"
                aria-label="Search transactions"
                className="h-9 w-full pl-9 pr-8 text-sm bg-white rounded-lg border border-border shadow-xs focus:border-primary focus:ring-2 focus:ring-primary/10 outline-none"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full hover:bg-bg-muted text-fg-subtle hover:text-fg">
                  <X size={14} />
                </button>
              )}
            </div>
            <FiltersButton count={filterCount} onOpen={openFilters} onClear={clearFilters} />
          </div>
          <span className="text-sm tabular-nums shrink-0 hidden sm:inline" style={{ fontWeight: 500 }}>
            <span className="text-fg">{fmtNumber(shown)}</span>
            <span className="text-fg-muted/70"> {shown === 1 ? 'transaction' : 'transactions'}</span>
          </span>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto px-4 pb-3 scrollbar-hide">
          <QuickFilterPill label="All" count={counts('all')} active={chip === 'all'} onClick={() => setChip('all')} />
          {SECTIONS.map(s => (
            <QuickFilterPill key={s.type} label={docTypeMeta(s.type).plural} count={counts(s.type)} active={chip === s.type} onClick={() => setChip(s.type)} />
          ))}
        </div>
      </div>

      {/* ── One collapsible card per type. ── */}
      {groups.length === 0 ? (
        <div className="border border-border rounded-xl bg-white">
          <TableEmptyState
            noun="transactions"
            query={query}
            filtersActive={chip !== 'all' || filterCount > 0}
            onClearSearch={() => setQuery('')}
            onClearFilters={() => { setChip('all'); clearFilters() }}
            where={`${c.code}'s transactions`}
          />
        </div>
      ) : groups.map(({ type, icon: Icon, tint, items, total }) => {
        const meta = docTypeMeta(type)
        const open = !collapsed[type]
        const withPay = type === 'vendorInvoice'
        // Date and Amount sit in the same place in every card; the vendor
        // invoices' Payment Status takes its room from the party column.
        const cols = [
          { key: 'ref', label: 'ID', width: '15%' },
          { key: 'party', label: meta.party, width: withPay ? '19%' : '33%', hide: 'hidden sm:table-cell' },
          { key: 'status', label: 'Status', width: '16%' },
          ...(withPay ? [{ key: 'pay', label: 'Payment Status', width: '14%', hide: 'hidden md:table-cell' }] : []),
          { key: 'date', label: 'Date', width: '14%', hide: 'hidden md:table-cell' },
          { key: 'amount', label: 'Amount', width: '18%', right: true },
        ] as { key: string; label: string; width: string; hide?: string; right?: boolean }[]
        return (
          <div key={type} className="border border-border rounded-xl bg-white overflow-hidden" style={{ boxShadow: '0 1px 2px 0 rgba(0,0,0,0.03)' }}>
            <button
              type="button"
              onClick={() => toggle(type)}
              aria-expanded={open}
              aria-controls={`linked-${type}`}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 bg-[#fafbfc] hover:bg-[#f4f6f9] transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/30"
              style={{ borderBottom: open ? '1px solid #EEF2F6' : 'none' }}
            >
              <span className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 border" style={{ backgroundColor: tint.bg, color: tint.text, borderColor: tint.border }}>
                <Icon className="w-4 h-4" aria-hidden />
              </span>
              <span className="text-fg text-left text-[13px]" style={{ fontWeight: 600 }}><Marked text={meta.plural} q={query} /></span>
              <span className="inline-flex items-center justify-center h-5 px-1.5 rounded-full text-[11px] tabular-nums" style={{ backgroundColor: 'hsl(var(--accent))', color: 'hsl(var(--primary))', fontWeight: 600 }}>
                {items.length}
              </span>
              {total > 0 && (
                <span className="ml-auto text-fg text-[13px] tabular-nums whitespace-nowrap" style={{ fontWeight: 600 }}>{money(c.symbol, total, dp)}</span>
              )}
              <ChevronDown
                className={cn('w-4 h-4 text-fg-subtle/70 shrink-0 transition-transform duration-300', total > 0 ? 'ml-2.5' : 'ml-auto')}
                style={{ transform: open ? 'rotate(0deg)' : 'rotate(-90deg)' }}
                aria-hidden
              />
            </button>

            {/* 0fr to 1fr on one grid row: opens to its own height (as the
                How it works sections do), standing in for VI's CollapseReveal.
                The track's minimum is held at 0 too: with a table inside, the
                row otherwise kept the table's height when shut. */}
            <div
              className="grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ gridTemplateRows: open ? 'minmax(0, 1fr)' : 'minmax(0, 0fr)', opacity: open ? 1 : 0 }}
              aria-hidden={!open}
            >
              <div className="overflow-hidden min-h-0">
                <div className="overflow-x-auto" id={`linked-${type}`}>
                  <table className="w-full table-fixed text-[12px]">
                    <thead>
                      <tr className="border-b border-border bg-white">
                        {cols.map(col => (
                          <th key={col.key} scope="col" className={cn('py-2 px-4 text-[11px] text-fg-subtle whitespace-nowrap', col.right ? 'text-right' : 'text-left', col.hide)} style={{ width: col.width, fontWeight: 600 }}>
                            {col.label}
                          </th>
                        ))}
                        <th className="w-[4%]"><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map(d => {
                        const excluded = EXCLUDED.has(d.status)
                        return (
                          <tr key={d.id} onClick={() => setQuick(d)} className="border-b border-border/70 last:border-b-0 hover:bg-bg-subtle/60 transition-colors group cursor-pointer">
                            <td className="py-2.5 px-4">
                              {/* Black at rest, blue and underlined on hover, no icon (VI's rule): opens the quick view. */}
                              <button
                                type="button"
                                onClick={e => { e.stopPropagation(); setQuick(d) }}
                                className="max-w-full text-fg hover:text-primary hover:underline underline-offset-2 text-[12px] truncate block text-left tabular-nums transition-colors cursor-pointer"
                                style={{ fontWeight: 600 }}
                                aria-label={`Open ${d.number}`}
                              >
                                <Marked text={d.number} q={query} />
                              </button>
                            </td>
                            <td className="py-2.5 px-4 hidden sm:table-cell">
                              <span className="text-fg-muted truncate block" title={d.party}><Marked text={d.party} q={query} /></span>
                            </td>
                            <td className="py-2.5 px-4">{d.status ? <StatusPill status={d.status} q={query} /> : <span className="text-fg-subtle">–</span>}</td>
                            {withPay && (
                              <td className="py-2.5 px-4 hidden md:table-cell">{d.paymentStatus ? <StatusPill status={d.paymentStatus} q={query} /> : <span className="text-fg-subtle">–</span>}</td>
                            )}
                            <td className="py-2.5 px-4 text-fg-muted whitespace-nowrap tabular-nums hidden md:table-cell"><Marked text={fmtDate(d.date)} q={query} /></td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap tabular-nums">
                              <span
                                className={excluded ? 'text-slate-400 line-through' : 'text-fg'}
                                style={{ fontWeight: 600 }}
                                title={excluded ? `Left out of the total: a ${d.status.toLowerCase()} transaction no longer counts.` : undefined}
                              >
                                <Marked text={money(c.symbol, d.amount, dp)} q={query} />
                              </span>
                            </td>
                            <td className="py-2.5 px-2" onClick={e => e.stopPropagation()}>
                              <div className="opacity-40 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                <Menu trigger={<button type="button" aria-haspopup="menu" aria-label="Row actions" className="btn-icon text-fg-subtle"><MoreHorizontal size={14} /></button>}>
                                  {close => (
                                    <>
                                      <MenuItem icon={<Eye size={14} />} onClick={() => { close(); setQuick(d) }}>View {meta.label}</MenuItem>
                                      <MenuItem icon={<ExternalLink size={14} />} onClick={() => { close(); openFull() }}>Open Full Transaction</MenuItem>
                                    </>
                                  )}
                                </Menu>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )
      })}

      <FiltersModal
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        activeCount={(shownDraftStatuses.length ? 1 : 0) + (shownDraftPay.length ? 1 : 0)}
        onClear={() => setDraft({ statuses: [], pay: [] })}
        onApply={() => { setStatuses(draft.statuses); setPayStatuses(draft.pay); setFiltersOpen(false) }}
        applyLabel={`Show ${fmtNumber(draftShown)} ${draftShown === 1 ? 'transaction' : 'transactions'}`}
      >
        <Section title="Status" desc="Each transaction's status, as its own module names it.">
          <PillGrid>
            <AllPill active={shownDraftStatuses.length === 0} onClick={() => setDraft(dr => ({ ...dr, statuses: dr.statuses.filter(s => !statusOptions.includes(s)) }))} />
            {statusOptions.map(s => (
              <FilterPill
                key={s}
                active={draft.statuses.includes(s)}
                onClick={() => setDraft(dr => ({ ...dr, statuses: toggleIn(dr.statuses, s) }))}
                count={scope.filter(d => d.status === s && passes(d, [], draft.pay)).length}
              >
                {s}
              </FilterPill>
            ))}
          </PillGrid>
        </Section>
        {payOptions.length > 0 && (
          <Section title="Payment Status" desc="Vendor invoices only.">
            <PillGrid>
              <AllPill active={shownDraftPay.length === 0} onClick={() => setDraft(dr => ({ ...dr, pay: dr.pay.filter(s => !payOptions.includes(s)) }))} />
              {payOptions.map(s => (
                <FilterPill
                  key={s}
                  active={draft.pay.includes(s)}
                  onClick={() => setDraft(dr => ({ ...dr, pay: toggleIn(dr.pay, s) }))}
                  count={scope.filter(d => d.paymentStatus === s && passes(d, draft.statuses, [])).length}
                >
                  {s}
                </FilterPill>
              ))}
            </PillGrid>
          </Section>
        )}
      </FiltersModal>

      {quick && <TransactionQuickView doc={quick} currency={c} onClose={() => setQuick(null)} />}
    </div>
  )
}
