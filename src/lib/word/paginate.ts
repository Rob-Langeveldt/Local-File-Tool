/**
 * Schatting van het paginanummer van elke kop, zodat de inhoudsopgave al
 * paginanummers toont voordat Word de velden bijwerkt.
 *
 * Achtergrond: Word werkt de inhoudsopgave bij het openen niet altijd bij
 * (bijvoorbeeld bij een gedownload bestand in de beveiligde weergave). Zonder
 * vooraf ingevulde nummers blijft de inhoudsopgave dan leeg. Dit model rekent
 * de opmaak van het document grof na (regelhoogtes, alinea-afstanden, tabellen,
 * afbeeldingen, voetnoten en paginascheidingen). Het is een schatting: Word
 * zelf blijft leidend en zet bij "Velden bijwerken" de exacte nummers.
 *
 * Gekalibreerd op de opmaak van LibreOffice voor het dummydossier.
 */

const PAGE_HEIGHT = 16838 - 1418 - 1418; // A4 min boven- en ondermarge (twips)
const TEXT_WIDTH = 9173;
/** Gemiddelde tekenbreedte van Calibri als fractie van de korpsgrootte. */
const CHAR_EM = 0.47;
/** Regelhoogte van Calibri als fractie van de korpsgrootte. */
const LINE_EM = 1.26;
const FOOTNOTE_HEIGHT = 380;
const FOOTNOTE_SEPARATOR = 300;

type Para = { kind: "p"; xml: string };
type Table = { kind: "tbl"; xml: string };
type Block = Para | Table;

/** Splitst de body-XML in alinea's en tabellen op het hoogste niveau. */
export function topLevelBlocks(xml: string): Block[] {
  const out: Block[] = [];
  const re = /<w:(p|tbl)(?=[\s>])[^>]*?(\/?)>|<\/w:(p|tbl)>/g;
  let depth = 0;
  let start = -1;
  let kind: "p" | "tbl" = "p";
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    if (m[1]) {
      if (m[2] === "/") {
        if (depth === 0) out.push({ kind: m[1] as "p" | "tbl", xml: m[0] });
        continue;
      }
      if (depth === 0) {
        start = m.index;
        kind = m[1] as "p" | "tbl";
      }
      depth++;
    } else {
      depth--;
      if (depth === 0 && start >= 0) {
        out.push({ kind, xml: xml.slice(start, re.lastIndex) } as Block);
        start = -1;
      }
    }
  }
  return out;
}

const num = (re: RegExp, s: string, d: number) => {
  const m = re.exec(s);
  return m ? Number(m[1]) : d;
};

type Metrics = { before: number; after: number; lines: number; lineHeight: number; keepNext: boolean; breakBefore: boolean; fixed: number; footnotes: number };

function paraMetrics(p: string, width: number): Metrics {
  const pPr = /<w:pPr>([\s\S]*?)<\/w:pPr>/.exec(p)?.[1] ?? "";
  const pPrOwn = pPr.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, "");
  const spacing = /<w:spacing [^>]*\/>/.exec(pPrOwn)?.[0] ?? "";
  const before = num(/w:before="(\d+)"/, spacing, 0);
  const after = num(/w:after="(\d+)"/, spacing, 0);
  const line = num(/w:line="(\d+)"/, spacing, 240);
  const rule = /w:lineRule="(\w+)"/.exec(spacing)?.[1] ?? "atLeast";
  const sizes = [...p.matchAll(/<w:r>[\s\S]*?<w:sz w:val="(\d+)"\/>/g)].map((m) => Number(m[1]));
  const sz = sizes.length ? Math.max(...sizes) : num(/<w:sz w:val="(\d+)"\/>/, pPr, 18);
  const natural = (sz / 2) * 20 * LINE_EM;
  const lineHeight = rule === "exact" ? line : rule === "auto" ? (natural * line) / 240 : Math.max(natural, line);
  const left = num(/<w:ind [^>]*w:left="(\d+)"/, pPrOwn, 0);
  const right = num(/<w:ind [^>]*w:right="(\d+)"/, pPrOwn, 0);
  const avail = Math.max(1000, width - left - right);
  const perLine = avail / ((sz / 2) * 20 * CHAR_EM);
  // Tekst per regel; expliciete regeleinden (w:br zonder type) beginnen een nieuwe regel
  const segments = p
    .replace(/<w:footnoteReference[^>]*\/>/g, "")
    .split(/<w:br\/>|<w:br w:type="textWrapping"\/>|<w:cr\/>/);
  let lines = 0;
  for (const seg of segments) {
    const text = [...seg.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
    const tabs = (seg.match(/<w:tab\/>/g) ?? []).length;
    const chars = text.length + tabs * 4;
    lines += Math.max(1, Math.ceil(chars / perLine));
  }
  // Afbeeldingen (inline): hoogte uit wp:extent
  let fixed = 0;
  for (const m of p.matchAll(/<wp:inline[\s\S]*?<wp:extent cx="\d+" cy="(\d+)"/g)) fixed += Number(m[1]) / 635;
  if (fixed > 0 && !/<w:t(?:\s[^>]*)?>[^<]+<\/w:t>/.test(p)) lines = 0;
  return {
    before,
    after,
    lines,
    lineHeight,
    keepNext: /<w:keepNext\/>/.test(pPrOwn),
    breakBefore: /<w:pageBreakBefore\/>/.test(pPrOwn) || /<w:br w:type="page"\/>/.test(p.split("<w:t")[0]),
    fixed,
    footnotes: (p.match(/<w:footnoteReference/g) ?? []).length,
  };
}

function paraHeight(m: Metrics) {
  return m.before + m.lines * m.lineHeight + m.fixed + m.after;
}

function rowHeight(tr: string, grid: number[]): number {
  let h = 0;
  let col = 0;
  for (const tc of tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) ?? []) {
    const span = num(/<w:gridSpan w:val="(\d+)"\/>/, tc, 1);
    const width = num(/<w:tcW w:w="(\d+)"/, tc, grid.slice(col, col + span).reduce((a, b) => a + b, 0)) - 140;
    col += span;
    let ch = 0;
    for (const b of topLevelBlocks(tc.replace(/^<w:tc>|<\/w:tc>$/g, ""))) if (b.kind === "p") ch += paraHeight(paraMetrics(b.xml, width));
    h = Math.max(h, ch);
  }
  const fixedH = /<w:trHeight w:val="(\d+)"(?: w:hRule="(\w+)")?/.exec(tr);
  if (fixedH) h = fixedH[2] === "exact" ? Number(fixedH[1]) : Math.max(h, Number(fixedH[1]));
  return h + 20;
}

/**
 * Geeft per bladwijzer (naam -> paginanummer) de geschatte pagina. De body
 * begint op pagina firstPage (het voorblad wordt niet nagerekend).
 */
export function estimateBookmarkPages(bodyXml: string, firstPage = 1): Map<string, number> {
  const pages = new Map<string, number>();
  let page = firstPage;
  let used = 0;
  let footnotesOnPage = 0;
  const newPage = () => {
    page++;
    used = 0;
    footnotesOnPage = 0;
  };
  const room = () => PAGE_HEIGHT - used - (footnotesOnPage ? FOOTNOTE_SEPARATOR + footnotesOnPage * FOOTNOTE_HEIGHT : 0);
  const blocks = topLevelBlocks(bodyXml);
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === "p") {
      const m = paraMetrics(b.xml, TEXT_WIDTH);
      if (m.breakBefore && used > 0) newPage();
      let h = paraHeight(m);
      // Kop die bij de volgende alinea moet blijven: ruimte voor kop plus twee regels
      let need = h;
      if (m.keepNext && i + 1 < blocks.length) {
        const nb = blocks[i + 1];
        if (nb.kind === "p") {
          const nm = paraMetrics(nb.xml, TEXT_WIDTH);
          need += nm.before + Math.min(2, nm.lines) * nm.lineHeight + nm.fixed;
        } else need += 900;
      }
      const fnNeed = m.footnotes ? (footnotesOnPage ? 0 : FOOTNOTE_SEPARATOR) + m.footnotes * FOOTNOTE_HEIGHT : 0;
      if (need + fnNeed > room() && used > 0) {
        const splittable = !m.keepNext && m.fixed === 0 && m.lines >= 4;
        if (!splittable) newPage();
      }
      for (const bm of b.xml.matchAll(/<w:bookmarkStart w:id="\d+" w:name="([^"]+)"\/>/g)) pages.set(bm[1], page);
      footnotesOnPage += m.footnotes;
      // Alinea's die niet passen lopen door op de volgende pagina('s)
      while (h > room()) {
        h -= Math.max(0, room());
        newPage();
        if (h <= 0) break;
      }
      used += Math.max(0, h);
      if (/<w:sectPr/.test(b.xml)) newPage();
    } else {
      const grid = [...b.xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map((m) => Number(m[1]));
      const rows = b.xml.match(/<w:tr(?=[\s>])[\s\S]*?<\/w:tr>/g) ?? [];
      let header = 0;
      rows.forEach((tr, r) => {
        const h = rowHeight(tr, grid);
        if (/<w:tblHeader\/>/.test(tr)) header += h;
        if (h > room() && used > 0) {
          newPage();
          if (r > 0) used += header;
        }
        for (const bm of tr.matchAll(/<w:bookmarkStart w:id="\d+" w:name="([^"]+)"\/>/g)) pages.set(bm[1], page);
        footnotesOnPage += (tr.match(/<w:footnoteReference/g) ?? []).length;
        used += h;
      });
    }
  }
  return pages;
}
