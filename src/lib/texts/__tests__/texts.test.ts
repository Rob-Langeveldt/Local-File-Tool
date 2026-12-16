import { describe, expect, it } from "vitest";
import type { ClientData } from "@/lib/import/schema";
import { SCHEMA_VERSION } from "@/lib/import/schema";
import { TEMPLATES, TEMPLATE_BY_KEY } from "../defaults";
import { buildLibrary, docHash, withGenerated } from "../library";
import { methodRows, ruleSetFor } from "../methods";
import { fillPlaceholders, fromMarkup, PLACEHOLDERS, sanitizeDoc, toPlain } from "../richtext";
import { allSections, buildSections, generatedTexts, placeholderValues, policyPercent } from "../sections";
import { abbreviationTable, BLANK, buildTable, NA, operatingMarginShown, usesAbbreviation } from "../tables";
import { fromLibrary, sectionState, type TextRow } from "../state";

const ic = (number: number, tpMethod: string | null, hasBenchmark = "Yes") => ({
  key: `00000000-0000-4000-8000-00000000000${number}`,
  number,
  name: `Transaction ${number}`,
  characterisationSeller: null,
  characterisationBuyer: null,
  tpMethod,
  profitLevelIndicator: null,
  tpPolicy: null,
  hasBenchmark,
  testedParty: null,
  lines: [],
});

const data: ClientData = {
  schemaVersion: SCHEMA_VERSION,
  groupName: "Dummy Group",
  financialYear: 2025,
  coveredGroup: { name: "Dummy Group Netherlands", abbreviation: "DNL" },
  entities: [],
  activities: [],
  competitors: [],
  headcount: [],
  headcountTotal: null,
  general: [],
  icTransactions: [ic(1, "TNMM"), ic(2, "Internal CUP", "No"), ic(3, "Cost Plus Method"), ic(4, "Resale Price Minus method"), ic(5, "Profit Split Method"), ic(6, "External CUP"), ic(7, "US: Comparable Profits Method")],
  financialTransactions: [
    { key: "10000000-0000-4000-8000-000000000001", code: "A1", category: "A", categoryName: "Long-term loans", lender: "DHB", borrower: "DPB", borrowerCountry: null, currency: "EUR", amountOrInterest: null, principal: null, interestRate: null, issueDate: null, maturityDate: null, fixedFloating: null, secured: null, subordinated: null, creditRatingLender: null, tpMethod: "External CUP", hasBenchmark: "Yes", purpose: null, lenderRole: null, borrowerRole: null },
  ],
  benchmarks: [{ transactionNumber: 1, transactionName: null, performed: "Yes", year: null, numberOfCompanies: null, maximum: null, upperQuartile: null, median: null, lowerQuartile: null, minimum: null, yearsSelected: null, comparabilityAdjustments: "Yes" }],
  financialStatements: { financialYear: 2025, currency: "EUR", lines: [] },
  charts: [],
};

describe("regelteksten per methode", () => {
  it("koppelt de keuzelijst aan regelsets", () => {
    expect(ruleSetFor("Internal CUP")).toBe("internal_cup");
    expect(ruleSetFor("External CUP")).toBe("external_cup");
    expect(ruleSetFor("Cost Plus Method")).toBe("cplm");
    expect(ruleSetFor("Resale Price Minus method")).toBe("rpm");
    expect(ruleSetFor("Profit Split Method")).toBe("psm");
    expect(ruleSetFor("TNMM")).toBe("tnmm");
    expect(ruleSetFor("US: Comparable Profits Method")).toBeNull();
    expect(ruleSetFor("Other")).toBeNull();
    expect(ruleSetFor(null)).toBeNull();
  });
  it("heeft voor elke rij een tekst", () => {
    for (const set of ["internal_cup", "external_cup", "cplm", "rpm", "psm", "tnmm"] as const) {
      for (const r of methodRows(set)) expect(TEMPLATE_BY_KEY.has(r.templateKey), r.templateKey).toBe(true);
    }
  });
});

describe("sectie-indeling", () => {
  const groups = buildSections(data);
  const sections = allSections(groups);

  it("verwijst alleen naar bestaande bibliotheekteksten", () => {
    for (const s of sections) if (s.templateKey) expect(TEMPLATE_BY_KEY.has(s.templateKey), s.templateKey).toBe(true);
  });
  it("heeft unieke sleutels die de database accepteert", () => {
    const keys = sections.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(k).toMatch(/^[a-z0-9][a-z0-9_.:-]{0,199}$/);
  });
  it("maakt per transactie een eigen paragraaf", () => {
    expect(groups.filter((g) => g.id.startsWith("ic:"))).toHaveLength(7);
    expect(groups.filter((g) => g.id.startsWith("ft:"))).toHaveLength(1);
  });
  it("kiest regelteksten op basis van methode en benchmark", () => {
    const k1 = `ic:${data.icTransactions[0].key}`;
    expect(sections.find((s) => s.key === `${k1}.method.tnmm`)?.templateKey).toBe("rule.method.tnmm.tnmm");
    expect(sections.find((s) => s.key === `${k1}.adjustments`)?.templateKey).toBe("rule.ic.adjustments.yes");
    const k2 = `ic:${data.icTransactions[1].key}`;
    expect(sections.find((s) => s.key === `${k2}.method.others`)?.templateKey).toBe("rule.method.internal_cup.others");
    // Interne CUP: vergelijkbaarheidsanalyse in plaats van economische analyse
    expect(sections.find((s) => s.key === `${k2}.economic`)).toBeUndefined();
    expect(sections.find((s) => s.key === `${k2}.comparability`)?.templateKey).toBe("std.ic.comparability_internal_cup");
    const k7 = `ic:${data.icTransactions[6].key}`;
    expect(sections.find((s) => s.key === `${k7}.method.manual`)?.warning).toMatch(/geen regeltekst/);
  });
  it("koppelt General-vragen aan de juiste secties", () => {
    expect(sections.find((s) => s.key === "r.ch3.restructurings")?.general).toEqual([1]);
    expect(sections.find((s) => s.key === "r.ch3.intangibles")?.general).toEqual([2]);
    expect(sections.find((s) => s.key === "std.ch6.policies_intro")?.general).toEqual([3]);
    expect(sections.find((s) => s.key === "r.ch7.tax_position")?.general).toEqual([4]);
  });
  it("neemt bij Yes in General de toelichting uit de sheet over, bij No de standaardtekst", () => {
    expect(sections.find((s) => s.key === "r.ch3.restructurings")?.templateKey).toBe("std.ch3.restructurings_none");
    const withYes = { ...data, general: [{ number: 1, question: "q", answer: "Yes", explanation: "Regel een.\nRegel twee." }, { number: 4, question: "q", answer: "Yes", explanation: null }] };
    const g = buildSections(withYes);
    const r = allSections(g).find((s) => s.key === "r.ch3.restructurings")!;
    expect(r).toMatchObject({ kind: "R", templateKey: "gen.general.q1", basis: "yes" });
    const lib = withGenerated(buildLibrary([]), generatedTexts(g));
    const st = sectionState(r, undefined, lib);
    expect(st.generated).toBe(true);
    expect(toPlain(st.doc)).toBe("Regel een.\nRegel twee.");
    const tax = allSections(g).find((s) => s.key === "r.ch7.tax_position")!;
    expect(tax.kind).toBe("H");
    expect(tax.warning).toMatch(/zonder toelichting/);
  });
  it("conclusie per transactie hangt af van de benchmark en waarschuwt buiten de range", () => {
    const k1 = `ic:${data.icTransactions[0].key}.conclusion`;
    expect(sections.find((s) => s.key === k1)?.templateKey).toBe("rule.ic.conclusion.benchmark");
    expect(sections.find((s) => s.key === `ic:${data.icTransactions[1].key}.conclusion`)?.templateKey).toBe("rule.ic.conclusion.internal_cup");
    const d = { ...data, icTransactions: [{ ...data.icTransactions[0], tpPolicy: "Cost plus 2%" }], benchmarks: [{ ...data.benchmarks[0], lowerQuartile: 0.031, upperQuartile: 0.081 }] };
    expect(allSections(buildSections(d)).find((s) => s.key === k1)?.warning).toMatch(/buiten de interkwartielrange/);
    expect(policyPercent("Cost plus 5,5%")).toBeCloseTo(0.055);
  });
  it("neemt de Amerikaanse paragrafen alleen op bij land United States", () => {
    const ch5 = (country: string | null) => buildSections({ ...data, country }).find((g) => g.id === "ch5")!.sections.map((x) => x.key);
    expect(ch5("United States")).toContain("std.ch5.us");
    expect(ch5("USA")).toContain("std.ch5.us");
    expect(ch5("Netherlands")).not.toContain("std.ch5.us");
    expect(ch5(null)).not.toContain("std.ch5.us");
  });
  it("kiest de wettelijke grondslag in 1.2 op basis van het land", () => {
    const lb = (country: string | null | undefined) => allSections(buildSections({ ...data, country })).find((x) => x.key === "r.ch1.legal_basis")!;
    expect(lb(undefined).templateKey).toBe("rule.legal_basis.nl");
    expect(lb(undefined).warning).toBeUndefined();
    expect(lb("United States").templateKey).toBe("rule.legal_basis.us");
    expect(lb("Germany").templateKey).toBe("rule.legal_basis.de");
    expect(lb("Poland").templateKey).toBe("rule.legal_basis.pl");
    expect(lb("Japan").templateKey).toBe("rule.legal_basis.jp");
    expect(lb("Mexico").templateKey).toBe("rule.legal_basis.mx");
    expect(lb("Mexico").warning).toMatch(/MXN 13 mln/);
    expect(lb("Panama").templateKey).toBe("rule.legal_basis.pa");
    expect(lb("Brazil").templateKey).toBe("rule.legal_basis.other");
    expect(lb("Brazil").warning).toMatch(/^Voor Brazil: er is geen landspecifieke wettekst/);
    expect(lb("Other").templateKey).toBe("rule.legal_basis.other");
    expect(lb("Other").warning).toMatch(/^Land "Other" gekozen/);
    expect(placeholderValues({ ...data, country: "Other" }, 2025).land).toBe("the relevant jurisdiction");
    expect(placeholderValues({ ...data, country: "Brazil" }, 2025).land).toBe("Brazil");
    expect(lb("UK").templateKey).toBe("rule.legal_basis.gb");
    expect(lb(null).warning).toMatch(/niet ingevuld/);
    expect(lb("Austria").warning).toMatch(/EUR 50 mln/);
    expect(lb("United Kingdom").warning).toMatch(/Country-by-Country/);
    expect(lb("Germany").warning).toMatch(/^Taal: in Germany moet de Local File in de lokale taal/);
    expect(lb("Netherlands").warning).toBeUndefined();
    expect(lb("Mexico").warning).toMatch(/MXN 13 mln[\s\S]*Taal: in Mexico/);
    expect(lb("Spain").warning).toMatch(/^Taal: Spain: geen wettelijke taaleis/);
    expect(lb("United Kingdom").warning).not.toMatch(/Taal/);
    expect(placeholderValues({ ...data, country: "Germany" }, 2025).land).toBe("Germany");
  });
  it("landteksten: voetnoten intact en invulvelden bekend", () => {
    for (const t of TEMPLATES.filter((x) => x.key.startsWith("rule.legal_basis."))) {
      const d = fromMarkup(t.markup);
      expect(toPlain(d), t.key).not.toMatch(/\[\^|\]\./);
      expect(toPlain(d), t.key).toMatch(/^This document contains the Local File for \{afkorting\}/);
    }
  });
  it("nummert financiële transacties door na de intercompany-transacties", () => {
    expect(groups.find((g) => g.id.startsWith("ft:"))?.title).toMatch(/^6\.3\.8 Financial Transaction A: Long-term loans/);
  });
  it("zet tabellen op de plek van het Word-sjabloon", () => {
    const kinds = (k: string) => sections.find((s) => s.key === k)?.tables?.map((t) => t.kind);
    expect(kinds("std.ch2.transactions_intro")).toEqual(["ic_summary", "ft_summary"]);
    expect(kinds("std.ch2.summary_intro")).toEqual(["ic_volumes", "ft_volumes"]);
    expect(kinds("std.ch6.volumes_intro")).toEqual(["ic_volumes", "ft_volumes"]);
    expect(kinds("std.ch6.policies_intro")).toEqual(["ic_summary", "ft_summary"]);
    expect(kinds("std.ch3.entities_intro")).toEqual(["entities"]);
    expect(kinds("std.ch7.position_intro")).toEqual(["statements"]);
  });
  it("werkt ook zonder ingelezen sheet", () => {
    expect(buildSections(null).map((g) => g.id)).toEqual(["front", "ch1", "ch2", "ch3", "ch4", "ch5", "ch6", "ch7"]);
  });
});

describe("tabellen", () => {
  it("vult de tabellen uit de sheet", () => {
    const d = { ...data, icTransactions: [{ ...data.icTransactions[0], tpPolicy: "Cost plus 5%", lines: [{ seller: "DHB", buyer: "DPB", currency: "EUR", amount: 450000 }, { seller: "DHB", buyer: "DSB", currency: "EUR", amount: 275000 }] }] };
    const vol = buildTable(d, { kind: "ic_volumes" })!;
    expect(vol.rows).toEqual([["1", "Transaction 1", "DHB", "DPB", "EUR", "450,000"], [BLANK, BLANK, "DHB", "DSB", "EUR", "275,000"]]);
    expect(buildTable(d, { kind: "ic_method_summary", ic: d.icTransactions[0].key })!.rows[1]).toEqual(["Profit level indicator selected:", NA]);
    expect(buildTable(d, { kind: "ic_summary" })!.rows[0]).toEqual(["1", "Transaction 1", "TNMM", "Cost plus 5%"]);
    const bm = buildTable(d, { kind: "ic_benchmark", ic: d.icTransactions[0].key })!;
    expect(bm.rows.find((r) => r[0] === "Median")).toBeDefined();
    const noBm = buildTable(data, { kind: "ic_benchmark", ic: data.icTransactions[1].key })!;
    expect(noBm.note).toMatch(/industry-standard/);
    const ab = buildTable(data, { kind: "abbreviations" })!;
    expect(ab.rows.find((r) => r[0] === "DNL")?.[1]).toBe("Dummy Group Netherlands");
    expect(buildTable(data, { kind: "ft_terms", ft: data.financialTransactions[0].key })!.rows[0]).toEqual(["Lender:", "DHB"]);
  });
  it("FT-benchmark per categorie: tabel, ontbrekende benchmark en rente buiten de range", () => {
    const ft = data.financialTransactions[0];
    // Zonder benchmark (oude imports hebben geen ftBenchmarks): standaardtekst en waarschuwing
    expect(buildTable(data, { kind: "ft_benchmark", ft: ft.key })!.note).toMatch(/industry-standard/);
    const econ = (d: ClientData) => buildSections(d).flatMap((g) => g.sections).find((x) => x.key === "ft:cat-a.economic_intro")!;
    expect(econ(data).warning).toMatch(/categorie A/);
    const range = { year: "2025", numberOfCompanies: 40, maximum: 0.07, upperQuartile: 0.056, median: 0.047, lowerQuartile: 0.039, minimum: 0.028, yearsSelected: "2024-2025", comparabilityAdjustments: "No" };
    const d: ClientData = {
      ...data,
      financialTransactions: [{ ...ft, interestRate: 0.06 }],
      ftBenchmarks: [{ category: "A", categoryName: "Long-term loans", performed: "Yes", ...range }],
    };
    const t = buildTable(d, { kind: "ft_benchmark", ft: ft.key })!;
    expect(t.title).toBe("Interquartile range: Long-term loans (External CUP)");
    expect(t.head).toEqual(["", "Intercompany pricing"]);
    expect(t.rows.find((r) => r[0] === "Median")?.[1]).toBe("4.70%");
    expect(econ(d).warning).toBeUndefined();
    const concl = buildSections(d).flatMap((g) => g.sections).find((x) => x.key === "ft:cat-a.conclusion")!;
    expect(concl.warning).toMatch(/A1 \(6,00%\) valt buiten de interkwartielrange/);
  });
  it("vat gelijksoortige financiële transacties per categorie samen", () => {
    const ft = data.financialTransactions[0];
    const a2 = { ...ft, key: "10000000-0000-4000-8000-000000000002", code: "A2", borrower: "DSB", interestRate: 0.05, secured: "Secured" };
    const b1 = { ...ft, key: "10000000-0000-4000-8000-000000000003", code: "B1", category: "B", categoryName: "Cash pool" };
    const d: ClientData = { ...data, financialTransactions: [ft, a2, b1] };
    const groups = buildSections(d).filter((g) => g.id.startsWith("ft:"));
    expect(groups.map((g) => g.id)).toEqual(["ft:cat-a", "ft:cat-b"]);
    expect(groups[0].title).toBe("6.3.8 Financial Transaction A: Long-term loans (2 transactions)");
    expect(groups[1].title).toBe("6.3.9 Financial Transaction B: Cash pool (DHB → DPB)");
    const terms = groups[0].sections.find((x) => x.key === "ft:cat-a.terms_intro")!;
    expect(terms.tables).toEqual([{ kind: "ft_category_terms", category: "A" }, { kind: "ft_category_other_terms", category: "A" }]);
    const other = buildTable(d, { kind: "ft_category_other_terms", category: "A" })!;
    expect(other.head).toEqual(["#", "Interest rate type", "Secured", "Subordinated", "Purpose of loan"]);
    expect(other.rows.map((r) => r[2])).toEqual([NA, "Secured"]);
    const sameTerms = buildTable({ ...d, financialTransactions: [ft, { ...a2, secured: null }] }, { kind: "ft_category_other_terms", category: "A" })!;
    expect(sameTerms.title).toMatch(/applicable to all loans/);
    expect(sameTerms.rows[1]).toEqual(["Secured:", NA]);
    expect(terms.warning).toMatch(/verschillen in zekerheid/);
    const t = buildTable(d, { kind: "ft_category_terms", category: "A" })!;
    expect(t.rows.map((r) => r[0])).toEqual(["A1", "A2"]);
    expect(groups[1].sections.find((x) => x.key === "ft:cat-b.terms_intro")!.tables).toEqual([{ kind: "ft_terms", ft: b1.key }]);
  });
  it("neemt in Word alleen gebruikte afkortingen op", () => {
    expect(usesAbbreviation("the CUPs and TNMM", "CUP")).toBe(true);
    expect(usesAbbreviation("CUPID", "CUP")).toBe(false);
    expect(usesAbbreviation("R&D costs", "R&D")).toBe(true);
    const rows = abbreviationTable(data, "DNL applies the TNMM. OECD").rows.map((r) => r[0]);
    expect(rows).toEqual(["DNL", "OECD", "TNMM"]);
  });
  it("toont operating margin alleen tussen 0% en 50%", () => {
    expect([-0.01, 0, 0.0419, 0.4999, 0.5, 0.7, null].map(operatingMarginShown)).toEqual([false, false, true, true, false, false, false]);
    const d = { ...data, financialStatements: { financialYear: 2025, currency: "EUR", lines: [
      { key: "revenue", label: "Revenue", value: 100 }, { key: "net_result", label: "Net result", value: 60 }, { key: "operating_margin", label: "Operating margin", value: 0.6 } ] } };
    const st = buildTable(d, { kind: "statements" })!;
    expect(st.rows.at(-1)).toEqual(["Operating margin", NA]);
    expect(st.boxedRows).toHaveLength(2);
    for (const i of st.spacerRows!) expect(st.rows[i]).toEqual(["", ""]);
  });
});

describe("bibliotheek en invulvelden", () => {
  it("gebruikt alleen bekende invulvelden", () => {
    for (const t of TEMPLATES) {
      for (const m of t.markup.matchAll(/\{([a-z_]+)\}/g)) expect(Object.keys(PLACEHOLDERS), `${t.key}: ${m[0]}`).toContain(m[1]);
    }
  });
  it("vult invulvelden in", () => {
    const v = placeholderValues(data, 2025);
    const filled = toPlain(fillPlaceholders(fromMarkup("{klantnaam} ({afkorting}) {boekjaar} {onbekend}"), v));
    expect(filled).toBe("Dummy Group Netherlands (DNL) 2025 {onbekend}");
  });
  it("standaardteksten overleven de controle op opmaak ongewijzigd", () => {
    for (const t of TEMPLATES) {
      const d = fromMarkup(t.markup);
      expect(docHash(sanitizeDoc(d)!)).toBe(docHash(d));
      expect(toPlain(sanitizeDoc(d))).toBe(toPlain(d));
    }
  });
  it("een opgeslagen versie gaat voor en is geen concept meer", () => {
    const lib = buildLibrary([{ key: "rule.method.rpm.rpm", content: { doc: fromMarkup("Nieuw") }, version: 2, updated_at: "2026-12-06T00:00:00Z" }]);
    expect(lib.get("rule.method.rpm.rpm")?.draft).toBe(false);
    expect(lib.get("rule.method.rpm.cplm")?.draft).toBe(true);
    expect(toPlain(lib.get("rule.method.rpm.rpm")!.doc)).toBe("Nieuw");
  });
  it("negeert onbekende opmaak uit de browser", () => {
    const d = sanitizeDoc({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link" }] }] }, { type: "codeBlock" }] });
    expect(d).toEqual({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }] });
  });
});

describe("toestand van een sectie", () => {
  const groups = buildSections(data);
  const def = allSections(groups).find((s) => s.key === `ic:${data.icTransactions[0].key}.adjustments`)!;
  const row = (content: unknown): TextRow => ({ section_key: def.key, content, status: "concept", version: 1, updated_at: "", carried_from: null });

  it("ongewijzigde standaardtekst geeft geen meldingen", () => {
    const lib = buildLibrary([]);
    const s = sectionState(def, row(fromLibrary(def, lib.get(def.templateKey!)!)), lib);
    expect([s.differs, s.newerStandard, s.basisChanged]).toEqual([false, false, false]);
  });
  it("ziet eigen aanpassingen en een nieuwere bibliotheektekst", () => {
    const lib = buildLibrary([]);
    const stored = { ...fromLibrary(def, lib.get(def.templateKey!)!), doc: fromMarkup("Eigen tekst") };
    const newer = buildLibrary([{ key: def.templateKey!, content: { doc: fromMarkup("Nieuwe standaard") }, version: 1, updated_at: "" }]);
    const s = sectionState(def, row(stored), newer);
    expect(s.differs).toBe(true);
    expect(s.newerStandard).toBe(true);
    expect(s.basisChanged).toBe(false);
  });
  it("ziet dat de keuze in de sheet is veranderd", () => {
    const lib = buildLibrary([]);
    const stored = { doc: lib.get("rule.ic.adjustments.no")!.doc, templateKey: "rule.ic.adjustments.no", templateHash: lib.get("rule.ic.adjustments.no")!.hash, basis: "no" };
    expect(sectionState(def, row(stored), lib).basisChanged).toBe(true);
  });
  it("toont een nog niet vastgelegde standaardtekst", () => {
    const lib = buildLibrary([]);
    const s = sectionState(def, undefined, lib);
    expect(s.stored).toBe(false);
    expect(s.draftTemplate).toBe(true);
    expect(toPlain(s.doc)).toMatch(/comparability adjustments have been applied/);
  });
});
