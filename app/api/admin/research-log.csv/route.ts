import { route } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toCsv } from "@/lib/research";

export const dynamic = "force-dynamic";

// Study data export, only for the user named in ADMIN_USER. Everyone else,
// signed in or not, gets the same 404 as for a missing page.
export const GET = route(async () => {
  const admin = process.env.ADMIN_USER?.trim().toLowerCase();
  const user = admin ? await getCurrentUser() : null;
  if (!user || user.nameKey !== admin) return new Response(null, { status: 404 });

  const rows = await prisma.researchLog.findMany({ orderBy: { uploadAt: "asc" } });
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="research-log.csv"',
      "Cache-Control": "no-store",
    },
  });
});
