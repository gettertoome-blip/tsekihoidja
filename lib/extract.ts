import { SAMPLES, type Sample } from "@/lib/samples";

export type Extracted = Pick<Sample, "seller" | "date" | "content" | "total">;

export type ExtractMeta = {
  source: "llm" | "failed";
  model: string;
  ms: number;
  reason?: string;
};

const EMPTY: Extracted = { seller: "", date: "", content: "", total: "" };

/** One product line of a receipt. `extra` marks bags, deposits, delivery etc. */
export type ReceiptItem = { name: string; price: string; extra: boolean; category: string };

export const MAX_CONTENT = 300;

/** Comma-separated product names; whole names only, within the content limit. */
export function contentFromItems(items: ReceiptItem[]): string {
  let out = "";
  for (const { name } of items) {
    const next = out ? `${out}, ${name}` : name;
    if (next.length <= MAX_CONTENT) out = next;
  }
  return out;
}

/**
 * Real extractor: sends the (already compressed) photo to POST /api/extract.
 * Never throws; on any problem it returns empty fields with source "failed".
 */
export async function serverExtract(
  image: Blob,
  captureId: string,
): Promise<{ data: Extracted; items: ReceiptItem[]; meta: ExtractMeta }> {
  const started = Date.now();
  const failed = (reason: string) => ({
    data: { ...EMPTY },
    items: [] as ReceiptItem[],
    meta: { source: "failed" as const, model: "", ms: Date.now() - started, reason },
  });
  try {
    const form = new FormData();
    form.set("file", image, "receipt.jpg");
    if (captureId) form.set("captureId", captureId);
    const res = await fetch("/api/extract", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return failed(`http_${res.status}`);
    const body = await res.json();
    if (!body?.data || !body?.meta) return failed("bad_response");
    return {
      data: { ...EMPTY, ...body.data },
      items: Array.isArray(body.items) ? body.items : [],
      meta: body.meta,
    };
  } catch {
    return failed("network");
  }
}

export function fromSample(s: Sample): Extracted {
  return { seller: s.seller, date: s.date, content: s.content, total: s.total };
}

/**
 * MOCK extractor: no OCR and no external service. After a short delay it
 * returns realistic Estonian sample data. A demo sample returns its own data
 * (so the printed date matches the form); any other photo gets a random one.
 */
export async function mockExtract(sampleId?: string): Promise<{ sample: Sample; data: Extracted }> {
  await new Promise((r) => setTimeout(r, 1500));
  const sample =
    SAMPLES.find((s) => s.id === sampleId) ?? SAMPLES[Math.floor(Math.random() * SAMPLES.length)];
  return { sample, data: fromSample(sample) };
}
