import type { ReactNode } from "react";
import type { ClientData } from "@/lib/import/schema";
import { Alert, Button, Card } from "@/components/ui";

const nf = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 2 });
const pf = new Intl.NumberFormat("nl-NL", { style: "percent", maximumFractionDigits: 2 });
const num = (v: number | null) => (v === null ? "–" : nf.format(v));
const pct = (v: number | null) => (v === null ? "–" : pf.format(v));
const t = (v: string | null) => v ?? "–";
const date = (v: string | null) => (v ? v.split("-").reverse().join("-") : "–");

type Col = { label: string; width?: string; right?: boolean };

/**
 * Tabel met optioneel vaste kolombreedtes (dan staan kolommen in opeenvolgende
 * tabellen exact onder elkaar) en rechts uitgelijnde getallen.
 */
function Table({ head, rows, fixed }: { head: (string | Col)[]; rows: ReactNode[][]; fixed?: boolean }) {
  if (rows.length === 0) return <p className="text-sm text-gray-500">Niets ingevuld.</p>;
  const cols: Col[] = head.map((h) => (typeof h === "string" ? { label: h } : h));
  return (
    <div className="overflow-x-auto">
      <table className={`w-full text-left text-sm ${fixed ? "table-fixed" : ""}`}>
        {fixed ? (
          <colgroup>
            {cols.map((c) => <col key={c.label} style={c.width ? { width: c.width } : undefined} />)}
          </colgroup>
        ) : null}
        <thead>
          <tr className="border-b border-gray-300 text-xs uppercase text-gray-500">
            {cols.map((c) => (
              <th key={c.label} className={`px-2 py-1 font-semibold whitespace-nowrap ${c.right ? "text-right" : ""}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-gray-100 align-top">
              {r.map((cell, j) => (
                <td key={j} className={`px-2 py-1 ${cols[j]?.right ? "text-right tabular-nums whitespace-nowrap" : "break-words"}`}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const R = (label: string, width?: string): Col => ({ label, width, right: true });

export type GeneralReviewState = Record<number, { reviewed: boolean; stale: boolean; by: string | null }>;

export function ClientDataView({
  data,
  reviews,
  reviewAction,
  dossierId,
  canReview,
}: {
  data: ClientData;
  reviews: GeneralReviewState;
  reviewAction: (fd: FormData) => Promise<void>;
  dossierId: string;
  canReview: boolean;
}) {
  const open = data.general.filter((g) => !reviews[g.number]?.reviewed || reviews[g.number]?.stale).length;
  return (
    <div className="flex flex-col gap-6">
      <Card title="Groep en entiteiten">
        <dl className="mb-4 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
          <dt className="font-semibold">MNE-groep</dt><dd>{t(data.groupName)}</dd>
          <dt className="font-semibold">Boekjaar (sheet)</dt><dd>{data.financialYear ?? "–"}</dd>
          <dt className="font-semibold">Groep in local file</dt><dd>{t(data.coveredGroup.name)} ({t(data.coveredGroup.abbreviation)})</dd>
        </dl>
        <Table head={["Entiteit", "Afkorting", "Kernactiviteit"]} rows={data.entities.map((e) => [
          e.name,
          t(e.abbreviation),
          data.activities.filter((a) => a.entity === e.name || a.entity === e.abbreviation).map((a) => a.description).join("; ") || "–",
        ])} />
      </Card>

      <Card title="Tabblad General: handmatig verwerken">
        <Alert tone={open ? "warning" : "success"}>
          {open
            ? `Deze antwoorden komen bewust niet automatisch in de local file. Nog ${open} van ${data.general.length} te beoordelen.`
            : "Alle antwoorden zijn beoordeeld. Ze komen bewust niet automatisch in de local file."}
        </Alert>
        <ol className="mt-4 flex flex-col gap-4">
          {data.general.map((g) => {
            const r = reviews[g.number];
            const done = r?.reviewed && !r.stale;
            return (
              <li key={g.number} className="rounded border border-gray-200 p-3 text-sm">
                <p className="font-semibold">Vraag {g.number}: {g.question}</p>
                <p className="mt-1">Antwoord: <strong>{t(g.answer)}</strong></p>
                {g.explanation ? <p className="mt-1 whitespace-pre-line text-gray-700">{g.explanation}</p> : null}
                <div className="mt-2 flex items-center gap-3">
                  {done ? <span className="text-green-800">✓ Beoordeeld{r?.by ? ` door ${r.by}` : ""}</span>
                    : r?.stale ? <span className="text-amber-700">Antwoord gewijzigd sinds beoordeling</span>
                    : <span className="text-amber-700">Nog niet beoordeeld</span>}
                  {canReview ? (
                    <form action={reviewAction}>
                      <input type="hidden" name="dossierId" value={dossierId} />
                      <input type="hidden" name="question" value={g.number} />
                      <input type="hidden" name="reviewed" value={done ? "0" : "1"} />
                      <Button type="submit" variant="secondary" className="px-2 py-1 text-xs">
                        {done ? "Beoordeling intrekken" : "Markeer als beoordeeld"}
                      </Button>
                    </form>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </Card>

      <Card title={`Intercompany-transacties (${data.icTransactions.length})`}>
        <div className="flex flex-col gap-5">
          {data.icTransactions.map((tx) => (
            <div key={tx.key}>
              <h3 className="font-semibold">{tx.number}. {t(tx.name)}</h3>
              <p className="mb-2 text-xs text-gray-600">
                Methode: {t(tx.tpMethod)} · PLI: {t(tx.profitLevelIndicator)} · Beleid: {t(tx.tpPolicy)} · Benchmark: {t(tx.hasBenchmark)} · Tested party: {t(tx.testedParty)} ·
                Karakterisering: {t(tx.characterisationSeller)} / {t(tx.characterisationBuyer)}
              </p>
              <Table
                fixed
                head={[{ label: "Verkoper/dienstverlener", width: "36%" }, { label: "Koper/afnemer", width: "36%" }, { label: "Valuta", width: "10%" }, R("Bedrag", "18%")]}
                rows={tx.lines.map((l) => [t(l.seller), t(l.buyer), t(l.currency), num(l.amount)])}
              />
            </div>
          ))}
          {data.icTransactions.length === 0 ? <p className="text-sm text-gray-500">Geen transacties.</p> : null}
        </div>
      </Card>

      <Card title={`Financiële transacties (${data.financialTransactions.length}, elk afzonderlijk)`}>
        <Table
          head={["Code", "Categorie", "Geldgever", "Geldnemer", "Land", "Valuta", R("Hoofdsom"), R("Rente/vergoeding"), R("Rente %"), R("Ingang"), R("Einde"), "Vast/variabel", "Zekerheid", "Achtergesteld", "Rating", "Methode", "Doel"]}
          rows={data.financialTransactions.map((f) => [
            f.code, t(f.categoryName), t(f.lender), t(f.borrower), t(f.borrowerCountry), t(f.currency),
            num(f.principal), num(f.amountOrInterest), pct(f.interestRate), date(f.issueDate), date(f.maturityDate),
            t(f.fixedFloating), t(f.secured), t(f.subordinated), t(f.creditRatingLender), t(f.tpMethod), t(f.purpose),
          ])}
        />
      </Card>

      <Card title="Benchmarkstudies">
        <Table
          head={["Transactie", "Uitgevoerd", "Jaar", R("Aantal"), R("Min"), R("25e"), R("Mediaan"), R("75e"), R("Max"), "Jaren", "Aanpassingen"]}
          rows={data.benchmarks.map((b) => [
            `${b.transactionNumber ?? "?"}. ${t(b.transactionName)}`, t(b.performed), t(b.year), num(b.numberOfCompanies),
            pct(b.minimum), pct(b.lowerQuartile), pct(b.median), pct(b.upperQuartile), pct(b.maximum), t(b.yearsSelected), t(b.comparabilityAdjustments),
          ])}
        />
      </Card>

      <Card title="Benchmarkstudies financiële transacties (per categorie)">
        <Table
          head={["Categorie", "Uitgevoerd", "Jaar", R("Aantal"), R("Min"), R("25e"), R("Mediaan"), R("75e"), R("Max"), "Jaren", "Aanpassingen"]}
          rows={(data.ftBenchmarks ?? []).map((b) => [
            `${b.category}. ${t(b.categoryName)}`, t(b.performed), t(b.year), num(b.numberOfCompanies),
            pct(b.minimum), pct(b.lowerQuartile), pct(b.median), pct(b.upperQuartile), pct(b.maximum), t(b.yearsSelected), t(b.comparabilityAdjustments),
          ])}
        />
      </Card>

      <Card title={`Jaarcijfers ${data.financialStatements.financialYear ?? ""} (${t(data.financialStatements.currency)})`}>
        <Table fixed head={[{ label: "Post", width: "70%" }, R("Bedrag", "30%")]} rows={data.financialStatements.lines.map((l) => [l.label, l.key === "operating_margin" ? pct(l.value) : num(l.value)])} />
      </Card>

      <div className="grid gap-6 md:grid-cols-3">
        <Card title="Concurrenten">
          <Table head={["Naam", "Website"]} rows={data.competitors.map((c) => [c.name, t(c.website)])} />
        </Card>
        <Card title="Personeel (FTE)">
          <Table head={["Afdeling", R("FTE")]} rows={[...data.headcount.map((h) => [h.department, num(h.fte)]), ["Totaal", num(data.headcountTotal)]]} />
        </Card>
        <Card title="Organogrammen">
          <Table head={["Schema", R("Afbeeldingen")]} rows={data.charts.map((c) => [c.kind === "legal" ? "Juridische structuur" : "Organisatie", c.images])} />
          <p className="mt-2 text-xs text-gray-500">De afbeeldingen zelf worden meegenomen bij het maken van het Word-document (onderdeel 3).</p>
        </Card>
      </div>
    </div>
  );
}
