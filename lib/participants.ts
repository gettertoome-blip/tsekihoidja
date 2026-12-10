// Helpers for the study participant scripts in scripts/.
import { randomInt } from "crypto";

export const PARTICIPANT_CODES = Array.from({ length: 10 }, (_, i) => `P${String(i + 1).padStart(2, "0")}`);

// No 0/O/1/l/I, so a password can be read out and typed without guessing.
export const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export function generatePassword(length = 12): string {
  return Array.from({ length }, () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)]).join("");
}

/**
 * Which user name keys to purge. Without names: P01…P10. The admin is left out
 * unless named explicitly.
 */
export function purgeNameKeys(named: string[], adminUser: string | undefined): string[] {
  const admin = adminUser?.trim().toLowerCase();
  if (named.length) return named.map((n) => n.trim().toLowerCase());
  return PARTICIPANT_CODES.map((c) => c.toLowerCase()).filter((k) => k !== admin);
}

/** Host and database name of the target, without user name or password. */
export function databaseTarget(url: string | undefined): string {
  if (!url) return "(DATABASE_URL puudub)";
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}`;
  } catch {
    return "(vigane DATABASE_URL)";
  }
}
