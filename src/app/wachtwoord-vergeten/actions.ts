"use server";
import { createClient } from "@/lib/supabase/server";
import { isAllowedEmail, siteUrl } from "@/lib/env";
import type { FormState } from "@/app/login/actions";

export async function requestReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (isAllowedEmail(email)) {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl()}/auth/confirm?next=/account/wachtwoord`,
    });
  }
  // Altijd hetzelfde antwoord, zodat niet te achterhalen is welke accounts bestaan.
  return { message: "Als dit adres een account heeft, ontvang je binnen enkele minuten een e-mail met een link." };
}
