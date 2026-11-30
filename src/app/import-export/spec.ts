/* The export half of the Import Export plugin's EntitySpec (omne-import-export
 * 1.1.3, assets/reference/partners/import-export/spec.ts), for a module that
 * exports and never imports: Currency & Exchange Rates (30 Nov 2026). The
 * currency library is the fixed ISO 4217 list and the daily market rates come
 * from Open Exchange Rates, so there is no template, review or apply step, and
 * no import columns for an export field's help to fall back on.
 *
 * `ExportField` is the plugin's, field for field. `ExportSpec` keeps the
 * plugin's names for everything the Export modal reads (entity, nouns,
 * moduleSlug, exportFields) and adds the two things an import spec would have
 * given it: the list separator (the plugin's `data.listSeparator`) and whether
 * the listing leaves archived records out of "all". */

/** The plugin's default list separator for multi-value cells in a CSV. */
export const LIST_SEPARATOR = "|";

export interface ExportField<T> {
  id: string;
  label: string;
  /** Cannot be unchecked in the export modal (the identity column). */
  locked?: boolean;
  /** True for the listing's own columns; the rest are export-only fields. */
  listing?: boolean;
  /** Listing column key when it differs from `id` (for default-checked lookup). */
  listingKey?: string;
  /** Ticked when the Export modal opens. Unset: ticked when it is a listing column the listing shows. */
  defaultChecked?: boolean;
  /** Info-icon tooltip in the Export modal, and the column's line on the Excel Glossary. */
  helpText?: string;
  extract: (row: T) => string | string[] | number | null | undefined;
}

export interface ExportSpec<T = unknown> {
  /** Plural, title case: "Export {entity}", the file name and the Excel sheet. */
  entity: string;
  entitySingular: string;
  nounLower: string;
  nounPluralLower: string;
  /** Data Import/Export's slug for the module (the hub's export history). */
  moduleSlug: string;
  exportFields: ExportField<T>[];
  /** Multi-value cells in a CSV: "|" (the plugin's default) or ",". */
  listSeparator?: string;
  /** The listing keeps archived records out of "all", and the scope line says
   *  so ("..., except archived ..."). Off for a listing with no archive. */
  archivedLeftOut?: boolean;
}
