import type { ClientData, FinancialTransaction, IcTransaction, ImportReport } from "./schema";

/**
 * Geeft elke transactie een vaste sleutel. Bij een nieuwe import (of na een
 * roll-forward) wordt een transactie die al bestond herkend, zodat teksten die
 * aan die transactie hangen behouden blijven. Herkenning:
 *  - intercompany: op transactienaam (hoofdletters, spaties en leestekens tellen niet
 *    mee); alleen een transactie zonder naam op volgnummer (Rob, 16 dec). Een
 *    gewijzigde naam is dus een nieuwe transactie; in het controleverslag kan de
 *    gebruiker die met de hand aan een verdwenen transactie koppelen;
 *  - financieel: op categorie + geldgever + geldnemer + valuta, anders op code.
 */
export function assignKeys(
  data: ClientData,
  previous: ClientData | null,
  newKey: () => string = () => crypto.randomUUID(),
): NonNullable<ImportReport["matching"]> {
  const ic = matchList<IcTransaction>(
    data.icTransactions,
    previous?.icTransactions ?? [],
    [(t) => (transactionNameKey(t.name) ? `n:${transactionNameKey(t.name)}` : `#:${t.number}`)],
    newKey,
  );
  const ft = matchList<FinancialTransaction>(
    data.financialTransactions,
    previous?.financialTransactions ?? [],
    [
      (f) => `s:${norm(f.categoryName ?? f.category)}|${norm(f.lender)}|${norm(f.borrower)}|${norm(f.currency)}`,
      (f) => `c:${f.code}`,
    ],
    newKey,
  );
  const ftLabel = (f: FinancialTransaction) => `${f.code} ${f.lender ?? "?"} → ${f.borrower ?? "?"}`;
  return {
    icNew: ic.added.map(icLabel),
    icMatched: ic.matched.map(icLabel),
    icGone: ic.gone.map(icLabel),
    ftNew: ft.added.map(ftLabel),
    ftMatched: ft.matched.map(ftLabel),
    ftGone: ft.gone.map(ftLabel),
  };
}

/** Vergelijkingssleutel voor een transactienaam: "Management fee" = "management  fee ". */
export function transactionNameKey(name: string | null | undefined): string {
  return norm(name);
}

export const icLabel = (t: IcTransaction) => `${t.number}. ${t.name ?? "(zonder naam)"}`;

/**
 * Handmatige koppeling vanuit het controleverslag: nieuwe IC-transactie (sleutel in
 * de import) krijgt de sleutel van een verdwenen transactie, zodat haar teksten
 * meegaan. Geeft het aantal gelegde koppelingen terug; ongeldige keuzes worden genegeerd.
 */
export function linkIcTransactions(data: ClientData, previous: ClientData | null, links: Map<string, string>): number {
  const prevKeys = new Set((previous?.icTransactions ?? []).map((t) => t.key));
  const used = new Set(data.icTransactions.map((t) => t.key));
  let n = 0;
  for (const t of data.icTransactions) {
    const target = links.get(t.key);
    if (!target || prevKeys.has(t.key) || !prevKeys.has(target) || used.has(target)) continue;
    used.delete(t.key);
    t.key = target;
    used.add(target);
    n++;
  }
  return n;
}

/** Vergelijking opnieuw bepalen uit de sleutels (na handmatig koppelen). */
export function matchingFromKeys(data: ClientData, previous: ClientData | null, ft: NonNullable<ImportReport["matching"]>): NonNullable<ImportReport["matching"]> {
  const prev = previous?.icTransactions ?? [];
  const prevKeys = new Set(prev.map((t) => t.key));
  const keys = new Set(data.icTransactions.map((t) => t.key));
  return {
    ...ft,
    icNew: data.icTransactions.filter((t) => !prevKeys.has(t.key)).map(icLabel),
    icMatched: data.icTransactions.filter((t) => prevKeys.has(t.key)).map(icLabel),
    icGone: prev.filter((t) => !keys.has(t.key)).map(icLabel),
  };
}

function norm(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function matchList<T extends { key: string }>(
  current: T[],
  previous: T[],
  signatures: ((t: T) => string | null)[],
  newKey: () => string,
) {
  const used = new Set<string>();
  const matched: T[] = [];
  const added: T[] = [];
  const unmatched = new Set(current);
  // Per signatuur (sterkste eerst) koppelen, zodat een zwakke match nooit een sterke wegkaapt.
  for (const sig of signatures) {
    const index = new Map<string, T[]>();
    for (const p of previous) {
      if (used.has(p.key)) continue;
      const s = sig(p);
      if (s) index.set(s, [...(index.get(s) ?? []), p]);
    }
    for (const t of current) {
      if (!unmatched.has(t)) continue;
      const s = sig(t);
      const cands = s ? index.get(s) : undefined;
      const hit = cands?.find((p) => !used.has(p.key));
      if (hit) {
        t.key = hit.key;
        used.add(hit.key);
        unmatched.delete(t);
        matched.push(t);
      }
    }
  }
  for (const t of current) {
    if (unmatched.has(t)) {
      t.key = newKey();
      added.push(t);
    }
  }
  const gone = previous.filter((p) => !used.has(p.key));
  return { matched, added, gone };
}
