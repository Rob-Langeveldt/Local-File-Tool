import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Alert, Card } from "@/components/ui";
import { loadWordInput, type WordDossier } from "@/lib/word/load";

export default async function WordPage({ params }: PageProps<"/dossiers/[id]/word">) {
  const { id } = await params;
  await getCurrentUser();
  const supabase = await createClient();
  const { data: dossier } = await supabase
    .from("dossiers")
    .select("id, fiscal_year, status, clients(name)")
    .eq("id", id)
    .maybeSingle<WordDossier>();
  if (!dossier) notFound();

  const { input, issues, reviewed, total, values } = await loadWordInput(supabase, dossier);
  const fill = (t: string) => t.replace(/\{([a-z_]+)\}/g, (m, k: string) => values[k] ?? m);
  const byGroup = new Map<string, { title: string; items: typeof issues }>();
  for (const i of issues) {
    const g = byGroup.get(i.groupId) ?? { title: fill(i.group), items: [] };
    g.items.push(i);
    byGroup.set(i.groupId, g);
  }
  const charts = input?.charts ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href={`/dossiers/${id}`} className="text-sm text-petrol underline">← Terug naar het dossier</Link>
        <h1 className="mt-2 text-2xl font-bold text-petrol">
          Word-rapport · {dossier.clients?.name} · boekjaar {dossier.fiscal_year}
        </h1>
      </div>

      {!input ? (
        <Alert tone="warning">Er is nog geen client data sheet ingelezen. Lees die eerst in; daarna kun je het rapport maken.</Alert>
      ) : (
        <Card title="Rapport downloaden">
          <p className="mb-3 text-sm text-gray-600">
            Het rapport wordt opgebouwd in de huisstijl van het Word-sjabloon, met de teksten zoals ze nu in het dossier staan
            en de tabellen uit de client data sheet. {reviewed} van {total} secties zijn beoordeeld.
          </p>
          <ul className="mb-4 list-disc pl-5 text-sm text-gray-700">
            <li>
              De inhoudsopgave wordt gevuld zodra je het document opent: kies <strong>Ja</strong> als Word vraagt om velden bij te
              werken (of klik met rechts op de inhoudsopgave en kies &lsquo;Veld bijwerken&rsquo;).
            </li>
            <li>Gele markeringen in Word zijn plekken die nog moeten worden ingevuld.</li>
            <li>
              Organogrammen: {charts.length ? `${charts.length} afbeelding(en) uit tabblad Charts` : "geen afbeeldingen bewaard; lees de client data sheet opnieuw in om ze mee te nemen"}.
            </li>
          </ul>
          <a
            href={`/dossiers/${id}/word/download`}
            className="inline-block rounded bg-petrol px-4 py-2 text-sm font-semibold text-white hover:bg-petrol-dark"
          >
            Word-bestand downloaden
          </a>
        </Card>
      )}

      {input ? (
        <Card title={issues.length ? `Aandachtspunten (${issues.length})` : "Aandachtspunten"}>
          {issues.length === 0 ? (
            <p className="text-sm text-gray-600">Geen openstaande punten.</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-gray-600">Deze punten houden het downloaden niet tegen, maar bekijk ze voordat het rapport naar de klant gaat.</p>
              <div className="flex flex-col gap-3">
                {[...byGroup.entries()].map(([gid, g]) => (
                  <div key={gid}>
                    <Link href={`/dossiers/${id}/teksten?deel=${encodeURIComponent(gid)}`} className="text-sm font-semibold text-petrol underline">
                      {g.title}
                    </Link>
                    <ul className="mt-1 list-disc pl-5 text-sm text-gray-700">
                      {g.items.map((i, n) => (
                        <li key={n}>
                          <span className="font-medium">{fill(i.section)}</span>: {i.problem}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>
      ) : null}
    </div>
  );
}
