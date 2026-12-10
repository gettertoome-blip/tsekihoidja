// Self-service sign-up, creating a household and joining one. Closed unless
// REGISTRATION_OPEN is exactly "true"; signing in is never affected.
export function registrationOpen(): boolean {
  return process.env.REGISTRATION_OPEN?.trim().toLowerCase() === "true";
}
