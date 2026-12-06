"use client";
import { useActionState } from "react";
import { updateStatus } from "./actions";
import type { FormState } from "@/app/login/actions";
import { Alert, Button, Field, Select } from "@/components/ui";

export function StatusForm({ id, status, version, disabled }: { id: string; status: string; version: number; disabled: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateStatus, {});
  return (
    <form action={action} className="flex flex-col gap-3 md:flex-row md:items-end">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <Field label="Status">
        <Select name="status" defaultValue={status} disabled={disabled}>
          <option value="concept">Concept</option>
          <option value="review">In review</option>
          <option value="definitief">Definitief</option>
        </Select>
      </Field>
      <Button type="submit" disabled={disabled || pending}>Opslaan</Button>
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
    </form>
  );
}
