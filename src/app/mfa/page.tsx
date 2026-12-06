import { redirect } from "next/navigation";
import { AuthShell } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";
import { signOut } from "@/app/login/actions";
import { MfaChallenge, MfaEnroll } from "./mfa-forms";

export default async function MfaPage({ searchParams }: PageProps<"/mfa">) {
  const next = safeNext((await searchParams).next);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel === "aal2") redirect(next);

  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = factors?.totp.find((f) => f.status === "verified");

  return (
    <AuthShell title={verified ? "Bevestig met je authenticator-app" : "Tweestapsverificatie instellen"}>
      {verified ? <MfaChallenge factorId={verified.id} next={next} /> : <MfaEnroll next={next} />}
      <form action={signOut} className="mt-6 text-center">
        <button type="submit" className="text-sm text-petrol underline">Uitloggen</button>
      </form>
    </AuthShell>
  );
}
