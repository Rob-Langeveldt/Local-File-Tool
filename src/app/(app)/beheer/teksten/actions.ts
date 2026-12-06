"use server";
import { revalidatePath } from "next/cache";
import { requireSuperuser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { sanitizeDoc } from "@/lib/texts/richtext";
import { isKnownTemplate } from "@/lib/texts/library";

export type LibraryResult = { ok: true } | { ok: false; error: string };

export async function saveTemplate(key: string, rawDoc: unknown, expectedVersion: number): Promise<LibraryResult> {
  await requireSuperuser();
  if (!isKnownTemplate(key)) return { ok: false, error: "Onbekende tekst." };
  const doc = sanitizeDoc(rawDoc);
  if (!doc) return { ok: false, error: "De tekst bevat onbekende opmaak of is te groot." };
  const supabase = await createClient();
  if (expectedVersion === 0) {
    const { error } = await supabase.from("text_templates").insert({ key, content: { doc } });
    if (error?.code === "23505") return { ok: false, error: "Deze tekst is intussen door iemand anders opgeslagen. Ververs de pagina." };
    if (error) return { ok: false, error: `Opslaan is mislukt (code ${error.code}).` };
  } else {
    const { data, error } = await supabase.from("text_templates").update({ content: { doc } }).eq("key", key).eq("version", expectedVersion).select("key");
    if (error) return { ok: false, error: `Opslaan is mislukt (code ${error.code}).` };
    if (!data?.length) return { ok: false, error: "Deze tekst is intussen gewijzigd. Ververs de pagina." };
  }
  revalidatePath("/beheer/teksten");
  return { ok: true };
}

/** Verwijdert de aangepaste versie: de ingebouwde tekst geldt weer. */
export async function restoreBuiltin(key: string): Promise<LibraryResult> {
  await requireSuperuser();
  if (!isKnownTemplate(key)) return { ok: false, error: "Onbekende tekst." };
  const supabase = await createClient();
  const { error } = await supabase.from("text_templates").delete().eq("key", key);
  if (error) return { ok: false, error: `Terugzetten is mislukt (code ${error.code}).` };
  revalidatePath("/beheer/teksten");
  return { ok: true };
}
