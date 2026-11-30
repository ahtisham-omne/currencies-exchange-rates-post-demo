/* Host hook for a listing page: the export half of the Import Export plugin's
 * useListingImportExport (omne-import-export 1.1.3), for a module that
 * exports and never imports (Currency & Exchange Rates, 30 Nov 2026). It owns
 * the Export modal, its scope (all, filtered or selected) and the
 * Data Import/Export handshake (`?export=1`); the code below is the plugin's,
 * with the import wizard, progress and notice taken out.
 *
 * Where the plugin's hook renders its Import/Export menu, this one returns
 * `openHeaderExport` for the listing's own Actions menu (Mahad, 30 Nov 2026:
 * keep the Actions menu, with Export in it, as there is nothing to import). */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ExportSpec } from "./spec";
import { ExportModal, type ExportContext } from "./ExportModal";

interface Args<T> {
  spec: ExportSpec<T>;
  /** Every exportable row (archived already excluded). */
  allRows: T[];
  /** The listing's filtered + sorted rows (archived already excluded). */
  filteredRows: T[];
  /** Read at click time: is any search / filter active. */
  isFiltered: () => boolean;
  columnVisibility: Record<string, boolean>;
  /** Resets the listing's search, quick filters, filters and column filters (Export modal "Include All"). */
  clearFilters?: () => void;
  /** Selects every row the listing shows (Export modal "Include All" on a selection). */
  selectAll?: () => void;
}

export function useListingExport<T>({ spec, allRows, filteredRows, isFiltered, columnVisibility, clearFilters, selectAll }: Args<T>) {
  const [exportOpen, setExportOpen] = useState(false);
  const [exportContext, setExportContext] = useState<ExportContext | null>(null);
  const [exportRows, setExportRows] = useState<T[]>([]);

  const openHeaderExport = useCallback(() => {
    const filtered = isFiltered();
    setExportContext(filtered ? { kind: "filtered", filteredCount: filteredRows.length, totalCount: allRows.length } : { kind: "all", totalCount: allRows.length });
    setExportRows(filteredRows);
    setExportOpen(true);
  }, [isFiltered, filteredRows, allRows.length]);
  /* Data Import/Export: the hub's Import/Export menu opens this listing with ?export=1 to show its
   * Export modal; the flag is read once and taken off the address. */
  const exportFromHub = useRef(typeof window !== "undefined" && new URLSearchParams(window.location.search).get("export") === "1");
  useEffect(() => {
    if (!exportFromHub.current) return;
    exportFromHub.current = false;
    const url = new URL(window.location.href);
    url.searchParams.delete("export");
    window.history.replaceState(window.history.state, "", url.toString());
    openHeaderExport();
  });

  const openSelectedExport = useCallback((rows: T[]) => {
    setExportContext({ kind: "selected", selectedCount: rows.length });
    setExportRows(rows);
    setExportOpen(true);
  }, []);

  /* Export modal scope actions: rows are resolved here, not from listing
     state that has not re-rendered yet. */
  const handleClearFilters = useCallback(() => {
    clearFilters?.();
    setExportContext({ kind: "all", totalCount: allRows.length });
    setExportRows(allRows);
  }, [clearFilters, allRows]);

  const handleSelectAll = useCallback(() => {
    selectAll?.();
    const filtered = isFiltered();
    setExportContext(filtered ? { kind: "filtered", filteredCount: filteredRows.length, totalCount: allRows.length } : { kind: "all", totalCount: allRows.length });
    setExportRows(filteredRows);
  }, [selectAll, isFiltered, filteredRows, allRows.length]);

  const modal = (
    <ExportModal spec={spec} open={exportOpen} onClose={() => setExportOpen(false)} context={exportContext} tableColumnVisibility={columnVisibility} rows={exportRows} onClearFilters={clearFilters ? handleClearFilters : undefined} onSelectAll={selectAll ? handleSelectAll : undefined} />
  );

  return { modal, openHeaderExport, openSelectedExport };
}
