"use client";
import { useActionState } from "react";
import { uploadImport } from "./import-actions";
import type { FormState } from "@/app/login/actions";
import { Alert, Button, Field } from "@/components/ui";

export function ImportForm({ dossierId }: { dossierId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(uploadImport, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="dossierId" value={dossierId} />
      <Field label="Client data sheet (.xlsx)" hint="Het bestand wordt alleen uitgelezen, niet bewaard. Je krijgt eerst een controleverslag te zien.">
        <input
          type="file"
          name="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          required
          className="text-sm"
        />
      </Field>
      <div>
        <Button type="submit" disabled={pending}>{pending ? "Bezig met inlezen…" : "Inlezen en controleren"}</Button>
      </div>
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
    </form>
  );
}
