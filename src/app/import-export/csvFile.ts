/* What a CSV file Omne hands out looks like (2026-10-22), whatever builds it: a template, a customized
 * template, an export, failed rows, a record download.
 *
 *   - RFC 4180: one record per line, CRLF between records, fields separated by commas, a field holding
 *     a comma, a double quote or a line break wrapped in double quotes with inner quotes doubled, the
 *     header first.
 *   - UTF-8 with a byte order mark, so Excel (which otherwise reads a CSV in the system code page)
 *     shows accents and symbols such as "†" as typed.
 *
 * Builders keep producing plain CSV text; the download helpers and the template generators pass it
 * through here. Byte-identical in the hub (src/app/lib) and each module app (import-export /
 * import-adjustment). */

const BOM = "﻿";

/** CSV text as a file: BOM first, CRLF line breaks (also inside quoted fields, as RFC 4180 allows). */
export function csvFileText(text: string): string {
  return BOM + text.replace(/^﻿/, "").replace(/\r?\n/g, "\r\n");
}

export const isCsvName = (name: string) => /\.csv$/i.test(name);

const standard = new WeakSet<Blob>();

/** True once a Blob has been through `standardCsvBlob`. */
export const isStandardCsv = (blob: Blob) => standard.has(blob);

/** A CSV Blob as a standard file. The UTF-8 decoder drops any BOM the builder added, so the result
 *  carries exactly one. */
export async function standardCsvBlob(blob: Blob): Promise<Blob> {
  const text = new TextDecoder("utf-8").decode(await blob.arrayBuffer());
  const out = new Blob([csvFileText(text)], { type: "text/csv;charset=utf-8" });
  standard.add(out);
  return out;
}
