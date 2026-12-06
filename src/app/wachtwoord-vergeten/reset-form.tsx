"use client";
import { useActionState } from "react";
import Link from "next/link";
import { requestReset } from "./actions";
import type { FormState } from "@/app/login/actions";
import { Alert, Button, Field, Input } from "@/components/ui";

export function ResetForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(requestReset, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <Field label="E-mailadres">
        <Input name="email" type="email" autoComplete="username" required placeholder="naam@borgentax.nl" />
      </Field>
      <Button type="submit" disabled={pending}>Stuur herstellink</Button>
      <Link href="/login" className="text-center text-sm text-petrol underline">Terug naar inloggen</Link>
    </form>
  );
}
