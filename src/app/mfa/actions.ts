"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";

export type MfaState = { error?: string };

/**
 * Controleert de code op de server. De nieuwe sessie (met MFA) wordt zo via de
 * server als cookie gezet, in één keer en vóór de doorverwijzing.
 */
export async function verifyMfaCode(_prev: MfaState, formData: FormData): Promise<MfaState> {
  const factorId = String(formData.get("factor_id") ?? "");
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  const next = safeNext(formData.get("next"));
  if (!factorId || !/^\d{6}$/.test(code)) return { error: "Vul de 6 cijfers uit je app in." };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    return { error: "De code klopt niet of is verlopen. Probeer de nieuwste code uit je app." };
  }
  redirect(next);
}
