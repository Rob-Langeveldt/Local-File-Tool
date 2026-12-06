"use client";
import { useActionState } from "react";
import { rollForward } from "./import-actions";
import type { FormState } from "@/app/login/actions";
import { Alert, Button, Field, Input } from "@/components/ui";

export function RollForwardForm({ dossierId, nextYear }: { dossierId: string; nextYear: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(rollForward, {});
  return (
    <form action={action} className="flex flex-col gap-3 md:flex-row md:items-end">
      <input type="hidden" name="dossierId" value={dossierId} />
      <Field label="Nieuw boekjaar">
        <Input type="number" name="year" defaultValue={nextYear} min={nextYear} max={2100} required className="w-32" />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Bezig…" : "Nieuw jaar aanmaken op basis van dit jaar"}
      </Button>
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
    </form>
  );
}
