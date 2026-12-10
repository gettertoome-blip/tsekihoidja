// Writes the study log. Logging must never break extraction or saving, so every
// function here swallows its own errors. Nothing is logged in demo mode.
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { demoEnabled } from "@/lib/demo";
import type { ExtractMeta, Extracted, ReceiptItem } from "@/lib/extract";
import { computeMetrics, type LogValues, type SavedProduct } from "@/lib/research";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function captureIdOf(v: unknown): string | null {
  return typeof v === "string" && UUID.test(v) ? v.toLowerCase() : null;
}

function warn(e: unknown) {
  console.warn("Research log skipped:", e instanceof Error ? e.name : "unknown");
}

/** Creates the row for an uploaded photo. A captureId that is already used is ignored. */
export async function logExtraction(args: {
  user: { id: string; name: string };
  captureId: string | null;
  uploadAt: Date;
  result: { data: Extracted; items: ReceiptItem[]; meta: ExtractMeta };
}) {
  const { user, captureId, uploadAt, result } = args;
  if (!captureId || demoEnabled()) return;
  const { data, items, meta } = result;
  const llmValues: LogValues | undefined =
    meta.source === "llm"
      ? {
          seller: data.seller,
          date: data.date,
          products: items.map((i) => ({ name: i.name, price: i.price, extra: i.extra })),
        }
      : undefined;
  try {
    // skipDuplicates: the unique captureId makes a reused id a no-op.
    await prisma.researchLog.createMany({
      data: [
        {
          userId: user.id,
          participantCode: user.name,
          captureId,
          uploadAt,
          extractSource: meta.source,
          extractModel: meta.model,
          extractMs: meta.ms,
          failReason: meta.reason ?? null,
          llmValues,
        },
      ],
      skipDuplicates: true,
    });
  } catch (e) {
    warn(e);
  }
}

/** Reads the client's list of saved products; null if it is not usable. */
function parseProducts(raw: unknown): SavedProduct[] | null {
  if (typeof raw !== "string" || raw.length > 20_000) return null;
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list) || list.length === 0 || list.length > 50) return null;
    return list.map((p) => ({
      index: Number.isInteger(p?.index) && p.index >= 0 ? (p.index as number) : undefined,
      name: String(p?.name ?? "").trim().slice(0, 300),
      price: String(p?.price ?? "").trim().slice(0, 20),
    }));
  } catch {
    return null;
  }
}

/** Fills in the row once the whole purchase has been saved. */
export async function logSave(args: {
  userId: string;
  captureId: string | null;
  receiptImageId: string;
  seller: string;
  date: string;
  products: unknown;
}) {
  const { userId, captureId, receiptImageId, seller, date } = args;
  if (!captureId || demoEnabled()) return;
  const products = parseProducts(args.products);
  if (!products) return;
  const savedAt = new Date();
  try {
    // Only the signed-in user's own, not yet completed row.
    const row = await prisma.researchLog.findFirst({
      where: { captureId, userId, savedAt: null },
      select: { id: true, llmValues: true },
    });
    if (!row) return;
    const confirmed = { seller, date, products };
    const metrics = computeMetrics(row.llmValues as LogValues | null, confirmed);
    await prisma.researchLog.update({
      where: { id: row.id },
      data: {
        savedAt,
        receiptImageId,
        confirmedValues: {
          seller,
          date,
          products: products.map(({ name, price }) => ({ name, price })),
        } satisfies Prisma.InputJsonValue,
        ...metrics,
      },
    });
  } catch (e) {
    warn(e);
  }
}
