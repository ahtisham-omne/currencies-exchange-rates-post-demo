// A currency's linked transactions as CSV (UTF-8 with a BOM, RFC 4180 quoting),
// from its detail page's Actions. The listings' exports moved to the Import
// Export plugin's Export modal (src/app/import-export, 30 Nov 2026); this one
// stays a one-click CSV (Mahad, 30 Nov 2026).
import { pushToast } from '../../coa/lib/toast'
import { DOC_TYPES, fmtAmount, type LinkedDoc } from './model'

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
function writeCsv(headers: string[], data: string[][], filename: string) {
  const text = [headers.map(esc).join(','), ...data.map(r => r.map(esc).join(','))].join('\n')
  download(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }), filename)
}

/** A currency's linked transactions as CSV, from its detail page. */
export function exportLinkedDocs(code: string, decimals: number, docs: LinkedDoc[]) {
  const label = (k: LinkedDoc['type']) => DOC_TYPES.find(t => t.key === k)?.label ?? k
  writeCsv(
    ['Number', 'Type', 'Vendor / Customer', 'Status', 'Date', `Amount (${code})`],
    docs.map(d => [d.number, label(d.type), d.party, d.status, d.date, fmtAmount(d.amount, decimals)]),
    `${code.toLowerCase()}_linked_transactions.csv`,
  )
  pushToast('CSV exported', 'success', `${docs.length} linked ${docs.length === 1 ? 'transaction' : 'transactions'}.`)
}
