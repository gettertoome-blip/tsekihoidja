// Creates study accounts P01…P10, each in its own household.
// Usage: npx tsx scripts/seed-participants.ts [--dry-run]
// Passwords are printed once to this terminal and stored only as bcrypt hashes.
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { newInviteCode } from "../lib/household";
import { databaseTarget, generatePassword, PARTICIPANT_CODES } from "../lib/participants";

async function main() {
  const args = process.argv.slice(2);
  if (args.some((a) => a !== "--dry-run")) throw new Error("Lubatud on ainult lipp --dry-run.");
  const dryRun = args.includes("--dry-run");

  const prisma = new PrismaClient();
  try {
    console.log(`Sihtandmebaas: ${databaseTarget(process.env.DATABASE_URL)}`);
    if (dryRun) console.log("DRY RUN: midagi ei muudeta.");
    let header = false;
    for (const code of PARTICIPANT_CODES) {
      const nameKey = code.toLowerCase();
      if (await prisma.user.findUnique({ where: { nameKey }, select: { id: true } })) {
        console.log(`${code}: on juba olemas, jätan vahele`);
        continue;
      }
      if (dryRun) {
        console.log(`${code}: loodaks konto ja leibkond "${code}"`);
        continue;
      }
      const password = generatePassword();
      // One nested write: the user and the household are created together or not at all.
      await prisma.user.create({
        data: {
          name: code,
          nameKey,
          passwordHash: await bcrypt.hash(password, 10),
          household: { create: { name: code, inviteCode: newInviteCode() } },
        },
      });
      if (!header) console.log("\nkood | parool   (kuvatakse ainult praegu)");
      header = true;
      // Printed right away, so a later error cannot lose an already created password.
      console.log(`${code}  | ${password}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Viga:", e instanceof Error ? e.message : "tundmatu");
  process.exit(1);
});
