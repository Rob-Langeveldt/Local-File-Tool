import { readFile, writeFile } from "node:fs/promises";
import JSZip from "jszip";
import { SaxesParser } from "saxes";
import { describe, expect, it, vi } from "vitest";
import { buildFixture } from "@/lib/import/__tests__/fixture";
import { parseClientDataSheet } from "@/lib/import/parse";
import { assignKeys } from "@/lib/import/match";
import { buildLibrary, withGenerated } from "@/lib/texts/library";
import { buildSections, generatedTexts, placeholderValues } from "@/lib/texts/sections";
import { buildDocx } from "../build";
import { readCharts } from "../charts";

vi.mock("server-only", () => ({}));

async function build(file: Buffer | ArrayBuffer) {
  const parsed = await parseClientDataSheet(file as Buffer);
  const data = parsed.data!;
  assignKeys(data, null); // zoals bij het uploaden: elke transactie een vaste sleutel
  if (process.env.WORD_COUNTRY) data.country = process.env.WORD_COUNTRY;
  const groups = buildSections(data);
  const library = withGenerated(buildLibrary([]), generatedTexts(groups));
  const values = placeholderValues(data, 2025);
  const bytes = await buildDocx({
    data,
    fiscalYear: 2025,
    groups,
    values,
    charts: readCharts(parsed.chartImages),
    docFor: (def) => library.get(def.templateKey ?? "")?.doc ?? { type: "doc", content: [] },
  });
  return { bytes, zip: await JSZip.loadAsync(bytes) };
}

describe("Word-generatie", () => {
  it("maakt een geldig docx met inhoudsopgave, voetnoten en ingevulde namen", async () => {
    const { bytes, zip } = await build(await buildFixture());
    const xml = await zip.file("word/document.xml")!.async("string");
    for (const p of ["word/document.xml", "word/footnotes.xml", "word/numbering.xml", "word/_rels/document.xml.rels", "[Content_Types].xml"]) {
      const text = await zip.file(p)!.async("string");
      const parser = new SaxesParser({ xmlns: true });
      expect(() => parser.write(text).close(), p).not.toThrow();
    }
    expect(xml).toContain("TOC \\o");
    expect(xml).toContain("Table of Contents");
    expect(xml).not.toMatch(/\{(klantnaam|afkorting|groep|boekjaar)\}/);
    expect(xml).toContain("Dummy NL group");
    const fn = await zip.file("word/footnotes.xml")!.async("string");
    expect(fn).toContain("OECD");
    expect(xml).not.toContain("MERGEFIELD");
    expect(Object.keys(zip.files).filter((f) => f.startsWith("word/media/chart"))).toHaveLength(1);
    expect(xml).toContain("<pic:pic");
    expect(Object.keys(zip.files).some((f) => f.endsWith("/"))).toBe(false);
    if (process.env.WORD_OUT) await writeFile(process.env.WORD_OUT, bytes);
  });

  it("inhoudsopgave heeft altijd paginanummers (oplopend, vanaf pagina 3)", async () => {
    const { zip } = await build(await buildFixture());
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).not.toContain("%%PG:");
    const pages = [...xml.matchAll(/PAGEREF _TocLF\d+ \\h <\/w:instrText>[\s\S]*?<w:t>([^<]*)<\/w:t>/g)].map((m) => m[1]);
    expect(pages.length).toBeGreaterThan(20);
    for (const p of pages) expect(p).toMatch(/^\d+$/);
    const n = pages.map(Number);
    expect(n[0]).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < n.length; i++) expect(n[i]).toBeGreaterThanOrEqual(n[i - 1]);
  });

  /**
   * Regressiecheck tabelopmaak (Rob, 15 dec): de opmaak van alle tabellen is
   * goedgekeurd en mag niet ongemerkt veranderen door wijzigingen elders. De
   * vingerafdruk bevat alleen opmaak (tabel-, rij-, cel-, alinea- en
   * tekenopmaak), geen inhoud. Verandert de opmaak bewust, werk dan de
   * snapshot bij met: npx vitest run -u src/lib/word (en meld het aan Rob).
   */
  it("tabelopmaak blijft gelijk aan de goedgekeurde versie", async () => {
    const { zip } = await build(await buildFixture());
    const xml = await zip.file("word/document.xml")!.async("string");
    const tables = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) ?? [];
    const fingerprint = tables.map((t) =>
      t
        .replace(/<w:t(?:\s[^>]*)?>[^<]*<\/w:t>/g, "<w:t/>")
        .replace(/<w:bookmark(Start|End)[^>]*\/>/g, "")
        .replace(/<w:footnoteReference w:id="\d+"\/>/g, "<w:footnoteReference/>"),
    );
    expect(fingerprint.length).toBeGreaterThan(10);
    expect(fingerprint).toMatchSnapshot();
  });

  it.runIf(process.env.WORD_DUMMY)("bouwt het dummybestand", async () => {
    const { bytes } = await build(await readFile(process.env.WORD_DUMMY!));
    await writeFile(process.env.WORD_DUMMY_OUT ?? "/tmp/dummy-local-file.docx", bytes);
  });
});
