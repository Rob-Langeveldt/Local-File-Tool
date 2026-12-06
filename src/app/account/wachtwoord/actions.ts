"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/app/login/actions";

import { MIN_PASSWORD_LENGTH } from "@/lib/password";

export async function setPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: `Kies een wachtwoord van minimaal ${MIN_PASSWORD_LENGTH} tekens.` };
  }
  if (password !== confirm) {
    return { error: "De twee wachtwoorden zijn niet gelijk." };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "weak_password") {
      return { error: "Dit wachtwoord is te zwak of komt voor in lijsten met gelekte wachtwoorden. Kies een ander." };
    }
    if (error.code === "same_password") {
      return { error: "Kies een ander wachtwoord dan je huidige." };
    }
    return { error: "Opslaan is mislukt. Probeer het opnieuw." };
  }
  redirect("/mfa");
}
