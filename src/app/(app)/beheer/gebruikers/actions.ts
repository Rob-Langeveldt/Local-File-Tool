"use server";
import { revalidatePath } from "next/cache";
import { requireSuperuser, type Role } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAllowedEmail, siteUrl } from "@/lib/env";
import type { FormState } from "@/app/login/actions";

const ROLES: Role[] = ["superuser", "editor", "viewer"];
const PATH = "/beheer/gebruikers";

async function audit(actorId: string, action: string, targetId: string | null, details: Record<string, unknown> = {}) {
  const admin = createAdminClient();
  await admin.from("audit_log").insert({ user_id: actorId, action, entity: "profiles", entity_id: targetId, details });
}

/** Voorkomt dat de laatste actieve superuser zichzelf buitensluit. */
async function assertNotLastSuperuser(targetId: string) {
  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("role, is_active").eq("id", targetId).single();
  if (target?.role !== "superuser" || !target.is_active) return;
  const { count } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "superuser")
    .eq("is_active", true);
  if ((count ?? 0) <= 1) throw new Error("Er moet minstens één actieve superuser overblijven.");
}

export async function inviteUser(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await requireSuperuser();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("full_name") ?? "").trim();
  const role = String(formData.get("role") ?? "editor") as Role;

  if (!isAllowedEmail(email)) return { error: "Alleen e-mailadressen op @borgentax.nl kunnen worden uitgenodigd." };
  if (!fullName) return { error: "Vul de naam in." };
  if (!ROLES.includes(role)) return { error: "Ongeldige rol." };

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo: `${siteUrl()}/auth/confirm?next=/account/wachtwoord`,
  });
  if (error || !data.user) {
    return { error: error?.code === "email_exists" ? "Deze gebruiker bestaat al." : "Uitnodigen is mislukt. Controleer de e-mailinstellingen in Supabase." };
  }
  await admin.from("profiles").update({ role, full_name: fullName }).eq("id", data.user.id);
  await audit(actor.id, "user_invited", data.user.id, { email, role });
  revalidatePath(PATH);
  return { message: `Uitnodiging verstuurd naar ${email}.` };
}

export async function changeRole(formData: FormData) {
  const actor = await requireSuperuser();
  const id = String(formData.get("id"));
  const role = String(formData.get("role")) as Role;
  if (!ROLES.includes(role)) throw new Error("Ongeldige rol.");
  if (role !== "superuser") await assertNotLastSuperuser(id);
  const admin = createAdminClient();
  await admin.from("profiles").update({ role }).eq("id", id);
  await audit(actor.id, "role_changed", id, { role });
  revalidatePath(PATH);
}

export async function setBlocked(formData: FormData) {
  const actor = await requireSuperuser();
  const id = String(formData.get("id"));
  const block = formData.get("block") === "1";
  if (block && id === actor.id) throw new Error("Je kunt jezelf niet blokkeren.");
  if (block) await assertNotLastSuperuser(id);
  const admin = createAdminClient();
  // Blokkeren in Supabase Auth beëindigt ook het verversen van de sessie.
  await admin.auth.admin.updateUserById(id, { ban_duration: block ? "876000h" : "none" });
  await admin.from("profiles").update({ is_active: !block }).eq("id", id);
  if (block) await admin.from("dossier_locks").delete().eq("user_id", id);
  await audit(actor.id, block ? "user_blocked" : "user_unblocked", id);
  revalidatePath(PATH);
}

export async function resetMfa(formData: FormData) {
  const actor = await requireSuperuser();
  const id = String(formData.get("id"));
  const admin = createAdminClient();
  const { data } = await admin.auth.admin.mfa.listFactors({ userId: id });
  for (const factor of data?.factors ?? []) {
    await admin.auth.admin.mfa.deleteFactor({ userId: id, id: factor.id });
  }
  await audit(actor.id, "mfa_reset", id);
  revalidatePath(PATH);
}

export async function deleteUser(formData: FormData) {
  const actor = await requireSuperuser();
  const id = String(formData.get("id"));
  if (id === actor.id) throw new Error("Je kunt jezelf niet verwijderen.");
  await assertNotLastSuperuser(id);
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("email").eq("id", id).single();
  await audit(actor.id, "user_deleted", null, { email: profile?.email, id });
  await admin.auth.admin.deleteUser(id);
  revalidatePath(PATH);
}
