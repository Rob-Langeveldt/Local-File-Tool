"use server";
import { revalidatePath } from "next/cache";
import { requireEditor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ensureLock } from "@/lib/dossier-lock";
import { sanitizeDoc } from "@/lib/texts/richtext";
import { findSection, loadDossierTexts } from "@/lib/texts/load";
import { fromLibrary, readStored, type TextStatus } from "@/lib/texts/state";

export type TextActionResult = { ok: true; version: number } | { ok: false; error: string };

const UUID = /^[0-9a-f-]{36}$/i;
const STATUSES: TextStatus[] = ["concept", "overgenomen", "beoordeeld"];

async function prepare(dossierId: string, sectionKey: string) {
  await requireEditor();
  if (!UUID.test(dossierId) || typeof sectionKey !== "string") return { ok: false, error: "Ongeldige invoer." } as const;
  const supabase = await createClient();
  const lockProblem = await ensureLock(supabase, dossierId);
  if (lockProblem) return { ok: false, error: lockProblem } as const;
  const texts = await loadDossierTexts(supabase, dossierId, false);
  const def = findSection(texts.groups, sectionKey);
  if (!def) return { ok: false, error: "Deze sectie hoort niet (meer) bij dit dossier. Ververs de pagina." } as const;
  return { ok: true, supabase, texts, def, row: texts.rows.get(sectionKey) } as const;
}

function fail(code: string | undefined, message: string | undefined): TextActionResult {
  console.error("tekst opslaan", code, message);
  if (code === "42501") return { ok: false, error: "Opslaan mag niet: het dossier is definitief of je hebt de vergrendeling niet meer." };
  return { ok: false, error: `Opslaan is mislukt (code ${code ?? "onbekend"}).` };
}

export async function saveText(dossierId: string, sectionKey: string, rawDoc: unknown, expectedVersion: number): Promise<TextActionResult> {
  const p = await prepare(dossierId, sectionKey);
  if (!p.ok) return { ok: false, error: p.error };
  const doc = sanitizeDoc(rawDoc);
  if (!doc) return { ok: false, error: "De tekst bevat onbekende opmaak of is te groot." };
  const { supabase, texts, def, row } = p;

  if (row) {
    if (row.version !== expectedVersion) {
      return { ok: false, error: "Deze tekst is intussen elders gewijzigd. Kopieer je wijziging, ververs de pagina en probeer opnieuw." };
    }
    const content = { ...readStored(row.content), doc };
    const status: TextStatus = row.status === "beoordeeld" ? "concept" : row.status;
    const { data, error } = await supabase
      .from("dossier_texts")
      .update({ content, status })
      .eq("dossier_id", dossierId)
      .eq("section_key", sectionKey)
      .eq("version", expectedVersion)
      .select("version");
    if (error) return fail(error.code, error.message);
    if (!data?.length) return { ok: false, error: "Deze tekst is intussen elders gewijzigd. Ververs de pagina." };
    revalidatePath(`/dossiers/${dossierId}/teksten`);
    return { ok: true, version: data[0].version as number };
  }

  const lib = def.templateKey ? texts.library.get(def.templateKey) : undefined;
  const content = lib ? { ...fromLibrary(def, lib), doc } : { doc };
  const { data, error } = await supabase
    .from("dossier_texts")
    .insert({ dossier_id: dossierId, section_key: sectionKey, content, status: "concept" })
    .select("version")
    .single();
  if (error?.code === "23505") return { ok: false, error: "Deze tekst is intussen elders opgeslagen. Ververs de pagina." };
  if (error || !data) return fail(error?.code, error?.message);
  revalidatePath(`/dossiers/${dossierId}/teksten`);
  return { ok: true, version: data.version as number };
}

export async function setTextStatus(dossierId: string, sectionKey: string, status: TextStatus): Promise<TextActionResult> {
  if (!STATUSES.includes(status)) return { ok: false, error: "Onbekende status." };
  const p = await prepare(dossierId, sectionKey);
  if (!p.ok) return { ok: false, error: p.error };
  const { supabase, texts, def, row } = p;
  if (row) {
    const { data, error } = await supabase
      .from("dossier_texts")
      .update({ status })
      .eq("dossier_id", dossierId)
      .eq("section_key", sectionKey)
      .select("version");
    if (error) return fail(error.code, error.message);
    revalidatePath(`/dossiers/${dossierId}/teksten`);
    return { ok: true, version: (data?.[0]?.version as number) ?? row.version };
  }
  const lib = def.templateKey ? texts.library.get(def.templateKey) : undefined;
  const content = lib ? fromLibrary(def, lib) : { doc: { type: "doc", content: [{ type: "paragraph" }] } };
  const { data, error } = await supabase
    .from("dossier_texts")
    .insert({ dossier_id: dossierId, section_key: sectionKey, content, status })
    .select("version")
    .single();
  if (error || !data) return fail(error?.code, error?.message);
  revalidatePath(`/dossiers/${dossierId}/teksten`);
  return { ok: true, version: data.version as number };
}

/** Vervangt de dossiertekst door de huidige standaard- of regeltekst. */
export async function resetToStandard(dossierId: string, sectionKey: string): Promise<TextActionResult> {
  const p = await prepare(dossierId, sectionKey);
  if (!p.ok) return { ok: false, error: p.error };
  const { supabase, texts, def } = p;
  const lib = def.templateKey ? texts.library.get(def.templateKey) : undefined;
  if (!lib) return { ok: false, error: "Voor deze sectie is geen standaardtekst." };
  const { data, error } = await supabase
    .from("dossier_texts")
    .upsert({ dossier_id: dossierId, section_key: sectionKey, content: fromLibrary(def, lib), status: "concept" }, { onConflict: "dossier_id,section_key" })
    .select("version")
    .single();
  if (error || !data) return fail(error?.code, error?.message);
  revalidatePath(`/dossiers/${dossierId}/teksten`);
  return { ok: true, version: data.version as number };
}
