import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Alert, Button, Card } from "@/components/ui";
import { formatDateTime, formatSince } from "@/lib/format";
import { forceReleaseLock, releaseLock } from "./actions";
import { isLockActive } from "@/lib/locks";
import { LockKeeper } from "./lock-keeper";
import { StatusForm } from "./status-form";

type LockInfo = { acquired: boolean; holder_id: string; holder_name: string; holder_since: string };

export default async function DossierPage({ params }: PageProps<"/dossiers/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();
  const supabase = await createClient();

  const { data: dossier } = await supabase
    .from("dossiers")
    .select("id, fiscal_year, status, version, updated_at, clients(name, short_name)")
    .eq("id", id)
    .maybeSingle<{ id: string; fiscal_year: number; status: string; version: number; updated_at: string; clients: { name: string; short_name: string | null } | null }>();
  if (!dossier) notFound();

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
      </div>

      {holdsLock ? (
        <>
          <Alert tone="info">
            Jij werkt in dit dossier. Collega&apos;s kunnen het zolang alleen inzien.
          </Alert>
          <LockKeeper dossierId={id} />
        </>
      ) : lock ? (
        <Alert tone="warning">
          <strong>{lock.holder_name}</strong> werkt sinds {formatSince(lock.holder_since)} in dit dossier. Je kunt het
          alleen inzien.{" "}
          <Link href={`/dossiers/${id}`} className="underline">Opnieuw proberen</Link>
        </Alert>
      ) : !user.canEdit ? (
        <Alert tone="info">Je hebt leesrechten: je kunt dit dossier inzien maar niet wijzigen.</Alert>
      ) : null}

      <Card title="Dossiergegevens">
        <StatusForm id={dossier.id} status={dossier.status} version={dossier.version} disabled={!holdsLock} />
      </Card>

      <Card title="Volgende onderdelen">
        <p className="text-sm text-gray-600">
          Hier komen in de volgende fasen de import van de client data sheet, de transacties en financiële transacties,
          de standaardteksten en het genereren van het Word-document.
        </p>
      </Card>

      <div className="flex gap-3">
        {holdsLock ? (
          <form action={releaseLock}>
            <input type="hidden" name="id" value={id} />
            <Button type="submit" variant="secondary">Klaar, dossier vrijgeven</Button>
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
