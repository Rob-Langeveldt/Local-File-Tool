import { redirect } from "next/navigation";
import { AuthShell } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { PasswordForm } from "./password-form";

export default async function SetPasswordPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Wie al MFA heeft ingesteld, bevestigt eerst de code voordat het wachtwoord wijzigt.
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    redirect("/mfa?next=/account/wachtwoord");
  }

  return (
    <AuthShell title="Wachtwoord instellen">
      <PasswordForm minLength={MIN_PASSWORD_LENGTH} />
    </AuthShell>
  );
}
