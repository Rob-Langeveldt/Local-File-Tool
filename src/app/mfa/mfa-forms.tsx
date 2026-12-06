"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { verifyMfaCode, type MfaState } from "./actions";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Field, Input } from "@/components/ui";

function CodeForm({ factorId, next, label }: { factorId: string; next: string; label: string }) {
  const [state, action, pending] = useActionState<MfaState, FormData>(verifyMfaCode, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      {state.error ? <Alert tone="error">{state.error}</Alert> : null}
      <input type="hidden" name="factor_id" value={factorId} />
      <input type="hidden" name="next" value={next} />
      <Field label={label}>
        <Input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
        />
      </Field>
      <Button type="submit" disabled={pending}>{pending ? "Bezig…" : "Bevestigen"}</Button>
    </form>
  );
}

export function MfaChallenge({ factorId, next }: { factorId: string; next: string }) {
  return <CodeForm factorId={factorId} next={next} label="Code van 6 cijfers" />;
}

export function MfaEnroll({ next }: { next: string }) {
  const started = useRef(false);
  const [factor, setFactor] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const supabase = createClient();
      // Ruim een eerder afgebroken, niet-bevestigde koppeling op.
      const { data: existing } = await supabase.auth.mfa.listFactors();
      for (const f of existing?.all ?? []) {
        if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Borgen Local File",
        issuer: "Borgen Tax Local File",
      });
      if (error || !data) {
        setError("Instellen lukt nu niet. Ververs de pagina of neem contact op met de beheerder.");
        return;
      }
      setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    })();
  }, []);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!factor) return <p className="text-sm">Bezig met voorbereiden…</p>;

  return (
    <div className="flex flex-col gap-4">
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        <li>Open een authenticator-app op je telefoon, bijvoorbeeld Microsoft Authenticator.</li>
        <li>Scan de QR-code hieronder.</li>
        <li>Vul de code van 6 cijfers in die de app toont.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- data-URI van Supabase */}
      <img src={factor.qr} alt="QR-code voor je authenticator-app" className="mx-auto h-48 w-48" />
      <details className="text-xs text-gray-600">
        <summary className="cursor-pointer">Kan je niet scannen? Toon de sleutel</summary>
        <code className="mt-2 block break-all rounded bg-gray-100 p-2">{factor.secret}</code>
      </details>
      <CodeForm factorId={factor.id} next={next} label="Code van 6 cijfers" />
    </div>
  );
}
