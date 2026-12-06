import { redirect } from "next/navigation";
import { getCurrentUser, ROLE_LABELS, type Role } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { changeRole, deleteUser, resetMfa, setBlocked } from "./actions";
import { InviteForm } from "./invite-form";

export default async function UsersPage() {
  const me = await getCurrentUser();
  if (!me.isSuperuser) redirect("/");

  const admin = createAdminClient();
  const [{ data: profiles }, { data: authUsers }] = await Promise.all([
    admin.from("profiles").select("id, email, full_name, role, is_active, created_at").order("email"),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const authById = new Map((authUsers?.users ?? []).map((u) => [u.id, u]));

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-bold text-petrol">Gebruikers</h1>

      <Card title="Gebruiker uitnodigen">
        <InviteForm />
        <p className="mt-3 text-xs text-gray-500">
          De gebruiker krijgt een e-mail, stelt een wachtwoord in en koppelt daarna een authenticator-app. Zonder die stap komt niemand erin.
        </p>
      </Card>

      <Card>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 text-xs uppercase text-gray-500">
            <tr><th className="py-2">Naam</th><th>Rol</th><th>Status</th><th>MFA</th><th>Laatst ingelogd</th><th className="text-right">Acties</th></tr>
          </thead>
          <tbody>
            {(profiles ?? []).map((p) => {
              const au = authById.get(p.id);
              const hasMfa = (au?.factors ?? []).some((f) => f.status === "verified");
              const isMe = p.id === me.id;
              return (
                <tr key={p.id} className="border-b border-gray-100 align-top last:border-0">
                  <td className="py-2">
                    <div className="font-semibold">{p.full_name ?? "–"}{isMe ? " (jij)" : ""}</div>
                    <div className="text-xs text-gray-500">{p.email}</div>
                  </td>
                  <td>
                    <form action={changeRole} className="flex gap-1">
                      <input type="hidden" name="id" value={p.id} />
                      <select name="role" defaultValue={p.role} className="rounded border border-gray-300 px-1 py-1 text-xs">
                        {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                      </select>
                      <button type="submit" className="text-xs text-petrol underline">Wijzig</button>
                    </form>
                  </td>
                  <td>{p.is_active ? (au?.email_confirmed_at ? "Actief" : "Uitgenodigd") : <span className="text-red-700">Geblokkeerd</span>}</td>
                  <td>{hasMfa ? "Ingesteld" : <span className="text-amber-700">Nog niet</span>}</td>
                  <td className="text-xs">{formatDateTime(au?.last_sign_in_at)}</td>
                  <td>
                    <div className="flex flex-col items-end gap-1 text-xs">
                      {!isMe ? (
                        <form action={setBlocked}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="block" value={p.is_active ? "1" : "0"} />
                          <button type="submit" className="text-petrol underline">{p.is_active ? "Blokkeren" : "Deblokkeren"}</button>
                        </form>
                      ) : null}
                      {hasMfa ? (
                        <form action={resetMfa}>
                          <input type="hidden" name="id" value={p.id} />
                          <button type="submit" className="text-petrol underline">MFA resetten</button>
                        </form>
                      ) : null}
                      {!isMe ? (
                        <form action={deleteUser}>
                          <input type="hidden" name="id" value={p.id} />
                          <button type="submit" className="text-red-700 underline">Verwijderen</button>
                        </form>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
