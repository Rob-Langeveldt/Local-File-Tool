import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buildDocx } from "@/lib/word/build";
import { loadWordInput, type WordDossier } from "@/lib/word/load";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

export async function GET(_req: Request, ctx: RouteContext<"/dossiers/[id]/word/download">) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new Response("Ongeldig dossier", { status: 400 });
  // Vereist sessie, MFA en actief profiel; lezers mogen ook downloaden.
  await getCurrentUser();
  const supabase = await createClient();
  const { data: dossier } = await supabase
    .from("dossiers")
    .select("id, fiscal_year, status, clients(name)")
    .eq("id", id)
    .maybeSingle<WordDossier>();
  if (!dossier) return new Response("Dossier niet gevonden", { status: 404 });

  const { input } = await loadWordInput(supabase, dossier);
  if (!input) return new Response("Lees eerst de client data sheet in.", { status: 409 });
  const bytes = await buildDocx(input);

  const name = `Local File ${dossier.clients?.name ?? "dossier"} ${dossier.fiscal_year}.docx`.replace(/[\\/:*?"<>|\r\n]+/g, " ");
  const ascii = name.replace(/[^\x20-\x7e]/g, "_");
  return new Response(new Blob([bytes as BlobPart]), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
