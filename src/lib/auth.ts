import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "superuser" | "editor" | "viewer";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string | null;
  role: Role;
  canEdit: boolean;
  isSuperuser: boolean;
};

/**
 * Datatoegangslaag: de enige plek waar we vaststellen wie er is ingelogd.
 * Vereist een sessie, MFA (aal2) en een actief profiel.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") redirect("/mfa");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  // Een databasefout is iets anders dan een geblokkeerd account: niet uitloggen,
  // maar een foutmelding tonen zodat de oorzaak zichtbaar is.
  if (error) {
    console.error("Profiel lezen mislukt", error.code, error.message);
    throw new Error(`Je profiel kon niet worden gelezen (${error.code ?? "onbekend"}).`);
  }

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    redirect("/login?melding=geblokkeerd");
  }

  const role = profile.role as Role;
  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role,
    canEdit: role === "superuser" || role === "editor",
    isSuperuser: role === "superuser",
  };
});

export async function requireEditor(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user.canEdit) throw new Error("Je hebt geen bewerkrechten.");
  return user;
}

export async function requireSuperuser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user.isSuperuser) throw new Error("Alleen de superuser mag dit.");
  return user;
}

export const ROLE_LABELS: Record<Role, string> = {
  superuser: "Superuser",
  editor: "Bewerker",
  viewer: "Lezer",
};
