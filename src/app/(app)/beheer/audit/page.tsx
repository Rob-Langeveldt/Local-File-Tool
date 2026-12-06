import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui";
import { formatDateTime } from "@/lib/format";

const ACTION_LABELS: Record<string, string> = {
  insert: "Aangemaakt",
  update: "Gewijzigd",
  delete: "Verwijderd",
  lock_acquired: "Dossier geopend om te bewerken",
  lock_released: "Dossier vrijgegeven",
  lock_force_released: "Vergrendeling geforceerd vrijgegeven",
  user_invited: "Gebruiker uitgenodigd",
  role_changed: "Rol gewijzigd",
  user_blocked: "Gebruiker geblokkeerd",
  user_unblocked: "Gebruiker gedeblokkeerd",
  mfa_reset: "MFA gereset",
  user_deleted: "Gebruiker verwijderd",
};

export default async function AuditPage() {
  const me = await getCurrentUser();
  if (!me.isSuperuser) redirect("/");
  const supabase = await createClient();
  const { data } = await supabase
    .from("audit_log")
    .select("id, at, action, entity, entity_id, profiles(full_name, email)")
    .order("at", { ascending: false })
    .limit(200)
    .returns<{ id: number; at: string; action: string; entity: string | null; entity_id: string | null; profiles: { full_name: string | null; email: string } | null }[]>();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-petrol">Audit-log</h1>
      <Card>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 text-xs uppercase text-gray-500">
            <tr><th className="py-2">Tijdstip</th><th>Wie</th><th>Actie</th><th>Onderdeel</th></tr>
          </thead>
          <tbody>
            {(data ?? []).map((r) => (
              <tr key={r.id} className="border-b border-gray-100 last:border-0">
                <td className="py-2 text-xs">{formatDateTime(r.at)}</td>
                <td>{r.profiles?.full_name ?? r.profiles?.email ?? "Systeem"}</td>
                <td>{ACTION_LABELS[r.action] ?? r.action}</td>
                <td className="text-xs text-gray-500">{r.entity}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-gray-500">De laatste 200 gebeurtenissen.</p>
      </Card>
    </div>
  );
}
