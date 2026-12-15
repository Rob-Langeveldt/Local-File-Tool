"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RichEditor } from "@/components/rich-editor";
import { RichView } from "@/components/rich-view";
import { TableView, type TableItem } from "@/components/table-view";
import { fillPlaceholders, isEmptyDoc, PLACEHOLDERS, type RichDoc } from "@/lib/texts/richtext";
import type { SectionState, TextStatus } from "@/lib/texts/state";
import type { GeneralQuestion } from "@/lib/import/schema";
import { resetToStandard, saveText, setTextStatus, type TextActionResult } from "./actions";

const KIND = {
  S: { label: "Standaardtekst", cls: "bg-petrol-light text-petrol" },
  R: { label: "Regeltekst", cls: "bg-indigo-50 text-indigo-800" },
  H: { label: "Handmatig", cls: "bg-gray-100 text-gray-700" },
  A: { label: "Uit de sheet", cls: "bg-amber-50 text-amber-900" },
} as const;

const STATUS_LABEL: Record<TextStatus, string> = { concept: "Concept", overgenomen: "Overgenomen, te beoordelen", beoordeeld: "Beoordeeld" };
const STATUS_CLS: Record<TextStatus, string> = {
  concept: "border-gray-300",
  overgenomen: "border-amber-500 bg-amber-50",
  beoordeeld: "border-green-700 bg-green-50",
};

export function SectionCard({
  dossierId,
  state,
  values,
  canWrite,
  general,
  tables,
}: {
  dossierId: string;
  state: SectionState;
  values: Record<string, string>;
  canWrite: boolean;
  general: GeneralQuestion[];
  tables: TableItem[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<RichDoc>(state.doc);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pending, start] = useTransition();
  const { def } = state;

  const run = (fn: () => Promise<TextActionResult>, after?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error);
      else {
        after?.();
        router.refresh();
      }
    });

  const empty = isEmptyDoc(state.doc);
  const title = def.title.replace(/\{([a-z_]+)\}/g, (m, k: string) => values[k] ?? m);
  const tableBlock = tables.length ? (
    <div className="my-3 flex flex-col gap-3">
      {tables.map((t, i) => <TableView key={i} item={t} />)}
    </div>
  ) : null;
  if (def.kind === "A") {
    return (
      <section id={def.key} className="scroll-mt-4 rounded border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-2">
          <h3 className="mr-auto font-semibold text-antraciet">{title}</h3>
          <span className={`rounded px-2 py-0.5 text-xs font-semibold ${KIND.A.cls}`}>{KIND.A.label}</span>
        </div>
        {tableBlock}
        <p className="text-xs text-gray-500">Wordt automatisch gevuld uit de client data sheet; hier hoef je niets te doen.</p>
      </section>
    );
  }
  return (
    <section id={def.key} className="scroll-mt-4 rounded border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start gap-2">
        <h3 className="mr-auto font-semibold text-antraciet">{title}</h3>
        <span className={`rounded px-2 py-0.5 text-xs font-semibold ${KIND[def.kind].cls}`}>{KIND[def.kind].label}</span>
        {canWrite ? (
          <select
            aria-label="Status"
            className={`rounded border px-2 py-0.5 text-xs ${state.status ? STATUS_CLS[state.status] : "border-gray-300"}`}
            value={state.status ?? "concept"}
            disabled={pending}
            onChange={(e) => run(() => setTextStatus(dossierId, def.key, e.target.value as TextStatus))}
          >
            {(Object.keys(STATUS_LABEL) as TextStatus[]).map((s) => (
              <option key={s} value={s}>{STATUS_LABEL[s]}</option>
            ))}
          </select>
        ) : state.status ? (
          <span className={`rounded border px-2 py-0.5 text-xs ${STATUS_CLS[state.status]}`}>{STATUS_LABEL[state.status]}</span>
        ) : null}
      </div>

      <div className="mt-2 flex flex-col gap-2 text-sm">
        {def.warning ? <p className="rounded border-l-4 border-amber-500 bg-amber-50 px-3 py-2">{def.warning}</p> : null}
        {state.basisChanged ? (
          <p className="rounded border-l-4 border-amber-500 bg-amber-50 px-3 py-2">
            De keuze in de client data sheet is gewijzigd sinds deze regeltekst is overgenomen. De tekst hieronder past
            mogelijk niet meer.{" "}
            {canWrite ? (
              <button type="button" className="font-semibold text-petrol underline" disabled={pending} onClick={() => run(() => resetToStandard(dossierId, def.key))}>
                Regeltekst voor de huidige keuze overnemen
              </button>
            ) : null}
          </p>
        ) : null}
        {state.newerStandard && !state.basisChanged ? (
          <p className="rounded border-l-4 border-petrol bg-petrol-light px-3 py-2">
            {state.generated
              ? "De toelichting in de client data sheet is gewijzigd sinds deze tekst is overgenomen."
              : "In de tekstbibliotheek staat inmiddels een nieuwere standaardtekst."}{" "}
            {canWrite ? (
              <button type="button" className="font-semibold text-petrol underline" disabled={pending} onClick={() => run(() => resetToStandard(dossierId, def.key))}>
                {state.generated ? "Nieuwe toelichting uit de sheet overnemen" : "Nieuwe standaardtekst overnemen"}
              </button>
            ) : null}
            {state.differs ? " Let op: je eigen aanpassingen in deze sectie gaan dan verloren." : ""}
          </p>
        ) : null}
        {state.generated && state.status !== "beoordeeld" ? (
          <p className="rounded border-l-4 border-amber-500 bg-amber-50 px-3 py-2">
            <strong>Te beoordelen:</strong> deze tekst is automatisch overgenomen uit de toelichting in tabblad General van de
            client data sheet, omdat de vraag met Yes is beantwoord. Controleer de tekst en zet de status op Beoordeeld.
          </p>
        ) : null}
        {state.draftTemplate ? (
          <p className="rounded border-l-4 border-amber-500 bg-amber-50 px-3 py-2">
            Concepttekst: deze standaardtekst is nog niet beoordeeld in de tekstbibliotheek.
          </p>
        ) : null}
        {general.map((g) => (
          <div key={g.number} className="rounded border-l-4 border-amber-500 bg-amber-50 px-3 py-2">
            <p className="text-xs font-semibold uppercase text-amber-900">Tabblad General, vraag {g.number} (niet automatisch in het rapport)</p>
            <p className="italic">{g.question}</p>
            <p><strong>Antwoord: {g.answer ?? "niet ingevuld"}</strong>{g.explanation ? <> · {g.explanation}</> : null}</p>
          </div>
        ))}
      </div>

      {def.tablesFirst ? tableBlock : null}
      <div className="mt-3">
        {editing ? (
          <div className="flex flex-col gap-2">
            {def.guidance ? <p className="text-sm italic text-gray-600">Schrijfwijzer: {def.guidance}</p> : null}
            <RichEditor initial={state.doc} onChange={setDraft} />
            <p className="text-xs text-gray-500">
              Invulvelden:{" "}
              {Object.keys(PLACEHOLDERS).filter((k) => values[k]).map((k, i) => (
                <span key={k}>{i ? " · " : ""}<code>{`{${k}}`}</code> = {values[k]}</span>
              ))}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className="rounded bg-petrol px-4 py-1.5 text-sm font-semibold text-white hover:bg-petrol-dark disabled:opacity-50"
                disabled={pending}
                onClick={() => run(() => saveText(dossierId, def.key, draft, state.version), () => setEditing(false))}
              >
                {pending ? "Bezig met opslaan…" : "Opslaan"}
              </button>
              <button type="button" className="rounded border border-gray-300 px-4 py-1.5 text-sm" disabled={pending} onClick={() => { setEditing(false); setError(null); }}>
                Annuleren
              </button>
            </div>
          </div>
        ) : (
          <>
            {empty ? (
              <p className="text-sm italic text-gray-500">{def.guidance ? `Nog geen tekst. Schrijfwijzer: ${def.guidance}` : "Nog geen tekst."}</p>
            ) : (
              <RichView doc={fillPlaceholders(state.doc, values)} />
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              {canWrite ? (
                <button type="button" className="rounded border border-petrol px-3 py-1 font-semibold text-petrol hover:bg-petrol-light" onClick={() => { setDraft(state.doc); setEditing(true); }}>
                  Bewerken
                </button>
              ) : null}
              {canWrite && def.templateKey && state.differs && !state.basisChanged ? (
                confirmReset ? (
                  <span>
                    Je aanpassingen gaan verloren.{" "}
                    <button type="button" className="font-semibold text-red-700 underline" disabled={pending} onClick={() => run(() => resetToStandard(dossierId, def.key), () => setConfirmReset(false))}>
                      {state.generated ? "Ja, terug naar de toelichting" : "Ja, terug naar standaardtekst"}
                    </button>{" "}
                    <button type="button" className="underline" onClick={() => setConfirmReset(false)}>Nee</button>
                  </span>
                ) : (
                  <button type="button" className="text-petrol underline" onClick={() => setConfirmReset(true)}>{state.generated ? "Terug naar de toelichting uit de sheet" : "Terug naar standaardtekst"}</button>
                )
              ) : null}
              {def.templateKey && state.differs ? <span className="text-xs text-gray-500">Aangepast t.o.v. de standaardtekst</span> : null}
              {!state.stored && def.templateKey ? <span className="text-xs text-gray-500">Standaardtekst uit de bibliotheek (nog niet in dit dossier vastgelegd)</span> : null}
            </div>
          </>
        )}
        {!def.tablesFirst ? tableBlock : null}
        {def.optional && empty ? <p className="text-xs text-gray-500">Optioneel: blijft in Word weg zolang hier geen tekst staat.</p> : null}
        {error ? <p role="alert" className="mt-2 text-sm text-red-700">{error}</p> : null}
      </div>
    </section>
  );
}
