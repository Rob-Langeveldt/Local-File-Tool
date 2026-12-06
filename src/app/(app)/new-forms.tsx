"use client";
import { useActionState } from "react";
import { createClientAction, createDossierAction } from "./actions";
import type { FormState } from "@/app/login/actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";

export function NewClientForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createClientAction, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <Field label="Naam groep / klant"><Input name="name" required /></Field>
      <Field label="Afkorting"><Input name="short_name" /></Field>
      <Button type="submit" disabled={pending}>Klant toevoegen</Button>
    </form>
  );
}

export function NewDossierForm({ clients }: { clients: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createDossierAction, {});
  const defaultYear = new Date().getFullYear() - 1;
  return (
    <form action={action} className="flex flex-col gap-3">
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <Field label="Klant">
        <Select name="client_id" required defaultValue="">
          <option value="" disabled>Kies een klant</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <Field label="Boekjaar"><Input name="fiscal_year" type="number" defaultValue={defaultYear} min={2000} max={2100} required /></Field>
      <Button type="submit" disabled={pending || clients.length === 0}>Dossier aanmaken</Button>
    </form>
  );
}
