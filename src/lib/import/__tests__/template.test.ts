import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseClientDataSheet } from "../parse";

/**
 * Test op de dummyversie van Rob's echte sjabloon. Het bestand staat niet in de
 * repository; maak het met scripts/make_dummy_sheet.py en draai:
 *   LF_DUMMY_SHEET=/pad/naar/dummy.xlsx npm test
 */
const path = process.env.LF_DUMMY_SHEET;

describe.skipIf(!path)("dummyversie van het echte sjabloon", () => {
  it("leest alle onderdelen zonder opmerkingen", async () => {
    const r = await parseClientDataSheet(readFileSync(path!));
    expect(r.report.items).toEqual([]);
    expect(r.report.counts).toEqual({ entities: 4, icTransactions: 6, icLines: 10, financialTransactions: 6, benchmarks: 6, generalQuestions: 4 });
    const d = r.data!;
    expect(d.groupName).toBe("Dummy Group");
    expect(d.financialTransactions.map((f) => f.code)).toEqual(["A1", "A2", "A3", "B1", "B2", "C1"]);
    expect(d.financialTransactions[2]).toMatchObject({ borrower: "Dummy GmbH", principal: 3000000, interestRate: 0.05, issueDate: "2025-03-01", subordinated: "Yes" });
    expect(d.general.filter((g) => g.explanation).map((g) => g.number)).toEqual([1, 3]);
    expect(d.financialStatements.lines.find((l) => l.key === "net_result")?.value).toBe(1465000);
    expect(d.charts).toEqual([{ kind: "legal", images: 1 }, { kind: "organisational", images: 1 }]);
  });
});
