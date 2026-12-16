"use server";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireEditor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ensureLock } from "@/lib/dossier-lock";
import { parseClientDataSheet } from "@/lib/import/parse";
import { assignKeys, linkIcTransactions, matchingFromKeys } from "@/lib/import/match";
import type { ImportReport } from "@/lib/import/schema";
import { readClientData } from "@/lib/import/load";
import { generalAnswerHash } from "@/lib/import/hash";
import type { FormState } from "@/app/login/actions";

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const UUID = /^[0-9a-f-]{36}$/i;

export async function uploadImport(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireEditor();
  const dossierId = String(formData.get("dossierId") ?? "");
  const file = formData.get("file");
  if (!UUID.test(dossierId)) return { error: "Ongeldig dossier." };
  if (!(file instanceof File) || file.size === 0) return { error: "Kies eerst een bestand." };
  if (!/\.xlsx$/i.test(file.name)) return { error: "Alleen .xlsx-bestanden (Excel-werkmap) worden ondersteund." };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "Het bestand is groter dan 4 MB. Verklein de afbeeldingen in het tabblad Charts." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const { data, report, chartImages } = await parseClientDataSheet(bytes);

  const supabase = await createClient();
  const { data: dossier } = await supabase.from("dossiers").select("fiscal_year, status").eq("id", dossierId).maybeSingle();
  if (!dossier) return { error: "Dossier niet gevonden." };
  if (dossier.status === "definitief") return { error: "Dit dossier is definitief en kan niet meer worden gewijzigd." };
  const lockProblem = await ensureLock(supabase, dossierId);
  if (lockProblem) return { error: lockProblem };

  if (data) {
    if (data.financialYear && data.financialYear !== dossier.fiscal_year) {
      report.items.unshift({
        severity: "warning",
        sheet: "Local File input sheet intro",
        message: `Het boekjaar in de sheet (${data.financialYear}) is niet het boekjaar van dit dossier (${dossier.fiscal_year}).`,
      });
    }
    const { data: current } = await supabase.from("dossier_data").select("data").eq("dossier_id", dossierId).maybeSingle();
    report.matching = assignKeys(data, current ? readClientData(current.data) : null);
  }

  const row = {
    dossier_id: dossierId,
    file_name: file.name.slice(0, 255),
    file_sha256: sha256,
    file_size: file.size,
    parsed: data ?? { schemaVersion: null },
    report,
  };
  let { data: inserted, error } = await supabase
    .from("imports")
    .insert({ ...row, charts: data ? chartImages : [] })
    .select("id")
    .single();
  if (error && isMissingColumn(error)) {
    // Migratie chart_images nog niet gedraaid: importeer zonder afbeeldingen.
    ({ data: inserted, error } = await supabase.from("imports").insert(row).select("id").single());
  }
  if (error || !inserted) {
    console.error("import opslaan mislukt", error?.code, error?.message);
    return { error: `Opslaan van de import is mislukt (code ${error?.code ?? "onbekend"}).` };
  }
  redirect(`/dossiers/${dossierId}/import/${inserted.id}`);
}

function isMissingColumn(error: { code?: string }) {
  return error.code === "42703" || error.code === "PGRST204";
}

export async function applyImport(formData: FormData) {
  await requireEditor();
  const dossierId = String(formData.get("dossierId") ?? "");
  const importId = String(formData.get("importId") ?? "");
  const supabase = await createClient();
  const lockProblem = await ensureLock(supabase, dossierId);
  if (lockProblem) redirect(`/dossiers/${dossierId}/import/${importId}?fout=${encodeURIComponent(lockProblem)}`);
  const { error } = await supabase.rpc("apply_import", { p_import_id: importId });
  if (error) {
    console.error("apply_import", error.code, error.message);
    redirect(`/dossiers/${dossierId}/import/${importId}?fout=${encodeURIComponent(`Toepassen is mislukt: ${error.message} (code ${error.code})`)}`);
  }
  revalidatePath(`/dossiers/${dossierId}`);
  redirect(`/dossiers/${dossierId}?import=ok`);
}

/**
 * Handmatig koppelen in het controleverslag: een nieuwe transactie krijgt de
 * sleutel (en dus de teksten) van een transactie die niet meer in de sheet staat.
 * Een openstaande import kan niet worden gewijzigd; daarom komt er een nieuwe
 * import met de koppelingen voor in de plaats en wordt de oude verworpen.
 */
export async function linkImportTransactions(formData: FormData) {
  await requireEditor();
  const dossierId = String(formData.get("dossierId") ?? "");
  const importId = String(formData.get("importId") ?? "");
  if (!UUID.test(dossierId) || !UUID.test(importId)) redirect(`/dossiers/${dossierId}`);
  const back = (msg: string) => redirect(`/dossiers/${dossierId}/import/${importId}?fout=${encodeURIComponent(msg)}`);
  const supabase = await createClient();
  const lockProblem = await ensureLock(supabase, dossierId);
  if (lockProblem) back(lockProblem);

  let { data: imp, error } = await supabase
    .from("imports")
    .select("dossier_id, file_name, file_sha256, file_size, parsed, report, status, charts")
    .eq("id", importId)
    .eq("dossier_id", dossierId)
    .maybeSingle();
  if (error && isMissingColumn(error)) {
    ({ data: imp, error } = await supabase
      .from("imports")
      .select("dossier_id, file_name, file_sha256, file_size, parsed, report, status")
      .eq("id", importId)
      .eq("dossier_id", dossierId)
      .maybeSingle());
  }
  if (!imp || imp.status !== "pending") return back("Deze import kan niet meer worden aangepast.");
  const data = readClientData(imp.parsed);
  const { data: current } = await supabase.from("dossier_data").select("data").eq("dossier_id", dossierId).maybeSingle();
  const previous = current ? readClientData(current.data) : null;
  if (!data || !previous) return back("Koppelen is niet mogelijk: gegevens niet leesbaar.");

  const links = new Map<string, string>();
  for (const [k, v] of formData.entries()) {
    if (k.startsWith("link:") && typeof v === "string" && UUID.test(v)) links.set(k.slice(5), v);
  }
  if (linkIcTransactions(data, previous, links) === 0) return back("Er is geen koppeling gekozen.");
  const report = imp.report as ImportReport;
  report.matching = matchingFromKeys(data, previous, report.matching ?? { icNew: [], icMatched: [], icGone: [], ftNew: [], ftMatched: [], ftGone: [] });

  const row = { dossier_id: dossierId, file_name: imp.file_name, file_sha256: imp.file_sha256, file_size: imp.file_size, parsed: data, report };
  const withCharts = "charts" in imp ? { ...row, charts: (imp as { charts: unknown }).charts } : row;
  const { data: inserted, error: insErr } = await supabase.from("imports").insert(withCharts).select("id").single();
  if (insErr || !inserted) {
    console.error("koppelen mislukt", insErr?.code, insErr?.message);
    return back("Opslaan van de koppeling is mislukt.");
  }
  await supabase.from("imports").update({ status: "discarded" }).eq("id", importId).eq("status", "pending");
  redirect(`/dossiers/${dossierId}/import/${inserted.id}`);
}

export async function discardImport(formData: FormData) {
  await requireEditor();
  const dossierId = String(formData.get("dossierId") ?? "");
  const importId = String(formData.get("importId") ?? "");
  const supabase = await createClient();
  await ensureLock(supabase, dossierId);
  await supabase.from("imports").update({ status: "discarded" }).eq("id", importId).eq("status", "pending");
  redirect(`/dossiers/${dossierId}`);
}

export async function rollForward(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireEditor();
  const from = String(formData.get("dossierId") ?? "");
  const year = Number(formData.get("year"));
  if (!UUID.test(from) || !Number.isInteger(year)) return { error: "Ongeldige invoer." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("roll_forward_dossier", { p_from: from, p_fiscal_year: year });
  if (error || !data) {
    if (error?.code === "23505") return { error: `Er bestaat al een dossier voor ${year}.` };
    if (error?.code === "23514") return { error: "Het nieuwe boekjaar moet na het huidige liggen." };
    console.error("roll_forward", error?.code, error?.message);
    return { error: "Aanmaken is mislukt." };
  }
  redirect(`/dossiers/${data as string}`);
}

export async function setGeneralReview(formData: FormData) {
  await requireEditor();
  const dossierId = String(formData.get("dossierId") ?? "");
  const number = Number(formData.get("question"));
  const reviewed = formData.get("reviewed") === "1";
  const supabase = await createClient();
  if (await ensureLock(supabase, dossierId)) return;
  if (!reviewed) {
    await supabase.from("general_reviews").delete().eq("dossier_id", dossierId).eq("question_no", number);
  } else {
    // Hash altijd op de server bepalen uit de opgeslagen gegevens.
    const { data: row } = await supabase.from("dossier_data").select("data").eq("dossier_id", dossierId).maybeSingle();
    const q = (row ? readClientData(row.data) : null)?.general.find((g) => g.number === number);
    if (q) {
      const { data: me } = await supabase.auth.getUser();
      await supabase.from("general_reviews").upsert({
        dossier_id: dossierId,
        question_no: number,
        answer_hash: generalAnswerHash(q),
        reviewed_by: me.user?.id,
        reviewed_at: new Date().toISOString(),
      });
    }
  }
  revalidatePath(`/dossiers/${dossierId}`);
}
