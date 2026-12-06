import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Alert, Card } from "@/components/ui";
import { formatSince } from "@/lib/format";
import { isLockActive } from "@/lib/locks";
import { NewClientForm, NewDossierForm } from "./new-forms";

const STATUS_LABELS: Record<string, string> = { concept: "Concept", review: "In review", definitief: "Definitief" };

type DossierRow = {
  id: string;
  fiscal_year: number;
  status: string;
  updated_at: string;
  clients: { name: string; short_name: string | null } | null;
  dossier_locks: { user_id: string; acquired_at: string; heartbeat_at: string; profiles: { full_name: string | null; email: string } | null } | null;
};

export default async function DossiersPage({ searchParams }: PageProps<"/">) {
  const { vrijgegeven } = await searchParams;
  const user = await getCurrentUser();
  const supabase = await createClient();
  const [{ data: dossiers }, { data: clients }] = await Promise.all([
    supabase
      .from("dossiers")
      .select("id, fiscal_year, status, updated_at, clients(name, short_name), dossier_locks(user_id, acquired_at, heartbeat_at, profiles(full_name, email))")
      .order("updated_at", { ascending: false })
      .returns<DossierRow[]>(),
    supabase.from("clients").select("id, name").order("name"),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-bold text-petrol">Dossiers</h1>

      {typeof vrijgegeven === "string" ? (() => {
        const d = dossiers?.find((x) => x.id === vrijgegeven);
        return (
          <Alert tone="success">
            {d ? <>Dossier <strong>{d.clients?.name} · {d.fiscal_year}</strong> is gesloten</> : "Het dossier is gesloten"} en vrijgegeven:
            collega&apos;s kunnen er nu in werken. Je wijzigingen waren al opgeslagen.
          </Alert>
        );
      })() : null}

      <Card>
        {dossiers && dossiers.length > 0 ? (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 text-xs uppercase text-gray-500">
              <tr><th className="py-2">Klant</th><th>Boekjaar</th><th>Status</th><th>Wie werkt erin</th></tr>
            </thead>
            <tbody>
              {dossiers.map((d) => {
                const lock = d.dossier_locks;
                const active = lock && isLockActive(lock.heartbeat_at);
                return (
                  <tr key={d.id} className="border-b border-gray-100 last:border-0">
                    <td className="py-2">
                      <Link href={`/dossiers/${d.id}`} className="font-semibold text-petrol underline">
                        {d.clients?.name ?? "–"}
                      </Link>
                    </td>
                    <td>{d.fiscal_year}</td>
                    <td>{STATUS_LABELS[d.status] ?? d.status}</td>
                    <td>
                      {active && lock
                        ? `${lock.user_id === user.id ? "Jij" : lock.profiles?.full_name ?? lock.profiles?.email} sinds ${formatSince(lock.acquired_at)}`
                        : <span className="text-gray-400">Niemand</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-gray-600">Er zijn nog geen dossiers.</p>
        )}
      </Card>

      {user.canEdit ? (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="Nieuw dossier"><NewDossierForm clients={clients ?? []} /></Card>
          <Card title="Nieuwe klant"><NewClientForm /></Card>
        </div>
      ) : null}
    </div>
  );
}
