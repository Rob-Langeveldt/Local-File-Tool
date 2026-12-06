"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RichEditor } from "@/components/rich-editor";
import { RichView } from "@/components/rich-view";
import type { RichDoc } from "@/lib/texts/richtext";
import { restoreBuiltin, saveTemplate, type LibraryResult } from "./actions";

export function TemplateCard({
  tkey,
  title,
  doc,
  version,
  draft,
  updatedAt,
}: {
  tkey: string;
  title: string;
  doc: RichDoc;
  version: number;
  draft: boolean;
  updatedAt: string | null;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(doc);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<LibraryResult>, after?: () => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error);
      else {
        after?.();
        router.refresh();
      }
    });

  return (
    <section id={tkey} className="scroll-mt-4 rounded border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto font-semibold text-antraciet">{title}</h3>
        {draft ? <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Concept, nog te beoordelen</span> : null}
        <span className="text-xs text-gray-500">{version ? `Aangepast in de app (versie ${version}${updatedAt ? `, ${new Date(updatedAt).toLocaleDateString("nl-NL")}` : ""})` : "Ingebouwde tekst"}</span>
      </div>
      <p className="mb-2 text-xs text-gray-400"><code>{tkey}</code></p>
      {editing ? (
        <div className="flex flex-col gap-2">
          <RichEditor initial={doc} onChange={setValue} />
          <div className="flex gap-2">
            <button type="button" disabled={pending} className="rounded bg-petrol px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
              onClick={() => run(() => saveTemplate(tkey, value, version), () => setEditing(false))}>
              {pending ? "Bezig…" : draft ? "Opslaan (en daarmee beoordeeld)" : "Opslaan"}
            </button>
            <button type="button" disabled={pending} className="rounded border border-gray-300 px-4 py-1.5 text-sm" onClick={() => setEditing(false)}>Annuleren</button>
          </div>
        </div>
      ) : (
        <>
          <RichView doc={doc} />
          <div className="mt-3 flex flex-wrap gap-3 text-sm">
            <button type="button" className="rounded border border-petrol px-3 py-1 font-semibold text-petrol hover:bg-petrol-light" onClick={() => { setValue(doc); setEditing(true); }}>
              Bewerken
            </button>
            {draft ? (
              <button type="button" disabled={pending} className="text-petrol underline" onClick={() => run(() => saveTemplate(tkey, doc, version))}>
                Ongewijzigd goedkeuren
              </button>
            ) : null}
            {version ? (
              confirm ? (
                <span>
                  Ingebouwde tekst terugzetten?{" "}
                  <button type="button" className="font-semibold text-red-700 underline" disabled={pending} onClick={() => run(() => restoreBuiltin(tkey), () => setConfirm(false))}>Ja</button>{" "}
                  <button type="button" className="underline" onClick={() => setConfirm(false)}>Nee</button>
                </span>
              ) : (
                <button type="button" className="text-petrol underline" onClick={() => setConfirm(true)}>Terug naar ingebouwde tekst</button>
              )
            ) : null}
          </div>
        </>
      )}
      {error ? <p role="alert" className="mt-2 text-sm text-red-700">{error}</p> : null}
    </section>
  );
}
