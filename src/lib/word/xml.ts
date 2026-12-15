/**
 * Bouwstenen voor WordprocessingML. De opmaak is overgenomen van Robs
 * Word-sjabloon (directe opmaak zoals daar gebruikt: Calibri, petrol 008080/006666).
 */
export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

export const FONT = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>';
export const PETROL = "008080";
export const PETROL_DARK = "006666";

export type RunOpts = { b?: boolean; i?: boolean; u?: boolean; color?: string; sz?: number; highlight?: boolean; caps?: boolean };

export function rPr(o: RunOpts = {}): string {
  return (
    "<w:rPr>" +
    FONT +
    (o.b ? "<w:b/><w:bCs/>" : "") +
    (o.i ? "<w:i/><w:iCs/>" : "") +
    (o.color ? `<w:color w:val="${o.color}"/>` : "") +
    (o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : "") +
    (o.highlight ? '<w:highlight w:val="yellow"/>' : "") +
    (o.u ? '<w:u w:val="single"/>' : "") +
    '<w:lang w:val="en-GB"/></w:rPr>'
  );
}

export const run = (text: string, o: RunOpts = {}) =>
  text ? `<w:r>${rPr(o)}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>` : "";

export const para = (pPr: string, runs: string) => `<w:p><w:pPr>${pPr}</w:pPr>${runs}</w:p>`;

export const BODY_PPR = '<w:spacing w:before="0" w:after="220" w:line="240" w:lineRule="auto"/><w:jc w:val="both"/>';

/** Opmaak per kopniveau; ook gebruikt voor het nummer, zodat dat gelijk is aan de koptekst. */
export const HEADING_RUN: Record<1 | 2 | 3, RunOpts> = {
  1: { b: true, color: PETROL, sz: 46 },
  2: { b: true, color: PETROL, sz: 36 },
  3: { b: true, color: PETROL_DARK, sz: 24 },
};

/** Eigen lijst voor de kopnummering (zelfde opbouw als het sjabloon, maar het nummer in de opmaak van de kop). */
export const HEADING_NUM_ID = 901;
export const HEADING_ABSTRACT =
  `<w:abstractNum w:abstractNumId="${HEADING_NUM_ID}"><w:multiLevelType w:val="multilevel"/>` +
  ([1, 2, 3] as const)
    .map((l) => {
      const ind = l === 3 ? 1080 : 720;
      const text = ["%1.", "%1.%2.", "%1.%2.%3."][l - 1];
      return `<w:lvl w:ilvl="${l - 1}"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${ind}" w:hanging="${ind}"/></w:pPr>${rPr(HEADING_RUN[l]).replace('<w:lang w:val="en-GB"/>', "")}</w:lvl>`;
    })
    .join("") +
  "</w:abstractNum>";
export const HEADING_NUM = `<w:num w:numId="${HEADING_NUM_ID}"><w:abstractNumId w:val="${HEADING_NUM_ID}"/></w:num>`;

/** Kopniveaus zoals in het sjabloon, genummerd via de eigen kopnummering. */
export function heading(level: 1 | 2 | 3, text: string, numbered = true, extra: RunOpts = {}): string {
  const num = numbered ? `<w:numPr><w:ilvl w:val="${level - 1}"/><w:numId w:val="${HEADING_NUM_ID}"/></w:numPr>` : "";
  const mark = rPr({ ...HEADING_RUN[level], ...extra });
  if (level === 1) {
    return para(
      `<w:pStyle w:val="Lijstalinea"/><w:keepNext/><w:pageBreakBefore/>${num}<w:spacing w:after="500" w:line="240" w:lineRule="auto"/>${numbered ? "" : '<w:ind w:left="0" w:firstLine="0"/>'}<w:outlineLvl w:val="0"/>${mark}`,
      run(text, { ...HEADING_RUN[1], ...extra }),
    );
  }
  if (level === 2) {
    return para(
      `<w:pStyle w:val="Lijstalinea"/><w:keepNext/>${num}<w:tabs><w:tab w:val="left" w:pos="851"/></w:tabs><w:spacing w:before="280" w:after="140" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="1"/>${mark}`,
      run(text, { ...HEADING_RUN[2], ...extra }),
    );
  }
  return para(
    `<w:pStyle w:val="Lijstalinea"/><w:keepNext/>${num}<w:spacing w:before="240" w:after="120" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="2"/>${mark}`,
    run(text, { ...HEADING_RUN[3], ...extra }),
  );
}

/** Ongenummerde tussenkop (bijvoorbeeld "Description and characterization"). Niet in de inhoudsopgave. */
export const subheading = (text: string) =>
  para('<w:keepNext/><w:spacing w:before="200" w:after="80" w:line="240" w:lineRule="auto"/>', run(text, { b: true, color: PETROL_DARK, sz: 24 }));

export const pageBreak = () => '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
