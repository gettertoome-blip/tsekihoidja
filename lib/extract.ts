import { SAMPLES, type Sample } from "@/lib/samples";

export type Extracted = Pick<Sample, "seller" | "date" | "content" | "total">;

export type ExtractMeta = {
  source: "llm" | "failed";
  model: string;
  ms: number;
  reason?: string;
};

const EMPTY: Extracted = { seller: "", date: "", content: "", total: "" };

/**
 * Real extractor: sends the (already compressed) photo to POST /api/extract.
 * Never throws; on any problem it returns empty fields with source "failed".
 */
export async function serverExtract(image: Blob): Promise<{ data: Extracted; meta: ExtractMeta }> {
  const started = Date.now();
  const failed = (reason: string) => ({
    data: { ...EMPTY },
    meta: { source: "failed" as const, model: "", ms: Date.now() - started, reason },
  });
  try {
    const form = new FormData();
    form.set("file", image, "receipt.jpg");
    const res = await fetch("/api/extract", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return failed(`http_${res.status}`);
    const body = await res.json();
    if (!body?.data || !body?.meta) return failed("bad_response");
    return { data: { ...EMPTY, ...body.data }, meta: body.meta };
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
