import { transactionNameKey } from "./match";
import ExcelJS, { type Worksheet } from "exceljs";
import JSZip from "jszip";
import {
  SCHEMA_VERSION,
  clientDataSchema,
  type ClientData,
  type FinancialTransaction,
  type IcTransaction,
  type ImportReport,
  type ReportItem,
  type Severity,
} from "./schema";
import {
  addr,
  asDate,
  asInt,
  asNumber,
  asText,
  at,
  cellValue,
  findAll,
  findFirst,
  normLabel,
  valueRightOf,
  type Scalar,
} from "./sheet";

/**
 * Leest de client data sheet op basis van labels en kopteksten, niet op vaste
 * celadressen. Regels en transacties mogen worden ingevoegd; secties eindigen
 * bij het eerstvolgende "Example"- of "Total"-label.
 */

const SHEETS = {
  intro: /input sheet intro/,
  general: /^general$/,
  ic: /^intercompany transactions$/,
  ft: /^financial transactions$/,
  benchmark: /^benchmark/,
  statements: /^financial statements$/,
  charts: /^charts?$/,
} as const;

type SheetKey = keyof typeof SHEETS;
const REQUIRED: SheetKey[] = ["intro", "general", "ic", "ft"];

class Ctx {
  items: ReportItem[] = [];
  add(severity: Severity, sheet: string, message: string, cell?: string) {
    this.items.push({ severity, sheet, message, cell });
  }
}

/** Afbeelding uit tabblad Charts, bewaard bij de import zodat hij in Word kan worden opgenomen. */
export type StoredChart = { kind: "legal" | "organisational"; mime: string; base64: string; width: number; height: number };

export type ParseResult = { data: ClientData | null; report: ImportReport; chartImages: StoredChart[] };

export async function parseClientDataSheet(input: ArrayBuffer | Uint8Array): Promise<ParseResult> {
  const ctx = new Ctx();
  const buf = input instanceof Uint8Array ? input : new Uint8Array(input);
  let wb: ExcelJS.Workbook;
  let imagesReadable = true;
  try {
    wb = await loadWorkbook(buf);
  } catch {
    // exceljs struikelt over sommige tekeningen/vormen (bv. geplakte SmartArt).
    // Probeer opnieuw zonder tekeningen: de gegevens zelf zijn dan wel leesbaar.
    try {
      wb = await loadWorkbook(await stripDrawings(buf));
      imagesReadable = false;
      ctx.add("warning", "Charts", "De afbeeldingen/vormen in het bestand konden niet worden gelezen; de gegevens wel. Controleer de organogrammen handmatig.");
    } catch {
      ctx.add("error", "-", "Het bestand kon niet worden gelezen. Gebruik een .xlsx-bestand (geen .xls of .xlsm met wachtwoord).");
      return { data: null, report: emptyReport(ctx), chartImages: [] };
    }
  }

  const sheets = {} as Record<SheetKey, Worksheet | undefined>;
  for (const key of Object.keys(SHEETS) as SheetKey[]) {
    sheets[key] = wb.worksheets.find((ws) => SHEETS[key].test(normLabel(ws.name)));
    if (!sheets[key]) {
      ctx.add(REQUIRED.includes(key) ? "error" : "warning", String(SHEETS[key]).replace(/[/^$]/g, ""), "Tabblad niet gevonden.");
    }
  }
  if (REQUIRED.some((k) => !sheets[k])) return { data: null, report: emptyReport(ctx), chartImages: [] };

  const intro = parseIntro(sheets.intro!, ctx);
  const general = parseGeneral(sheets.general!, ctx);
  const ic = parseIc(sheets.ic!, ctx);
  const ft = parseFt(sheets.ft!, ctx);
  const benchmarks = sheets.benchmark ? parseBenchmarks(sheets.benchmark, ctx) : [];
  const ftBenchmarks = sheets.benchmark ? parseFtBenchmarks(sheets.benchmark, ft, ctx) : [];
  const statements = sheets.statements
    ? parseStatements(sheets.statements, ctx)
    : { financialYear: null, currency: null, lines: [] };
  const { charts, images: chartImages } = sheets.charts && imagesReadable ? parseCharts(wb, sheets.charts, ctx) : { charts: [], images: [] };

  // Kruiscontroles
  if (intro.financialYear && statements.financialYear && intro.financialYear !== statements.financialYear) {
    ctx.add("warning", "Financial statements", `Boekjaar in de jaarcijfers (${statements.financialYear}) wijkt af van het boekjaar op het introtabblad (${intro.financialYear}).`);
  }
  for (const t of ic) {
    if ((t.hasBenchmark ?? "").toLowerCase() === "yes" && !benchmarks.some((b) => b.transactionNumber === t.number && b.performed)) {
      ctx.add("warning", "Benchmark study", `Transactie ${t.number} (${t.name ?? "zonder naam"}) heeft volgens de sheet een benchmark, maar er zijn geen benchmarkgegevens gevonden.`);
    }
  }

  for (const cat of new Set(ft.filter((t) => (t.hasBenchmark ?? "").toLowerCase() === "yes").map((t) => t.category))) {
    if (!ftBenchmarks.some((b) => b.category === cat && (b.performed ?? "").toLowerCase() === "yes")) {
      ctx.add("warning", "Benchmark study", `Financiële transacties categorie ${cat} hebben volgens de sheet een benchmark, maar er zijn geen uitgevoerde benchmarkgegevens gevonden.`);
    }
  }

  const candidate = {
    schemaVersion: SCHEMA_VERSION,
    ...intro,
    general,
    icTransactions: ic,
    financialTransactions: ft,
    benchmarks,
    ftBenchmarks,
    financialStatements: statements,
    charts,
  };
  const parsed = clientDataSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 20)) {
      ctx.add("error", "-", `Onverwachte gegevens bij ${issue.path.join(".")}: ${issue.message}`);
    }
    return { data: null, report: emptyReport(ctx), chartImages: [] };
  }
  const data = parsed.data;
  return {
    data,
    chartImages,
    report: {
      items: ctx.items,
      counts: {
        entities: data.entities.length,
        icTransactions: data.icTransactions.length,
        icLines: data.icTransactions.reduce((n, t) => n + t.lines.length, 0),
        financialTransactions: data.financialTransactions.length,
        // alleen benchmarks die volgens de sheet zijn uitgevoerd
        benchmarks: data.benchmarks.filter((b) => (b.performed ?? "").toLowerCase() === "yes").length,
        generalQuestions: data.general.length,
      },
    },
  };
}

async function loadWorkbook(buf: Uint8Array): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  // exceljs verwacht een Node-buffer
  await wb.xlsx.load(Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength) as unknown as ArrayBuffer);
  return wb;
}

async function stripDrawings(buf: Uint8Array): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(buf);
  for (const name of Object.keys(zip.files)) {
    if (/^xl\/drawings\//.test(name)) zip.remove(name);
    else if (/^xl\/worksheets\/_rels\/.*\.rels$/.test(name)) {
      const xml = await zip.file(name)!.async("string");
      zip.file(name, xml.replace(/<Relationship [^>]*relationships\/drawing"[^>]*\/>/g, ""));
    } else if (/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) {
      const xml = await zip.file(name)!.async("string");
      zip.file(name, xml.replace(/<drawing [^>]*\/>/g, ""));
    }
  }
  return zip.generateAsync({ type: "uint8array" });
}

function emptyReport(ctx: Ctx): ImportReport {
  return {
    items: ctx.items,
    counts: { entities: 0, icTransactions: 0, icLines: 0, financialTransactions: 0, benchmarks: 0, generalQuestions: 0 },
  };
}

// ---------------------------------------------------------------------------
// Hulpfuncties
// ---------------------------------------------------------------------------

const STOP = /^(example|examples|voorbeeld)$/;

function explanationCol(ws: Worksheet, fromRow = 1, toRow?: number): number {
  return findFirst(ws, /^explanation data entry/, { fromRow, toRow })?.col ?? 60;
}

/** Rijnummers vanaf start tot de eerste rij met een stoplabel (exclusief). */
function rowsUntil(ws: Worksheet, start: number, stop: RegExp, maxCol: number): number[] {
  const rows: number[] = [];
  for (let r = start; r <= ws.rowCount; r++) {
    let stopHere = false;
    ws.getRow(r).eachCell({ includeEmpty: false }, (cell, col) => {
      if (col >= maxCol) return;
      const v = cellValue(cell);
      if (typeof v === "string" && stop.test(normLabel(v))) stopHere = true;
    });
    if (stopHere) break;
    rows.push(r);
  }
  return rows;
}

/**
 * Eerste rij na de voorbeeldregels: na het label "Example" in de #-kolom
 * volgen voorbeeldregels tot de eerste lege rij. Zonder label: direct na de kop.
 */
function endOfExamples(ws: Worksheet, headerRow: number, labelCol: number, dataCols: number[]): number {
  let r = headerRow + 1;
  const limit = Math.min(ws.rowCount, headerRow + 15);
  let ex = -1;
  for (let k = r; k <= limit; k++) {
    const v = asText(at(ws, k, labelCol));
    if (v && STOP.test(normLabel(v))) {
      ex = k;
      break;
    }
  }
  if (ex < 0) return r;
  r = ex + 1;
  while (r <= ws.rowCount && !rowIsEmpty(ws, r, dataCols)) r++;
  return r;
}

function rowIsEmpty(ws: Worksheet, r: number, cols: number[]): boolean {
  return cols.every((c) => at(ws, r, c) === null);
}

// ---------------------------------------------------------------------------
// Introtabblad
// ---------------------------------------------------------------------------

function parseIntro(ws: Worksheet, ctx: Ctx) {
  const sheet = ws.name;
  const expl = explanationCol(ws);
  const labelValue = (pattern: RegExp): Scalar => {
    const hit = findFirst(ws, pattern, { maxCol: expl - 1 });
    if (!hit) return null;
    return valueRightOf(ws, hit.row, hit.col, expl)?.value ?? null;
  };

  const groupName = asText(labelValue(/^name mne group/));
  const financialYear = asInt(labelValue(/^financial year/));
  if (!groupName) ctx.add("warning", sheet, "Naam MNE-groep niet ingevuld.");
  if (!financialYear) ctx.add("warning", sheet, "Boekjaar niet (als jaartal) ingevuld.");
  // Land van de local file (nieuwe cel in de sheet; ontbreekt in oudere versies)
  // undefined = de sheet heeft (nog) geen landcel; null = cel aanwezig maar leeg
  const country = findFirst(ws, /^country\b/, { maxCol: expl - 1 }) ? asText(labelValue(/^country\b/)) : undefined;

  // Juridische entiteiten
  const entities: ClientData["entities"] = [];
  const coveredGroup = { name: null as string | null, abbreviation: null as string | null };
  const abbr = findFirst(ws, /^abbreviation$/, { maxCol: expl - 1 });
  if (!abbr) {
    ctx.add("error", sheet, "Kop 'Abbreviation' van de tabel met entiteiten niet gevonden.");
  } else {
    const nameCol = findFirst(ws, /^name$/, { fromRow: abbr.row, toRow: abbr.row })?.col ?? abbr.col - 1;
    for (const r of rowsUntil(ws, abbr.row + 1, STOP, expl)) {
      const label = asText(at(ws, r, nameCol - 1)) ?? "";
      const name = asText(at(ws, r, nameCol));
      const ab = asText(at(ws, r, abbr.col));
      if (/name total group/i.test(label)) {
        coveredGroup.name = name;
        coveredGroup.abbreviation = ab;
        continue;
      }
      if (/description o|activities/i.test(label)) break;
      if (name) entities.push({ name, abbreviation: ab });
      else if (ab) ctx.add("warning", sheet, "Afkorting zonder naam van de entiteit.", addr(r, abbr.col));
    }
    if (entities.length === 0) ctx.add("error", sheet, "Geen juridische entiteiten gevonden.");
    for (const e of entities) if (!e.abbreviation) ctx.add("warning", sheet, `Geen afkorting voor entiteit '${e.name}'.`);
  }

  // Activiteiten
  const activities: ClientData["activities"] = [];
  const act = findFirst(ws, /^description core\/main activities/, { maxCol: expl - 1 });
  if (act) {
    for (const r of rowsUntil(ws, act.row + 1, STOP, expl)) {
      const description = asText(at(ws, r, act.col));
      if (description) activities.push({ entity: asText(at(ws, r, act.col - 1)), description });
    }
  } else ctx.add("warning", sheet, "Tabel met kernactiviteiten niet gevonden.");

  // Concurrenten
  const competitors: ClientData["competitors"] = [];
  const comp = findFirst(ws, /^key competitors/, { maxCol: expl - 1 });
  const web = comp ? findFirst(ws, /^website$/, { fromRow: comp.row, maxCol: expl - 1 }) : null;
  if (comp && web) {
    const nameCol = findFirst(ws, /^name$/, { fromRow: web.row, toRow: web.row })?.col ?? web.col - 1;
    for (const r of rowsUntil(ws, web.row + 1, STOP, expl)) {
      const name = asText(at(ws, r, nameCol));
      if (name) competitors.push({ name, website: asText(at(ws, r, web.col)) });
    }
  } else ctx.add("warning", sheet, "Tabel met concurrenten niet gevonden.");

  // Personeel
  const headcount: ClientData["headcount"] = [];
  let headcountTotal: number | null = null;
  const fte = findFirst(ws, /^fte$/, { maxCol: expl - 1 });
  if (fte) {
    const deptCol = findFirst(ws, /^department$/, { fromRow: fte.row, toRow: fte.row })?.col ?? fte.col - 1;
    for (const r of rowsUntil(ws, fte.row + 1, STOP, expl)) {
      const dept = asText(at(ws, r, deptCol));
      if (!dept) continue;
      if (/^total$/i.test(dept)) {
        headcountTotal = asNumber(at(ws, r, fte.col));
        break;
      }
      headcount.push({ department: dept, fte: asNumber(at(ws, r, fte.col)) });
    }
    const sum = headcount.reduce((n, h) => n + (h.fte ?? 0), 0);
    if (headcountTotal !== null && Math.abs(sum - headcountTotal) > 0.01) {
      ctx.add("warning", sheet, `Totaal FTE (${headcountTotal}) wijkt af van de som van de afdelingen (${sum}).`);
    }
  } else ctx.add("warning", sheet, "Tabel met personeel (FTE) niet gevonden.");

  return { groupName, financialYear, country, coveredGroup, entities, activities, competitors, headcount, headcountTotal };
}

// ---------------------------------------------------------------------------
// General (alleen tonen; wordt bewust niet automatisch in Word gezet)
// ---------------------------------------------------------------------------

function parseGeneral(ws: Worksheet, ctx: Ctx): ClientData["general"] {
  const questions = findAll(ws, /^question \d+\s*:/);
  const answerCol = findFirst(ws, /^answer$/)?.col;
  if (questions.length === 0) ctx.add("warning", ws.name, "Geen vragen ('Question 1:' enz.) gevonden.");
  if (!answerCol) ctx.add("warning", ws.name, "Kolom 'Answer' niet gevonden.");
  const expl = explanationCol(ws);

  return questions.map((q, i) => {
    const next = questions[i + 1]?.row ?? ws.rowCount + 1;
    const number = Number(normLabel(q.text).match(/^question (\d+)/)![1]);
    const answer = answerCol ? asText(at(ws, q.row, answerCol)) : asText(valueRightOf(ws, q.row, q.col, expl)?.value ?? null);
    // Toelichting: alle ingevulde (niet-formule) cellen in de kolommen van de vraag
    // tussen deze en de volgende vraag.
    const parts: string[] = [];
    for (let r = q.row + 1; r < next; r++) {
      for (let c = q.col; c < (answerCol ?? expl); c++) {
        const cell = ws.getRow(r).getCell(c);
        const raw = cell.value as unknown;
        if (raw && typeof raw === "object" && ("formula" in raw || "sharedFormula" in raw)) continue;
        const v = asText(cellValue(cell));
        if (v) parts.push(v);
      }
    }
    if (!answer) ctx.add("warning", ws.name, `Vraag ${number} is niet beantwoord.`, addr(q.row, answerCol ?? q.col));
    return {
      number,
      question: q.text.replace(/^question \d+\s*:\s*/i, "").trim(),
      answer,
      explanation: parts.length ? parts.join("\n") : null,
    };
  });
}

// ---------------------------------------------------------------------------
// Kolomkoppen herkennen
// ---------------------------------------------------------------------------

type ColumnSpec = Record<string, RegExp>;

function mapHeaders(ws: Worksheet, headerRow: number, spec: ColumnSpec, span = 4): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const [key, pattern] of Object.entries(spec)) {
    out[key] = findAll(ws, pattern, { fromRow: Math.max(1, headerRow - span), toRow: headerRow })
      .map((h) => h.col)
      .sort((a, b) => a - b);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Intercompany-transacties
// ---------------------------------------------------------------------------

const IC_COLUMNS: ColumnSpec = {
  number: /^#$/,
  name: /^transaction name$/,
  seller: /^seller\/provider\/lender$/,
  buyer: /^buyer\/recipient\/borrower$/,
  currency: /^currency$/,
  amount: /^transaction amount$/,
  charSeller: /^characterisation seller/,
  charBuyer: /^characterisation buyer/,
  method: /^transfer pricing method/,
  pli: /^profit level indicator/,
  policy: /^transfer pricing policy/,
  benchmark: /^has a benchmark/,
  testedParty: /^tested party/,
};

function declaredCount(ws: Worksheet, pattern: RegExp): number | null {
  const hit = findFirst(ws, pattern);
  return hit ? asInt(valueRightOf(ws, hit.row, hit.col)?.value ?? null) : null;
}

function parseIc(ws: Worksheet, ctx: Ctx): IcTransaction[] {
  const sheet = ws.name;
  const declared = declaredCount(ws, /^number of intercompany transaction/);
  const header = findFirst(ws, /^transaction name$/);
  if (!header) {
    ctx.add("error", sheet, "Kop 'Transaction name' niet gevonden.");
    return [];
  }
  const cols = mapHeaders(ws, header.row, IC_COLUMNS);
  for (const k of ["name", "seller", "buyer", "amount", "method"]) {
    if (!cols[k].length) ctx.add("error", sheet, `Kolom voor '${k}' niet gevonden in de kopregels.`);
  }
  const c = (k: string) => cols[k][0];
  const numberCol = c("number") ?? header.col - 1;
  const lineCols = ["seller", "buyer", "amount"].map(c).filter(Boolean);

  // Een blok (transactie) begint bij een volgnummer in de #-kolom, of bij een
  // nieuwe transactienaam. Het volgnummer is in de sheet een formule; ontbreekt
  // de uitkomst, dan volgt het nummer uit de volgorde.
  const exampleEnd = endOfExamples(ws, header.row, numberCol, [c("name"), ...lineCols].filter(Boolean));
  type Block = { number: number; rows: number[]; name: string | null };
  const blocks: Block[] = [];
  for (let r = exampleEnd; r <= ws.rowCount; r++) {
    const n = asInt(at(ws, r, numberCol));
    const name = c("name") ? asText(at(ws, r, c("name"))) : null;
    const cur = blocks[blocks.length - 1];
    if ((n !== null && n > 0) || (name !== null && (!cur || cur.name !== null))) {
      blocks.push({ number: n !== null && n > 0 ? n : (cur?.number ?? 0) + 1, rows: [r], name });
    } else if (cur) {
      cur.rows.push(r);
      if (name && !cur.name) cur.name = name;
    } else if (!rowIsEmpty(ws, r, lineCols)) {
      blocks.push({ number: 1, rows: [r], name });
    }
  }

  const out: IcTransaction[] = [];
  const first = (rows: number[], key: string): string | null => {
    const col = c(key);
    if (!col) return null;
    for (const r of rows) {
      const v = asText(at(ws, r, col));
      if (v) return v;
    }
    return null;
  };
  for (const b of blocks) {
    const lines: IcTransaction["lines"] = [];
    for (const r of b.rows) {
      if (rowIsEmpty(ws, r, lineCols)) continue;
      const rawAmount = c("amount") ? at(ws, r, c("amount")) : null;
      const amount = asNumber(rawAmount);
      if (rawAmount !== null && amount === null) {
        ctx.add("warning", sheet, `Bedrag '${asText(rawAmount)}' is geen getal.`, addr(r, c("amount")));
      }
      lines.push({
        seller: c("seller") ? asText(at(ws, r, c("seller"))) : null,
        buyer: c("buyer") ? asText(at(ws, r, c("buyer"))) : null,
        currency: c("currency") ? asText(at(ws, r, c("currency"))) : null,
        amount,
      });
    }
    const t: IcTransaction = {
      key: "",
      number: b.number,
      name: first(b.rows, "name"),
      characterisationSeller: first(b.rows, "charSeller"),
      characterisationBuyer: first(b.rows, "charBuyer"),
      tpMethod: first(b.rows, "method"),
      profitLevelIndicator: first(b.rows, "pli"),
      tpPolicy: first(b.rows, "policy"),
      hasBenchmark: first(b.rows, "benchmark"),
      testedParty: first(b.rows, "testedParty"),
      lines,
    };
    if (!t.name && lines.length === 0) continue; // leeg blok
    const label = `Transactie ${t.number}${t.name ? ` (${t.name})` : ""}`;
    if (!t.name) ctx.add("warning", sheet, `${label} heeft regels maar geen naam.`, addr(b.rows[0], c("name") ?? 3));
    if (lines.length === 0) ctx.add("warning", sheet, `${label} heeft geen regels met partijen of bedragen.`, addr(b.rows[0], numberCol));
    if (!t.tpMethod) ctx.add("warning", sheet, `${label}: verrekenprijsmethode niet ingevuld.`);
    for (const l of lines) {
      if (!l.seller || !l.buyer) ctx.add("warning", sheet, `${label}: regel zonder verkoper of koper.`);
    }
    out.push(t);
  }

  const numbers = out.map((t) => t.number);
  if (new Set(numbers).size !== numbers.length) ctx.add("warning", sheet, "Er komen dubbele transactienummers voor.");
  // Teksten worden op transactienaam herkend (Rob, 16 dec): een naam mag maar één keer voorkomen.
  const seen = new Map<string, number>();
  for (const t of out) {
    const n = transactionNameKey(t.name);
    if (!n) continue;
    if (seen.has(n)) {
      ctx.add("warning", sheet, `Transacties ${seen.get(n)} en ${t.number} hebben dezelfde naam ('${t.name}'). Teksten worden op naam gekoppeld; geef ze in de sheet elk een eigen naam.`);
    } else seen.set(n, t.number);
  }
  if (declared !== null && declared !== out.length) {
    ctx.add("warning", sheet, `Opgegeven aantal transacties is ${declared}, gevonden met inhoud: ${out.length}.`);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Financiële transacties (elke regel is een afzonderlijke transactie)
// ---------------------------------------------------------------------------

const FT_COLUMNS: ColumnSpec = {
  code: /^#$/,
  name: /^transaction name$/,
  lender: /^lender\/cpl\/guarantor$/, // eerste = partij, tweede = rol
  borrower: /^borrower$/,
  country: /^country of the borrower/,
  currency: /^currency$/,
  amount: /^transaction amount/,
  principal: /^princip(al|le) amount/,
  rate: /^interest (percentage|rate)/,
  issue: /^issue date/,
  maturity: /^maturity date/,
  fixed: /^fixed\/floating/,
  secured: /^secured\/unsecured/,
  subordinated: /^subordinated/,
  rating: /^credit rating/,
  method: /^transfer pricing method/,
  benchmark: /^has a benchmark/,
  purpose: /^purpose of (the )?loan/,
  borrowerRole: /^borrower\/guarantee/,
};

const CODE = /^([A-Z]{1,3})(\d{1,3})$/;

function parseFt(ws: Worksheet, ctx: Ctx): FinancialTransaction[] {
  const sheet = ws.name;
  const declared = declaredCount(ws, /^number of intercompany financial/);
  const header = findFirst(ws, /^transaction name$/);
  if (!header) {
    ctx.add("error", sheet, "Kop 'Transaction name' niet gevonden.");
    return [];
  }
  const cols = mapHeaders(ws, header.row, FT_COLUMNS);
  for (const k of ["lender", "borrower", "principal"]) {
    if (!cols[k].length) ctx.add("error", sheet, `Kolom voor '${k}' niet gevonden in de kopregels.`);
  }
  const c = (k: string) => cols[k][0];
  const codeCol = c("code") ?? header.col - 1;
  const lenderRoleCol = cols.lender[1];
  const lineCols = ["lender", "borrower", "amount", "principal"].map(c).filter(Boolean);
  const txt = (r: number, k: string) => (c(k) ? asText(at(ws, r, c(k))) : null);
  const n = (r: number, k: string) => (c(k) ? asNumber(at(ws, r, c(k))) : null);
  const d = (r: number, k: string) => {
    if (!c(k)) return null;
    const raw = at(ws, r, c(k));
    const v = asDate(raw);
    if (raw !== null && v === null) ctx.add("warning", sheet, `Datum '${asText(raw)}' niet herkend.`, addr(r, c(k)));
    return v;
  };

  // Voorbeeldregels overslaan.
  const start = endOfExamples(ws, header.row, codeCol, [c("name"), ...lineCols].filter(Boolean));

  type Cat = { letter: string; name: string | null; method: string | null; benchmark: string | null; count: number; firstRow: number };
  const cats: Cat[] = [];
  const out: FinancialTransaction[] = [];
  const nextLetter = () => String.fromCharCode(65 + cats.length);

  for (let r = start; r <= ws.rowCount; r++) {
    const code = asText(at(ws, r, codeCol));
    const m = code ? code.match(CODE) : null;
    const name = txt(r, "name");
    const current = cats[cats.length - 1];
    // Nieuwe categorie: een code met een andere letter, of een nieuwe categorienaam.
    const newByCode = m !== null && (!current || m[1] !== current.letter);
    const newByName = !m && name !== null && (!current || name !== current.name);
    if (newByCode || newByName) {
      cats.push({ letter: m ? m[1] : nextLetter(), name, method: txt(r, "method"), benchmark: txt(r, "benchmark"), count: 0, firstRow: r });
    }
    const cat = cats[cats.length - 1];
    if (rowIsEmpty(ws, r, lineCols)) continue;
    cat.count++;
    const ft: FinancialTransaction = {
      key: "",
      code: m ? code! : `${cat.letter}${cat.count}`,
      category: cat.letter,
      categoryName: cat.name,
      lender: txt(r, "lender"),
      borrower: txt(r, "borrower"),
      borrowerCountry: txt(r, "country"),
      currency: txt(r, "currency"),
      amountOrInterest: n(r, "amount"),
      principal: n(r, "principal"),
      interestRate: n(r, "rate"),
      issueDate: d(r, "issue"),
      maturityDate: d(r, "maturity"),
      fixedFloating: txt(r, "fixed"),
      secured: txt(r, "secured"),
      subordinated: txt(r, "subordinated"),
      creditRatingLender: txt(r, "rating"),
      tpMethod: txt(r, "method") ?? cat.method,
      hasBenchmark: txt(r, "benchmark") ?? cat.benchmark,
      purpose: txt(r, "purpose"),
      lenderRole: lenderRoleCol ? asText(at(ws, r, lenderRoleCol)) : null,
      borrowerRole: txt(r, "borrowerRole"),
    };
    const label = `Financiële transactie ${ft.code}`;
    if (!ft.lender || !ft.borrower) ctx.add("warning", sheet, `${label}: geldgever of geldnemer ontbreekt.`, addr(r, codeCol));
    if (ft.principal === null) ctx.add("warning", sheet, `${label}: hoofdsom ontbreekt of is geen getal.`, addr(r, c("principal") ?? codeCol));
    if (ft.interestRate !== null && ft.interestRate > 1) {
      ctx.add("warning", sheet, `${label}: rente ${ft.interestRate} lijkt geen percentage (verwacht bv. 0,05 voor 5%).`, addr(r, c("rate")!));
    }
    if (ft.issueDate && ft.maturityDate && ft.maturityDate < ft.issueDate) {
      ctx.add("warning", sheet, `${label}: vervaldatum ligt voor de ingangsdatum.`);
    }
    out.push(ft);
  }

  const withLines = cats.filter((k) => k.count > 0);
  for (const k of cats) {
    if (k.count === 0 && k.name) ctx.add("info", sheet, `Categorie ${k.letter} (${k.name}) heeft geen ingevulde regels.`, addr(k.firstRow, codeCol));
  }
  if (declared !== null && declared !== withLines.length) {
    ctx.add("warning", sheet, `Opgegeven aantal financiële transactiecategorieën is ${declared}, gevonden met inhoud: ${withLines.length}.`);
  }
  const codes = out.map((f) => f.code);
  if (new Set(codes).size !== codes.length) ctx.add("warning", sheet, "Er komen dubbele codes voor bij de financiële transacties.");
  return out;
}

// ---------------------------------------------------------------------------
// Benchmarkstudies
// ---------------------------------------------------------------------------

const FT_BENCH_HEADER = /^input sheet data on benchmark studies per financial/;

function benchmarkValues(ws: Worksheet, from: number, to: number) {
  const expl = explanationCol(ws, from, to);
  const find = (p: RegExp) => findFirst(ws, p, { fromRow: from, toRow: to, maxCol: expl - 1 });
  const val = (p: RegExp): Scalar => {
    const h = find(p);
    return h ? (valueRightOf(ws, h.row, h.col, expl)?.value ?? null) : null;
  };
  return {
    performed: asText(val(/^has a benchmark study been performed/)),
    year: asText(val(/when has the benchmark/)),
    numberOfCompanies: asNumber(val(/^number of companies/)),
    maximum: asNumber(val(/^maximum$/)),
    upperQuartile: asNumber(val(/^75th/)),
    median: asNumber(val(/^median$/)),
    lowerQuartile: asNumber(val(/^25th/)),
    minimum: asNumber(val(/^minimum$/)),
    yearsSelected: asText(val(/^which years/)),
    comparabilityAdjustments: asText(val(/comparability adjustments/)),
  };
}

function parseBenchmarks(ws: Worksheet, ctx: Ctx): ClientData["benchmarks"] {
  // De IC-blokken eindigen waar de blokken voor financiële transacties beginnen.
  const ftHeader = findFirst(ws, FT_BENCH_HEADER);
  const last = (ftHeader?.row ?? ws.rowCount + 1) - 1;
  const starts = findAll(ws, /^intercompany transactions$/).filter((s) => s.row <= last);
  const out: ClientData["benchmarks"] = [];
  starts.forEach((s, i) => {
    const end = (starts[i + 1]?.row ?? last + 1) - 1;
    const b = {
      transactionNumber: asInt(at(ws, s.row + 1, s.col)) ?? i + 1,
      transactionName: asText(at(ws, s.row + 1, s.col + 1)),
      ...benchmarkValues(ws, s.row, end),
    };
    const hasContent = b.performed || b.median !== null || b.numberOfCompanies !== null;
    if (!hasContent) return;
    const yes = (b.performed ?? "").toLowerCase() === "yes";
    const label = `Benchmark bij transactie ${b.transactionNumber ?? "?"}`;
    if (yes && b.median === null) ctx.add("warning", ws.name, `${label}: uitgevoerd, maar mediaan ontbreekt.`, addr(s.row, s.col));
    if (b.lowerQuartile !== null && b.upperQuartile !== null && b.lowerQuartile > b.upperQuartile) {
      ctx.add("warning", ws.name, `${label}: 25e percentiel is hoger dan het 75e.`);
    }
    if (!yes && b.median !== null) ctx.add("info", ws.name, `${label}: niet uitgevoerd volgens de sheet, maar er staan wel cijfers.`);
    out.push(b);
  });
  return out;
}

/**
 * Benchmarks voor financiële transacties: één blok per categorie (A-T) onder de
 * kop "Input sheet data on benchmark studies per FINANCIAL transaction". Elk blok
 * begint met de categorienaam en de eerste code (bijv. A1), gevolgd door dezelfde
 * vragen als bij de IC-benchmarks.
 */
function parseFtBenchmarks(ws: Worksheet, ft: FinancialTransaction[], ctx: Ctx): NonNullable<ClientData["ftBenchmarks"]> {
  const header = findFirst(ws, FT_BENCH_HEADER);
  if (!header) return [];
  const questions = findAll(ws, /^has a benchmark study been performed/).filter((q) => q.row > header.row);
  const out: NonNullable<ClientData["ftBenchmarks"]> = [];
  questions.forEach((q, i) => {
    // Naam en code staan in de eerste kolom van het blok, drie en twee regels boven vraag 1.
    const start = q.row - 3;
    const end = (questions[i + 1] ? questions[i + 1].row - 3 : ws.rowCount + 1) - 1;
    // Blok i hoort bij categorie i (A, B, ...); de code in het blok bevestigt dat.
    // Naam en code zijn formules; zonder berekende waarde de gegevens van het FT-tabblad gebruiken.
    const code = asText(at(ws, start + 1, q.col - 1));
    const m = code?.match(/^([A-Z]{1,3})\d*$/);
    const category = m ? m[1] : String.fromCharCode(65 + i);
    const inUse = ft.find((t) => t.category === category);
    const categoryName = asText(at(ws, start, q.col - 1)) ?? inUse?.categoryName ?? null;
    const b = { category, categoryName, ...benchmarkValues(ws, start, end) };
    const hasContent = b.performed || b.median !== null || b.numberOfCompanies !== null;
    if (!hasContent) return;
    const yes = (b.performed ?? "").toLowerCase() === "yes";
    const label = `Benchmark financiële transacties categorie ${category}${categoryName ? ` (${categoryName})` : ""}`;
    // Blok bij een categorie zonder transacties (ook: resten in oudere sheets): alleen melden als het is uitgevoerd.
    if (!inUse) {
      if (yes) ctx.add("warning", ws.name, `${label}: uitgevoerd, maar op het tabblad Financial Transactions staan in deze categorie geen transacties.`, addr(start, q.col - 1));
      return;
    }
    if (yes && b.median === null) ctx.add("warning", ws.name, `${label}: uitgevoerd, maar mediaan ontbreekt.`, addr(q.row, q.col));
    if (b.lowerQuartile !== null && b.upperQuartile !== null && b.lowerQuartile > b.upperQuartile) {
      ctx.add("warning", ws.name, `${label}: 25e percentiel is hoger dan het 75e.`);
    }
    if (!yes && b.median !== null) ctx.add("info", ws.name, `${label}: niet uitgevoerd volgens de sheet, maar er staan wel cijfers.`);
    out.push(b);
  });
  return out;
}

// ---------------------------------------------------------------------------
// Jaarcijfers
// ---------------------------------------------------------------------------

const STATEMENT_KEYS: [RegExp, string][] = [
  [/^revenue/, "revenue"],
  [/^cost of goods sold/, "cogs"],
  [/^gross profit/, "gross_profit"],
  [/^operating expenses/, "operating_expenses"],
  [/^operating profit/, "operating_profit"],
  [/^interest received/, "interest_received"],
  [/^interest paid/, "interest_paid"],
  [/^extraordinary/, "extraordinary_items"],
  [/^results? from subsidiaries/, "results_subsidiaries"],
  [/^result before tax/, "result_before_tax"],
  [/^tax$/, "tax"],
  [/^net result/, "net_result"],
  [/^operating margin/, "operating_margin"],
];

function parseStatements(ws: Worksheet, ctx: Ctx): ClientData["financialStatements"] {
  const expl = explanationCol(ws);
  const fy = findFirst(ws, /^financial year/, { maxCol: expl - 1 });
  const fyVal = fy ? valueRightOf(ws, fy.row, fy.col, expl) : null;
  const cur = findFirst(ws, /^currency$/, { maxCol: expl - 1 });
  // Het boekjaar is in de sheet een formule; zonder uitkomst de kolom van de valuta gebruiken.
  const valueCol = fyVal?.col ?? (cur ? valueRightOf(ws, cur.row, cur.col, expl)?.col : undefined);
  const desc = findFirst(ws, /^description$/, { maxCol: expl - 1 });
  if (!desc || !valueCol) {
    ctx.add("warning", ws.name, "Opzet van de jaarcijfers niet herkend (labels 'Financial year' en 'Description').");
    return { financialYear: null, currency: null, lines: [] };
  }
  const lines: ClientData["financialStatements"]["lines"] = [];
  for (let r = desc.row + 1; r <= ws.rowCount; r++) {
    const label = asText(at(ws, r, desc.col));
    if (!label) continue;
    const nl = normLabel(label);
    const raw = at(ws, r, valueCol);
    const value = asNumber(raw);
    if (raw !== null && value === null && !/margin/.test(nl)) {
      ctx.add("warning", ws.name, `Waarde bij '${label}' is geen getal.`, addr(r, valueCol));
    }
    lines.push({
      key: STATEMENT_KEYS.find(([p]) => p.test(nl))?.[1] ?? null,
      label,
      value,
    });
  }
  if (lines.every((l) => l.value === null)) ctx.add("warning", ws.name, "Geen bedragen ingevuld in de jaarcijfers.");
  return {
    financialYear: asInt(fyVal?.value ?? null),
    currency: cur ? asText(at(ws, cur.row, valueCol)) : null,
    lines,
  };
}

// ---------------------------------------------------------------------------
// Organogrammen: aantal per soort plus de afbeeldingen zelf (voor Word)
// ---------------------------------------------------------------------------

function parseCharts(wb: ExcelJS.Workbook, ws: Worksheet, ctx: Ctx): { charts: ClientData["charts"]; images: StoredChart[] } {
  const expl = explanationCol(ws);
  const legal = findFirst(ws, /^legal structure chart/);
  const org = findFirst(ws, /^organi[sz]ational chart/);
  const placed = ws
    .getImages()
    .map((img) => ({ row: img.range.tl.nativeRow + 1, col: img.range.tl.nativeCol + 1, id: Number(img.imageId) }))
    .filter((i) => i.col < expl)
    .sort((a, b) => a.row - b.row || a.col - b.col);
  const kindOf = (row: number): StoredChart["kind"] | null =>
    org && row >= org.row ? "organisational" : legal && row >= legal.row ? "legal" : null;
  const charts: ClientData["charts"] = [];
  const images: StoredChart[] = [];
  let total = 0;
  for (const p of placed) {
    const kind = kindOf(p.row);
    if (!kind) continue;
    const media = wb.getImage(p.id) as { buffer?: ArrayBuffer | Uint8Array; base64?: string; extension?: string } | undefined;
    const bytes = media?.buffer ? new Uint8Array(media.buffer as ArrayBuffer) : media?.base64 ? new Uint8Array(Buffer.from(media.base64.replace(/^data:[^,]*,/, ""), "base64")) : null;
    const size = bytes ? imageSize(bytes) : null;
    if (!bytes || !size) {
      ctx.add("warning", ws.name, `Een afbeelding bij het ${kind === "legal" ? "juridische organogram" : "organisatieschema"} heeft een formaat dat niet in Word kan worden overgenomen (alleen PNG, JPEG of GIF).`);
      continue;
    }
    total += bytes.byteLength;
    if (total > MAX_CHART_BYTES) {
      ctx.add("warning", ws.name, "De afbeeldingen in het tabblad Charts zijn samen groter dan 3 MB; niet alle afbeeldingen zijn bewaard. Verklein de afbeeldingen.");
      break;
    }
    images.push({ kind, mime: size.mime, base64: Buffer.from(bytes).toString("base64"), width: size.width, height: size.height });
  }
  if (legal) charts.push({ kind: "legal", images: placed.filter((p) => kindOf(p.row) === "legal").length });
  if (org) charts.push({ kind: "organisational", images: placed.filter((p) => kindOf(p.row) === "organisational").length });
  for (const ch of charts) {
    if (ch.images === 0) {
      ctx.add("warning", ws.name, `Geen afbeelding gevonden voor het ${ch.kind === "legal" ? "juridische organogram" : "organisatieschema"}. Vormen of SmartArt worden niet overgenomen; plak het schema als afbeelding.`);
    }
  }
  return { charts, images };
}

const MAX_CHART_BYTES = 3 * 1024 * 1024;

/** Afmetingen (px) en type uit de header van een PNG-, JPEG- of GIF-bestand. */
export function imageSize(b: Uint8Array): { mime: string; width: number; height: number } | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return { mime: "image/png", width: dv.getUint32(16), height: dv.getUint32(20) };
  }
  if (b.length > 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
    return { mime: "image/gif", width: dv.getUint16(6, true), height: dv.getUint16(8, true) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      const len = dv.getUint16(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { mime: "image/jpeg", height: dv.getUint16(i + 5), width: dv.getUint16(i + 7) };
      }
      i += 2 + len;
    }
  }
  return null;
}
