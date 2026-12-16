/**
 * Tabellen uit de client data sheet, precies zoals ze in het Word-sjabloon
 * staan (de gekoppelde bereiken in "Taxand Tables", "TP Method selection",
 * "Benchmark study data" en "Financial information" van het oude Excel-tool).
 * Puur: wordt gebruikt voor de weergave in de app en straks voor Word.
 */
import type { ClientData, FinancialTransaction, FtBenchmark, IcTransaction } from "@/lib/import/schema";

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
  /** Lege rijen als witregel (krijgen geen "n.a."). */
  spacerRows?: number[];
  /** Eerste regel van elke groep (bijv. transactie): in Word een dikkere scheidingslijn ertussen. */
  groupStarts?: number[];
  /** Bijzondere opmaak: jaarcijfers zonder lijnen, met subtotalen (zie Word-opbouw). */
  style?: "statement";
  /** Aantal kopregels bovenaan (jaarcijfers: boekjaar, valuta, omschrijving). */
  headerRows?: number;
  /** Rijen met een streep onder het bedrag. */
  underlineRows?: number[];
  /** Rijen waarvan het bedrag omkaderd is. */
  boxedRows?: number[];
};

/** Lege cel die bewust leeg blijft (bijvoorbeeld vervolgregel van dezelfde transactie). */
export const BLANK = "\u00a0";
export const NA = "n.a.";

const nf = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const pf = new Intl.NumberFormat("en-GB", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const amount = (v: number | null | undefined) => (v === null || v === undefined ? "" : nf.format(v));
export const percent = (v: number | null | undefined) => (v === null || v === undefined ? "" : pf.format(v));
const s = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));
const date = (v: string | null) => (v ? new Date(`${v}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");

/**
 * Woordenlijst van afkortingen. In Word komen alleen de afkortingen die in het
 * document voorkomen, op alfabetische volgorde. Let op: in het sjabloon stond
 * CPM voor Cost Plus Method, maar de teksten gebruiken CPLM; CPM is in de
 * Amerikaanse teksten de Comparable Profits Method.
 */
export const STANDARD_ABBREVIATIONS: [string, string][] = [
  ["APA", "Advance Pricing Agreement"],
  ["BoD", "Board of Directors"],
  ["CAPEX", "Capital Expenditure"],
  ["CIT", "Corporate Income Tax"],
  ["CPL", "Cash Pool Leader"],
  ["CPLM", "Cost Plus Method"],
  ["CPM", "Comparable Profits Method"],
  ["CUP", "Comparable Uncontrolled Price"],
  ["CUT", "Comparable Uncontrolled Transaction"],
  ["EBIT", "Earnings Before Interest and Taxes"],
  ["FTE", "Full-Time Equivalent"],
  ["FY", "Fiscal Year"],
  ["IRC", "Internal Revenue Code"],
  ["MNE", "Multinational Enterprise"],
  ["MoTC", "Mark-up on total costs"],
  ["OECD", "Organisation for Economic Co-operation and Development"],
  ["OM", "Operating Margin"],
  ["PLI", "Profit Level Indicator"],
  ["PSM", "Profit Split Method"],
  ["R&D", "Research & Development"],
  ["RoS", "Return on Sales"],
  ["RPM", "Resale Price Method"],
  ["TNMM", "Transactional Net Margin Method"],
  ["TP", "Transfer Pricing"],
];

/** Komt de afkorting als los woord (eventueel met meervouds-s) voor in de tekst? */
export function usesAbbreviation(text: string, abbr: string): boolean {
  const esc = abbr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Za-z0-9&])${esc}s?(?=$|[^A-Za-z0-9&])`).test(text);
}

/** Zonder documenttekst: de volledige lijst (weergave in de app). Met tekst: alleen wat erin voorkomt. */
export function abbreviationTable(d: ClientData, documentText?: string): TableModel {
  const rows = new Map<string, string>(STANDARD_ABBREVIATIONS);
  for (const e of d.entities) if (e.abbreviation) rows.set(e.abbreviation, e.name);
  if (d.coveredGroup.abbreviation && d.coveredGroup.name) rows.set(d.coveredGroup.abbreviation, d.coveredGroup.name);
  const entries = [...rows.entries()].filter(([a]) => documentText === undefined || usesAbbreviation(documentText, a));
  const sorted = entries.sort((a, b) => a[0].localeCompare(b[0], "en", { sensitivity: "base" }));
  return { title: "Abbreviations", head: ["Abbreviation", "Description"], rows: sorted };
}

export const NO_BENCHMARK_TEXT =
  "The economic analysis relies on industry-standard or market-common practices to determine the percentage or rate under consideration. This method involves referencing prevailing or typical market values to make informed financial or economic assessments. The analysis is based on established industry norms, trends, or accepted standards rather than specific benchmark data, allowing for a pragmatic evaluation of the economic situation in alignment with prevailing market conditions.";


/** Vervolgregel van dezelfde categorie: naam niet herhalen (zoals bij de IC-transacties). */
const sameCategory = (all: FinancialTransaction[], i: number) => i > 0 && all[i - 1].category === all[i].category;
const categoryStarts = (all: FinancialTransaction[]) => all.flatMap((_, i) => (sameCategory(all, i) ? [] : [i]));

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
    rows: d.financialTransactions.map((t, i, all) => [t.code, sameCategory(all, i) ? BLANK : s(t.categoryName ?? t.category), s(t.tpMethod), ftPolicy(t)]),
    groupStarts: categoryStarts(d.financialTransactions),
  };
}

export function icVolumes(d: ClientData): TableModel {
  const rows: Cell[][] = [];
  const groupStarts: number[] = [];
  for (const t of d.icTransactions) {
    if (t.lines.length) groupStarts.push(rows.length);
    t.lines.forEach((l, i) => rows.push([i ? BLANK : s(t.number), i ? BLANK : s(t.name), s(l.seller), s(l.buyer), s(l.currency), amount(l.amount)]));
  }
  return {
    title: "Transfer Pricing summary on selected intercompany transactions",
    head: ["#", "Transaction name", "Seller/provider/lender", "Buyer/recipient/borrower", "Currency", "Transaction amount"],
    rows,
    numeric: [5],
    groupStarts,
  };
}

export function ftVolumes(d: ClientData): TableModel {
  return {
    title: "Transfer Pricing summary on selected intercompany financial transactions",
    head: ["#", "Financial Transaction", "Lender/CPL/guarantor", "Borrower/guarantee", "Currency", "Transaction amount"],
    rows: d.financialTransactions.map((t, i, all) => [t.code, sameCategory(all, i) ? BLANK : s(t.categoryName ?? t.category), s(t.lender), s(t.borrower), s(t.currency), amount(t.amountOrInterest)]),
    groupStarts: categoryStarts(d.financialTransactions),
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
  return { title: "Headcount as per year end", head: ["Department", "FTE"], rows, boldRows: [rows.length - 1], numeric: [1] };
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
  return { ...benchmarkRange(b, "Weighted Average"), title: `Interquartile range: ${s(t.name)} (${s(t.tpMethod)})` };
}

/** Uitgevoerde benchmark van de categorie van een financiële transactie (één per categorie). */
export function ftBenchmarkFor(d: ClientData, t: FinancialTransaction): FtBenchmark | undefined {
  return (d.ftBenchmarks ?? []).find((x) => x.category === t.category && /^y/i.test(x.performed ?? ""));
}

export function ftBenchmark(d: ClientData, t: FinancialTransaction): TableModel {
  const b = ftBenchmarkFor(d, t);
  const name = s(t.categoryName ?? t.category);
  if (!b) return { title: `Interquartile range: ${name}`, head: [], rows: [], note: NO_BENCHMARK_TEXT };
  return { ...benchmarkRange(b, "Intercompany pricing"), title: `Interquartile range: ${name} (${s(t.tpMethod)})` };
}

/** Zelfde tabelopbouw voor IC- en FT-benchmarks (opmaak vastgezet, zie snapshottest). */
function benchmarkRange(b: Omit<FtBenchmark, "category" | "categoryName">, valueHead: string): TableModel {
  const rows: Cell[][] = [
    ["Benchmark study date:", s(b.year)],
    ["Years analysed:", s(b.yearsSelected)],
    ["Number of Companies", amount(b.numberOfCompanies)],
  ];
  const spacerRows = [rows.length];
  rows.push(["", ""]);
  // Witregel alleen onder Number of Companies (Rob, 15 dec: niet onder Maximum)
  if (b.maximum !== null) rows.push(["Maximum", percent(b.maximum)]);
  rows.push(["75th - Percentile", percent(b.upperQuartile)], ["Median", percent(b.median)], ["25th - Percentile", percent(b.lowerQuartile)]);
  if (b.minimum !== null) rows.push(["Minimum", percent(b.minimum)]);
  return { title: "", head: ["", valueHead], rows, numeric: [1], spacerRows };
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

/** Meerdere gelijksoortige leningen in één categorie: één regel per lening. */
export function ftCategoryTerms(items: FinancialTransaction[]): TableModel {
  const t = items[0];
  return {
    title: `${t.category} ${s(t.categoryName ?? t.category)}: terms/conditions`,
    head: ["#", "Lender", "Borrower", "Currency", "Loan amount", "Interest rate", "Issue date", "Maturity"],
    rows: items.map((x) => [x.code, s(x.lender), s(x.borrower), s(x.currency), amount(x.principal), percent(x.interestRate), date(x.issueDate), date(x.maturityDate)]),
    numeric: [4, 5],
  };
}

/**
 * Overige voorwaarden onder de groepstabel (Rob, 16 dec): één keer als ze voor alle
 * leningen gelijk zijn, anders per lening.
 */
export function ftCategoryOtherTerms(items: FinancialTransaction[]): TableModel {
  const t = items[0];
  const fields: [string, (x: FinancialTransaction) => string][] = [
    ["Interest rate type:", (x) => s(x.fixedFloating)],
    ["Secured:", (x) => s(x.secured)],
    ["Subordinated", (x) => s(x.subordinated)],
    ["Purpose of loan", (x) => s(x.purpose)],
  ];
  const name = `${t.category} ${s(t.categoryName ?? t.category)}`;
  const same = fields.every(([, f]) => new Set(items.map(f)).size === 1);
  if (same) {
    return { title: `${name}: other terms (applicable to all loans)`, head: [], rows: fields.map(([label, f]) => [label, f(t)]) };
  }
  return {
    title: `${name}: other terms per loan`,
    head: ["#", "Interest rate type", "Secured", "Subordinated", "Purpose of loan"],
    rows: items.map((x) => [x.code, ...fields.map(([, f]) => f(x))]),
  };
}

/** Operating margin alleen tonen als die tussen 0% en 50% ligt (grenzen niet inbegrepen). */
export function operatingMarginShown(v: number | null): boolean {
  return v !== null && v > 0 && v < 0.5;
}

const SPACE_BEFORE = new Set(["gross_profit", "operating_expenses", "operating_profit", "interest_received", "result_before_tax", "tax", "net_result", "operating_margin"]);
const BOLD = new Set(["gross_profit", "operating_profit", "result_before_tax", "net_result", "operating_margin"]);
const UNDERLINE = new Set(["operating_expenses", "results_subsidiaries", "tax"]);
const BOXED = new Set(["net_result", "operating_margin"]);

function statements(d: ClientData): TableModel {
  const fs = d.financialStatements;
  const rows: Cell[][] = [
    ["Financial year:", s(fs.financialYear)],
    ["Currency", s(fs.currency)],
    ["Description", BLANK],
    ["", ""],
  ];
  const spacerRows = [3];
  const boldRows = [0, 2];
  const underlineRows: number[] = [];
  const boxedRows: number[] = [];
  for (const l of fs.lines) {
    const k = l.key ?? "";
    if (SPACE_BEFORE.has(k)) {
      spacerRows.push(rows.length);
      rows.push(["", ""]);
    }
    const i = rows.length;
    if (BOLD.has(k)) boldRows.push(i);
    if (UNDERLINE.has(k)) underlineRows.push(i);
    if (BOXED.has(k)) boxedRows.push(i);
    rows.push([l.label, k === "operating_margin" ? (operatingMarginShown(l.value) ? percent(l.value) : NA) : amount(l.value)]);
  }
  return { title: "Abbreviated financial statement", head: [], rows, boldRows, numeric: [1], style: "statement", headerRows: 3, spacerRows, underlineRows, boxedRows };
}

export type TableRef =
  | { kind: "abbreviations" | "ic_summary" | "ft_summary" | "ic_volumes" | "ft_volumes" | "entities" | "workforce" | "competitors" | "statements" }
  | { kind: "ic_characterisation" | "ic_method_summary" | "ic_benchmark"; ic: string }
  | { kind: "ft_terms" | "ft_benchmark"; ft: string }
  | { kind: "ft_category_terms" | "ft_category_other_terms"; category: string }
  | { kind: "legal_chart" | "org_chart" };

/** Lege cellen in de tabel worden "n.a." (behalve witregels, kopregels en bewust lege cellen). */
function withNa(m: TableModel | null): TableModel | null {
  if (!m || m.note) return m;
  const skip = new Set(m.spacerRows ?? []);
  const header = m.headerRows ?? 0;
  return { ...m, rows: m.rows.map((r, i) => (skip.has(i) || i < header ? r : r.map((c) => (c.trim() === "" && c !== BLANK ? NA : c)))) };
}

/** null = afbeelding (organogram) of onbekende transactie. */
export function buildTable(d: ClientData, ref: TableRef): TableModel | null {
  return withNa(rawTable(d, ref));
}

function rawTable(d: ClientData, ref: TableRef): TableModel | null {
  switch (ref.kind) {
    case "abbreviations": return abbreviationTable(d);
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
    case "ft_category_terms":
    case "ft_category_other_terms": {
      const items = d.financialTransactions.filter((x) => x.category === ref.category);
      if (!items.length) return null;
      return ref.kind === "ft_category_terms" ? ftCategoryTerms(items) : ftCategoryOtherTerms(items);
    }
    case "ft_benchmark": {
      const t = d.financialTransactions.find((x) => x.key === ref.ft);
      return t ? ftBenchmark(d, t) : null;
    }
    default:
      return null;
  }
}
