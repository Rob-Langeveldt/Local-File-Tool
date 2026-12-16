import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Alert, Button, Card } from "@/components/ui";
import { formatDateTime, formatSince } from "@/lib/format";
import { forceReleaseLock, releaseLock } from "./actions";
import { isLockActive } from "@/lib/locks";
import { StatusForm } from "./status-form";
import { ImportForm } from "./import-form";
import { RollForwardForm } from "./roll-forward-form";
import { setGeneralReview } from "./import-actions";
import { ClientDataView, type GeneralReviewState } from "@/components/client-data-view";
import { readClientData } from "@/lib/import/load";
import { generalAnswerHash } from "@/lib/import/hash";

type LockInfo = { acquired: boolean; holder_id: string; holder_name: string; holder_since: string };

type Related = { id: string; fiscal_year: number; status: string };

export default async function DossierPage({ params, searchParams }: PageProps<"/dossiers/[id]">) {
  const { id } = await params;
  const { import: importResult } = await searchParams;
  const user = await getCurrentUser();
  const supabase = await createClient();

  const { data: dossier } = await supabase
    .from("dossiers")
    .select("id, client_id, fiscal_year, status, version, updated_at, previous_dossier_id, clients(name, short_name)")
    .eq("id", id)
    .maybeSingle<{ id: string; client_id: string; fiscal_year: number; status: string; version: number; updated_at: string; previous_dossier_id: string | null; clients: { name: string; short_name: string | null } | null }>();
  if (!dossier) notFound();
  const frozen = dossier.status === "definitief";

  const [{ data: years }, { data: stored }, { data: reviewRows }, { data: pendingImports }] = await Promise.all([
    supabase.from("dossiers").select("id, fiscal_year, status").eq("client_id", dossier.client_id).order("fiscal_year").returns<Related[]>(),
    supabase.from("dossier_data").select("data, carried_from, updated_at, source_import_id").eq("dossier_id", id).maybeSingle(),
    supabase.from("general_reviews").select("question_no, answer_hash, profiles(full_name, email)").eq("dossier_id", id)
      .returns<{ question_no: number; answer_hash: string; profiles: { full_name: string | null; email: string } | null }[]>(),
    supabase.from("imports").select("id, file_name, created_at").eq("dossier_id", id).eq("status", "pending").order("created_at", { ascending: false }).limit(5),
  ]);
  const data = stored ? readClientData(stored.data) : null;
  const carriedFromYear = stored?.carried_from ? years?.find((y) => y.id === stored.carried_from)?.fiscal_year : undefined;
  const previous = years?.find((y) => y.id === dossier.previous_dossier_id);
  const laterYears = (years ?? []).filter((y) => y.fiscal_year > dossier.fiscal_year);
  const reviews: GeneralReviewState = {};
  for (const g of data?.general ?? []) {
    const row = reviewRows?.find((r) => r.question_no === g.number);
    reviews[g.number] = {
      reviewed: !!row,
      stale: !!row && row.answer_hash !== generalAnswerHash(g),
      by: row?.profiles?.full_name ?? row?.profiles?.email ?? null,
    };
  }

  // Bewerkers proberen de vergrendeling te nemen; lezers kijken alleen wie hem heeft.
  let lock: LockInfo | null = null;
  if (user.canEdit) {
    const { data } = await supabase.rpc("acquire_dossier_lock", { p_dossier_id: id });
    lock = (data as LockInfo[] | null)?.[0] ?? null;
  } else {
    const { data } = await supabase
      .from("dossier_locks")
      .select("user_id, acquired_at, heartbeat_at, profiles(full_name, email)")
      .eq("dossier_id", id)
      .maybeSingle<{ user_id: string; acquired_at: string; heartbeat_at: string; profiles: { full_name: string | null; email: string } | null }>();
    if (data && isLockActive(data.heartbeat_at)) {
      lock = {
        acquired: false,
        holder_id: data.user_id,
        holder_name: data.profiles?.full_name ?? data.profiles?.email ?? "Een collega",
        holder_since: data.acquired_at,
      };
    }
  }
  const holdsLock = lock?.acquired === true;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/" className="text-sm text-petrol underline">← Alle dossiers</Link>
        <h1 className="mt-2 text-2xl font-bold text-petrol">
          {dossier.clients?.name} · boekjaar {dossier.fiscal_year}
        </h1>
        <p className="text-sm text-gray-500">Laatst gewijzigd {formatDateTime(dossier.updated_at)}</p>
        {years && years.length > 1 ? (
          <p className="mt-1 text-sm">
            Jaren:{" "}
            {years.map((y, i) => (
              <span key={y.id}>
                {i ? " · " : ""}
                {y.id === id ? <strong>{y.fiscal_year}</strong> : <Link href={`/dossiers/${y.id}`} className="text-petrol underline">{y.fiscal_year}</Link>}
                {y.status === "definitief" ? " (definitief)" : ""}
              </span>
            ))}
          </p>
        ) : null}
      </div>

      {frozen ? (
        <Alert tone="info">
          Dit dossier is <strong>definitief</strong> en daarmee bevroren als archief. Gegevens en teksten kunnen niet meer
          wijzigen{user.isSuperuser ? "; als superuser kun je het heropenen door de status te wijzigen" : ""}.
        </Alert>
      ) : null}
      {importResult === "ok" ? <Alert tone="success">De import is toegepast.</Alert> : null}
      {carriedFromYear ? (
        <Alert tone="warning">
          De gegevens zijn overgenomen uit {carriedFromYear}
          {previous ? <> (<Link href={`/dossiers/${previous.id}`} className="underline">bekijk {previous.fiscal_year}</Link>)</> : null}.
          Lees de client data sheet van {dossier.fiscal_year} in om cijfers en transacties bij te werken; teksten blijven behouden.
        </Alert>
      ) : null}

      {holdsLock ? (
        <Alert tone="info">
          Jij werkt in dit dossier. Collega&apos;s kunnen het zolang alleen inzien. Alles wordt direct opgeslagen; klik
          onderaan op &lsquo;Dossier sluiten en vrijgeven&rsquo; als je klaar bent.
        </Alert>
      ) : lock ? (
        <Alert tone="warning">
          <strong>{lock.holder_name}</strong> werkt sinds {formatSince(lock.holder_since)} in dit dossier. Je kunt het
          alleen inzien.{" "}
          <Link href={`/dossiers/${id}`} className="underline">Opnieuw proberen</Link>
        </Alert>
      ) : !user.canEdit ? (
        <Alert tone="info">Je hebt leesrechten: je kunt dit dossier inzien maar niet wijzigen.</Alert>
      ) : null}

      <Card title="Teksten van de local file">
        <p className="mb-3 text-sm text-gray-600">
          Bewerk per hoofdstuk en per transactie de teksten die in het Word-rapport komen. Teksten blijven bij een nieuw
          jaar behouden.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/dossiers/${id}/teksten`} className="inline-block rounded bg-petrol px-4 py-2 text-sm font-semibold text-white hover:bg-petrol-dark">
            Teksten openen
          </Link>
          <Link href={`/dossiers/${id}/word`} className="inline-block rounded border border-petrol px-4 py-2 text-sm font-semibold text-petrol hover:bg-petrol-light">
            Word-rapport maken
          </Link>
        </div>
      </Card>

      <Card title="Dossiergegevens">
        {/* key: na opslaan opnieuw opbouwen, anders zet React de keuzelijst terug op de oude beginwaarde */}
        <StatusForm key={`${dossier.status}:${dossier.version}`} id={dossier.id} status={dossier.status} version={dossier.version} disabled={!holdsLock} />
      </Card>

      {holdsLock && !frozen ? (
        <Card title="Client data sheet inlezen">
          <ImportForm dossierId={id} />
          {pendingImports && pendingImports.length ? (
            <ul className="mt-4 text-sm">
              {pendingImports.map((p) => (
                <li key={p.id}>
                  Nog niet afgerond: <Link className="text-petrol underline" href={`/dossiers/${id}/import/${p.id}`}>{p.file_name}</Link> ({formatDateTime(p.created_at)})
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}

      {data ? (
        <ClientDataView data={data} reviews={reviews} reviewAction={setGeneralReview} dossierId={id} canReview={holdsLock && !frozen} />
      ) : stored ? (
        <Alert tone="error">De opgeslagen gegevens hebben een onbekende opbouw. Lees de client data sheet opnieuw in.</Alert>
      ) : (
        <Card title="Gegevens">
          <p className="text-sm text-gray-600">Er is nog geen client data sheet ingelezen voor dit dossier.</p>
        </Card>
      )}

      {user.canEdit && laterYears.length === 0 ? (
        <Card title="Volgend boekjaar">
          <p className="mb-3 text-sm text-gray-600">
            Maak het dossier voor het volgende jaar aan op basis van dit jaar. Alle gegevens en teksten worden
            overgenomen; teksten krijgen de markering &lsquo;overgenomen&rsquo; tot ze voor het nieuwe jaar zijn bekeken.
            Dit dossier verandert niet. Tip: zet dit jaar eerst op <em>definitief</em>, dan is het bevroren als archief.
          </p>
          <RollForwardForm dossierId={id} nextYear={dossier.fiscal_year + 1} />
        </Card>
      ) : null}

      <div className="flex gap-3">
        {holdsLock ? (
          <form action={releaseLock}>
            <input type="hidden" name="id" value={id} />
            <Button type="submit" variant="secondary">Dossier sluiten en vrijgeven voor collega&apos;s</Button>
          </form>
        ) : null}
        {user.isSuperuser && lock && !holdsLock ? (
          <form action={forceReleaseLock}>
            <input type="hidden" name="id" value={id} />
            <Button type="submit" variant="danger">Vergrendeling van {lock.holder_name} vrijgeven</Button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
