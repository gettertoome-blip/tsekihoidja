// Deletes study log rows only. Accounts, receipts and images stay.
// Usage: npx tsx scripts/clear-research-log.ts [participant codes…] [--confirm]
// Without codes it targets every row. Without --confirm it only counts.
import { PrismaClient } from "@prisma/client";
import { databaseTarget } from "../lib/participants";

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => a.startsWith("--") && a !== "--confirm");
  if (unknown.length) throw new Error(`Tundmatu lipp: ${unknown.join(", ")}`);
  const confirm = args.includes("--confirm");
  const codes = args.filter((a) => !a.startsWith("--"));

  const prisma = new PrismaClient();
  try {
    console.log(`Sihtandmebaas: ${databaseTarget(process.env.DATABASE_URL)}`);
    const where = codes.length ? { participantCode: { in: codes } } : {};
    const groups = await prisma.researchLog.groupBy({
      by: ["participantCode"],
      where,
      _count: { _all: true },
    });
    const total = groups.reduce((n, g) => n + g._count._all, 0);
    console.log(codes.length ? `Osalejad: ${codes.join(", ")}` : "Osalejad: kõik");
    console.table(Object.fromEntries(groups.map((g) => [g.participantCode, g._count._all])));
    console.log(`Kokku ${total} logirida.`);

    if (!confirm) {
      console.log("DRY RUN: midagi ei kustutatud. Kustutamiseks lisa --confirm.");
      return;
    }
    const { count } = await prisma.researchLog.deleteMany({ where });
    console.log(`Kustutatud ${count} logirida.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Viga:", e instanceof Error ? e.message : "tundmatu");
  process.exit(1);
});
