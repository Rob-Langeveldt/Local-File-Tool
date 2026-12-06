"use client";
import { useActionState } from "react";
import { setPassword } from "./actions";
import type { FormState } from "@/app/login/actions";
import { Alert, Button, Field, Input } from "@/components/ui";

export function PasswordForm({ minLength }: { minLength: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setPassword, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <Field label="Nieuw wachtwoord" hint={`Minimaal ${minLength} tekens. Een zin van een paar woorden werkt goed.`}>
        <Input name="password" type="password" autoComplete="new-password" minLength={minLength} required />
      </Field>
      <Field label="Herhaal wachtwoord">
        <Input name="confirm" type="password" autoComplete="new-password" minLength={minLength} required />
      </Field>
      <Button type="submit" disabled={pending}>Wachtwoord opslaan</Button>
    </form>
  );
}
