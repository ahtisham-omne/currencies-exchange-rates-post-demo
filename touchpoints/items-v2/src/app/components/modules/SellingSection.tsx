// @ts-nocheck
/**
 * SellingSection — Slice Pair B render-path unification.
 * Literal extraction of `SellingBody` + `PartnerPopover` + `RulesPopover`
 * from ConfigurationSections.tsx (lines 840-1097). No markup changes.
 *
 * Source of original Category lift: ConfigureCategory.tsx FulfillmentSection
 * (lines 1651-1912). Items state binds: sellingScope, specificPartners,
 * partnerRules, plus togglePartner & updatePartnerRules callbacks.
 */
import React, { useMemo, useRef, useState } from 'react';
import {
  Plus, Trash2, Users, Store, Banknote,
  Search, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
} from 'lucide-react';
import { RadioOption } from './configAtoms';
import { BASE_CURRENCY, isBaseCurrency } from '@/app/currency/currencies';
import { basePrefix } from '@/app/currency/itemMoney';
import { currencyDecimals } from '@/app/currency/money';
import { pricePrefix } from '@/app/currency/vendorFx';
import {
  DEFAULT_PRICE_UOM,
  isDuplicatePrice, newPriceRowId, nextPriceCurrency, regionalPriceInvalid,
  takenCurrencies,
  type RegionalPriceDraft,
} from '@/app/currency/regionalPrices';
import { CurrencyPicker } from '../currency/CurrencyPicker';
import {
  ADDON, BIN_W, BOX, BOX_BAD, BaseTag, CODE, INPUT, ONE_LINE_MIN, UNIT_W, cleanDecimal, useIsWide,
} from '../currency/VendorPriceFields';
import { QV_UOM_ALL_INDEXABLE, QV_UOM_OPTIONS, UomPicker, lookupUom } from './purchasing/qualifyConfig';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ConfigCard } from './CreateItemModal';
import { SelectCustomersModal } from './SelectCustomersModal';
import { AVAILABLE_VENDORS } from '../../context/purchasing/mockData';
import type { AvailableVendor } from '../../context/purchasing/types';
import type { AdvancedConfig } from './ItemConfigurationMaster';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';

interface SellingSectionProps {
  config: AdvancedConfig;
  onConfigChange: (key: keyof AdvancedConfig, value: any) => void;
  togglePartner: (partnerId: string) => void;
  updatePartnerRules: (partnerId: string, ruleIds: string[]) => void;
}

export function SellingSection({ config, onConfigChange, togglePartner, updatePartnerRules }: SellingSectionProps) {
  void updatePartnerRules; // pricing rules removed from this surface
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);

  const sellingScope = config.sellingScope;
  const specificPartners = config.specificPartners || [];

  /* ── Defined prices (visible only when sellingScope === 'all') ──
     One list (Mahad, 30 Nov 2026): an item can have its own price in any
     currency. The base-currency rows are the item's `pricing`, the first one
     being the base price, which can't be removed; rows in another currency
     are its `regionalPrices`. A row that switches to or from the base
     currency moves between the two. */
  const pricing = config.pricing || [];
  const regional: RegionalPriceDraft[] = config.regionalPrices || [];
  const priceRows: PriceListRow[] = [
    ...pricing.map((p: any, i: number) => ({ id: p.id, currency: BASE_CURRENCY, price: p.price, uom: p.uom || DEFAULT_PRICE_UOM, isBasePrice: i === 0, list: 'pricing' as const })),
    ...regional.map((r) => ({ id: r.id, currency: r.currency, price: r.unitPrice, uom: r.uom || DEFAULT_PRICE_UOM, isBasePrice: false, list: 'regional' as const })),
  ];
  const addPrice = () => {
    // No base price yet: that comes first.
    if (pricing.length === 0) {
      onConfigChange('pricing', [{ id: `pt-${Date.now()}`, price: '0.00', uom: DEFAULT_PRICE_UOM }] as any);
      return;
    }
    const uom = pricing[0]?.uom || DEFAULT_PRICE_UOM;
    const currency = nextPriceCurrency(priceRows, uom);
    if (!currency) return;
    onConfigChange('regionalPrices', [...regional, { id: newPriceRowId(), currency, unitPrice: '', uom }] as any);
  };
  const updatePrice = (row: PriceListRow, patch: { currency?: string; price?: string; uom?: string }) => {
    const currency = patch.currency ?? row.currency;
    const price = patch.price ?? row.price;
    const uom = patch.uom ?? row.uom;
    if (row.list === 'pricing' && !isBaseCurrency(currency)) {
      onConfigChange('pricing', pricing.filter((p: any) => p.id !== row.id) as any);
      onConfigChange('regionalPrices', [...regional, { id: row.id, currency, unitPrice: price, uom }] as any);
      return;
    }
    if (row.list === 'regional' && isBaseCurrency(currency)) {
      onConfigChange('regionalPrices', regional.filter((r) => r.id !== row.id) as any);
      onConfigChange('pricing', [...pricing, { id: row.id, price, uom }] as any);
      return;
    }
    if (row.list === 'pricing') {
      onConfigChange('pricing', pricing.map((p: any) => (p.id === row.id ? { ...p, price, uom } : p)) as any);
    } else {
      onConfigChange('regionalPrices', regional.map((r) => (r.id === row.id ? { ...r, currency, unitPrice: price, uom } : r)) as any);
    }
  };
  const removePrice = (row: PriceListRow) => {
    if (row.isBasePrice) return;
    if (row.list === 'pricing') onConfigChange('pricing', pricing.filter((p: any) => p.id !== row.id) as any);
    else onConfigChange('regionalPrices', regional.filter((r) => r.id !== row.id) as any);
  };

  /* ── Bulk add from SelectCustomersModal ── */
  const addCustomers = (vendors: AvailableVendor[]) => {
    const ids = vendors.map((v) => v.id);
    const next = Array.from(new Set([...specificPartners, ...ids]));
    onConfigChange('specificPartners', next);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <ConfigCard
        title="Selling Scope"
        icon={Store}
        tooltip="Control which partners can sell this item. Choose between making it available to all partners or restricting it to a specific list."
      >
        <div className="flex flex-col gap-4">
          {/* Scope options — Category-literal RadioOption cards */}
          <div className="flex flex-col gap-3">
            <RadioOption
              selected={sellingScope === 'all'}
              onSelect={() => onConfigChange('sellingScope', 'all')}
              label="Sell to all partners (customers)"
              desc="This item is available to all partners with no exception."
            />
            <RadioOption
              selected={sellingScope === 'specific'}
              onSelect={() => onConfigChange('sellingScope', 'specific')}
              label="Sell to specific partners only"
              desc="Restricts this item to a selected list of partners only. Useful for exclusive products or contract-based arrangements."
            />
          </div>

          {/* Specific partners config */}
          {sellingScope === 'specific' && (
            <div className="mt-2">
              <SpecificPartnersPanel
                partnerIds={specificPartners}
                onRemove={togglePartner}
                onOpenPicker={() => setPartnerModalOpen(true)}
              />
            </div>
          )}
        </div>
      </ConfigCard>

      {/* Custom price per unit — visible only when selling to all partners.
          Copy of 30 Nov 2026 (Mahad); the base currency is the company's. */}
      {sellingScope === 'all' && (
        <ConfigCard
          title="Custom price per unit"
          icon={Banknote}
          tooltip={`The price for one unit of this item. The first price is your base price in ${BASE_CURRENCY} and is always there. Add prices in other currencies to set them yourself; any currency without its own price converts from ${BASE_CURRENCY} at the order's exchange rate and shows as an estimate.`}
          action={
            <button
              type="button"
              onClick={addPrice}
              className="inline-flex items-center gap-1 text-[12px] text-primary hover:underline underline-offset-2 cursor-pointer"
              style={{ fontWeight: 600 }}
            >
              <Plus className="w-3.5 h-3.5" />
              Add price
            </button>
          }
        >
          <DefinedPrices rows={priceRows} onUpdate={updatePrice} onRemove={removePrice} />
        </ConfigCard>
      )}

      {/* Select Customers Modal — multi-select picker mirroring Add Vendor design */}
      <SelectCustomersModal
        open={partnerModalOpen}
        onOpenChange={setPartnerModalOpen}
        existingIds={specificPartners}
        onSubmit={addCustomers}
      />
    </div>
  );
}

/* ── DefinedPrices — the item's prices, one row each (Mahad, 30 Nov 2026).
   The first row is the base price, in the base currency: it shows the plain
   code and a Base tag, and can't be removed. "Add price" adds a row with its own currency
   (picked inside the price field), unit of measure and a remove button. No
   figure in base beside a price (Mahad, 30 Nov 2026: the "≈ ₨… today" is
   gone). One price per currency and unit; a price in another currency must
   be above 0.
   Mahad, 2 Dec 2026: the rows of the Edit Vendors drawer's Defined prices
   (Pricing & Ordering), in its sizes: 36px rows with the currency symbol in
   a grey cell; the unit picker with its symbol ("Each EA"). Only the rows sit
   in the card, with no "Defined prices" head: "Add price" is on the Custom
   price per unit heading. The rows keep to the width of a form column
   rather than the page's. ── */
type PriceListRow = {
  id: string;
  currency: string;
  price: string;
  uom: string;
  /** The first base-currency row: the item's base price. */
  isBasePrice: boolean;
  list: 'pricing' | 'regional';
};

const UOM_LIST = [...QV_UOM_OPTIONS, ...QV_UOM_ALL_INDEXABLE];

/** The unit picker's id for a saved unit. An item's first price takes the
 *  item's stocking unit, often its short form ("ea", "kg", "m"), which the
 *  picker knows as Each, Kilogram, Meter. Only what the picker shows: the
 *  saved unit stays as it is until a unit is picked. */
function pickerUom(uom: string): string {
  const key = (uom || DEFAULT_PRICE_UOM).toLowerCase();
  return UOM_LIST.find((u) => u.id.toLowerCase() === key)?.id
    ?? UOM_LIST.find((u) => u.symbol.toLowerCase() === key)?.id
    ?? uom;
}
const unitLabel = (uom: string) => lookupUom(pickerUom(uom)).label;

function DefinedPrices({
  rows,
  onUpdate,
  onRemove,
}: {
  rows: PriceListRow[];
  onUpdate: (row: PriceListRow, patch: { currency?: string; price?: string; uom?: string }) => void;
  onRemove: (row: PriceListRow) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const wide = useIsWide(ref, ONE_LINE_MIN);
  // A blank price shows its error once the field has been left.
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const touch = (id: string) => setTouched((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));

  return (
    <div ref={ref} className="max-w-[640px]">
      <div className="space-y-2">
        {rows.length === 0 ? (
          <p className="py-3 text-center text-[11.5px] text-slate-500">No prices yet. Select Add price to set your base price.</p>
        ) : rows.map((row) => {
          const isBase = isBaseCurrency(row.currency);
          const invalid = !isBase && regionalPriceInvalid({ unitPrice: row.price });
          const duplicate = isDuplicatePrice(rows, row.id);
          const showInvalid = invalid && (row.price !== '' || touched.has(row.id));
          // Units this row's currency already has a price for.
          const unitTaken = new Set(
            rows
              .filter((r) => r.id !== row.id && r.currency.toUpperCase() === row.currency.toUpperCase())
              .map((r) => pickerUom(r.uom)),
          );

          const box = (
            <div className={`${showInvalid || duplicate ? BOX_BAD : BOX} flex-1 min-w-0`}>
              <span className={ADDON} style={{ fontWeight: 500 }}>{isBase ? basePrefix() : pricePrefix(row.currency)}</span>
              <input
                inputMode="decimal"
                value={row.price}
                onChange={(e) => onUpdate(row, { price: cleanDecimal(e.target.value) })}
                onBlur={() => touch(row.id)}
                placeholder={(0).toFixed(currencyDecimals(row.currency))}
                aria-label={row.isBasePrice ? `Base price in ${BASE_CURRENCY} per ${unitLabel(row.uom)}` : `Price in ${row.currency} per ${unitLabel(row.uom)}`}
                aria-invalid={showInvalid || duplicate || undefined}
                className={INPUT}
              />
              {row.isBasePrice ? (
                <>
                  <BaseTag />
                  <span className={CODE} style={{ fontWeight: 500 }}>{BASE_CURRENCY}</span>
                </>
              ) : (
                <span className="inline-flex items-center pr-2 shrink-0">
                  <CurrencyPicker
                    inline
                    value={row.currency}
                    onPick={(code) => onUpdate(row, { currency: code })}
                    exclude={takenCurrencies(rows, row.id)}
                    ariaLabel={`Currency of this price, ${row.currency}`}
                  />
                </span>
              )}
            </div>
          );
          const unit = (
            <div className="shrink-0" style={{ width: UNIT_W }}>
              <UomPicker
                value={pickerUom(row.uom)}
                onChange={(uom) => onUpdate(row, { uom })}
                disabledIds={unitTaken}
                triggerClassName="h-9 rounded-lg"
              />
            </div>
          );
          const bin = row.isBasePrice ? (
            // The base price can't be removed: keep the column.
            <span className="shrink-0" style={{ width: BIN_W }} aria-hidden />
          ) : (
            <Tooltip delayDuration={250}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onRemove(row)}
                  className="h-9 shrink-0 rounded-md text-slate-400 hover:text-destructive hover:bg-red-50 transition-colors cursor-pointer flex items-center justify-center"
                  style={{ width: BIN_W }}
                  aria-label={`Remove the ${row.currency} price per ${unitLabel(row.uom)}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-[11px]">Remove price</TooltipContent>
            </Tooltip>
          );

          return (
            <div key={row.id}>
              {wide ? (
                <div className="flex items-center gap-1.5">{box}{unit}{bin}</div>
              ) : (
                <>
                  <div className="flex items-center gap-1.5">{box}{bin}</div>
                  <div className="mt-1.5">{unit}</div>
                </>
              )}
              {(showInvalid || duplicate) && (
                <p className="mt-0.5 pl-0.5 text-[10.5px] text-[#B91C1C]">
                  {duplicate ? `Another price is already set in ${row.currency} per ${unitLabel(row.uom)}.` : 'Enter a price above 0.'}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {/* No lines under the prices (copy of 30 Nov 2026): the heading's info
          icon says the base price is always there and that a currency without its own
          price converts at the order's exchange rate. */}
    </div>
  );
}

/* ── SpecificPartnersPanel — vendor-style list view for selected customers.
   Mirrors the QualifiedVendorsPanel layout: bordered card with toolbar
   (search + count + "Add Partner" pill button on the right), simplified
   list rows (avatar + name + role badges + location + remove), and a
   pagination footer with records-per-page select. ── */
function SpecificPartnersPanel({
  partnerIds, onRemove, onOpenPicker,
}: {
  partnerIds: string[];
  onRemove: (id: string) => void;
  onOpenPicker: () => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const partners = useMemo(
    () =>
      partnerIds
        .map((id) => AVAILABLE_VENDORS.find((v) => v.id === id))
        .filter(Boolean) as AvailableVendor[],
    [partnerIds],
  );

  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return partners;
    return partners.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.address ?? p.location ?? '').toLowerCase().includes(q),
    );
  }, [partners, searchQuery]);

  const totalCount = visible.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = totalCount === 0 ? 0 : (safePage - 1) * pageSize;
  const endIdx = Math.min(safePage * pageSize, totalCount);
  const pageRows = useMemo(
    () => visible.slice((safePage - 1) * pageSize, safePage * pageSize),
    [visible, safePage, pageSize],
  );

  const getPageNumbers = () => {
    const pages: (number | '...')[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (safePage > 3) pages.push('...');
      const start = Math.max(2, safePage - 1);
      const end = Math.min(totalPages - 1, safePage + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (safePage < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  const addPartnerButton = (
    <button
      type="button"
      onClick={onOpenPicker}
      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-[13px] cursor-pointer transition-colors"
      style={{ fontWeight: 600, backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', color: '#1E40AF' }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = '#DBEAFE'; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = '#EFF6FF'; }}
    >
      <Plus className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Add Partner</span>
    </button>
  );

  const emptyMessage = (() => {
    if (partners.length === 0) return "No partners yet. Click 'Add Partner' to select one or more customers for this item.";
    if (searchQuery.trim() && totalCount === 0) return 'No partners match your search.';
    return null;
  })();

  return (
    <div className="border border-border rounded-xl bg-card flex flex-col overflow-clip">
      {/* Toolbar — Search + count + Add button */}
      <div className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-2 shrink-0 flex-wrap">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70 pointer-events-none" />
            <Input
              placeholder="Search partners by name or location..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              className="pl-9 h-9 text-sm bg-white border-border/80 shadow-sm placeholder:text-muted-foreground/50 focus-visible:border-primary focus-visible:ring-primary/20"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-sm tabular-nums mr-1 hidden sm:inline" style={{ fontWeight: 500 }}>
            {totalCount !== partners.length ? (
              <>
                <span className="text-foreground">{totalCount}</span>
                <span className="text-muted-foreground/60"> of </span>
                <span className="text-muted-foreground">{partners.length}</span>
                <span className="text-muted-foreground/70"> partners</span>
              </>
            ) : (
              <>
                <span className="text-foreground">{partners.length}</span>
                <span className="text-muted-foreground/70"> partners</span>
              </>
            )}
          </span>
          {addPartnerButton}
        </div>
      </div>

      {/* List body / empty state */}
      <div className="border-t border-border/60 flex flex-col">
        {emptyMessage ? (
          <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
            <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
              <Users className="w-6 h-6 text-muted-foreground" />
            </div>
            <p className="text-sm" style={{ fontWeight: 500 }}>{emptyMessage}</p>
          </div>
        ) : (
          <div className="px-4 py-4">
            <div className="flex flex-col gap-2.5">
              {pageRows.map((p) => {
                const avatarLabel = p.code ?? p.name.trim().charAt(0).toUpperCase();
                const avatarBg = p.avatarColor ?? '#1F2937';
                const avatarFs = avatarLabel.length >= 3 ? 11 : avatarLabel.length === 2 ? 13 : 15;
                return (
                  <div
                    key={p.id}
                    className="group bg-white border border-[#E8ECF1] rounded-xl shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:border-blue-200 hover:shadow-[0_4px_16px_-4px_rgba(10,119,255,0.10)] transition-all flex items-center gap-3 p-3"
                  >
                    <div
                      className="rounded-full flex items-center justify-center shrink-0 text-white"
                      style={{ width: 36, height: 36, backgroundColor: avatarBg, fontSize: avatarFs, fontWeight: 700, letterSpacing: '-0.01em' }}
                    >
                      {avatarLabel}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="text-[13px] text-slate-700 truncate" style={{ fontWeight: 600 }}>{p.name}</p>
                        <div className="flex items-center gap-1 shrink-0">
                          {(p.partnerRoles ?? ['Customer']).map((role) => (
                            <span
                              key={role}
                              className="inline-flex items-center px-2 py-0.5 text-[11px] rounded-md border font-medium"
                              style={
                                role === 'Vendor'
                                  ? { backgroundColor: '#EFF6FF', color: '#1E40AF', borderColor: '#BFDBFE' }
                                  : { backgroundColor: '#F5F3FF', color: '#5B21B6', borderColor: '#DDD6FE' }
                              }
                            >
                              {role}
                            </span>
                          ))}
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate leading-relaxed mt-0.5">{p.address ?? p.location}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(p.id)}
                      className="shrink-0 w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                      title="Remove partner"
                      aria-label={`Remove ${p.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Pagination */}
        {totalCount > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-center px-4 py-3 border-t border-border gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>Records per page</span>
                <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(1); }}>
                  <SelectTrigger className="w-[70px] h-8"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="20">20</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="100">100</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <span className="text-xs text-muted-foreground hidden sm:inline">
                Showing {startIdx + 1}-{endIdx} of {totalCount}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" disabled={safePage === 1} onClick={() => setPage(1)}>
                <ChevronsLeft className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="sm" className="h-8 gap-1 text-sm text-muted-foreground" disabled={safePage === 1} onClick={() => setPage(Math.max(1, safePage - 1))}>
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </Button>
              {getPageNumbers().map((pg, idx) =>
                pg === '...' ? (
                  <span key={`dots-${idx}`} className="px-1 text-sm text-muted-foreground">...</span>
                ) : (
                  <Button
                    key={pg}
                    variant={safePage === pg ? 'default' : 'ghost'}
                    size="sm"
                    className={`h-8 w-8 p-0 text-sm ${safePage === pg ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
                    onClick={() => setPage(pg as number)}
                  >
                    {pg}
                  </Button>
                ),
              )}
              <Button variant="ghost" size="sm" className="h-8 gap-1 text-sm text-muted-foreground" disabled={safePage === totalPages} onClick={() => setPage(Math.min(totalPages, safePage + 1))}>
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0" disabled={safePage === totalPages} onClick={() => setPage(totalPages)}>
                <ChevronsRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
