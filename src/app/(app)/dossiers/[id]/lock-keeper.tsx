"use client";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui";

const HEARTBEAT_MS = 30_000;
const IDLE_LIMIT_MS = 20 * 60_000;

function send(dossierId: string, action: "heartbeat" | "release") {
  return fetch("/api/locks", {
    method: "POST",
    body: JSON.stringify({ dossierId, action }),
    keepalive: action === "release",
  });
}

/**
 * Houdt de vergrendeling vast zolang de gebruiker actief is. Na 20 minuten
 * zonder muis- of toetsactiviteit stopt de hartslag; de database geeft het
 * dossier 2 minuten later vrij. Staat in de dossier-layout, zodat wisselen
 * tussen pagina's binnen hetzelfde dossier de vergrendeling niet loslaat.
 */
export function LockKeeper({ dossierId }: { dossierId: string }) {
  const lastActivity = useRef(0);
  const [state, setState] = useState<"held" | "idle" | "lost">("held");

  useEffect(() => {
    lastActivity.current = Date.now();
    const markActive = () => { lastActivity.current = Date.now(); };
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, markActive, { passive: true }));

    const timer = window.setInterval(async () => {
      if (Date.now() - lastActivity.current > IDLE_LIMIT_MS) {
        setState("idle");
        window.clearInterval(timer);
        return;
      }
      try {
        const res = await send(dossierId, "heartbeat");
        const json = (await res.json()) as { held?: boolean };
        if (!json.held) {
          setState("lost");
          window.clearInterval(timer);
        }
      } catch {
        // Netwerkhapering: volgende hartslag probeert het opnieuw.
      }
    }, HEARTBEAT_MS);

    // Bewust geen vrijgave bij sluiten/verversen van het venster: bij verversen
    // kwam die vrijgave soms binnen na het opnieuw vergrendelen, waardoor je
    // je eigen vergrendeling kwijt was. Na sluiten verloopt hij binnen 2 minuten.

    return () => {
      window.clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, markActive));
      // Het dossier verlaten binnen de app: vrijgeven. In ontwikkelmodus niet, omdat
      // React daar componenten bewust twee keer koppelt.
      if (process.env.NODE_ENV === "production") void send(dossierId, "release");
    };
  }, [dossierId]);

  if (state === "idle") {
    return (
      <Alert tone="warning">
        Je was 20 minuten niet actief; het dossier wordt vrijgegeven voor collega&apos;s. Ververs de pagina om verder te werken.
      </Alert>
    );
  }
  if (state === "lost") {
    return (
      <Alert tone="error">
        Je hebt de vergrendeling niet meer (verlopen of door de beheerder vrijgegeven). Wijzigingen worden niet opgeslagen. Ververs de pagina.
      </Alert>
    );
  }
  return null;
}
