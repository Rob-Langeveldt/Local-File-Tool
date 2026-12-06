"use server";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireEditor } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseClientDataSheet } from "@/lib/import/parse";
import { assignKeys } from "@/lib/import/match";
import { readClientData } from "@/lib/import/load";
import { generalAnswerHash } from "@/lib/import/hash";
import type { FormState } from "@/app/login/actions";

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const UUID = /^[0-9a-f-]{36}$/i;

type Supa = Awaited<ReturnType<typeof createClient>>;

/**
 * Vergrendeling (opnieuw) pakken voordat we schrijven. Is het dossier vrij of
 * al van jou, dan lukt dat altijd; zo faalt een actie niet alleen omdat de
 * hartslag even wegviel. Werkt een collega erin, dan krijg je diens naam terug.
 */
async function ensureLock(supabase: Supa, dossierId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("acquire_dossier_lock", { p_dossier_id: dossierId });
  if (error) {
    console.error("acquire_dossier_lock", error.code, error.message);
    return "De vergrendeling kon niet worden gecontroleerd.";
  }
  const lock = (data as { acquired: boolean; holder_name: string }[] | null)?.[0];
  if (!lock?.acquired) return `${lock?.holder_name ?? "Een collega"} werkt nu in dit dossier.`;
  return null;
}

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
  const { data, report } = await parseClientDataSheet(bytes);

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

  const { data: inserted, error } = await supabase
    .from("imports")
    .insert({
      dossier_id: dossierId,
      file_name: file.name.slice(0, 255),
      file_sha256: sha256,
      file_size: file.size,
      parsed: data ?? { schemaVersion: null },
      report,
    })
    .select("id")
    .single();
  if (error || !inserted) {
    console.error("import opslaan mislukt", error?.code, error?.message);
    return { error: `Opslaan van de import is mislukt (code ${error?.code ?? "onbekend"}).` };
  }
  redirect(`/dossiers/${dossierId}/import/${inserted.id}`);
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
