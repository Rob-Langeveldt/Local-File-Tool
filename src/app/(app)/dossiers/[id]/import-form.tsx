"use client";
import { useActionState, useRef, useState } from "react";
import { uploadImport } from "./import-actions";
import type { FormState } from "@/app/login/actions";
import { Alert, Button } from "@/components/ui";

export function ImportForm({ dossierId }: { dossierId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(uploadImport, {});
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="dossierId" value={dossierId} />
      <label
        htmlFor="client-data-file"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const files = e.dataTransfer.files;
          if (files.length && input.current) {
            input.current.files = files;
            setFileName(files[0].name);
          }
        }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded border-2 border-dashed px-6 py-8 text-center transition-colors ${
          dragging ? "border-petrol bg-petrol-light" : fileName ? "border-petrol bg-white" : "border-gray-300 bg-gray-50 hover:border-petrol hover:bg-petrol-light"
        }`}
      >
        <span aria-hidden className="text-3xl">📄</span>
        {fileName ? (
          <>
            <span className="font-semibold text-petrol">{fileName}</span>
            <span className="text-xs text-gray-600">Klik om een ander bestand te kiezen</span>
          </>
        ) : (
          <>
            <span className="font-semibold text-petrol">Klik hier om de client data sheet te kiezen</span>
            <span className="text-xs text-gray-600">of sleep het Excelbestand (.xlsx) hierheen</span>
          </>
        )}
        <input
          ref={input}
          id="client-data-file"
          type="file"
          name="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          required
          onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
          className="sr-only"
        />
      </label>
      <p className="text-xs text-gray-500">
        Het bestand wordt alleen uitgelezen, niet bewaard. Je krijgt eerst een controleverslag te zien voordat er iets in
        het dossier verandert.
      </p>
      <div>
        <Button type="submit" disabled={pending || !fileName}>
          {pending ? "Bezig met inlezen…" : "Inlezen en controleren"}
        </Button>
      </div>
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
    </form>
  );
}
