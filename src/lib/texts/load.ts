import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { readClientData } from "@/lib/import/load";
import type { ClientData } from "@/lib/import/schema";
import { buildLibrary, withGenerated, type LibraryEntry, type TemplateRow } from "./library";
import { allSections, buildSections, generatedTexts, type SectionDef, type SectionGroup } from "./sections";
import { fromLibrary, type TextRow } from "./state";

type Supa = Awaited<ReturnType<typeof createClient>>;

export async function loadLibrary(supabase: Supa): Promise<Map<string, LibraryEntry>> {
  const { data, error } = await supabase.from("text_templates").select("key, content, version, updated_at").returns<TemplateRow[]>();
  // Bestaat de tabel nog niet (migratie niet gedraaid), dan gelden de ingebouwde teksten.
  if (error) console.error("text_templates lezen", error.code, error.message);
  return buildLibrary(data ?? []);
}

export type DossierTexts = {
  data: ClientData | null;
  groups: SectionGroup[];
  library: Map<string, LibraryEntry>;
  rows: Map<string, TextRow>;
};

async function readRows(supabase: Supa, dossierId: string): Promise<Map<string, TextRow>> {
  const { data } = await supabase
    .from("dossier_texts")
    .select("section_key, content, status, version, updated_at, carried_from")
    .eq("dossier_id", dossierId)
    .returns<TextRow[]>();
  return new Map((data ?? []).map((r) => [r.section_key, r]));
}

/**
 * Laadt indeling, bibliotheek en teksten. Met `materialise` (alleen voor wie de
 * vergrendeling heeft) worden ontbrekende standaard- en regelteksten in het
 * dossier vastgelegd, zodat latere wijzigingen in de bibliotheek het dossier
 * niet stil veranderen.
 */
export async function loadDossierTexts(supabase: Supa, dossierId: string, materialise: boolean): Promise<DossierTexts> {
  const [{ data: stored }, baseLibrary, rows] = await Promise.all([
    supabase.from("dossier_data").select("data").eq("dossier_id", dossierId).maybeSingle(),
    loadLibrary(supabase),
    readRows(supabase, dossierId),
  ]);
  const data = stored ? readClientData(stored.data) : null;
  const groups = buildSections(data);
  const library = withGenerated(baseLibrary, generatedTexts(groups));
  if (!materialise) return { data, groups, library, rows };

  const missing = allSections(groups).filter((d) => d.templateKey && !rows.has(d.key) && library.has(d.templateKey));
  if (missing.length) {
    const { error } = await supabase.from("dossier_texts").upsert(
      missing.map((d) => ({ dossier_id: dossierId, section_key: d.key, content: fromLibrary(d, library.get(d.templateKey!)!), status: "concept" })),
      { onConflict: "dossier_id,section_key", ignoreDuplicates: true },
    );
    if (error) console.error("standaardteksten vastleggen", error.code, error.message);
    return { data, groups, library, rows: await readRows(supabase, dossierId) };
  }
  return { data, groups, library, rows };
}

export function findSection(groups: SectionGroup[], key: string): SectionDef | undefined {
  return allSections(groups).find((d) => d.key === key);
}
