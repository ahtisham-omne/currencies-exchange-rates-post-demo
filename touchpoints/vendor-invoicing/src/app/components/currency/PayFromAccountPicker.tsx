import * as React from 'react';
import { Banknote, Check, ChevronDown, Landmark, Lock, Wallet } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/components/ui/popover';
import type { PayFromAccount } from '@/app/data/mockPayments';
import { formatMoney } from '@/app/currency/money';
import { isBaseCurrency } from '@/app/currency/currencies';
import { CurrencyPill } from './CurrencyChip';
import { AddBankAccountRow } from '@/app/components/payments/AddBankAccountRow';

/* ── Pay-from account picker (Currency Touchpoints Map, 24 Nov 2026) ────
 * "1010 · JPMorgan Operating · PKR ▾": the account a document is paid
 * from, beside its "You pay" amount in a Currency Configuration. The caller
 * passes the accounts to list, in order (the document's currency first,
 * 27 Nov 2026, Mahreen 7d), and "Add a bank account" closes the list. Each
 * row is flag, label and code, with the balance in the account's currency.
 * Read-only shows it locked.
 * Drawn as Purchase Orders' PayFromPicker (Mahad, 2 Dec 2026): the account's
 * icon, its label and a currency pill; each row the label, the pill, and
 * the bank (or "Cash on hand") under it, with the balance.
 * Record Payment's Pay From uses it too (2 Dec 2026, Vendor payments 8), the
 * vendor's own account tagged "Vendor default" (`defaultId`). */

/** "Vendor default", beside the vendor's own account. */
function VendorDefaultTag() {
  return (
    <span
      className="inline-flex items-center px-1.5 py-px rounded border text-[10px] shrink-0 whitespace-nowrap"
      style={{ fontWeight: 600, color: '#475569', backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }}
    >
      Vendor default
    </span>
  );
}

const PICKER = 'h-10 w-full rounded-md px-2.5 flex items-center gap-1.5 text-[12px]';

const iconFor = (a: Pick<PayFromAccount, 'type'>) => (a.type === 'cash' ? Banknote : a.type === 'card' ? Wallet : Landmark);

export function PayFromAccountPicker({
  value,
  accounts,
  onChange,
  readOnly = false,
  documentCurrency,
  ariaLabel = 'Pay from account',
  defaultId,
}: {
  value: string;
  /** The eligible accounts, in order. */
  accounts: PayFromAccount[];
  onChange?: (id: string) => void;
  readOnly?: boolean;
  /** The document's currency, to say which accounts convert. */
  documentCurrency: string;
  ariaLabel?: string;
  /** The vendor's own account, tagged "Vendor default". */
  defaultId?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const current = accounts.find((a) => a.id === value);
  const CurrentIcon = current ? iconFor(current) : Landmark;
  const face = (
    <span className="flex items-center gap-1.5 min-w-0">
      {current ? (
        <>
          <CurrentIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate text-slate-700" style={{ fontWeight: 500 }}>{current.label}</span>
          <CurrencyPill code={current.currency} party="Account" />
          {current.id === defaultId && <VendorDefaultTag />}
        </>
      ) : (
        <span className="text-slate-400">Select account</span>
      )}
    </span>
  );
  if (readOnly) {
    return (
      <div className={`${PICKER} border border-slate-200 bg-slate-50 cursor-not-allowed`} aria-label={ariaLabel} aria-readonly="true">
        {face}
        <Lock className="w-3 h-3 text-slate-300 shrink-0 ml-auto" />
      </div>
    );
  }
  return (
    /* modal: the list sits in a portal outside the dialog, whose scroll lock
       would otherwise swallow the mouse wheel over it. */
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          className={`${PICKER} bg-white border border-border hover:border-primary/45 focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none justify-between cursor-pointer transition-colors`}
        >
          {face}
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-[320px] p-0 rounded-lg z-[300]">
        <div className="max-h-[280px] overflow-y-auto py-1" role="listbox" aria-label={ariaLabel}>
          {accounts.map((a) => {
            const selected = a.id === value;
            const same = a.currency.toUpperCase() === documentCurrency.toUpperCase();
            return (
              <button
                key={a.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange?.(a.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center gap-2 px-3 py-1.5 text-left text-[12px] cursor-pointer transition-colors ${
                  selected ? 'bg-primary/[0.06] text-primary' : 'hover:bg-slate-50 text-foreground'
                }`}
              >
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate" style={{ fontWeight: 600 }}>{a.label}</span>
                    <CurrencyPill code={a.currency} party="Account" />
                    {a.id === defaultId && <VendorDefaultTag />}
                  </span>
                  <span className="block truncate text-[10.5px] text-slate-400" style={{ fontWeight: 400 }}>
                    {a.type === 'cash' ? 'Cash on hand' : a.bankName ? `${a.bankName}${a.accountMask ? ` ••${a.accountMask}` : ''}` : a.accountTypeLabel ?? 'Bank account'}
                    {' · '}
                    {!same ? 'The bank converts' : isBaseCurrency(documentCurrency) ? 'No conversion' : 'Nothing converts'}
                  </span>
                </span>
                {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
        {/* Add a bank account (27 Nov 2026, Mahreen 7d): set up in Cash Management. */}
        <div className="p-1 border-t border-slate-100">
          <AddBankAccountRow onClick={() => setOpen(false)} />
        </div>
      </PopoverContent>
    </Popover>
  );
}
