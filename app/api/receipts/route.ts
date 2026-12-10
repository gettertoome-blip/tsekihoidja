import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { HttpError, requireMember, route, str } from "@/lib/api";
import { captureIdOf, logSave } from "@/lib/research-log";
import { IMAGE_MIMES, listSelect, MAX_IMAGE_BYTES, parseFields, serialize } from "@/lib/receipts";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const { householdId } = await requireMember();
  const receipts = await prisma.receipt.findMany({
    where: { householdId },
    select: listSelect,
    orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }],
  });
  return NextResponse.json(receipts.map(serialize));
});

async function readImage(file: FormDataEntryValue | null, label: string, required: boolean) {
  if (!(file instanceof File) || file.size === 0) {
    if (required) throw new HttpError(400, "Pilt on kohustuslik.");
    return null;
  }
  if (file.size > MAX_IMAGE_BYTES) throw new HttpError(413, `${label} on suurem kui 5 MB.`);
  const mime = file.type.toLowerCase();
  if (!IMAGE_MIMES.includes(mime)) throw new HttpError(400, "Toetamata pildivorming.");
  return { data: Buffer.from(await file.arrayBuffer()), mime };
}

export const POST = route(async (req: Request) => {
  const { user, householdId } = await requireMember();
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "Vigane päring.");
  }
  const fields = parseFields(Object.fromEntries(form.entries()));
  // Further products of the same purchase refer to the already stored photo.
  const existingId = str(form.get("imageId"), 40);
  let imageRelation: Prisma.ReceiptCreateInput["image"];
  if (existingId) {
    // Only photos used by this household's own receipts may be reused.
    const own = await prisma.receipt.findFirst({
      where: { imageId: existingId, householdId },
      select: { id: true },
    });
    if (!own) throw new HttpError(404, "Pilti ei leitud.");
    imageRelation = { connect: { id: existingId } };
  } else {
    const image = await readImage(form.get("image"), "Pilt", true);
    const thumb = await readImage(form.get("thumb"), "Eelvaade", false);
    imageRelation = { create: { imageData: image!.data, imageMime: image!.mime, thumbData: thumb?.data } };
  }

  const created = await prisma.receipt.create({
    data: {
      ...fields,
      household: { connect: { id: householdId } },
      addedBy: { connect: { id: user.id } },
      image: imageRelation,
    },
    select: { id: true, imageId: true },
  });
  // The client sends the study data with the last entry of a purchase.
  await logSave({
    userId: user.id,
    captureId: captureIdOf(form.get("captureId")),
    receiptImageId: created.imageId,
    seller: fields.seller,
    date: fields.purchaseDate.toISOString().slice(0, 10),
    products: form.get("logProducts"),
  });
  return NextResponse.json(created, { status: 201 });
});
