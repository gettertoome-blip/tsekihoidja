// Permanently deletes study users with their households, receipts, images,
// sessions and study log rows.
// Usage: npx tsx scripts/purge-study-data.ts [names…] [--confirm]
// Without --confirm it only counts. Without names it targets P01…P10.
import { PrismaClient } from "@prisma/client";
import { databaseTarget, purgeNameKeys } from "../lib/participants";

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => a.startsWith("--") && a !== "--confirm" && a !== "--dry-run");
  if (unknown.length) throw new Error(`Tundmatu lipp: ${unknown.join(", ")}`);
  const confirm = args.includes("--confirm") && !args.includes("--dry-run");
  const named = args.filter((a) => !a.startsWith("--"));

  const prisma = new PrismaClient();
  try {
    console.log(`Sihtandmebaas: ${databaseTarget(process.env.DATABASE_URL)}`);
    if (!process.env.ADMIN_USER) console.log("Hoiatus: ADMIN_USER pole siin määratud.");

    const nameKeys = purgeNameKeys(named, process.env.ADMIN_USER);
    const users = await prisma.user.findMany({
      where: { nameKey: { in: nameKeys } },
      select: { id: true, name: true, householdId: true },
    });
    const userIds = users.map((u) => u.id);
    // A household goes only if every member of it is being deleted.
    const households = await prisma.household.findMany({
      where: {
        id: { in: users.flatMap((u) => (u.householdId ? [u.householdId] : [])) },
        users: { every: { id: { in: userIds } } },
      },
      select: { id: true },
    });
    const householdIds = households.map((h) => h.id);
    const receiptWhere = { OR: [{ addedById: { in: userIds } }, { householdId: { in: householdIds } }] };

    const counts = {
      kasutajaid: users.length,
      leibkondi: households.length,
      "tšeki kandeid": await prisma.receipt.count({ where: receiptWhere }),
      pilte: await prisma.receiptImage.count({
        where: { AND: [{ receipts: { some: receiptWhere } }, { receipts: { every: receiptWhere } }] },
      }),
      sessioone: await prisma.session.count({ where: { userId: { in: userIds } } }),
      logiridu: await prisma.researchLog.count({ where: { userId: { in: userIds } } }),
    };
    console.log(`Kasutajad: ${users.map((u) => u.name).join(", ") || "(ühtegi ei leitud)"}`);
    console.table(counts);

    if (!confirm) {
      console.log("DRY RUN: midagi ei kustutatud. Kustutamiseks lisa --confirm.");
      return;
    }
    // Images are removed by the database trigger together with their receipts.
    await prisma.$transaction([
      prisma.researchLog.deleteMany({ where: { userId: { in: userIds } } }),
      prisma.receipt.deleteMany({ where: receiptWhere }),
      prisma.session.deleteMany({ where: { userId: { in: userIds } } }),
      prisma.user.deleteMany({ where: { id: { in: userIds } } }),
      prisma.household.deleteMany({ where: { id: { in: householdIds } } }),
    ]);
    console.log("Kustutatud.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Viga:", e instanceof Error ? e.message : "tundmatu");
  process.exit(1);
});
