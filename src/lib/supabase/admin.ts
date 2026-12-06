import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/env";

/**
 * Beheerclient met de geheime sleutel. Omzeilt RLS: alleen gebruiken in
 * server-acties die eerst hebben gecontroleerd dat de aanroeper superuser is.
 */
export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) {
    throw new Error("Omgevingsvariabele SUPABASE_SECRET_KEY ontbreekt. Zie README.md.");
  }
  return createClient(supabaseUrl(), secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
