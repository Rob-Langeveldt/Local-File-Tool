import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Supa = Awaited<ReturnType<typeof createClient>>;

/**
 * Vergrendeling (opnieuw) pakken voordat we schrijven. Is het dossier vrij of
 * al van jou, dan lukt dat altijd; zo faalt een actie niet alleen omdat de
 * hartslag even wegviel. Werkt een collega erin, dan krijg je diens naam terug.
 */
export async function ensureLock(supabase: Supa, dossierId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("acquire_dossier_lock", { p_dossier_id: dossierId });
  if (error) {
    console.error("acquire_dossier_lock", error.code, error.message);
    return "De vergrendeling kon niet worden gecontroleerd.";
  }
  const lock = (data as { acquired: boolean; holder_name: string }[] | null)?.[0];
  if (!lock?.acquired) return `${lock?.holder_name ?? "Een collega"} werkt nu in dit dossier.`;
  return null;
}
