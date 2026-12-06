"use client";
import { useActionState } from "react";
import { inviteUser } from "./actions";
import type { FormState } from "@/app/login/actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";

export function InviteForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(inviteUser, {});
  return (
    <form action={action} className="grid gap-3 md:grid-cols-4 md:items-end">
      <Field label="Naam"><Input name="full_name" required /></Field>
      <Field label="E-mailadres"><Input name="email" type="email" required placeholder="naam@borgentax.nl" /></Field>
      <Field label="Rol">
        <Select name="role" defaultValue="editor">
          <option value="editor">Bewerker</option>
          <option value="viewer">Lezer</option>
          <option value="superuser">Superuser</option>
        </Select>
      </Field>
      <Button type="submit" disabled={pending}>Uitnodigen</Button>
      <div className="md:col-span-4">
        {state.error ? <Alert tone="error">{state.error}</Alert> : null}
        {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      </div>
    </form>
  );
}
