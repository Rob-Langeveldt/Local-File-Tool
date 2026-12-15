import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { isEmptyDoc, toPlain } from "@/lib/texts/richtext";
import { loadDossierTexts } from "@/lib/texts/load";
import { placeholderValues } from "@/lib/texts/sections";
import { sectionState, type SectionState } from "@/lib/texts/state";
import type { BuildInput } from "./build";
import { readCharts } from "./charts";

type Supa = Awaited<ReturnType<typeof createClient>>;

export type WordIssue = { groupId: string; group: string; section: string; problem: string };

export type WordDossier = { id: string; fiscal_year: number; status: string; clients: { name: string } | null };

/** Punten die de gebruiker vóór het downloaden moet zien. Ze blokkeren niets. */
function issuesFor(s: SectionState): string[] {
  const out: string[] = [];
  const empty = isEmptyDoc(s.doc);
  if (s.def.kind === "A") return out;
  if (empty && s.def.kind === "H" && !s.def.optional) out.push("nog niet ingevuld (komt als gele invulplek in Word)");
  if (s.basisChanged) out.push("keuze in de client data sheet is gewijzigd; de regeltekst is niet bijgewerkt");
  if (s.generated && s.status !== "beoordeeld") out.push("tekst uit tabblad General, nog te beoordelen");
  if (s.def.warning) out.push(s.def.warning);
  if (s.status === "overgenomen") out.push("overgenomen van vorig jaar, nog niet bekeken");
  if (toPlain(s.doc).includes("(Company A)")) out.push("vervang \"(Company A)\" door de naam van de onafhankelijke partij");
  return out;
}

export async function loadWordInput(supabase: Supa, dossier: WordDossier) {
  const texts = await loadDossierTexts(supabase, dossier.id, false);
  let charts: unknown = [];
  const { data: row, error } = await supabase.from("dossier_data").select("charts").eq("dossier_id", dossier.id).maybeSingle<{ charts: unknown }>();
  // Zonder migratie chart_images bestaat de kolom nog niet: dan zonder afbeeldingen.
  if (error) console.error("charts lezen", error.code, error.message);
  else charts = row?.charts ?? [];

  const issues: WordIssue[] = [];
  let reviewed = 0;
  let total = 0;
  const states = new Map<string, SectionState>();
  for (const g of texts.groups) {
    for (const d of g.sections) {
      const s = sectionState(d, texts.rows.get(d.key), texts.library);
      states.set(d.key, s);
      if (d.kind === "A") continue;
      total++;
      if (s.status === "beoordeeld") reviewed++;
      for (const problem of issuesFor(s)) issues.push({ groupId: g.id, group: g.title, section: d.title, problem });
    }
  }
  const values = placeholderValues(texts.data, dossier.fiscal_year);
  const input: BuildInput | null = texts.data
    ? {
        data: texts.data,
        fiscalYear: dossier.fiscal_year,
        groups: texts.groups,
        values,
        charts: readCharts(charts),
        docFor: (def) => states.get(def.key)?.doc ?? { type: "doc", content: [] },
      }
    : null;
  return { input, issues, reviewed, total, values };
}
