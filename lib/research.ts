// Pure functions for the study log: no database, no environment.

export type Product = { name: string; price: string; extra?: boolean };
// The receipt total is deliberately not part of the study data.
export type LogValues = { seller: string; date: string; products: Product[] };
/** A saved product; `index` points to the line the model returned (if any). */
export type SavedProduct = Product & { index?: number };

export type Metrics = {
  correctedFieldsCount: number | null;
  productsLlmCount: number | null;
  productsPreselectedCount: number | null;
  productsSavedCount: number;
  productsRenamedCount: number | null;
  productsPriceChangedCount: number | null;
};

const text = (v: string) => v.trim().toLowerCase();

function amount(v: string): number | null {
  const raw = v.trim().replace(",", ".");
  const n = Number(raw);
  return raw && Number.isFinite(n) ? n : null;
}

/**
 * Compares the model's answer with what the user saved. `llm` is null when the
 * reading failed: the comparison fields are then null (not 0), so failed
 * readings never count towards accuracy.
 *
 * Products are compared line by line: each saved product against the line the
 * model read for it. Lines the user did not save do not count as differences.
 * A saved product without such a line (typed by hand) counts as a difference.
 */
export function computeMetrics(
  llm: LogValues | null,
  confirmed: { seller: string; date: string; products: SavedProduct[] },
): Metrics {
  const productsSavedCount = confirmed.products.length;
  if (!llm) {
    return {
      correctedFieldsCount: null,
      productsLlmCount: null,
      productsPreselectedCount: null,
      productsSavedCount,
      productsRenamedCount: null,
      productsPriceChangedCount: null,
    };
  }
  let renamed = 0;
  let repriced = 0;
  let unread = 0;
  for (const p of confirmed.products) {
    const original = p.index === undefined ? undefined : llm.products[p.index];
    if (!original) {
      unread++;
      continue;
    }
    if (text(original.name) !== text(p.name)) renamed++;
    if (amount(original.price) !== amount(p.price)) repriced++;
  }
  const corrected = [
    text(llm.seller) !== text(confirmed.seller),
    llm.date.trim() !== confirmed.date.trim(),
    renamed + repriced + unread > 0,
  ].filter(Boolean).length;

  return {
    correctedFieldsCount: corrected,
    productsLlmCount: llm.products.length,
    productsPreselectedCount: llm.products.filter((p) => !p.extra).length,
    productsSavedCount,
    productsRenamedCount: renamed,
    productsPriceChangedCount: repriced,
  };
}

export type CsvRow = {
  id: string;
  userId: string;
  participantCode: string;
  captureId: string;
  receiptImageId: string | null;
  uploadAt: Date;
  savedAt: Date | null;
  extractSource: string;
  extractModel: string;
  extractMs: number;
  failReason: string | null;
  llmValues: unknown;
  confirmedValues: unknown;
  correctedFieldsCount: number | null;
  productsLlmCount: number | null;
  productsPreselectedCount: number | null;
  productsSavedCount: number | null;
  productsRenamedCount: number | null;
  productsPriceChangedCount: number | null;
};

const COLUMNS = [
  "id", "userId", "participantCode", "captureId", "receiptImageId", "uploadAt", "savedAt", "durationSeconds",
  "extractSource", "extractModel", "extractMs", "failReason",
  "correctedFieldsCount", "productsLlmCount", "productsPreselectedCount", "productsSavedCount", "productsRenamedCount",
  "productsPriceChangedCount", "seller_llm", "seller_confirmed", "date_llm", "date_confirmed",
  "llmValues_json", "confirmedValues_json",
] as const;

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  // Receipt text must not turn into a spreadsheet formula when opened in Excel.
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** UTF-8 CSV with BOM, comma separated, ISO 8601 UTC times. */
export function toCsv(rows: CsvRow[]): string {
  const lines = rows.map((r) => {
    const llm = r.llmValues as LogValues | null;
    const confirmed = r.confirmedValues as LogValues | null;
    const record: Record<(typeof COLUMNS)[number], unknown> = {
      ...r,
      uploadAt: r.uploadAt.toISOString(),
      savedAt: r.savedAt?.toISOString(),
      durationSeconds: r.savedAt ? (r.savedAt.getTime() - r.uploadAt.getTime()) / 1000 : null,
      seller_llm: llm?.seller,
      seller_confirmed: confirmed?.seller,
      date_llm: llm?.date,
      date_confirmed: confirmed?.date,
      llmValues_json: llm ? JSON.stringify(llm) : null,
      confirmedValues_json: confirmed ? JSON.stringify(confirmed) : null,
    };
    return COLUMNS.map((c) => cell(record[c])).join(",");
  });
  return "﻿" + [COLUMNS.join(","), ...lines].join("\r\n") + "\r\n";
}
