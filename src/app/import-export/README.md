# Export, from the Import Export plugin

Currency & Exchange Rates exports its listings with the org plugin
`omne-import-export` (1.1.3, 11/18/2026), built from the Partners reference
on 30 Nov 2026. It exports and never imports: the Currency Library is the
fixed ISO 4217 list, daily market rates are read from Open Exchange Rates,
and nobody asked to import corporate rates. So this folder holds the
plugin's walkthrough section L (Export) and none of A to K.

## Where it opens

| Listing | Opens from | Spec |
|---|---|---|
| Currency Library | Actions › Export; bulk bar Export Selected | `CURRENCIES_EXPORT_SPEC` |
| Exchange Rates, Daily Market Rates | Actions › Export (the open tab) | `DAILY_MARKET_RATES_EXPORT_SPEC` |
| Exchange Rates, Corporate Rates | Actions › Export (the open tab); bulk bar Export Selected | `CORPORATE_RATES_EXPORT_SPEC` |

Each listing also opens its modal from Data Import/Export with `?export=1`
(the plugin's handshake, in `useListingExport.tsx`).

A currency's page keeps its one-click "Export Linked Transactions" CSV
(`pages/currency/exportCurrencies.ts`); the plugin covers listing exports.

## Decided for this module (Mahad, 30 Nov 2026)

- **Entry.** The plugin's trigger is an "Import/Export" menu left of the
  primary button. With nothing to import, the listing keeps its Actions menu
  (the CoA pattern), and its one item, Export, opens the plugin's modal.
- **Linked transactions** stay a one-click CSV on the currency's page.

## What differs from the reference, and why

| File | Change |
|---|---|
| `spec.ts` | The export half of the plugin's `EntitySpec` (`ExportSpec`): no import columns, template or routes. Adds `listSeparator` (the plugin's `data.listSeparator`) and `archivedLeftOut`. `ExportField` is the plugin's. |
| `export.ts` | `ExportSpec` for `EntitySpec`. A field's help is its own `helpText`: there is no import column to fall back on. |
| `ExportModal.tsx` | The kit's `pushToast` for sonner (one toast stack on the page). HSL tokens: this app's `--primary` and `--card` are HSL channels, so the drag colours read `hsl(var(...))`. The "all" scope line names archived records only where the listing leaves them out (`archivedLeftOut`): currencies and daily market rates have no archive. The scope banner's icon is Coins, not Users. |
| `useListingExport.tsx` | The export half of `useListingImportExport.tsx`, code for code: scope (all, filtered, selected), Include All, `?export=1`. Returns `openHeaderExport` for the Actions menu instead of rendering `ActionsMenu`. |
| `ui.tsx` | Only `ModalShell` and `TriCheckbox`, as they are. |
| `currentUser.ts` | `CURRENT_IMPORTER_KEY` is "aa", Ahtisham Ahmad, the user this app shows as signed in (Partners records "am"). |

Copied byte for byte (the checker's part B says "shared files match"):
`downloadName.ts`, `csvFile.ts`, `download.ts`, `exportLayout.mjs` (+ `.d.mts`),
`textMeasure.mjs` (+ `.d.mts`), `hubRecord.ts`.

## Reference files not built, and why

`check-import-export.mjs` lists 41 reference files this folder does not have.
Every one serves the import: the Import modal and template (`ActionsMenu`,
`ImportWizardModal`, `HowThisWorks`, `templateColumns`, `templateCsv`,
`templateExamples`, `templateLayout`, `templateText`, `templateWorkbook`,
`csvPreview`), the review (`ImportReviewModal`, `reviewParts`,
`IssuesBanner`, `SelectionBar`, `SkipRowsConfirm`, `NoChangeRows`,
`RequiredPill`, `columnResize`, `headerWidth`, `scrollToSelected`,
`numberDisplay`, `fieldEditors`, `updateCells`, `fileParser`, `validation`),
running and cancelling it (`CancelImportDialog`, `StoppedImportStrip`,
`ImportProgressBanner`, `ImportProgressPreview`, `stagedImport`), its notice
and history (`ImportNoticeBanner`, `ImportHistoryPage`, `ImportRecordPage`,
`importHistory`, `hubLink`, `recordExport`, `rowsPdf`, `failedRowId`), and
`useListingImportExport` (replaced by `useListingExport`). The module's own
import files (`spec.data.mjs`, `<module>Apply.ts`, `listingStore.ts`,
`hostBindings.tsx`, `hubSeeds.ts`) and `public/templates/` follow the same
way. Part A's five flags are import screens too.

## Needs the hub

Each export is written to Data Import/Export's history in local storage
(`hubRecord.ts`, `writeHubExport`: `omne:import-history` and
`omne:export-detail`), as the plugin does for a module outside the hub repo.
This prototype has no Data Import/Export page, so walkthrough L1 (Export from
the hub) and L4 (the history row and its record) can't be seen here.
