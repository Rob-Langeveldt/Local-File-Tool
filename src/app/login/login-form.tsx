"use client";
import { useActionState } from "react";
import Link from "next/link";
import { signIn, type FormState } from "./actions";
import { Alert, Button, Field, Input } from "@/components/ui";

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <Field label="E-mailadres">
        <Input name="email" type="email" autoComplete="username" required placeholder="naam@borgentax.nl" />
      </Field>
      <Field label="Wachtwoord">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" disabled={pending}>{pending ? "Bezig…" : "Inloggen"}</Button>
      <Link href="/wachtwoord-vergeten" className="text-center text-sm text-petrol underline">
        Wachtwoord vergeten?
      </Link>
    </form>
  );
}
