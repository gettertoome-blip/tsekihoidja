// Gives one user a new password and signs them out everywhere.
// Usage: npx tsx scripts/reset-participant-password.ts P03
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { databaseTarget, generatePassword } from "../lib/participants";

async function main() {
  const code = process.argv[2]?.trim();
  if (!code || process.argv.length > 3) throw new Error("Kasutus: reset-participant-password.ts <kood>");

  const prisma = new PrismaClient();
  try {
    console.log(`Sihtandmebaas: ${databaseTarget(process.env.DATABASE_URL)}`);
    const user = await prisma.user.findUnique({
      where: { nameKey: code.toLowerCase() },
      select: { id: true, name: true },
    });
    if (!user) throw new Error(`Kasutajat "${code}" ei ole.`);
    const password = generatePassword();
    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      prisma.session.deleteMany({ where: { userId: user.id } }),
    ]);
    console.log(`\nkood | parool   (kuvatakse ainult praegu)\n${user.name}  | ${password}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Viga:", e instanceof Error ? e.message : "tundmatu");
  process.exit(1);
});
