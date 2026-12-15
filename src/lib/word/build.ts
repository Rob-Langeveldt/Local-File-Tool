import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import type { ClientData } from "@/lib/import/schema";
import { fillPlaceholders, isEmptyDoc, type Block, type Inline, type RichDoc } from "@/lib/texts/richtext";
import type { SectionDef, SectionGroup } from "@/lib/texts/sections";
import { buildTable, type TableModel } from "@/lib/texts/tables";
import { methodRows, ruleSetFor } from "@/lib/texts/methods";
import { APPENDICES, headingFor } from "./outline";
import { BODY_PPR, esc, heading, para, PETROL_DARK, rPr, run, subheading, type RunOpts } from "./xml";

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
  private nextNum = 900;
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
const BORDER = (sz = 4) => `w:val="single" w:sz="${sz}" w:space="0" w:color="${PETROL_DARK}"`;

function cell(doc: Doc, width: number, content: CellContent, o: { fill?: boolean; head?: boolean; bold?: boolean; right?: boolean; span?: number } = {}): string {
  const color = o.fill ? "FFFFFF" : o.head ? PETROL_DARK : "000000";
  const pPr = `<w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/>${o.right ? '<w:jc w:val="right"/>' : ""}`;
  const runOpts: RunOpts = { b: o.fill || o.head || o.bold, color, sz: 18 };
  const body =
    typeof content === "string"
      ? para(pPr, run(content, runOpts))
      : blocks(doc, content.content, { sz: 18 }, `<w:spacing w:before="20" w:after="60" w:line="240" w:lineRule="auto"/><w:jc w:val="both"/>`) || para(pPr, "");
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${o.span ? `<w:gridSpan w:val="${o.span}"/>` : ""}<w:tcBorders><w:top ${BORDER(o.fill ? 8 : 4)}/><w:left ${BORDER()}/><w:bottom ${BORDER(o.head ? 8 : 4)}/><w:right ${BORDER()}/></w:tcBorders>${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${PETROL_DARK}"/>` : ""}<w:vAlign w:val="center"/></w:tcPr>${body}</w:tc>`;
}

function widths(t: { head: string[]; rows: CellContent[][]; numeric?: number[] }, cols: number): number[] {
  if (cols === 1) return [TEXT_WIDTH];
  const num = new Set(t.numeric ?? []);
  const weight = Array.from({ length: cols }, (_, c) => {
    if (num.has(c)) return 1.2;
    const lens = [t.head[c] ?? "", ...t.rows.map((r) => (typeof r[c] === "string" ? (r[c] as string) : "x".repeat(200)))].map((s) => s.length);
    const avg = lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length);
    return Math.min(4, Math.max(0.5, avg / 12));
  });
  const total = weight.reduce((a, b) => a + b, 0);
  const w = weight.map((x) => Math.round((x / total) * TEXT_WIDTH));
  w[w.length - 1] += TEXT_WIDTH - w.reduce((a, b) => a + b, 0);
  return w;
}

function table(doc: Doc, t: { title?: string; head: string[]; rows: CellContent[][]; numeric?: number[]; boldRows?: number[]; caption?: string; fillHead?: boolean }): string {
  const cols = Math.max(t.head.length, ...t.rows.map((r) => r.length), 1);
  const w = widths(t, cols);
  const num = new Set(t.numeric ?? []);
  const bold = new Set(t.boldRows ?? []);
  const rows: string[] = [];
  const tr = (cells: string, header = false) => `<w:tr><w:trPr>${header ? "<w:tblHeader/>" : ""}<w:cantSplit/></w:trPr>${cells}</w:tr>`;
  if (t.title) rows.push(tr(cell(doc, TEXT_WIDTH, t.title, { fill: true, span: cols }), true));
  if (t.head.length) rows.push(tr(t.head.map((h, i) => cell(doc, w[i], h, { fill: t.fillHead, head: !t.fillHead, right: num.has(i) })).join(""), true));
  t.rows.forEach((r, ri) => {
    rows.push(tr(Array.from({ length: cols }, (_, i) => cell(doc, w[i], r[i] ?? "", { bold: bold.has(ri) || (!t.head.length && i === 0 && false), right: num.has(i) })).join("")));
  });
  const tbl = `<w:tbl><w:tblPr><w:tblW w:w="${TEXT_WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${w.map((x) => `<w:gridCol w:w="${x}"/>`).join("")}</w:tblGrid>${rows.join("")}</w:tbl>`;
  const after = t.caption
    ? para('<w:pStyle w:val="Bijschrift"/><w:spacing w:before="60" w:after="220"/>', run(t.caption, { i: true, sz: 18 }))
    : para('<w:spacing w:before="0" w:after="160"/>', "");
  return tbl + after;
}

function modelTable(doc: Doc, m: TableModel, fillHead = false): string {
  if (m.note) return para(BODY_PPR, run(m.note));
  if (!m.rows.length) return para(BODY_PPR, run(`[${m.title}: no data in the client data sheet]`, { highlight: true }));
  return table(doc, { title: fillHead ? undefined : m.title, head: m.head, rows: m.rows, numeric: m.numeric, boldRows: m.boldRows, caption: m.caption, fillHead });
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
        const caption = kind === "organisational" ? "Figure 3: local organisational chart" : undefined;
        if (!imgs.length) return placeholder(kind === "legal" ? "legal structure chart (tab Charts of the client data sheet)" : "local organisation chart (tab Charts of the client data sheet)");
        return (
          imgs.map((img) => para('<w:spacing w:after="120"/><w:jc w:val="center"/>', doc.image(img))).join("") +
          (caption ? para('<w:pStyle w:val="Bijschrift"/><w:spacing w:after="220"/>', run(caption, { i: true, sz: 18 })) : "")
        );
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
    rows.push([selected ? "Selected" : "", r.label, fillPlaceholders(input.docFor(def), { ...values, ...(def.values ?? {}) })]);
  }
  return table(doc, { title: `Considerations transfer pricing methods: ${ic.name ?? `transaction ${ic.number}`}`, head: ["Selected method", "TP method", "Consideration"], rows, boldRows: bold });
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

function tocXml(): string {
  const title = para(
    '<w:keepNext/><w:spacing w:after="500" w:line="240" w:lineRule="auto"/>',
    run("Table of Contents", { b: true, color: "008080", sz: 46 }),
  );
  const field =
    `<w:p><w:pPr><w:pStyle w:val="Inhopg1"/></w:pPr><w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>` +
    `<w:r>${rPr({ i: true, color: "808080" })}<w:t xml:space="preserve">The table of contents is generated when the document is opened in Word (choose &quot;Yes&quot; when Word asks to update fields, or right-click here and choose Update Field).</w:t></w:r>` +
    `<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`;
  return title + field;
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
  body.push(tocXml());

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
      const abbr = buildTable(input.data, { kind: "abbreviations" });
      if (abbr) body.push(modelTable(doc, abbr, true));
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
        const t = input.data.financialTransactions.find((x) => `ft:${x.key}` === group.id)!;
        body.push(heading(3, `Financial Transaction ${t.code}: ${t.categoryName ?? t.category}`));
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

  const open = await readText("word/document-open.xml");
  const sect = await readText("word/sectPr.xml");
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${open}<w:body>${body.join("")}${sect}</w:body></w:document>`;

  // Voetnoten, nummering en relaties aanvullen
  const footnotes = (await readText("word/footnotes.xml")).replace("</w:footnotes>", `${doc.footnotes.join("")}</w:footnotes>`);
  const orderedAbstract =
    '<w:abstractNum w:abstractNumId="900"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>';
  let numbering = await readText("word/numbering.xml");
  const firstNum = numbering.indexOf("<w:num ");
  numbering = numbering.slice(0, firstNum) + orderedAbstract + numbering.slice(firstNum);
  // Nieuwe w:num-elementen na de bestaande, maar vóór numIdMacAtCleanup (volgorde volgens het schema)
  const cleanup = numbering.indexOf("<w:numIdMacAtCleanup");
  const numsAt = cleanup >= 0 ? cleanup : numbering.indexOf("</w:numbering>");
  numbering = numbering.slice(0, numsAt) + doc.nums.join("") + numbering.slice(numsAt);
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
  for (const p of ["word/styles.xml", "word/settings.xml", "word/webSettings.xml", "word/fontTable.xml", "word/theme/theme1.xml", "word/footer1.xml", "word/_rels/footer1.xml.rels", "word/endnotes.xml", "word/media/image1.png", "word/media/image2.png", "word/media/image40.png"]) {
    add(p, await read(p));
  }
  for (const r of doc.rels) add(`word/${r.target}`, r.data);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
