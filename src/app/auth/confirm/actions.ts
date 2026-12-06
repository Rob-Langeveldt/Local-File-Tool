"use server";
import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_TYPES: EmailOtpType[] = ["invite", "recovery", "email", "magiclink", "signup"];
const ALLOWED_NEXT = new Set(["/account/wachtwoord", "/mfa", "/"]);

/**
 * Wisselt de eenmalige code uit de e-mail in voor een sessie. Dit gebeurt pas
 * na een klik op de knop: virusscanners (zoals Microsoft Defender Safe Links)
 * openen links in e-mails vooraf en zouden de code anders al opgebruiken.
 */
export async function confirmEmailLink(formData: FormData) {
  const tokenHash = String(formData.get("token_hash") ?? "");
  const type = String(formData.get("type") ?? "") as EmailOtpType;
  const nextParam = String(formData.get("next") ?? "");
  const next = ALLOWED_NEXT.has(nextParam) ? nextParam : "/account/wachtwoord";

  if (!tokenHash || !ALLOWED_TYPES.includes(type)) redirect("/login?melding=link");

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) redirect("/login?melding=link");
  redirect(next);
}
