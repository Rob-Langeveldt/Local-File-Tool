import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_NEXT = new Set(["/account/wachtwoord", "/mfa", "/"]);

/**
 * Verwerkt de links uit uitnodigings- en herstelmails. De e-mailsjablonen in
 * Supabase moeten naar deze route wijzen (zie README.md).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const nextParam = searchParams.get("next") ?? "/account/wachtwoord";
  const next = ALLOWED_NEXT.has(nextParam) ? nextParam : "/account/wachtwoord";

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      return NextResponse.redirect(new URL(next, request.url));
    }
  }
  return NextResponse.redirect(new URL("/login?melding=link", request.url));
}
