import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Hartslag en vrijgeven van een dossiervergrendeling vanuit de browser.
 * De database controleert zelf rol, MFA en houderschap.
 */
export async function POST(request: NextRequest) {
  let body: { dossierId?: unknown; action?: unknown };
  try {
    body = JSON.parse(await request.text());
  } catch {
    return NextResponse.json({ error: "Ongeldig verzoek" }, { status: 400 });
  }
  const dossierId = typeof body.dossierId === "string" && UUID.test(body.dossierId) ? body.dossierId : null;
  if (!dossierId) return NextResponse.json({ error: "Ongeldig dossier" }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Niet ingelogd" }, { status: 401 });

  if (body.action === "heartbeat") {
    const { data, error } = await supabase.rpc("heartbeat_dossier_lock", { p_dossier_id: dossierId });
    if (error) return NextResponse.json({ held: false }, { status: 403 });
    return NextResponse.json({ held: data === true });
  }
  if (body.action === "release") {
    await supabase.rpc("release_dossier_lock", { p_dossier_id: dossierId });
    return NextResponse.json({ released: true });
  }
  return NextResponse.json({ error: "Onbekende actie" }, { status: 400 });
}
