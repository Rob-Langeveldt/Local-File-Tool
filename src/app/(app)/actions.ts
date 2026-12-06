"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireEditor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/app/login/actions";

export async function createClientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireEditor();
  const name = String(formData.get("name") ?? "").trim();
  const shortName = String(formData.get("short_name") ?? "").trim() || null;
  if (!name) return { error: "Vul een naam in." };

  const supabase = await createClient();
  const { error } = await supabase.from("clients").insert({ name, short_name: shortName, created_by: user.id });
  if (error) {
    return { error: error.code === "23505" ? "Er bestaat al een klant met deze naam." : "Opslaan is mislukt." };
  }
  revalidatePath("/");
  return { message: `Klant ${name} is aangemaakt.` };
}

export async function createDossierAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireEditor();
  const clientId = String(formData.get("client_id") ?? "");
  const year = Number(formData.get("fiscal_year"));
  if (!clientId) return { error: "Kies een klant." };
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return { error: "Vul een geldig boekjaar in." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("dossiers")
    .insert({ client_id: clientId, fiscal_year: year, created_by: user.id })
    .select("id")
    .single();
  if (error || !data) {
    return { error: error?.code === "23505" ? "Voor deze klant bestaat al een dossier voor dit boekjaar." : "Opslaan is mislukt." };
  }
  redirect(`/dossiers/${data.id}`);
}
