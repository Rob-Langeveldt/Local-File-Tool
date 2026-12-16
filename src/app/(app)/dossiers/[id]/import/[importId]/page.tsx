import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Alert, Button, Card, Select } from "@/components/ui";
import { readClientData } from "@/lib/import/load";
import { formatDateTime } from "@/lib/format";
import type { ImportReport } from "@/lib/import/schema";
import { applyImport, discardImport, linkImportTransactions } from "../../import-actions";

const TONE = { error: "error", warning: "warning", info: "info" } as const;
const LABEL = { error: "Fout", warning: "Let op", info: "Info" } as const;

export default async function ImportReviewPage({ params, searchParams }: PageProps<"/dossiers/[id]/import/[importId]">) {
  const { id, importId } = await params;
  const { fout } = await searchParams;
  const user = await getCurrentUser();
  const supabase = await createClient();

  const { data: imp } = await supabase
    .from("imports")
    .select("id, dossier_id, file_name, file_size, status, report, parsed, created_at, applied_at")
    .eq("id", importId)
    .eq("dossier_id", id)
    .maybeSingle<{ id: string; dossier_id: string; file_name: string; file_size: number; status: string; report: ImportReport; parsed: unknown; created_at: string; applied_at: string | null }>();
  if (!imp) notFound();

  // Nieuwe en verdwenen IC-transacties, om ze met de hand te kunnen koppelen (bijv. na een naamswijziging).
  let unmatchedNew: { key: string; label: string }[] = [];
  let unmatchedOld: { key: string; label: string }[] = [];
  if (imp.status === "pending") {
    const incoming = readClientData(imp.parsed);
    const { data: cur } = await supabase.from("dossier_data").select("data").eq("dossier_id", id).maybeSingle();
    const current = cur ? readClientData(cur.data) : null;
    if (incoming && current) {
      const curKeys = new Set(current.icTransactions.map((t) => t.key));
      const inKeys = new Set(incoming.icTransactions.map((t) => t.key));
      const label = (t: { number: number; name: string | null }) => `${t.number}. ${t.name ?? "(zonder naam)"}`;
      unmatchedNew = incoming.icTransactions.filter((t) => !curKeys.has(t.key)).map((t) => ({ key: t.key, label: label(t) }));
      unmatchedOld = current.icTransactions.filter((t) => !inKeys.has(t.key)).map((t) => ({ key: t.key, label: label(t) }));
    }
  }

  let holdsLock = false;
  if (user.canEdit) {
    const { data } = await supabase.rpc("acquire_dossier_lock", { p_dossier_id: id });
    holdsLock = (data as { acquired: boolean }[] | null)?.[0]?.acquired === true;
  }

  const r = imp.report;
  const errors = r.items.filter((i) => i.severity === "error");
  const m = r.matching;
  const canApply = holdsLock && imp.status === "pending" && errors.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href={`/dossiers/${id}`} className="text-sm text-petrol underline">← Terug naar het dossier</Link>
        <h1 className="mt-2 text-2xl font-bold text-petrol">Controle import: {imp.file_name}</h1>
        <p className="text-sm text-gray-500">Ingelezen {formatDateTime(imp.created_at)} · {Math.round(imp.file_size / 1024)} kB</p>
      </div>

      {fout ? <Alert tone="error">{typeof fout === "string" && fout.length < 300 ? fout : "Toepassen is mislukt."}</Alert> : null}
      {imp.status === "applied" ? <Alert tone="success">Deze import is toegepast.</Alert> : null}
      {imp.status === "discarded" ? <Alert tone="info">Deze import is verworpen.</Alert> : null}
      {imp.status === "pending" && !holdsLock ? <Alert tone="warning">Je hebt dit dossier niet vergrendeld; je kunt het verslag alleen inzien.</Alert> : null}

      <Card title="Gevonden">
        <ul className="grid grid-cols-2 gap-1 text-sm md:grid-cols-3">
          <li>Entiteiten: <strong>{r.counts.entities}</strong></li>
          <li>Intercompany-transacties: <strong>{r.counts.icTransactions}</strong> ({r.counts.icLines} regels)</li>
          <li>Financiële transacties: <strong>{r.counts.financialTransactions}</strong></li>
          <li>Uitgevoerde benchmarks: <strong>{r.counts.benchmarks}</strong></li>
          <li>Vragen General: <strong>{r.counts.generalQuestions}</strong></li>
        </ul>
      </Card>

      {m ? (
        <Card title="Vergelijking met de huidige gegevens">
          <p className="mb-3 text-sm text-gray-600">
            Herkende transacties houden hun teksten. Nieuwe transacties krijgen later een eigen tekst. Transacties die
            verdwijnen worden uit de gegevens gehaald; hun teksten blijven bewaard.
          </p>
          <div className="grid gap-4 text-sm md:grid-cols-3">
            <List title="Nieuw" items={[...m.icNew, ...m.ftNew]} />
            <List title="Herkend" items={[...m.icMatched, ...m.ftMatched]} />
            <List title="Niet meer in de sheet" items={[...m.icGone, ...m.ftGone]} warn />
          </div>
        </Card>
      ) : null}

      {imp.status === "pending" && holdsLock && unmatchedNew.length && unmatchedOld.length ? (
        <Card title="Met de hand koppelen">
          <p className="mb-3 text-sm text-gray-600">
            Transacties worden op naam herkend. Is een transactie alleen van naam veranderd (bijvoorbeeld een tikfout
            hersteld)? Koppel hem dan hier aan de transactie van vorig jaar, dan blijven de teksten behouden. Laat
            &lsquo;Nieuwe transactie&rsquo; staan als het echt een andere transactie is.
          </p>
          <form action={linkImportTransactions} className="flex flex-col gap-2 text-sm">
            <input type="hidden" name="dossierId" value={id} />
            <input type="hidden" name="importId" value={imp.id} />
            {unmatchedNew.map((t) => (
              <label key={t.key} className="flex flex-col gap-1 md:flex-row md:items-center md:gap-3">
                <span className="md:w-80">{t.label}</span>
                <Select name={`link:${t.key}`} defaultValue="">
                  <option value="">Nieuwe transactie</option>
                  {unmatchedOld.map((o) => (
                    <option key={o.key} value={o.key}>Zelfde als: {o.label}</option>
                  ))}
                </Select>
              </label>
            ))}
            <div>
              <Button type="submit" variant="secondary">Koppelingen opslaan</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card title={`Controleverslag (${r.items.length})`}>
        {r.items.length === 0 ? <p className="text-sm">Geen opmerkingen.</p> : (
          <ul className="flex flex-col gap-2">
            {r.items.map((i, k) => (
              <li key={k}>
                <Alert tone={TONE[i.severity]}>
                  <strong>{LABEL[i.severity]}</strong> · {i.sheet}{i.cell ? ` (${i.cell})` : ""}: {i.message}
                </Alert>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {imp.status === "pending" && holdsLock ? (
        <div className="flex gap-3">
          <form action={applyImport}>
            <input type="hidden" name="dossierId" value={id} />
            <input type="hidden" name="importId" value={imp.id} />
            <Button type="submit" disabled={!canApply}>Toepassen op dossier</Button>
          </form>
          <form action={discardImport}>
            <input type="hidden" name="dossierId" value={id} />
            <input type="hidden" name="importId" value={imp.id} />
            <Button type="submit" variant="secondary">Verwerpen</Button>
          </form>
          {errors.length ? <p className="self-center text-sm text-red-800">Los eerst de fouten op in de sheet en lees opnieuw in.</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function List({ title, items, warn }: { title: string; items: string[]; warn?: boolean }) {
  return (
    <div>
      <h3 className="font-semibold">{title} ({items.length})</h3>
      <ul className={`mt-1 list-disc pl-5 ${warn && items.length ? "text-amber-800" : ""}`}>
        {items.map((s, i) => <li key={`${i}-${s}`}>{s}</li>)}
      </ul>
    </div>
  );
}
