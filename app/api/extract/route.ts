import { NextResponse } from "next/server";
import { HttpError, requireUser, route } from "@/lib/api";
import { demoEnabled } from "@/lib/demo";
import { extractWithLlm, sniffImageType } from "@/lib/llm-extract";
import { captureIdOf, logExtraction } from "@/lib/research-log";
import { clientIp, tooManyAttempts } from "@/lib/rate-limit";
import { MAX_IMAGE_BYTES } from "@/lib/receipts";

export const dynamic = "force-dynamic";

// No SVG: only raster formats the model accepts.
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

export const POST = route(async (req: Request) => {
  // Demo mode uses the mock reader, and its login is public: keep the API key unreachable.
  if (demoEnabled()) return new Response(null, { status: 404 });
  const uploadAt = new Date();
  const user = await requireUser();
  // Per user (the API key is mine, so strangers must not burn it), plus per IP.
  if (
    tooManyAttempts(`extract:${user.id}`, 20, 10 * 60 * 1000) ||
    tooManyAttempts(`extract-ip:${clientIp(req)}`, 60, 10 * 60 * 1000)
  ) {
    throw new HttpError(429, "Liiga palju päringuid. Proovi mõne minuti pärast uuesti.");
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "Vigane päring.");
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw new HttpError(400, "Pilt on kohustuslik.");
  if (file.size > MAX_IMAGE_BYTES) throw new HttpError(413, "Pilt on suurem kui 5 MB.");
  if (!ALLOWED.includes(file.type.toLowerCase())) throw new HttpError(400, "Toetamata pildivorming.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mediaType = sniffImageType(bytes);
  if (!mediaType) throw new HttpError(400, "Toetamata pildivorming.");

  const result = await extractWithLlm(bytes, mediaType);
  await logExtraction({ user, captureId: captureIdOf(form.get("captureId")), uploadAt, result });
  return NextResponse.json(result);
});
