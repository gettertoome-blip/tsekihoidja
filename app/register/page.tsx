import { notFound } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { registrationOpen } from "@/lib/registration";

// Read the setting at request time, not at build time.
export const dynamic = "force-dynamic";

export default function RegisterPage() {
  if (!registrationOpen()) notFound();
  return <AuthForm mode="register" demo={false} registrationOpen />;
}
