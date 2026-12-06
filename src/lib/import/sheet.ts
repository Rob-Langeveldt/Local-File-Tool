import type { Cell, Row, Worksheet } from "exceljs";

export type Scalar = string | number | boolean | Date | null;

// Tekens die de klant invult als "niet van toepassing".
const EMPTY_MARKERS = new Set(["", "n/a", "n.a.", "na", "-", "#n/a", "nvt", "n.v.t."]);

/**
 * Waarde van een cel: formuleresultaat en rich text afgehandeld. Bij een
 * samengevoegd vak heeft alleen de cel linksboven een waarde; de overige
 * cellen gelden als leeg, zodat een vak nooit dubbel wordt gelezen.
 */
export function cellValue(cell: Cell | undefined): Scalar {
  if (!cell) return null;
  if (cell.isMerged && cell.master && cell.master.address !== cell.address) return null;
  return normalize(cell.value as unknown);
}

function normalize(v: unknown): Scalar {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === "string") {
    const s = v.replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").replace(/ *\r?\n */g, "\n").trim();
    return EMPTY_MARKERS.has(s.toLowerCase()) ? null : s;
  }
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "boolean") return v;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("richText" in o && Array.isArray(o.richText)) {
      return normalize((o.richText as { text: string }[]).map((t) => t.text).join(""));
    }
    if ("formula" in o || "sharedFormula" in o) return normalize(o.result);
    if ("error" in o) return null;
    if ("text" in o) return normalize(o.text);
  }
  return null;
}

export function asText(v: Scalar): string | null {
  if (v === null) return null;
  if (v instanceof Date) return isoDate(v);
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return v;
}

export function asNumber(v: Scalar): number | null {
  if (v === null || typeof v === "boolean" || v instanceof Date) return null;
  if (typeof v === "number") return v;
  const s = v.replace(/[€$£\s]/g, "");
  const pct = s.endsWith("%");
  const core = pct ? s.slice(0, -1) : s;
  // Accepteer 1.234,56 en 1,234.56 en 1234.56
  let n: number;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(core)) n = Number(core.replace(/\./g, "").replace(",", "."));
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(core)) n = Number(core.replace(/,/g, ""));
  else n = Number(core.replace(",", "."));
  if (!Number.isFinite(n)) return null;
  return pct ? n / 100 : n;
}

export function asInt(v: Scalar): number | null {
  const n = asNumber(v);
  return n !== null && Number.isInteger(n) ? n : null;
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function asDate(v: Scalar): string | null {
  if (v instanceof Date) return isoDate(v);
  if (typeof v === "number" && v > 20000 && v < 80000) {
    // Excel-serienummer
    return isoDate(new Date(Date.UTC(1899, 11, 30) + v * 86400000));
  }
  if (typeof v === "string") {
    const m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  }
  return null;
}

export function normLabel(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").replace(/[“”"]/g, "").trim();
}

export type Hit = { row: number; col: number; text: string };

/** Zoek cellen met tekst die aan het patroon voldoet, rij voor rij. */
export function findAll(ws: Worksheet, pattern: RegExp, opts: { fromRow?: number; toRow?: number; maxCol?: number } = {}): Hit[] {
  const hits: Hit[] = [];
  const from = opts.fromRow ?? 1;
  const to = opts.toRow ?? ws.rowCount;
  for (let r = from; r <= to; r++) {
    const row = ws.getRow(r);
    row.eachCell({ includeEmpty: false }, (cell, col) => {
      if (opts.maxCol && col > opts.maxCol) return;
      const v = cellValue(cell);
      if (typeof v === "string" && pattern.test(normLabel(v))) hits.push({ row: r, col, text: v });
    });
  }
  return hits;
}

export function findFirst(ws: Worksheet, pattern: RegExp, opts: { fromRow?: number; toRow?: number; maxCol?: number } = {}): Hit | null {
  return findAll(ws, pattern, opts)[0] ?? null;
}

export function at(ws: Worksheet, row: number, col: number): Scalar {
  return cellValue(ws.getRow(row).getCell(col));
}

/** Eerste niet-lege waarde rechts van een labelcel, tot (niet tot en met) stopCol. */
export function valueRightOf(ws: Worksheet, row: number, labelCol: number, stopCol = 40): { value: Scalar; col: number } | null {
  const r: Row = ws.getRow(row);
  for (let c = labelCol + 1; c < stopCol; c++) {
    const v = cellValue(r.getCell(c));
    if (v !== null) return { value: v, col: c };
  }
  return null;
}

export function colName(col: number): string {
  let s = "";
  let n = col;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function addr(row: number, col: number): string {
  return `${colName(col)}${row}`;
}
