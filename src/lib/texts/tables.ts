/**
 * Tabellen uit de client data sheet, precies zoals ze in het Word-sjabloon
 * staan (de gekoppelde bereiken in "Taxand Tables", "TP Method selection",
 * "Benchmark study data" en "Financial information" van het oude Excel-tool).
 * Puur: wordt gebruikt voor de weergave in de app en straks voor Word.
 */
import type { ClientData, FinancialTransaction, IcTransaction } from "@/lib/import/schema";

export type Cell = string;
export type TableModel = {
  title: string;
  /** Kolomkoppen; leeg = tabel zonder kopregel (label/waarde-tabel). */
  head: Cell[];
  rows: Cell[][];
  /** Rijen die vet worden weergegeven (bijvoorbeeld totaal). */
  boldRows?: number[];
  /** Kolommen met getallen (rechts uitgelijnd). */
  numeric?: number[];
  caption?: string;
  /** Tekst in plaats van de tabel (bijvoorbeeld geen benchmark). */
  note?: string;
};

const nf = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const pf = new Intl.NumberFormat("en-GB", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const amount = (v: number | null | undefined) => (v === null || v === undefined ? "" : nf.format(v));
export const percent = (v: number | null | undefined) => (v === null || v === undefined ? "" : pf.format(v));
const s = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));
const date = (v: string | null) => (v ? new Date(`${v}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");

/** Standaardlijst uit het sjabloon, aangevuld met de afkortingen van de entiteiten. */
export const STANDARD_ABBREVIATIONS: [string, string][] = [
  ["BoD", "Board of Directors"],
  ["CAPEX", "Capital Expenditure"],
  ["CPM", "Cost Plus Method"],
  ["CUP", "Comparable Uncontrolled Price"],
  ["FY", "Fiscal Year"],
  ["MoTC", "Mark-up on total costs"],
  ["OECD", "Organisation for Economic Co-operation and Development"],
  ["OM", "Operating Margin"],
  ["PLI", "Profit Level Indicator"],
  ["PSM", "Profit Split Method"],
  ["R&D", "Research & Development"],
  ["RoS", "Return of Sales"],
  ["RPM", "Resale Price Minus"],
  ["TNMM", "Transactional Net Margin Method"],
];

export const NO_BENCHMARK_TEXT =
  "The economic analysis relies on industry-standard or market-common practices to determine the percentage or rate under consideration. This method involves referencing prevailing or typical market values to make informed financial or economic assessments. The analysis is based on established industry norms, trends, or accepted standards rather than specific benchmark data, allowing for a pragmatic evaluation of the economic situation in alignment with prevailing market conditions.";

function abbreviations(d: ClientData): TableModel {
  const rows = new Map<string, string>(STANDARD_ABBREVIATIONS);
  for (const e of d.entities) if (e.abbreviation) rows.set(e.abbreviation, e.name);
  if (d.coveredGroup.abbreviation && d.coveredGroup.name) rows.set(d.coveredGroup.abbreviation, d.coveredGroup.name);
  const sorted = [...rows.entries()].sort((a, b) => a[0].localeCompare(b[0], "en", { sensitivity: "base" }));
  return { title: "Abbreviations", head: ["Abbreviation", "Description"], rows: sorted };
}

function ftPolicy(t: FinancialTransaction): string {
  return t.interestRate === null ? "" : `${percent(t.interestRate)}${t.fixedFloating ? ` (${t.fixedFloating.toLowerCase()})` : ""}`;
}

export function icSummary(d: ClientData): TableModel {
  return {
    title: "Transfer Pricing summary on selected intercompany transactions",
    head: ["#", "Transaction", "Transfer pricing method", "Transfer pricing policy"],
    rows: d.icTransactions.map((t) => [s(t.number), s(t.name), s(t.tpMethod), s(t.tpPolicy)]),
  };
}

export function ftSummary(d: ClientData): TableModel {
  return {
    title: "Transfer Pricing summary on selected financial intercompany transactions",
    head: ["#", "Financial Transaction", "Transfer pricing method", "Transfer pricing policy"],
    rows: d.financialTransactions.map((t) => [t.code, s(t.categoryName ?? t.category), s(t.tpMethod), ftPolicy(t)]),
  };
}

export function icVolumes(d: ClientData): TableModel {
  const rows: Cell[][] = [];
  for (const t of d.icTransactions) {
    t.lines.forEach((l, i) => rows.push([i ? "" : s(t.number), i ? "" : s(t.name), s(l.seller), s(l.buyer), s(l.currency), amount(l.amount)]));
  }
  return {
    title: "Transfer Pricing summary on selected intercompany transactions",
    head: ["#", "Transaction name", "Seller/provider/lender", "Buyer/recipient/borrower", "Currency", "Transaction amount"],
    rows,
    numeric: [5],
  };
}

export function ftVolumes(d: ClientData): TableModel {
  return {
    title: "Transfer Pricing summary on selected intercompany financial transactions",
    head: ["#", "Financial Transaction", "Lender/CPL/guarantor", "Borrower/guarantee", "Currency", "Transaction amount"],
    rows: d.financialTransactions.map((t) => [t.code, s(t.categoryName ?? t.category), s(t.lender), s(t.borrower), s(t.currency), amount(t.amountOrInterest)]),
    numeric: [5],
  };
}

function entities(d: ClientData): TableModel {
  const act = (name: string, abb: string | null) =>
    d.activities.filter((a) => a.entity === name || (abb && a.entity === abb)).map((a) => a.description).join("; ");
  return {
    title: "Legal entities/ tax payers covered by the Local File",
    head: ["Entity name", "Description main/core activities"],
    rows: d.entities.map((e) => [e.name, act(e.name, e.abbreviation)]),
  };
}

function workforce(d: ClientData): TableModel {
  const rows = d.headcount.map((h) => [h.department, amount(h.fte)]);
  rows.push(["Total", amount(d.headcountTotal ?? d.headcount.reduce((a, h) => a + (h.fte ?? 0), 0))]);
  return { title: "Headcount as per year end", head: ["Department", "FTE"], rows, boldRows: [rows.length - 1], numeric: [1], caption: "Figure 2: local headcount/workforce" };
}

function competitors(d: ClientData): TableModel {
  return { title: "Key competitors", head: ["Name", "Website"], rows: d.competitors.map((c) => [c.name, s(c.website)]) };
}

export function icCharacterisation(t: IcTransaction): TableModel {
  const rows: Cell[][] = t.lines.map((l) => ["Entity / tax payer", s(l.seller), s(l.buyer)]);
  rows.push(["Characterisation", s(t.characterisationSeller), s(t.characterisationBuyer)]);
  return { title: `Characterisation transaction ${t.number}: ${s(t.name)}`, head: ["", "Seller/provider/lender", "Buyer/recipient/borrower"], rows, boldRows: [rows.length - 1] };
}

export function icMethodSummary(t: IcTransaction): TableModel {
  return {
    title: `Summary of most appropriate method for transaction ${t.number}`,
    head: [],
    rows: [
      ["Transfer pricing method selected:", s(t.tpMethod)],
      ["Profit level indicator selected:", s(t.profitLevelIndicator)],
      ["Tested party", s(t.testedParty)],
    ],
  };
}

export function icBenchmark(d: ClientData, t: IcTransaction): TableModel {
  const b = d.benchmarks.find((x) => x.transactionNumber === t.number && /^y/i.test(x.performed ?? ""));
  if (!b) return { title: `Interquartile range: ${s(t.name)}`, head: [], rows: [], note: NO_BENCHMARK_TEXT };
  const rows: Cell[][] = [
    ["Benchmark study date:", s(b.year)],
    ["Years analysed:", s(b.yearsSelected)],
    ["Number of Companies", amount(b.numberOfCompanies)],
  ];
  if (b.maximum !== null) rows.push(["Maximum", percent(b.maximum)]);
  rows.push(["75th - Percentile", percent(b.upperQuartile)], ["Median", percent(b.median)], ["25th - Percentile", percent(b.lowerQuartile)]);
  if (b.minimum !== null) rows.push(["Minimum", percent(b.minimum)]);
  return { title: `Interquartile range: ${s(t.name)} (${s(t.tpMethod)})`, head: ["", "Weighted Average"], rows, numeric: [1] };
}

export function ftTerms(t: FinancialTransaction): TableModel {
  return {
    title: `${t.code} ${s(t.categoryName ?? t.category)}: terms/conditions`,
    head: [],
    rows: [
      ["Lender:", s(t.lender)],
      ["Borrower:", s(t.borrower)],
      ["Loan amount", amount(t.principal)],
      ["Interest amount", amount(t.amountOrInterest)],
      ["Issue date:", date(t.issueDate)],
      ["Maturity:", date(t.maturityDate)],
      ["Currency:", s(t.currency)],
      ["Interest rate type:", s(t.fixedFloating)],
      ["Interest rate:", percent(t.interestRate)],
      ["Secured:", s(t.secured)],
      ["Subordinated", s(t.subordinated)],
      ["Purpose of loan", s(t.purpose)],
    ],
  };
}

function statements(d: ClientData): TableModel {
  const fs = d.financialStatements;
  const rows: Cell[][] = [
    ["Financial year:", s(fs.financialYear)],
    ["Currency", s(fs.currency)],
    ...fs.lines.map((l) => [l.label, l.key === "operating_margin" ? percent(l.value) : amount(l.value)]),
  ];
  const bold = fs.lines.map((l, i) => (["gross_profit", "operating_profit", "result_before_tax", "net_result"].includes(l.key ?? "") ? i + 2 : -1)).filter((i) => i >= 0);
  return { title: "Abbreviated financial statement", head: [], rows, boldRows: bold, numeric: [1] };
}

export type TableRef =
  | { kind: "abbreviations" | "ic_summary" | "ft_summary" | "ic_volumes" | "ft_volumes" | "entities" | "workforce" | "competitors" | "statements" }
  | { kind: "ic_characterisation" | "ic_method_summary" | "ic_benchmark"; ic: string }
  | { kind: "ft_terms"; ft: string }
  | { kind: "legal_chart" | "org_chart" };

/** null = afbeelding (organogram) of onbekende transactie. */
export function buildTable(d: ClientData, ref: TableRef): TableModel | null {
  switch (ref.kind) {
    case "abbreviations": return abbreviations(d);
    case "ic_summary": return icSummary(d);
    case "ft_summary": return d.financialTransactions.length ? ftSummary(d) : null;
    case "ic_volumes": return icVolumes(d);
    case "ft_volumes": return d.financialTransactions.length ? ftVolumes(d) : null;
    case "entities": return entities(d);
    case "workforce": return workforce(d);
    case "competitors": return competitors(d);
    case "statements": return statements(d);
    case "ic_characterisation":
    case "ic_method_summary":
    case "ic_benchmark": {
      const t = d.icTransactions.find((x) => x.key === ref.ic);
      if (!t) return null;
      return ref.kind === "ic_characterisation" ? icCharacterisation(t) : ref.kind === "ic_method_summary" ? icMethodSummary(t) : icBenchmark(d, t);
    }
    case "ft_terms": {
      const t = d.financialTransactions.find((x) => x.key === ref.ft);
      return t ? ftTerms(t) : null;
    }
    default:
      return null;
  }
}
