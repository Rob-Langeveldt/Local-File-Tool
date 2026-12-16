import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import type { ClientData } from "@/lib/import/schema";
import { fillPlaceholders, isEmptyDoc, toPlain, type Block, type Inline, type RichDoc } from "@/lib/texts/richtext";
import type { SectionDef, SectionGroup } from "@/lib/texts/sections";
import { abbreviationTable, buildTable, type TableModel } from "@/lib/texts/tables";
import { methodRows, ruleSetFor } from "@/lib/texts/methods";
import { APPENDICES, headingFor } from "./outline";
import { estimateBookmarkPages } from "./paginate";
import { BODY_PPR, esc, heading, HEADING_ABSTRACT, HEADING_NUM, para, PETROL_DARK, run, subheading, type RunOpts } from "./xml";

export type ChartImage = { kind: "legal" | "organisational"; mime: string; data: Uint8Array; width: number; height: number };

export type BuildInput = {
  data: ClientData;
  fiscalYear: number;
  groups: SectionGroup[];
  /** Tekst van een sectie (zoals in het dossier opgeslagen, of de bibliotheektekst), nog met invulvelden. */
  docFor: (def: SectionDef) => RichDoc;
  values: Record<string, string>;
  charts: ChartImage[];
};

const SKELETON = path.join(process.cwd(), "src/lib/word/skeleton");
const TEXT_WIDTH = 9173; // twips: A4 min marges sjabloon (11906 - 1673 - 1060)
const EMU_PER_TWIP = 635;

class Doc {
  footnotes: string[] = [];
  nums: string[] = [];
  rels: { id: string; target: string; data: Uint8Array }[] = [];
  private nextNum = 1000; // 900/901 zijn de vaste lijsten (genummerde opsomming, kopnummering)
  private nextDraw = 1;

  footnote(text: string): string {
    const id = this.footnotes.length + 2;
    this.footnotes.push(
      `<w:footnote w:id="${id}"><w:p><w:pPr><w:pStyle w:val="Voetnoottekst"/></w:pPr><w:r><w:rPr><w:rStyle w:val="Voetnootmarkering"/></w:rPr><w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> ${esc(text)}</w:t></w:r></w:p></w:footnote>`,
    );
    return `<w:r><w:rPr><w:rStyle w:val="Voetnootmarkering"/></w:rPr><w:footnoteReference w:id="${id}"/></w:r>`;
  }

  /** Nieuwe genummerde lijst die bij 1 begint. */
  orderedList(): number {
    const id = this.nextNum++;
    this.nums.push(`<w:num w:numId="${id}"><w:abstractNumId w:val="900"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`);
    return id;
  }

  image(img: ChartImage, maxWidthTwips = TEXT_WIDTH): string {
    const id = `rIdImg${this.rels.length + 1}`;
    const ext = img.mime === "image/jpeg" ? "jpeg" : img.mime === "image/gif" ? "gif" : "png";
    this.rels.push({ id, target: `media/chart${this.rels.length + 1}.${ext}`, data: img.data });
    const maxCx = maxWidthTwips * EMU_PER_TWIP;
    const ratio = img.height / img.width;
    const cx = Math.round(Math.min(maxCx, img.width * 9525));
    const cy = Math.round(Math.min(cx * ratio, 8_500_000));
    const cxf = Math.round(cy / ratio);
    const n = this.nextDraw++;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cxf}" cy="${cy}"/><wp:docPr id="${1000 + n}" name="Chart ${n}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="chart${n}.${ext}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cxf}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }
}

// ---------------------------------------------------------------- opgemaakte tekst

function inlines(doc: Doc, content: Inline[] | undefined, base: RunOpts = {}): string {
  return (content ?? [])
    .map((n) => {
      if (n.type === "hardBreak") return "<w:r><w:br/></w:r>";
      if (n.type === "footnote") return doc.footnote(n.attrs.text);
      const o: RunOpts = { ...base };
      for (const m of n.marks ?? []) o[m.type === "bold" ? "b" : m.type === "italic" ? "i" : "u"] = true;
      return run(n.text, o);
    })
    .join("");
}

const NUMBERED = /^(\d+(?:\.\d+)+)\.?\s+(.*)$/;

function blocks(doc: Doc, content: Block[], base: RunOpts = {}, pPr = BODY_PPR): string {
  const out: string[] = [];
  for (const b of content) {
    if (b.type === "paragraph") {
      if (!b.content?.length) continue;
      out.push(para(pPr, inlines(doc, b.content, base)));
    } else if (b.type === "heading") {
      const text = (b.content ?? []).map((n) => (n.type === "text" ? n.text : "")).join("").trim();
      const m = text.match(NUMBERED);
      const depth = m ? m[1].split(".").length : 0;
      if (m && depth === 2) out.push(heading(2, m[2]));
      else if (m && depth === 3) out.push(heading(3, m[2]));
      else out.push(subheading(m ? m[2] : text));
    } else {
      const ordered = b.type === "orderedList";
      const numId = ordered ? doc.orderedList() : 54;
      b.content.forEach((li, i) => {
        li.content.forEach((p, j) => {
          if (p.type !== "paragraph") {
            out.push(blocks(doc, [p], base, pPr));
            return;
          }
          const last = i === b.content.length - 1 && j === li.content.length - 1;
          const num = j === 0 ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${numId}"/></w:numPr>` : '<w:ind w:left="720"/>';
          out.push(para(`${num}<w:spacing w:before="0" w:after="${last ? 220 : 60}" w:line="240" w:lineRule="auto"/><w:jc w:val="both"/>`, inlines(doc, p.content, base)));
        });
      });
    }
  }
  return out.join("");
}

// ---------------------------------------------------------------- tabellen

type CellContent = string | RichDoc;
const BORDER = (sz = 4, color = PETROL_DARK) => `w:val="single" w:sz="${sz}" w:space="0" w:color="${color}"`;
const NIL = 'w:val="nil"';

/** Na een "/" mag Word de regel afbreken (zero-width space), zodat woorden niet midden in worden afgekapt. */
const breakable = (t: string) => t.replace(/\//g, "/\u200b");

type CellOpts = { fill?: string; head?: boolean; bold?: boolean; right?: boolean; center?: boolean; span?: number; borders?: string; color?: string; indent?: number; sz?: number; keepNext?: boolean };

function cell(doc: Doc, width: number, content: CellContent, o: CellOpts = {}): string {
  const color = o.color ?? (o.fill ? "FFFFFF" : o.head ? PETROL_DARK : "000000");
  const pPr = `${o.keepNext ? "<w:keepNext/>" : ""}<w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/>${o.indent ? `<w:ind w:left="${o.indent}"/>` : ""}${o.right ? '<w:jc w:val="right"/>' : o.center ? '<w:jc w:val="center"/>' : ""}`;
  const runOpts: RunOpts = { b: !!o.fill || o.head || o.bold, color, sz: o.sz ?? 18 };
  const body =
    typeof content === "string"
      ? para(pPr, run(breakable(content), runOpts))
      : blocks(doc, content.content, { sz: 18 }, `<w:spacing w:before="20" w:after="60" w:line="240" w:lineRule="auto"/><w:jc w:val="both"/>`) || para(pPr, "");
  const borders =
    o.borders ?? `<w:tcBorders><w:top ${BORDER(o.fill ? 8 : 4)}/><w:left ${BORDER()}/><w:bottom ${BORDER(o.head ? 8 : 4)}/><w:right ${BORDER()}/></w:tcBorders>`;
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ""}${borders}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ""}<w:vAlign w:val="center"/></w:tcPr>${body}</w:tc>`;
}

/** Benaderde breedte (twips) van tekst in Calibri 9 pt. */
const textWidth = (t: string, bold = false) => Math.ceil(t.length * (bold ? 100 : 92));
const PAD = 180; // celmarges links en rechts plus wat lucht

/**
 * Kolombreedtes: elke kolom minstens zo breed als het langste woord (afbreken mag
 * alleen bij spaties en na "/"), smalle kolommen (#, valuta, bedragen) blijven
 * smal, de rest van de ruimte gaat naar de tekstkolommen.
 */
function widths(t: { head: string[]; rows: CellContent[][]; numeric?: number[] }, cols: number): number[] {
  if (cols === 1) return [TEXT_WIDTH];
  const num = new Set(t.numeric ?? []);
  const texts = (c: number) => [t.head[c] ?? "", ...t.rows.map((r) => (typeof r[c] === "string" ? (r[c] as string) : toPlain(r[c] as RichDoc)))];
  const min: number[] = [];
  const want: number[] = [];
  for (let c = 0; c < cols; c++) {
    const all = texts(c);
    const words = all.flatMap((x, i) => x.split(/[\s]+|(?<=\/)/).map((w) => textWidth(w, i === 0)));
    min[c] = Math.max(...words, 250) + PAD;
    const longest = Math.max(...all.map((x, i) => textWidth(x, i === 0)));
    want[c] = Math.max(min[c], Math.min(longest + PAD, num.has(c) ? 2200 : 5200));
  }
  const total = want.reduce((a, b) => a + b, 0);
  let w: number[];
  if (total <= TEXT_WIDTH) {
    // Extra ruimte naar de kolommen met lange tekst (niet naar #, valuta of bedragen)
    const growable = want.map((x, c) => (!num.has(c) && x > 1200 ? x : 0));
    const g = growable.reduce((a, b) => a + b, 0) || 1;
    w = want.map((x, c) => x + Math.floor(((TEXT_WIDTH - total) * growable[c]) / g));
  } else {
    // Te weinig ruimte: alleen kolommen boven hun minimum inkrimpen
    const minTotal = min.reduce((a, b) => a + b, 0);
    if (minTotal >= TEXT_WIDTH) w = min.map((x) => Math.floor((x / minTotal) * TEXT_WIDTH));
    else {
      const slack = want.map((x, c) => x - min[c]);
      const sl = slack.reduce((a, b) => a + b, 0) || 1;
      w = want.map((x, c) => min[c] + Math.floor(((TEXT_WIDTH - minTotal) * slack[c]) / sl));
    }
  }
  w[w.length - 1] += TEXT_WIDTH - w.reduce((a, b) => a + b, 0);
  return w;
}

const TBL_PR = (extra = "") =>
  `<w:tblPr><w:tblW w:w="${TEXT_WIDTH}" w:type="dxa"/>${extra}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>`;
const tr = (cells: string, header = false, height?: number) =>
  `<w:tr><w:trPr>${header ? "<w:tblHeader/>" : ""}<w:cantSplit/>${height ? `<w:trHeight w:val="${height}" w:hRule="exact"/>` : ""}</w:trPr>${cells}</w:tr>`;

function captionOrGap(caption?: string) {
  return caption
    ? para('<w:pStyle w:val="Bijschrift"/><w:spacing w:before="60" w:after="220"/>', run(caption, { i: true, sz: 18 }))
    : para('<w:spacing w:before="0" w:after="160"/>', "");
}

/** Lijn tussen groepen regels (1,5 pt) en het maximum aantal regels dat bij elkaar op een pagina wordt gehouden. */
const GROUP_LINE = 12;
const KEEP_GROUP_ROWS = 35;

type TableSpec = { title?: string; head: string[]; rows: CellContent[][]; numeric?: number[]; boldRows?: number[]; spacerRows?: number[]; caption?: string; fillHead?: boolean; widths?: number[]; center?: number[]; groupStarts?: number[] };

function table(doc: Doc, t: TableSpec): string {
  const cols = Math.max(t.head.length, ...t.rows.map((r) => r.length), 1);
  const w = t.widths ?? widths({ ...t, rows: t.rows.filter((_, i) => !(t.spacerRows ?? []).includes(i)) }, cols);
  const center = new Set(t.center ?? []);
  const num = new Set(t.numeric ?? []);
  const bold = new Set(t.boldRows ?? []);
  const spacer = new Set(t.spacerRows ?? []);
  const starts = t.groupStarts?.length ? [...new Set([0, ...t.groupStarts])].sort((a, b) => a - b) : [];
  const group = (ri: number) => {
    if (!starts.length) return null;
    let k = 0;
    while (k + 1 < starts.length && starts[k + 1] <= ri) k++;
    const end = (starts[k + 1] ?? t.rows.length) - 1;
    return { first: ri === starts[k], last: ri === end, size: end - starts[k] + 1 };
  };
  const rows: string[] = [];
  if (t.title) rows.push(tr(cell(doc, TEXT_WIDTH, t.title, { fill: PETROL_DARK, span: cols }), true));
  if (t.head.length) rows.push(tr(t.head.map((h, i) => cell(doc, w[i], h, { fill: t.fillHead ? PETROL_DARK : undefined, head: !t.fillHead, right: num.has(i) })).join(""), true));
  t.rows.forEach((r, ri) => {
    if (spacer.has(ri)) {
      rows.push(tr(Array.from({ length: cols }, (_, i) => cell(doc, w[i], "")).join(""), false, 160));
      return;
    }
    // Groepen (bijv. alle regels van één transactie): dikkere lijn tussen de groepen en
    // een groep niet over twee pagina's laten breken, tenzij die langer is dan een pagina.
    const g = group(ri);
    const extra = g
      ? {
          borders: `<w:tcBorders><w:top ${BORDER(g.first && ri > 0 ? GROUP_LINE : 4)}/><w:left ${BORDER()}/><w:bottom ${BORDER(g.last && ri < t.rows.length - 1 ? GROUP_LINE : 4)}/><w:right ${BORDER()}/></w:tcBorders>`,
          keepNext: !g.last && g.size <= KEEP_GROUP_ROWS,
        }
      : {};
    rows.push(tr(Array.from({ length: cols }, (_, i) => cell(doc, w[i], r[i] ?? "", { bold: bold.has(ri), right: num.has(i), center: center.has(i), ...extra })).join("")));
  });
  return `<w:tbl>${TBL_PR()}<w:tblGrid>${w.map((x) => `<w:gridCol w:w="${x}"/>`).join("")}</w:tblGrid>${rows.join("")}</w:tbl>` + captionOrGap(t.caption);
}

const STATEMENT_HEAD_FILL = "009999";

/**
 * Jaarcijfers zoals in het voorbeeld van Rob: donkere titelbalk, lichtere kop
 * (boekjaar, valuta, omschrijving), daaronder geen lijnen tussen de regels,
 * witregels tussen de blokken, streep onder de laatste post vóór een subtotaal
 * en de uitkomsten (net result, operating margin) omkaderd.
 */
function statementTable(doc: Doc, m: TableModel): string {
  const w = [TEXT_WIDTH - 2300, 2300];
  const outer = BORDER(8);
  const header = m.headerRows ?? 0;
  const bold = new Set(m.boldRows ?? []);
  const spacer = new Set(m.spacerRows ?? []);
  const under = new Set(m.underlineRows ?? []);
  const boxed = new Set(m.boxedRows ?? []);
  const last = m.rows.length - 1;
  const rows: string[] = [];
  rows.push(tr(cell(doc, TEXT_WIDTH, m.title, { fill: PETROL_DARK, span: 2, sz: 22, borders: `<w:tcBorders><w:top ${outer}/><w:left ${outer}/><w:bottom ${NIL}/><w:right ${outer}/></w:tcBorders>` }), true));
  m.rows.forEach((r, ri) => {
    const isHead = ri < header;
    const bottom = ri === last ? `<w:bottom ${outer}/>` : `<w:bottom ${NIL}/>`;
    const labelBorders = `<w:tcBorders><w:top ${NIL}/><w:left ${outer}/>${bottom}<w:right ${NIL}/></w:tcBorders>`;
    let valueBorders = `<w:tcBorders><w:top ${NIL}/><w:left ${NIL}/>${bottom}<w:right ${outer}/></w:tcBorders>`;
    const fill = isHead ? STATEMENT_HEAD_FILL : undefined;
    if (spacer.has(ri)) {
      rows.push(tr(cell(doc, w[0], "", { borders: labelBorders }) + cell(doc, w[1], "", { borders: valueBorders }), false, 200));
      return;
    }
    if (under.has(ri)) valueBorders = `<w:tcBorders><w:top ${NIL}/><w:left ${NIL}/><w:bottom ${BORDER(6, "000000")}/><w:right ${outer}/></w:tcBorders>`;
    if (boxed.has(ri)) valueBorders = `<w:tcBorders><w:top ${BORDER(8)}/><w:left ${BORDER(8)}/><w:bottom ${BORDER(8)}/><w:right ${BORDER(8)}/></w:tcBorders>`;
    const o = { fill, bold: bold.has(ri), color: isHead ? "FFFFFF" : "000000", sz: 18 };
    rows.push(
      tr(
        cell(doc, w[0], r[0] ?? "", { ...o, indent: 567, borders: labelBorders }) + cell(doc, w[1], r[1] ?? "", { ...o, right: true, borders: valueBorders }),
        isHead,
      ),
    );
  });
  return `<w:tbl>${TBL_PR()}<w:tblGrid>${w.map((x) => `<w:gridCol w:w="${x}"/>`).join("")}</w:tblGrid>${rows.join("")}</w:tbl>` + captionOrGap(m.caption);
}

function modelTable(doc: Doc, m: TableModel, fillHead = false): string {
  if (m.note) return para(BODY_PPR, run(m.note));
  if (!m.rows.length) return para(BODY_PPR, run(`[${m.title}: no data in the client data sheet]`, { highlight: true }));
  if (m.style === "statement") return statementTable(doc, m);
  return table(doc, { title: fillHead ? undefined : m.title, head: m.head, rows: m.rows, numeric: m.numeric, boldRows: m.boldRows, spacerRows: m.spacerRows, caption: m.caption, fillHead, groupStarts: m.groupStarts });
}

// ---------------------------------------------------------------- opbouw

function placeholder(title: string) {
  return para(BODY_PPR, run(`[To be completed: ${title}]`, { highlight: true }));
}

function sectionTables(doc: Doc, input: BuildInput, def: SectionDef): string {
  return (def.tables ?? [])
    .map((ref) => {
      if (ref.kind === "legal_chart" || ref.kind === "org_chart") {
        const kind = ref.kind === "legal_chart" ? "legal" : "organisational";
        const imgs = input.charts.filter((c) => c.kind === kind);
        if (!imgs.length) return placeholder(kind === "legal" ? "legal structure chart (tab Charts of the client data sheet)" : "local organisation chart (tab Charts of the client data sheet)");
        // Geen bijschriften bij figuren (Rob, 15 dec)
        return imgs.map((img) => para('<w:spacing w:after="220"/><w:jc w:val="center"/>', doc.image(img))).join("");
      }
      const m = buildTable(input.data, ref);
      return m ? modelTable(doc, m) : "";
    })
    .join("");
}

function headingsXml(def: SectionDef, fill: (s: string) => string): string {
  const h = headingFor(def.key);
  if (!h) return "";
  return (h.h1 ? heading(1, fill(h.h1)) : "") + (h.h2 ? heading(2, fill(h.h2)) : "") + (h.h3 ? heading(3, fill(h.h3)) : "") + (h.sub ? subheading(fill(h.sub)) : "");
}

function considerationsTable(doc: Doc, input: BuildInput, group: SectionGroup, values: Record<string, string>): string {
  const ic = input.data.icTransactions.find((t) => `ic:${t.key}` === group.id);
  const set = ruleSetFor(ic?.tpMethod);
  if (!ic || !set) return "";
  const rows: CellContent[][] = [];
  const bold: number[] = [];
  for (const r of methodRows(set)) {
    const def = group.sections.find((s) => s.key === `${group.id}.method.${r.row}`);
    if (!def) continue;
    const selected = r.row === set || (set.endsWith("_cup") && r.row === "cup") || (set === "cplm" && r.row === "cplm");
    if (selected) bold.push(rows.length);
    rows.push([selected ? "\u2713" : "", r.label, fillPlaceholders(input.docFor(def), { ...values, ...(def.values ?? {}) })]);
  }
  return table(doc, { title: `Considerations transfer pricing methods: ${ic.name ?? `transaction ${ic.number}`}`, head: ["Selected", "TP method", "Consideration"], rows, boldRows: bold, widths: [900, 1300, TEXT_WIDTH - 2200], center: [0] });
}

function sectionXml(doc: Doc, input: BuildInput, group: SectionGroup, def: SectionDef): string {
  const values = { ...input.values, ...(def.values ?? {}) };
  const fill = (s: string) => s.replace(/\{([a-z_]+)\}/g, (m, k: string) => values[k] ?? m);
  if (def.kind === "A") return sectionTables(doc, input, def);
  if (/\.method\.(cup|rpm|cplm|psm|tnmm|others)$/.test(def.key)) {
    // De overwegingen per methode komen samen in één tabel, direct na de eerste rij.
    const first = group.sections.find((s) => /\.method\.(cup|rpm|cplm|psm|tnmm|others)$/.test(s.key));
    return first?.key === def.key ? considerationsTable(doc, input, group, input.values) : "";
  }
  const raw = input.docFor(def);
  const empty = isEmptyDoc(raw);
  if (def.kind === "H" && empty && def.optional) return "";
  const text = empty ? (def.kind === "H" ? placeholder(def.title) : "") : blocks(doc, fillPlaceholders(raw, values).content);
  const tables = sectionTables(doc, input, def);
  return headingsXml(def, fill) + (def.tablesFirst ? tables + text : text + tables);
}

const TOC_TITLE = () =>
  para('<w:keepNext/><w:spacing w:after="500" w:line="240" w:lineRule="auto"/>', run("Table of Contents", { b: true, color: "008080", sz: 46 }));

/**
 * Inhoudsopgave, vooraf gevuld met alle koppen (nummer, tekst, verwijzing) en met
 * geschatte paginanummers (paginate.ts), zodat er altijd nummers staan, ook als
 * Word de velden niet bijwerkt (bv. beveiligde weergave). Het TOC-veld is als
 * "dirty" gemarkeerd zodat Word het bij openen opnieuw opbouwt met exacte nummers. Omdat de inhoudsopgave
 * al zijn definitieve lengte heeft, verschuift de rest van het document daarbij
 * niet meer en kloppen de nummers in één keer. Een lege inhoudsopgave groeide eerst
 * van één regel naar enkele pagina's, waardoor alle nummers daarna één of meer
 * pagina's te laag waren.
 */
/** Het voorblad (vast uit het sjabloon) beslaat twee pagina's; de inhoudsopgave begint op pagina 3. */
const TOC_FIRST_PAGE = 3;

export function tocWithEntries(body: string[], from: number): string {
  const counters = [0, 0, 0];
  const entries: string[] = [];
  let id = 9000;
  const paraRe = /<w:p(?=[\s>])[^>]*>[\s\S]*?<\/w:p>/g;
  for (let i = from; i < body.length; i++) {
    body[i] = body[i].replace(paraRe, (p) => {
      const lvl = /<w:outlineLvl w:val="([0-2])"\/>/.exec(p);
      if (!lvl || p.includes("<w:tbl")) return p;
      const level = Number(lvl[1]);
      const text = [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("").trim();
      if (!text) return p;
      let num = "";
      const n = /<w:ilvl w:val="(\d)"\/><w:numId w:val="901"\/>/.exec(p);
      if (n) {
        const l = Number(n[1]);
        counters[l]++;
        for (let k = l + 1; k < 3; k++) counters[k] = 0;
        num = counters.slice(0, l + 1).join(".") + ".";
      }
      const name = `_TocLF${++id}`;
      const style = `Inhopg${level + 1}`;
      const tabs = `<w:tabs><w:tab w:val="left" w:pos="${TOC_STYLES[style].left}"/><w:tab w:val="right" w:leader="dot" w:pos="${TEXT_WIDTH}"/></w:tabs>`;
      entries.push(
        `<w:p><w:pPr><w:pStyle w:val="${style}"/>${tabs}<w:rPr><w:noProof/></w:rPr></w:pPr>${entries.length === 0 ? "%%TOC_BEGIN%%" : ""}` +
          `<w:hyperlink w:anchor="${name}" w:history="1">` +
          (num ? `<w:r><w:rPr><w:noProof/></w:rPr><w:t>${num}</w:t></w:r><w:r><w:rPr><w:noProof/></w:rPr><w:tab/></w:r>` : "") +
          `<w:r><w:rPr><w:noProof/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r><w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:tab/></w:r>` +
          `<w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:instrText xml:space="preserve"> PAGEREF ${name} \\h </w:instrText></w:r>` +
          `<w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:t>%%PG:${name}%%</w:t></w:r><w:r><w:rPr><w:noProof/><w:webHidden/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>` +
          `</w:hyperlink></w:p>`,
      );
      return p.replace(/(<\/w:pPr>)/, `$1<w:bookmarkStart w:id="${id}" w:name="${name}"/>`).replace(/<\/w:p>$/, `<w:bookmarkEnd w:id="${id}"/></w:p>`);
    });
  }
  const begin =
    '<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>';
  const end = '<w:p><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>';
  if (!entries.length) return TOC_TITLE() + `<w:p>${begin}<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`;
  entries[0] = entries[0].replace("%%TOC_BEGIN%%", begin);
  return TOC_TITLE() + entries.join("") + end;
}

/**
 * Opmaak inhoudsopgave: hoofdstukken twee punten groter en vet in petrol,
 * subhoofdstukken ingesprongen, paginanummers rechts met puntjes.
 */
const TOC_STYLES: Record<string, { sz: number; b: boolean; color?: string; left: number; hanging: number; before: number; after: number }> = {
  Inhopg1: { sz: 26, b: true, color: "008080", left: 567, hanging: 567, before: 160, after: 60 },
  Inhopg2: { sz: 22, b: false, left: 1134, hanging: 567, before: 0, after: 40 },
  Inhopg3: { sz: 20, b: false, left: 1985, hanging: 851, before: 0, after: 20 },
};

function withTocStyles(styles: string): string {
  let out = styles;
  for (const [id, t] of Object.entries(TOC_STYLES)) {
    const n = id.slice(-1);
    const style =
      `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="toc ${n}"/><w:basedOn w:val="Standaard"/><w:next w:val="Standaard"/><w:uiPriority w:val="39"/><w:unhideWhenUsed/>` +
      `<w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${TEXT_WIDTH}"/></w:tabs><w:spacing w:before="${t.before}" w:after="${t.after}" w:line="240" w:lineRule="auto"/><w:ind w:left="${t.left}" w:right="567" w:hanging="${t.hanging}"/></w:pPr>` +
      `<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${t.b ? "<w:b/><w:bCs/>" : ""}${t.color ? `<w:color w:val="${t.color}"/>` : ""}<w:sz w:val="${t.sz}"/><w:szCs w:val="${t.sz}"/></w:rPr></w:style>`;
    const re = new RegExp(`<w:style [^>]*w:styleId="${id}"[^>]*>[\\s\\S]*?</w:style>`);
    out = re.test(out) ? out.replace(re, style) : out.replace("</w:styles>", `${style}</w:styles>`);
  }
  return out;
}

export async function buildDocx(input: BuildInput): Promise<Uint8Array> {
  const read = (p: string) => readFile(path.join(SKELETON, p));
  const readText = async (p: string) => (await read(p)).toString("utf8");
  const doc = new Doc();
  const v = input.values;

  const cover = (await readText("word/cover.xml"))
    .replace(/\{\{Client_name\}\}/g, esc(v.klantnaam ?? ""))
    .replace(/\{\{Financial_Year\}\}/g, esc(String(input.fiscalYear)));

  const body: string[] = [cover];
  // Inhoudsopgave op een eigen pagina; de kop zelf krijgt geen nummer
  body.push('<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:after="0"/></w:pPr></w:p>');
  const tocAt = body.length;
  body.push(""); // inhoudsopgave, gevuld zodra alle koppen bekend zijn

  let abbrAt = -1;
  let icHeadingDone = false;
  let icCount = 0;
  for (const group of input.groups) {
    if (group.id === "front") {
      body.push(
        para(
          '<w:keepNext/><w:pageBreakBefore/><w:tabs><w:tab w:val="left" w:pos="851"/></w:tabs><w:spacing w:before="280" w:after="140" w:line="240" w:lineRule="auto"/>',
          run("Abbreviations", { b: true, color: PETROL_DARK, sz: 36 }),
        ),
      );
      abbrAt = body.length;
      body.push(""); // wordt na de opbouw gevuld met de afkortingen die in het document voorkomen
      continue;
    }
    if (group.id.startsWith("ic:") || group.id.startsWith("ft:")) {
      if (!icHeadingDone) {
        body.push(heading(2, "Intercompany transactions"));
        icHeadingDone = true;
      }
      if (group.id.startsWith("ic:")) {
        const t = input.data.icTransactions.find((x) => `ic:${x.key}` === group.id)!;
        icCount++;
        body.push(heading(3, `Transaction ${t.number}: ${t.name ?? ""}`.trim()));
      } else {
        const t = input.data.financialTransactions.find((x) => `ft:cat-${x.category.toLowerCase()}` === group.id)!;
        body.push(heading(3, `Financial Transaction ${t.category}: ${t.categoryName ?? t.category}`));
      }
    }
    for (const def of group.sections) body.push(sectionXml(doc, input, group, def));
  }
  void icCount;

  // Bijlagen: alleen koppen, de inhoud voeg je in Word toe
  body.push(heading(1, "Appendices"));
  for (const a of APPENDICES) {
    body.push(para('<w:keepNext/><w:pageBreakBefore/><w:spacing w:before="0" w:after="300"/><w:outlineLvl w:val="1"/>', run(a, { b: true, color: "008080", sz: 36 })));
    body.push(para(BODY_PPR, run(`[Insert ${a.split(": ")[1].toLowerCase()}]`, { highlight: true })));
  }

  if (abbrAt >= 0) {
    const text = [...body.slice(abbrAt + 1), ...doc.footnotes]
      .join("")
      .match(/<w:t[^>]*>[^<]*/g)
      ?.map((t) => t.replace(/^<w:t[^>]*>/, "").replace(/\u200b/g, ""))
      .join(" ")
      .replace(/&amp;/g, "&");
    body[abbrAt] = modelTable(doc, abbreviationTable(input.data, text ?? ""), true);
  }

  const open = await readText("word/document-open.xml");
  const sect = await readText("word/sectPr.xml");
  body[tocAt] = tocWithEntries(body, tocAt + 1);
  // Paginanummers in de inhoudsopgave vooraf invullen met een schatting; Word zet bij bijwerken de exacte nummers
  const estimated = estimateBookmarkPages(body.slice(tocAt).join(""), TOC_FIRST_PAGE);
  body[tocAt] = body[tocAt].replace(/%%PG:([^%]+)%%/g, (_, name: string) => String(estimated.get(name) ?? ""));
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${open}<w:body>${body.join("")}${sect}</w:body></w:document>`;

  // Voetnoten, nummering en relaties aanvullen
  const footnotes = (await readText("word/footnotes.xml")).replace("</w:footnotes>", `${doc.footnotes.join("")}</w:footnotes>`);
  const orderedAbstract =
    '<w:abstractNum w:abstractNumId="900"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>';
  let numbering = await readText("word/numbering.xml");
  const firstNum = numbering.indexOf("<w:num ");
  numbering = numbering.slice(0, firstNum) + orderedAbstract + HEADING_ABSTRACT + numbering.slice(firstNum);
  // Nieuwe w:num-elementen na de bestaande, maar vóór numIdMacAtCleanup (volgorde volgens het schema)
  const cleanup = numbering.indexOf("<w:numIdMacAtCleanup");
  const numsAt = cleanup >= 0 ? cleanup : numbering.indexOf("</w:numbering>");
  numbering = numbering.slice(0, numsAt) + HEADING_NUM + doc.nums.join("") + numbering.slice(numsAt);
  const rels = (await readText("word/_rels/document.xml.rels")).replace(
    "</Relationships>",
    doc.rels.map((r) => `<Relationship Id="${r.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${r.target}"/>`).join("") + "</Relationships>",
  );

  const zip = new JSZip();
  // Geen aparte mapregels in het zip-bestand (die geven problemen bij openen via SharePoint/OneDrive)
  const add = (name: string, data: string | Uint8Array) => zip.file(name, data, { createFolders: false });
  add(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/webSettings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.webSettings+xml"/><Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/><Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/><Override PartName="/word/endnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.endnotes+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`,
  );
  add(
    "_rels/.rels",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>',
  );
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  add(
    "docProps/core.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(`Local File ${v.klantnaam ?? ""} ${input.fiscalYear}`.trim())}</dc:title><dc:creator>Borgen Tax</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`,
  );
  add(
    "docProps/app.xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office Word</Application></Properties>',
  );
  add("word/document.xml", documentXml);
  add("word/footnotes.xml", footnotes);
  add("word/numbering.xml", numbering);
  add("word/_rels/document.xml.rels", rels);
  add("word/styles.xml", withTocStyles(await readText("word/styles.xml")));
  for (const p of ["word/settings.xml", "word/webSettings.xml", "word/fontTable.xml", "word/theme/theme1.xml", "word/footer1.xml", "word/_rels/footer1.xml.rels", "word/endnotes.xml", "word/media/image1.png", "word/media/image2.png", "word/media/image40.png", "word/media/logo_borgen.png"]) {
    add(p, await read(p));
  }
  for (const r of doc.rels) add(`word/${r.target}`, r.data);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
