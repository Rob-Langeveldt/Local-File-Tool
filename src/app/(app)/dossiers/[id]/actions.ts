"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireEditor, requireSuperuser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/app/login/actions";

const STATUSES = ["concept", "review", "definitief"] as const;

export async function updateStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireEditor();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const version = Number(formData.get("version"));
  if (!STATUSES.includes(status as (typeof STATUSES)[number])) return { error: "Ongeldige status." };

  const supabase = await createClient();
  // Vergrendeling verversen (lukt als het dossier vrij of al van jou is).
  await supabase.rpc("acquire_dossier_lock", { p_dossier_id: id });
  // RLS staat de wijziging alleen toe voor de houder van de vergrendeling;
  // de versiecontrole vangt wijzigingen die tussendoor zijn opgeslagen.
  const { data, error } = await supabase
    .from("dossiers")
    .update({ status })
    .eq("id", id)
    .eq("version", version)
    .select("id");
  if (error) return { error: "Opslaan is mislukt." };
  if (!data || data.length === 0) {
    return { error: "Niet opgeslagen: je hebt de vergrendeling niet meer, of het dossier is intussen gewijzigd. Ververs de pagina." };
  }
  revalidatePath(`/dossiers/${id}`);
  return { message: "Opgeslagen." };
}

export async function releaseLock(formData: FormData) {
  await requireEditor();
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  await supabase.rpc("release_dossier_lock", { p_dossier_id: id });
  redirect(`/?vrijgegeven=${encodeURIComponent(id)}`);
}

export async function forceReleaseLock(formData: FormData) {
  await requireSuperuser();
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("force_release_dossier_lock", { p_dossier_id: id });
  if (error) throw new Error("Vrijgeven is mislukt.");
  revalidatePath(`/dossiers/${id}`);
}
