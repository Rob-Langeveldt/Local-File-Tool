const TZ = "Europe/Amsterdam";

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("nl-NL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "–";
  return new Intl.DateTimeFormat("nl-NL", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** "sinds 10:12" vandaag, anders met datum. */
export function formatSince(iso: string): string {
  const d = new Date(iso);
  const sameDay =
    new Intl.DateTimeFormat("nl-NL", { timeZone: TZ, dateStyle: "short" }).format(d) ===
    new Intl.DateTimeFormat("nl-NL", { timeZone: TZ, dateStyle: "short" }).format(new Date());
  return sameDay ? formatTime(iso) : formatDateTime(iso);
}
