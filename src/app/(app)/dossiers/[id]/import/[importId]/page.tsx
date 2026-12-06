import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Alert, Button, Card } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import type { ImportReport } from "@/lib/import/schema";
import { applyImport, discardImport } from "../../import-actions";
import { LockKeeper } from "../../lock-keeper";

const TONE = { error: "error", warning: "warning", info: "info" } as const;
const LABEL = { error: "Fout", warning: "Let op", info: "Info" } as const;

export default async function ImportReviewPage({ params, searchParams }: PageProps<"/dossiers/[id]/import/[importId]">) {
  const { id, importId } = await params;
  const { fout } = await searchParams;
  const user = await getCurrentUser();
  const supabase = await createClient();

  const { data: imp } = await supabase
    .from("imports")
    .select("id, dossier_id, file_name, file_size, status, report, created_at, applied_at")
    .eq("id", importId)
    .eq("dossier_id", id)
    .maybeSingle<{ id: string; dossier_id: string; file_name: string; file_size: number; status: string; report: ImportReport; created_at: string; applied_at: string | null }>();
  if (!imp) notFound();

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
      {holdsLock ? <LockKeeper dossierId={id} /> : null}

      {fout ? <Alert tone="error">Toepassen is mislukt. Heb je het dossier nog vergrendeld en is het niet definitief?</Alert> : null}
      {imp.status === "applied" ? <Alert tone="success">Deze import is toegepast.</Alert> : null}
      {imp.status === "discarded" ? <Alert tone="info">Deze import is verworpen.</Alert> : null}
      {imp.status === "pending" && !holdsLock ? <Alert tone="warning">Je hebt dit dossier niet vergrendeld; je kunt het verslag alleen inzien.</Alert> : null}

      <Card title="Gevonden">
        <ul className="grid grid-cols-2 gap-1 text-sm md:grid-cols-3">
          <li>Entiteiten: <strong>{r.counts.entities}</strong></li>
          <li>Intercompany-transacties: <strong>{r.counts.icTransactions}</strong> ({r.counts.icLines} regels)</li>
          <li>Financiële transacties: <strong>{r.counts.financialTransactions}</strong></li>
          <li>Benchmarks: <strong>{r.counts.benchmarks}</strong></li>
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
