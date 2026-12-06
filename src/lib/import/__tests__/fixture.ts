import ExcelJS from "exceljs";

/**
 * Bouwt een synthetische client data sheet met DUMMYDATA in dezelfde opzet als
 * het echte invoerbestand. `pad` voegt extra lege/ingevoegde regels toe om te
 * bewijzen dat de import niet van vaste celadressen afhangt.
 */
export type FixtureOptions = {
  pad?: number;
  entities?: number;
  icTransactions?: { name: string; lines: [string, string, string, number | string][]; method?: string; benchmark?: string }[];
  ftCategories?: { name: string; lines: { lender: string; borrower: string; principal: number | string; rate?: number; issue?: Date; maturity?: Date }[] }[];
  declaredIc?: number;
  declaredFt?: number;
  omitSheet?: string;
  /** Formules zonder opgeslagen uitkomst, zoals sommige programma's (niet Excel) opslaan. */
  noFormulaResults?: boolean;
};

const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

export const DEFAULT_IC: NonNullable<FixtureOptions["icTransactions"]> = [
  { name: "Provision of management services", lines: [["DH1", "DO2", "EUR", 120000], ["DH1", "DO3", "EUR", 80000]], method: "TNMM", benchmark: "Yes" },
  { name: "Sale of finished goods", lines: [["DO2", "DS4", "USD", 2500000]], method: "TNMM", benchmark: "No" },
  { name: "Licence of trademarks", lines: [["DH1", "DS4", "EUR", "1.234,56"]], method: "External CUP", benchmark: "No" },
];

export const DEFAULT_FT: NonNullable<FixtureOptions["ftCategories"]> = [
  {
    name: "Long term loans",
    lines: [
      { lender: "DH1", borrower: "DO2", principal: 5000000, rate: 0.045, issue: new Date(Date.UTC(2024, 0, 1)), maturity: new Date(Date.UTC(2029, 0, 1)) },
      { lender: "DH1", borrower: "DO3", principal: 2000000, rate: 0.05 },
    ],
  },
  { name: "Cash pool", lines: [{ lender: "DH1", borrower: "DS4", principal: 750000, rate: 0.031 }] },
];

export async function buildFixture(opts: FixtureOptions = {}): Promise<Buffer> {
  const pad = opts.pad ?? 0;
  const fx = <T,>(formula: string, result: T) => (opts.noFormulaResults ? { formula } : { formula, result }) as ExcelJS.CellFormulaValue;
  const wb = new ExcelJS.Workbook();
  const sheet = (name: string) => (opts.omitSheet === name ? new ExcelJS.Workbook().addWorksheet(name) : wb.addWorksheet(name));
  const padRows = (ws: ExcelJS.Worksheet, row: number) => {
    for (let i = 0; i < pad; i++) ws.getCell(row + i, 3).value = null;
    return row + pad;
  };

  // --- Intro ---------------------------------------------------------------
  {
    const ws = sheet("Local File input sheet intro");
    ws.getCell("C5").value = "Local File data input sheet";
    let r = 14 + pad;
    ws.getCell(r, 3).value = "General information";
    ws.getCell(r, 7).value = "Explanation data entry";
    ws.getCell(r + 1, 3).value = "Name MNE group:";
    ws.getCell(r + 1, 4).value = "Dummy Holding Group";
    ws.getCell(r + 2, 3).value = "Financial Year";
    ws.getCell(r + 2, 4).value = 2025;
    r += 6;
    ws.getCell(r, 3).value = "Legal entities/ tax payers covered by the local file";
    ws.getCell(r + 1, 4).value = "Name";
    ws.getCell(r + 1, 5).value = "Abbreviation";
    ws.getCell(r + 1, 7).value = "Explanation data entry";
    ws.getCell(r + 2, 3).value = "Name total group covered in Local File";
    ws.getCell(r + 2, 4).value = "Dummy NL group";
    ws.getCell(r + 2, 5).value = "DNL";
    r = padRows(ws, r + 4);
    const names = ["Dummy Holding BV", "Dummy Operations BV", "Dummy Services BV", "Dummy Sales GmbH", "Dummy Five BV", "Dummy Six BV", "Dummy Seven BV", "Dummy Eight BV", "Dummy Nine BV"];
    const n = opts.entities ?? 4;
    for (let i = 0; i < Math.max(n, 7); i++, r++) {
      ws.getCell(r, 2).value = i + 1;
      ws.getCell(r, 3).value = i === 0 ? "Name Local Tax Payer (top entity): " : `Name Legal entity/Tax Payer included (${i})`;
      if (i < n) {
        ws.getCell(r, 4).value = names[i];
        ws.getCell(r, 5).value = `D${["H", "O", "O", "S", "F", "X", "V", "E", "N"][i]}${i + 1}`;
      }
    }
    r += 1;
    ws.getCell(r, 3).value = "Example";
    ws.getCell(r + 1, 4).value = "Production Example BV";
    r += 4;
    ws.getCell(r, 3).value = "Legal entities/ tax payers description of activities";
    ws.getCell(r + 1, 4).value = "Description core/main activities";
    ws.getCell(r + 1, 7).value = "Explanation data entry";
    r += 2;
    for (let i = 0; i < n; i++, r++) {
      ws.getCell(r, 2).value = i + 1;
      ws.getCell(r, 3).value = { formula: `D${i + 1}`, result: names[i] };
      ws.getCell(r, 4).value = i === 0 ? "Holding and financing" : "Operating company";
    }
    ws.getCell(r + 1, 3).value = "Example";
    ws.getCell(r + 2, 3).value = "Holding BV";
    ws.getCell(r + 2, 4).value = "Holding company";
    r += 5;
    ws.getCell(r, 3).value = "Key competitors";
    ws.getCell(r + 1, 3).value = "Name ";
    ws.getCell(r + 1, 4).value = "Website";
    ws.getCell(r + 2, 3).value = "Competitor One";
    ws.getCell(r + 2, 4).value = "competitor-one.example";
    ws.getCell(r + 4, 3).value = "Example";
    ws.getCell(r + 5, 3).value = "KPN";
    r += 8;
    ws.getCell(r, 3).value = "Headcount as per year end";
    ws.getCell(r + 1, 3).value = "Department";
    ws.getCell(r + 1, 4).value = "FTE";
    ws.getCell(r + 2, 3).value = "Management";
    ws.getCell(r + 2, 4).value = 3;
    ws.getCell(r + 3, 3).value = "Finance";
    ws.getCell(r + 3, 4).value = 4.5;
    ws.getCell(r + 5, 3).value = "Total";
    ws.getCell(r + 5, 4).value = { formula: "SUM(D1:D2)", result: 7.5 };
    ws.getCell(r + 7, 3).value = "Example";
  }

  // --- General -------------------------------------------------------------
  {
    const ws = sheet("General");
    ws.getCell("B13").value = "Questions";
    ws.getCell("E13").value = "Answer";
    ws.getCell("G13").value = "Explanation";
    const qs: [string, string, string | null][] = [
      ["Was/were the entity(ies) under review involved in a business restructuring?", "Yes", "Dummy: function X moved to DO2 per 1 July."],
      ["Was/were the entity(ies) under review involved in a transfer of intangibles?", "No", null],
    ];
    let r = 15 + pad;
    qs.forEach(([q, a, expl], i) => {
      ws.mergeCells(r, 2, r + 1, 3);
      ws.getCell(r, 2).value = `Question ${i + 1}: ${q}`;
      ws.getCell(r, 5).value = a;
      ws.getCell(r + 3, 2).value = { formula: `IF(E${r}="No","no info","Please provide details")`, result: "Please provide details on your anwer in the box below:" };
      ws.mergeCells(r + 5, 2, r + 24, 3);
      if (expl) ws.getCell(r + 5, 2).value = expl;
      r += 27;
    });
  }

  // --- Intercompany Transactions ---------------------------------------------
  {
    const ws = sheet("Intercompany Transactions");
    const tx = opts.icTransactions ?? DEFAULT_IC;
    ws.getCell("B14").value = "Number of intercompany transaction (per transaction type)";
    ws.getCell("G14").value = opts.declaredIc ?? tx.length;
    const h = 17 + pad;
    ws.getCell(h, 2).value = "Intercompany transactions under review";
    ws.getCell(h, 13).value = "Characterisation Seller/provider/lender";
    ws.getCell(h, 15).value = "Characterisation Buyer/recipient/borrower";
    ws.getCell(h, 23).value = "Has a benchmark study been performed for this transaction?";
    ws.getCell(h + 1, 17).value = "Transfer Pricing Method applied";
    ws.getCell(h + 1, 19).value = "Profit Level Indicator";
    ws.getCell(h + 1, 25).value = "Tested party";
    const hdr: [number, string][] = [[2, "# "], [3, "Transaction name"], [5, "Seller/provider/lender"], [7, "Buyer/recipient/borrower"], [9, "Currency"], [11, "Transaction amount"], [21, "Transfer Pricing policy"]];
    for (const [c, v] of hdr) ws.getCell(h + 2, c).value = v;
    ws.getCell(h + 4, 2).value = "Example";
    ws.getCell(h + 5, 3).value = "Sale of goods";
    ws.getCell(h + 5, 5).value = "Production Example BV";
    ws.getCell(h + 5, 7).value = "Distribution Example GmbH";
    ws.getCell(h + 5, 11).value = 1000000;
    let r = h + 8;
    tx.forEach((t, i) => {
      ws.getCell(r, 2).value = i === 0 ? 1 : fx(`B${r - 1}+1`, i + 1);
      ws.getCell(r, 3).value = t.name;
      ws.getCell(r, 13).value = "Service provider";
      ws.getCell(r, 15).value = "Service recipient";
      ws.getCell(r, 17).value = t.method ?? "TNMM";
      ws.getCell(r, 19).value = "N/a";
      ws.getCell(r, 21).value = "NCP 5%";
      ws.getCell(r, 23).value = t.benchmark ?? "No";
      t.lines.forEach((l, j) => {
        ws.getCell(r + j, 5).value = l[0];
        ws.getCell(r + j, 7).value = l[1];
        ws.getCell(r + j, 9).value = l[2];
        ws.getCell(r + j, 11).value = l[3];
      });
      for (let j = t.lines.length; j < t.lines.length + 4 + pad; j++) ws.getCell(r + j, 4).value = "N/a";
      r += t.lines.length + 6 + pad;
    });
    // leeg sjabloonblok
    ws.getCell(r, 2).value = fx(`B${r - 1}+1`, tx.length + 1);
    ws.getCell(r, 4).value = "N/a";
  }

  // --- Financial Transactions -------------------------------------------------
  {
    const ws = sheet("Financial Transactions");
    const cats = opts.ftCategories ?? DEFAULT_FT;
    ws.getCell("B15").value = "Number of intercompany Financial Transactions";
    ws.getCell("G15").value = opts.declaredFt ?? cats.length;
    const h = 18 + pad;
    ws.getCell(h, 2).value = "Intercompany transactions under review";
    ws.getCell(h, 33).value = "Has a benchmark study been performed for this transaction?";
    const h1: [number, string][] = [[9, "Country of the borrower"], [13, "Transaction amount/interest"], [15, "Principle amount"], [17, "Interest percentage"], [29, "Credit rating lender"], [31, "Transfer Pricing Method applied"]];
    for (const [c, v] of h1) ws.getCell(h + 1, c).value = v;
    const h2: [number, string][] = [[2, "# "], [3, "Transaction name"], [5, "Lender/CPL/Guarantor"], [7, "Borrower"], [11, "Currency"], [19, "Issue date"], [21, "Maturity date"], [23, "Fixed/Floating"], [25, "Secured/unsecured"], [27, "Subordinated"], [35, "Purpose of loan"], [37, "Lender/CPL/Guarantor"], [39, "Borrower/Guarantee"]];
    for (const [c, v] of h2) ws.getCell(h + 2, c).value = v;
    ws.getCell(h + 4, 2).value = "Example";
    ws.getCell(h + 5, 3).value = "Intercompany Loan";
    ws.getCell(h + 5, 5).value = "Production Example BV";
    ws.getCell(h + 5, 7).value = "Distribution Example GmbH";
    ws.getCell(h + 5, 15).value = 50000000;
    let r = h + 8;
    cats.forEach((cat, ci) => {
      const letter = String.fromCharCode(65 + ci);
      const size = Math.max(10, cat.lines.length);
      for (let j = 0; j < size; j++) {
        const row = r + j;
        const l = cat.lines[j];
        ws.getCell(row, 2).value = fx(`IF(E${row}="","","${letter}${j + 1}")`, l || j === 0 ? `${letter}${j + 1}` : "");
        if (j === 0) {
          ws.getCell(row, 3).value = cat.name;
          ws.getCell(row, 31).value = "External CUP";
          ws.getCell(row, 33).value = "Yes";
        }
        if (!l) {
          ws.getCell(row, 4).value = "N/a";
          continue;
        }
        ws.getCell(row, 5).value = l.lender;
        ws.getCell(row, 7).value = l.borrower;
        ws.getCell(row, 9).value = "Netherlands";
        ws.getCell(row, 11).value = "EUR";
        ws.getCell(row, 15).value = l.principal;
        if (l.rate !== undefined) ws.getCell(row, 17).value = l.rate;
        if (l.issue) ws.getCell(row, 19).value = l.issue;
        if (l.maturity) ws.getCell(row, 21).value = l.maturity;
        ws.getCell(row, 23).value = "Fixed";
        ws.getCell(row, 37).value = "Lender";
        ws.getCell(row, 39).value = "Borrower";
      }
      r += size + 1 + pad;
    });
  }

  // --- Benchmark study ---------------------------------------------------------
  {
    const ws = sheet("Benchmark study");
    let r = 13 + pad;
    const tx = opts.icTransactions ?? DEFAULT_IC;
    tx.forEach((t, i) => {
      ws.getCell(r, 2).value = "Intercompany Transactions";
      ws.getCell(r + 1, 2).value = fx("x", i + 1);
      ws.getCell(r + 1, 3).value = { formula: "x", result: t.name };
      ws.getCell(r + 2, 9).value = "Explanation data entry";
      ws.getCell(r + 3, 3).value = "Has a benchmark study been performed for this transaction?";
      ws.getCell(r + 3, 7).value = t.benchmark ?? "No";
      ws.getCell(r + 3, 9).value = "Please select from drop down menu";
      if ((t.benchmark ?? "No") === "Yes") {
        ws.getCell(r + 5, 3).value = 'If question 1 is "yes", when has the benchmark been performed?';
        ws.getCell(r + 5, 7).value = 2024;
        ws.getCell(r + 9, 3).value = "lnterquartile range";
        ws.getCell(r + 9, 5).value = "Weighted Average";
        const qs: [string, number][] = [["Number of Companies", 18], ["Maximum", 0.21], ["75th - Percentile", 0.09], ["Median", 0.06], ["25th - Percentile", 0.03], ["Minimum", 0.01]];
        qs.forEach(([l, v], k) => {
          ws.getCell(r + 11 + 2 * k, 3).value = l;
          ws.getCell(r + 11 + 2 * k, 5).value = v;
        });
        ws.getCell(r + 23, 3).value = "Which years have been selected in the benchmark study?";
        ws.getCell(r + 23, 7).value = "2021-2023";
        ws.getCell(r + 25, 3).value = "Have any comparability adjustments been made?";
        ws.getCell(r + 25, 7).value = "No";
      }
      r += 29;
    });
  }

  // --- Financial statements ---------------------------------------------------
  {
    const ws = sheet("Financial statements");
    let r = 12 + pad;
    ws.getCell(r, 2).value = "Abbreviated financial statement";
    ws.getCell(r, 12).value = "Explanation data entry";
    ws.getCell(r + 1, 3).value = "Financial year:";
    ws.getCell(r + 1, 9).value = fx("x", 2025);
    ws.getCell(r + 2, 3).value = "Currency";
    ws.getCell(r + 2, 9).value = "EUR";
    ws.getCell(r + 2, 12).value = "Please provide the consolidated figures";
    ws.getCell(r + 3, 3).value = "Description";
    r += 5;
    const lines: [string, number | string][] = [["Revenue", 10000000], ["Cost of Goods Sold", -6000000], ["Gross Profit", 4000000], ["Operating expenses", -2500000], ["Operating profit (Earnings before interest and tax)", 1500000], ["Net result", 1100000], ["Operating margin", "n.a."]];
    for (const [l, v] of lines) {
      ws.getCell(r, 3).value = l;
      ws.getCell(r, 9).value = v;
      r += 2;
    }
  }

  // --- Charts ---------------------------------------------------------------
  {
    const ws = sheet("Charts");
    ws.getCell(11 + pad, 3).value = "Legal Structure chart";
    ws.getCell(11 + pad, 15).value = "Explanation data entry";
    ws.getCell(40 + pad, 3).value = "Organisational chart";
    const id = wb.addImage({ buffer: PNG_1PX as unknown as ExcelJS.Buffer, extension: "png" });
    ws.addImage(id, { tl: { col: 2, row: 14 + pad }, ext: { width: 10, height: 10 } });
    ws.addImage(id, { tl: { col: 16, row: 20 + pad }, ext: { width: 10, height: 10 } }); // voorbeeld rechts
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
