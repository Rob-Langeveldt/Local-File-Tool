import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui";
import { loadDossierTexts } from "@/lib/texts/load";
import { placeholderValues, type SectionDef } from "@/lib/texts/sections";
import { buildTable } from "@/lib/texts/tables";
import type { TableItem } from "@/components/table-view";
import { sectionState } from "@/lib/texts/state";
import { SectionCard } from "./section-card";

export default async function TextsPage({ params, searchParams }: PageProps<"/dossiers/[id]/teksten">) {
  const { id } = await params;
  const { deel } = await searchParams;
  const user = await getCurrentUser();
  const supabase = await createClient();

  const { data: dossier } = await supabase
    .from("dossiers")
    .select("id, fiscal_year, status, clients(name)")
    .eq("id", id)
    .maybeSingle<{ id: string; fiscal_year: number; status: string; clients: { name: string } | null }>();
  if (!dossier) notFound();
  const frozen = dossier.status === "definitief";

  let holdsLock = false;
  let holder: string | null = null;
  if (user.canEdit) {
    const { data } = await supabase.rpc("acquire_dossier_lock", { p_dossier_id: id });
    const lock = (data as { acquired: boolean; holder_name: string }[] | null)?.[0];
    holdsLock = lock?.acquired === true;
    holder = lock && !lock.acquired ? lock.holder_name : null;
  }
  const canWrite = holdsLock && !frozen;

  const texts = await loadDossierTexts(supabase, id, canWrite);
  const values = placeholderValues(texts.data, dossier.fiscal_year);
  const states = new Map(
    texts.groups.map((g) => [g.id, g.sections.map((d) => sectionState(d, texts.rows.get(d.key), texts.library))]),
  );
  const selectedId = typeof deel === "string" && states.has(deel) ? deel : texts.groups[0].id;
  const group = texts.groups.find((g) => g.id === selectedId)!;

  const fill = (t: string) => t.replace(/\{([a-z_]+)\}/g, (m, k: string) => values[k] ?? m);
  const tablesFor = (d: SectionDef): TableItem[] =>
    (d.tables ?? []).flatMap((ref): TableItem[] => {
      if (ref.kind === "legal_chart") return [{ figure: "Juridische structuur: afbeelding uit tabblad Charts van de client data sheet" }];
      if (ref.kind === "org_chart") return [{ figure: "Organogram: afbeelding uit tabblad Charts van de client data sheet", caption: "Figure 3: local organisational chart" }];
      const t = texts.data ? buildTable(texts.data, ref) : null;
      return t ? [{ table: t }] : [];
    });

  const all = [...states.values()].flat().filter((s) => s.def.kind !== "A");
  const reviewed = all.filter((s) => s.status === "beoordeeld").length;
  const attention = (ss: typeof all) => ss.filter((s) => s.basisChanged || s.newerStandard || s.status === "overgenomen" || !!s.def.warning).length;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href={`/dossiers/${id}`} className="text-sm text-petrol underline">← Terug naar het dossier</Link>
        <h1 className="mt-2 text-2xl font-bold text-petrol">
          Teksten · {dossier.clients?.name} · boekjaar {dossier.fiscal_year}
        </h1>
        <p className="text-sm text-gray-600">
          {reviewed} van {all.length} secties beoordeeld. De status is alleen een hulpmiddel en blokkeert niets.
        </p>
      </div>

      {!texts.data ? (
        <Alert tone="warning">
          Er is nog geen client data sheet ingelezen. Je ziet alleen de vaste hoofdstukken; de paragrafen per transactie
          verschijnen na het inlezen.
        </Alert>
      ) : null}
      {frozen ? <Alert tone="info">Dit dossier is definitief: de teksten zijn alleen in te zien.</Alert> : null}
      {!frozen && holder ? <Alert tone="warning"><strong>{holder}</strong> werkt nu in dit dossier. Je kunt de teksten alleen inzien.</Alert> : null}
      {!user.canEdit ? <Alert tone="info">Je hebt leesrechten: je kunt de teksten inzien maar niet wijzigen.</Alert> : null}
      <p className="text-xs text-gray-500">
        Gemarkeerde <mark className="rounded bg-amber-100 px-0.5 text-amber-900">{"{velden}"}</mark> konden niet worden ingevuld omdat de
        gegevens in de client data sheet ontbreken. Wijzigingen worden per sectie opgeslagen met de knop Opslaan.
      </p>

      <div className="flex flex-col gap-6 md:flex-row">
        <nav aria-label="Hoofdstukken" className="md:w-72 md:shrink-0">
          <ul className="flex flex-col gap-0.5 text-sm md:sticky md:top-4">
            {texts.groups.map((g) => {
              const ss = states.get(g.id)!.filter((s) => s.def.kind !== "A");
              const done = ss.filter((s) => s.status === "beoordeeld").length;
              const att = attention(ss);
              const sub = g.id.includes(":");
              return (
                <li key={g.id}>
                  <Link
                    href={`/dossiers/${id}/teksten?deel=${encodeURIComponent(g.id)}`}
                    aria-current={g.id === selectedId ? "page" : undefined}
                    className={`flex items-center gap-2 rounded px-2 py-1 ${sub ? "pl-5" : ""} ${g.id === selectedId ? "bg-petrol text-white" : "hover:bg-petrol-light"}`}
                  >
                    <span className="mr-auto truncate" title={fill(g.title)}>{fill(g.title)}</span>
                    {att ? <span title="Vraagt aandacht" className="rounded-full bg-amber-400 px-1.5 text-xs text-black">{att}</span> : null}
                    {ss.length ? <span className="text-xs opacity-70">{done}/{ss.length}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <h2 className="text-xl font-semibold text-petrol">{fill(group.title)}</h2>
          {states.get(group.id)!.map((s) => (
            <SectionCard
              key={`${s.def.key}:${s.version}`}
              dossierId={id}
              state={s}
              values={{ ...values, ...(s.def.values ?? {}) }}
              canWrite={canWrite}
              general={(s.def.general ?? []).map((n) => texts.data?.general.find((g) => g.number === n)).filter((g) => !!g)}
              tables={tablesFor(s.def)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
