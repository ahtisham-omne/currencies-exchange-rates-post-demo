/* Omne Data Imports: the hub's import history is the one every "View Import History" opens, so an
 * import run inside a module app is also written as a hub record, in the hub's own shape and keys:
 *   omne:import-history         the listing entry (array, newest first)
 *   omne:module-import-detail   the record page payload (object by import id)
 * Same id as the app's own record, so the app pages and the hub pages describe one import.
 * Pure localStorage writes: the apps cannot import the hub's code. Same file in every app.
 * See docs/import-flow/README.md for the contract and docs/import-flow/apps.md for the per-app wiring. */

export const HUB_HISTORY_KEY = "omne:import-history";
export const HUB_DETAIL_KEY = "omne:module-import-detail";

/** The hub counts "Created" and "Updated" as imported; "Updated" rows get the Update chip on its record page.
 *  "No change" rows matched a record and changed nothing, so the import skipped them (not failed). */
export type HubRowOutcome = "Created" | "Updated" | "Skipped" | "Failed" | "No change";

export interface HubRecord {
  [columnKey: string]: string | number | undefined;
  _row: number;
  _outcome: HubRowOutcome;
  _message?: string;
}

export interface HubHistoryEntry {
  id: string;
  moduleSlug: string;
  name: string;
  fileName: string;
  description?: string;
  dateISO: string;
  importerKey: string;
  recordCount: number;
  importedCount: number;
  failedCount: number;
  parentId?: string;
  correctionKind?: "inline" | "reimport";
}

export interface HubImportDetail {
  id: string;
  moduleSlug: string;
  name: string;
  description?: string;
  dateISO: string;
  importerKey: string;
  fileName: string;
  records: HubRecord[];
}

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readJson<T>(key: string, fallback: T): T {
  const s = storage();
  if (!s) return fallback;
  try {
    const raw = s.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(key, JSON.stringify(value));
  } catch {
    /* quota or unavailable: the app's own record still exists */
  }
}

/** An app record row in the hub's shape. The app stores write "Updated" themselves, which passes
 *  through; `updated` is kept for a caller that records an update as "Created". */
export function toHubRecord<T extends { _row: number; _outcome: string; _message?: string }>(rec: T, updated = false): HubRecord {
  const outcome = rec._outcome === "Updated" || (updated && rec._outcome === "Created") ? "Updated" : (rec._outcome as HubRowOutcome);
  const out = { ...(rec as unknown as Record<string, string | number | undefined>), _row: rec._row, _outcome: outcome } as HubRecord;
  if (!rec._message) delete out._message;
  return out;
}

/** Write (or replace) one import in the hub stores: its listing entry and its record page payload. */
export function writeHubImport(entry: HubHistoryEntry, detail: HubImportDetail): void {
  const list = readJson<HubHistoryEntry[]>(HUB_HISTORY_KEY, []).filter((e) => e.id !== entry.id);
  writeJson(HUB_HISTORY_KEY, [entry, ...list]);
  const all = readJson<Record<string, HubImportDetail>>(HUB_DETAIL_KEY, {});
  all[detail.id] = detail;
  writeJson(HUB_DETAIL_KEY, all);
}

/** After a correction changed a parent import, mirror the parent's new records and counts. */
export function patchHubParent(parentId: string, records: HubRecord[], counts: { importedCount: number; failedCount: number }): void {
  const list = readJson<HubHistoryEntry[]>(HUB_HISTORY_KEY, []);
  const idx = list.findIndex((e) => e.id === parentId);
  if (idx !== -1) {
    list[idx] = { ...list[idx], ...counts };
    writeJson(HUB_HISTORY_KEY, list);
  }
  const all = readJson<Record<string, HubImportDetail>>(HUB_DETAIL_KEY, {});
  if (all[parentId]) {
    all[parentId] = { ...all[parentId], records };
    writeJson(HUB_DETAIL_KEY, all);
  }
}

/** A listing export, in the hub's Data Import/Export history: the saved file name, who exported and
 *  when (kind "export", recordCount = records in the file; no detail page). Same shape the hub writes. */
export const HUB_EXPORT_DETAIL_KEY = "omne:export-detail";

export function writeHubExport(input: { moduleSlug: string; fileName: string; recordCount: number; importerKey: string; table: { entity: string; headers: string[]; body: string[][] } }): void {
  const now = new Date();
  const entry = {
    id: `exp-${now.getTime()}`,
    kind: "export" as const,
    moduleSlug: input.moduleSlug,
    name: input.fileName,
    fileName: input.fileName,
    dateISO: now.toISOString(),
    importerKey: input.importerKey,
    recordCount: input.recordCount,
  };
  writeJson(HUB_EXPORT_DETAIL_KEY, { ...readJson<Record<string, unknown>>(HUB_EXPORT_DETAIL_KEY, {}), [entry.id]: input.table });
  writeJson(HUB_HISTORY_KEY, [entry, ...readJson<unknown[]>(HUB_HISTORY_KEY, [])]);
}
