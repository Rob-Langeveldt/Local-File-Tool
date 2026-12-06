import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui";
import { loadLibrary } from "@/lib/texts/load";
import { PLACEHOLDERS } from "@/lib/texts/richtext";
import { TemplateCard } from "./template-card";

export default async function LibraryPage() {
  const me = await getCurrentUser();
  if (!me.isSuperuser) redirect("/");
  const supabase = await createClient();
  const library = await loadLibrary(supabase);
  const entries = [...library.values()];
  const groups = [...new Set(entries.map((e) => e.group))];
  const drafts = entries.filter((e) => e.draft).length;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-petrol">Tekstbibliotheek</h1>
        <p className="mt-1 text-sm text-gray-600">
          Standaard- en regelteksten voor nieuwe dossiers. Een wijziging verandert bestaande dossiers niet: daar verschijnt
          een melding dat er een nieuwere standaardtekst is, en de bewerker kiest zelf of die wordt overgenomen.
        </p>
      </div>
      {drafts ? <Alert tone="warning">{drafts} teksten zijn nog concept (onder meer de nieuwe RPM- en CPLM-overwegingen). Beoordeel ze en sla ze op of keur ze ongewijzigd goed.</Alert> : null}
      <Alert tone="info">
        Invulvelden: {Object.entries(PLACEHOLDERS).map(([k, v], i) => (<span key={k}>{i ? " · " : ""}<code>{`{${k}}`}</code> {v.toLowerCase()}</span>))}.
      </Alert>
      <nav className="flex flex-wrap gap-2 text-sm">
        {groups.map((g) => (
          <a key={g} href={`#g-${encodeURIComponent(g)}`} className="rounded border border-petrol px-2 py-0.5 text-petrol hover:bg-petrol-light">{g}</a>
        ))}
      </nav>
      {groups.map((g) => (
        <div key={g} id={`g-${encodeURIComponent(g)}`} className="flex scroll-mt-4 flex-col gap-3">
          <h2 className="text-lg font-semibold text-petrol">{g}</h2>
          {entries.filter((e) => e.group === g).map((e) => (
            <TemplateCard key={`${e.key}:${e.version}`} tkey={e.key} title={e.title} doc={e.doc} version={e.version} draft={e.draft} updatedAt={e.updatedAt} />
          ))}
        </div>
      ))}
    </div>
  );
}
