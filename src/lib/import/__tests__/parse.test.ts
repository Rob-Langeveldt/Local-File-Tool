import { describe, expect, it } from "vitest";
import { parseClientDataSheet } from "../parse";
import { assignKeys, linkIcTransactions, matchingFromKeys } from "../match";
import { buildFixture, DEFAULT_FT, DEFAULT_IC } from "./fixture";

const errors = (r: Awaited<ReturnType<typeof parseClientDataSheet>>) => r.report.items.filter((i) => i.severity === "error");

describe("client data sheet import", () => {
  it("leest een standaardbestand zonder fouten", async () => {
    const r = await parseClientDataSheet(await buildFixture());
    expect(errors(r)).toEqual([]);
    const d = r.data!;
    expect(d.groupName).toBe("Dummy Holding Group");
    expect(d.financialYear).toBe(2025);
    expect(d.coveredGroup).toEqual({ name: "Dummy NL group", abbreviation: "DNL" });
    expect(d.entities.map((e) => e.name)).toEqual(["Dummy Holding BV", "Dummy Operations BV", "Dummy Services BV", "Dummy Sales GmbH"]);
    expect(d.activities).toHaveLength(4);
    expect(d.competitors).toEqual([{ name: "Competitor One", website: "competitor-one.example" }]);
    expect(d.headcount).toEqual([{ department: "Management", fte: 3 }, { department: "Finance", fte: 4.5 }]);
    expect(d.headcountTotal).toBe(7.5);
    expect(d.general.map((g) => [g.number, g.answer])).toEqual([[1, "Yes"], [2, "No"]]);
    expect(d.general[0].explanation).toBe("Dummy: function X moved to DO2 per 1 July.");
    expect(d.general[1].explanation).toBeNull();
    expect(d.financialStatements.currency).toBe("EUR");
    expect(d.financialStatements.lines.find((l) => l.key === "revenue")?.value).toBe(10000000);
    expect(d.charts).toEqual([{ kind: "legal", images: 1 }, { kind: "organisational", images: 0 }]);
    expect(r.chartImages.map((c) => [c.kind, c.mime, c.width > 0, c.height > 0])).toEqual([["legal", "image/png", true, true]]);
  });

  it("neemt voorbeeldregels niet mee", async () => {
    const d = (await parseClientDataSheet(await buildFixture())).data!;
    const all = JSON.stringify(d);
    expect(all).not.toContain("Example");
    expect(all).not.toContain("Production Example BV");
    expect(all).not.toContain("KPN");
  });

  it("leest intercompany-transacties met meerdere regels", async () => {
    const d = (await parseClientDataSheet(await buildFixture())).data!;
    expect(d.icTransactions.map((t) => t.name)).toEqual(DEFAULT_IC.map((t) => t.name));
    expect(d.icTransactions[0].lines).toEqual([
      { seller: "DH1", buyer: "DO2", currency: "EUR", amount: 120000 },
      { seller: "DH1", buyer: "DO3", currency: "EUR", amount: 80000 },
    ]);
    expect(d.icTransactions[0].profitLevelIndicator).toBeNull(); // N/a
    expect(d.icTransactions[2].lines[0].amount).toBeCloseTo(1234.56); // Nederlandse notatie
  });

  it("neemt elke financiële transactie afzonderlijk op", async () => {
    const d = (await parseClientDataSheet(await buildFixture())).data!;
    expect(d.financialTransactions.map((f) => f.code)).toEqual(["A1", "A2", "B1"]);
    const a1 = d.financialTransactions[0];
    expect(a1).toMatchObject({
      category: "A",
      categoryName: "Long term loans",
      lender: "DH1",
      borrower: "DO2",
      principal: 5000000,
      interestRate: 0.045,
      issueDate: "2024-01-01",
      maturityDate: "2029-01-01",
      tpMethod: "External CUP",
      lenderRole: "Lender",
      borrowerRole: "Borrower",
    });
    // categoriegegevens gelden ook voor de volgende regels
    expect(d.financialTransactions[1]).toMatchObject({ categoryName: "Long term loans", tpMethod: "External CUP", hasBenchmark: "Yes" });
  });

  it("werkt met ingevoegde regels en veel meer transacties (geen vaste bereiken)", async () => {
    const ic = Array.from({ length: 9 }, (_, i) => ({
      name: `Dummy transaction ${i + 1}`,
      lines: Array.from({ length: (i % 3) + 1 }, (_, j) => ["DH1", `DO${j + 2}`, "EUR", 1000 * (i + 1) + j] as [string, string, string, number]),
    }));
    const ft = Array.from({ length: 5 }, (_, c) => ({
      name: `Dummy category ${c + 1}`,
      lines: Array.from({ length: c === 4 ? 14 : 3 }, (_, j) => ({ lender: "DH1", borrower: `DB${j}`, principal: 100000 * (j + 1), rate: 0.04 })),
    }));
    const base = await parseClientDataSheet(await buildFixture({ icTransactions: ic, ftCategories: ft, entities: 9 }));
    const padded = await parseClientDataSheet(await buildFixture({ icTransactions: ic, ftCategories: ft, entities: 9, pad: 7 }));
    expect(errors(base)).toEqual([]);
    expect(padded.data).toEqual(base.data);
    expect(base.data!.entities).toHaveLength(9);
    expect(base.data!.icTransactions).toHaveLength(9);
    expect(base.report.counts.icLines).toBe(18);
    expect(base.data!.financialTransactions).toHaveLength(26);
    expect(base.data!.financialTransactions.at(-1)!.code).toBe("E14");
    expect(base.report.items.filter((i) => i.message.includes("Opgegeven aantal"))).toEqual([]);
  });

  it("werkt ook als formules geen opgeslagen uitkomst hebben", async () => {
    const withResults = await parseClientDataSheet(await buildFixture({ pad: 2 }));
    const without = await parseClientDataSheet(await buildFixture({ pad: 2, noFormulaResults: true }));
    expect(without.data!.icTransactions.map((t) => [t.number, t.name, t.lines.length])).toEqual(
      withResults.data!.icTransactions.map((t) => [t.number, t.name, t.lines.length]),
    );
    expect(without.data!.financialTransactions.map((f) => [f.code, f.categoryName])).toEqual(
      withResults.data!.financialTransactions.map((f) => [f.code, f.categoryName]),
    );
    expect(without.data!.financialStatements.lines.find((l) => l.key === "revenue")?.value).toBe(10000000);
  });

  it("waarschuwt als het opgegeven aantal niet klopt", async () => {
    const r = await parseClientDataSheet(await buildFixture({ declaredIc: 5, declaredFt: 1 }));
    const msgs = r.report.items.map((i) => i.message);
    expect(msgs).toContain("Opgegeven aantal transacties is 5, gevonden met inhoud: 3.");
    expect(msgs.some((m) => m.startsWith("Opgegeven aantal financiële"))).toBe(true);
  });

  it("weigert een bestand zonder verplicht tabblad", async () => {
    const r = await parseClientDataSheet(await buildFixture({ omitSheet: "Financial Transactions" }));
    expect(r.data).toBeNull();
    expect(errors(r)[0].message).toContain("Tabblad niet gevonden");
  });

  it("weigert iets dat geen Excelbestand is", async () => {
    const r = await parseClientDataSheet(Buffer.from("geen excel"));
    expect(r.data).toBeNull();
    expect(errors(r)).toHaveLength(1);
  });
});

describe("transacties herkennen bij een nieuwe import of nieuw jaar", () => {
  it("behoudt sleutels van bestaande transacties en geeft nieuwe een eigen sleutel", async () => {
    let n = 0;
    const key = () => `k${++n}`;
    const prev = (await parseClientDataSheet(await buildFixture())).data!;
    assignKeys(prev, null, key);

    const ic = [
      { name: "New dummy transaction", lines: [["DH1", "DO2", "EUR", 5] as [string, string, string, number]] },
      ...DEFAULT_IC.slice().reverse(), // andere volgorde, andere nummers
    ].filter((t) => t.name !== "Licence of trademarks");
    const ft = [DEFAULT_FT[0], { name: "Cash pool", lines: [...DEFAULT_FT[1].lines, { lender: "DH1", borrower: "DO3", principal: 1 }] }];
    const next = (await parseClientDataSheet(await buildFixture({ icTransactions: ic, ftCategories: ft }))).data!;
    const m = assignKeys(next, prev, key);

    const keyOf = (d: typeof prev, name: string) => d.icTransactions.find((t) => t.name === name)!.key;
    expect(keyOf(next, "Sale of finished goods")).toBe(keyOf(prev, "Sale of finished goods"));
    expect(keyOf(next, "Provision of management services")).toBe(keyOf(prev, "Provision of management services"));
    expect(m.icNew).toEqual(["1. New dummy transaction"]);
    expect(m.icGone).toEqual(["3. Licence of trademarks"]);
    expect(next.financialTransactions.slice(0, 3).map((f) => f.key)).toEqual(prev.financialTransactions.map((f) => f.key));
    expect(m.ftNew).toEqual(["B2 DH1 → DO3"]);
    expect(m.ftGone).toEqual([]);
  });
  it("herkent alleen op naam (zonder hoofdletter- en spatieverschil) en laat met de hand koppelen", async () => {
    let n = 0;
    const key = () => `k${++n}`;
    const prev = (await parseClientDataSheet(await buildFixture())).data!;
    assignKeys(prev, null, key);
    // Zelfde volgorde, maar transactie 3 heeft een andere naam en transactie 1 alleen andere hoofdletters/spaties.
    const ic = DEFAULT_IC.map((t, i) =>
      i === 0 ? { ...t, name: `  ${t.name.toUpperCase()}  ` } : t.name === "Licence of trademarks" ? { ...t, name: "Licence of brand names" } : t,
    );
    const next = (await parseClientDataSheet(await buildFixture({ icTransactions: ic }))).data!;
    const m = assignKeys(next, prev, key);
    expect(m.icNew).toEqual(["3. Licence of brand names"]);
    expect(m.icGone).toEqual(["3. Licence of trademarks"]);
    expect(next.icTransactions[0].key).toBe(prev.icTransactions[0].key);
    const renamed = next.icTransactions.find((t) => t.name === "Licence of brand names")!;
    const old = prev.icTransactions.find((t) => t.name === "Licence of trademarks")!;
    expect(linkIcTransactions(next, prev, new Map([[renamed.key, old.key]]))).toBe(1);
    expect(renamed.key).toBe(old.key);
    const after = matchingFromKeys(next, prev, m);
    expect(after.icNew).toEqual([]);
    expect(after.icGone).toEqual([]);
    // Een sleutel die al in gebruik is, wordt niet nog een keer gekoppeld.
    expect(linkIcTransactions(next, prev, new Map([[next.icTransactions[1].key, old.key]]))).toBe(0);
  });
  it("waarschuwt bij dubbele transactienamen", async () => {
    const ic = [DEFAULT_IC[0], { ...DEFAULT_IC[1], name: DEFAULT_IC[0].name.toLowerCase() }];
    const r = await parseClientDataSheet(await buildFixture({ icTransactions: ic }));
    expect(r.report.items.some((i) => /dezelfde naam/.test(i.message))).toBe(true);
  });
});
