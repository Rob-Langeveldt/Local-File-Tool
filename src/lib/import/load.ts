import "server-only";
import { clientDataSchema, type ClientData } from "./schema";

/** Valideert opgeslagen gegevens; onbekende/oude vorm geeft null in plaats van een crash. */
export function readClientData(raw: unknown): ClientData | null {
  const r = clientDataSchema.safeParse(raw);
  if (!r.success) {
    console.error("dossier_data voldoet niet aan het schema", r.error.issues.slice(0, 3));
    return null;
  }
  return r.data;
}
