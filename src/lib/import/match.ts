import type { ClientData, FinancialTransaction, IcTransaction, ImportReport } from "./schema";

/**
 * Geeft elke transactie een vaste sleutel. Bij een nieuwe import (of na een
 * roll-forward) wordt een transactie die al bestond herkend, zodat teksten die
 * aan die transactie hangen behouden blijven. Herkenning:
 *  - intercompany: op transactienaam, anders op volgnummer;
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
    [(t) => (t.name ? `n:${norm(t.name)}` : null), (t) => `#:${t.number}`],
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
  const icLabel = (t: IcTransaction) => `${t.number}. ${t.name ?? "(zonder naam)"}`;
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
