import { z } from "zod";

// Gegevens uit de client data sheet, zoals ze in dossier_data.data staan.
// Bij een wijziging in de structuur: SCHEMA_VERSION verhogen en een omzetting
// voor oude versies toevoegen.
export const SCHEMA_VERSION = 1;

const text = z.string().nullable();
const num = z.number().nullable();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

export const entitySchema = z.object({ name: z.string(), abbreviation: text });
export const activitySchema = z.object({ entity: text, description: z.string() });
export const competitorSchema = z.object({ name: z.string(), website: text });
export const headcountSchema = z.object({ department: z.string(), fte: num });

export const generalQuestionSchema = z.object({
  number: z.number().int(),
  question: z.string(),
  answer: text,
  explanation: text,
});

export const icLineSchema = z.object({
  seller: text,
  buyer: text,
  currency: text,
  amount: num,
});

export const icTransactionSchema = z.object({
  key: z.string(),
  number: z.number().int(),
  name: text,
  characterisationSeller: text,
  characterisationBuyer: text,
  tpMethod: text,
  profitLevelIndicator: text,
  tpPolicy: text,
  hasBenchmark: text,
  testedParty: text,
  lines: z.array(icLineSchema),
});

export const financialTransactionSchema = z.object({
  key: z.string(),
  code: z.string(),
  category: z.string(),
  categoryName: text,
  lender: text,
  borrower: text,
  borrowerCountry: text,
  currency: text,
  amountOrInterest: num,
  principal: num,
  interestRate: num,
  issueDate: isoDate,
  maturityDate: isoDate,
  fixedFloating: text,
  secured: text,
  subordinated: text,
  creditRatingLender: text,
  tpMethod: text,
  hasBenchmark: text,
  purpose: text,
  lenderRole: text,
  borrowerRole: text,
});

export const benchmarkSchema = z.object({
  transactionNumber: z.number().int().nullable(),
  transactionName: text,
  performed: text,
  year: text,
  numberOfCompanies: num,
  maximum: num,
  upperQuartile: num,
  median: num,
  lowerQuartile: num,
  minimum: num,
  yearsSelected: text,
  comparabilityAdjustments: text,
});

/** Benchmark per categorie financiële transacties (A-T) uit het benchmarktabblad. */
export const ftBenchmarkSchema = benchmarkSchema.omit({ transactionNumber: true, transactionName: true }).extend({
  category: z.string(),
  categoryName: text,
});

export const statementLineSchema = z.object({
  key: z.string().nullable(),
  label: z.string(),
  value: num,
});

export const chartSchema = z.object({
  kind: z.enum(["legal", "organisational"]),
  images: z.number().int(),
});

export const clientDataSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  groupName: text,
  financialYear: z.number().int().nullable(),
  /** Land van de local file; ontbreekt bij sheets van vóór de landcel. */
  country: text.optional(),
  coveredGroup: z.object({ name: text, abbreviation: text }),
  entities: z.array(entitySchema),
  activities: z.array(activitySchema),
  competitors: z.array(competitorSchema),
  headcount: z.array(headcountSchema),
  headcountTotal: num,
  general: z.array(generalQuestionSchema),
  icTransactions: z.array(icTransactionSchema),
  financialTransactions: z.array(financialTransactionSchema),
  benchmarks: z.array(benchmarkSchema),
  /** Ontbreekt bij imports van vóór client data sheet v2. */
  ftBenchmarks: z.array(ftBenchmarkSchema).optional(),
  financialStatements: z.object({
    financialYear: z.number().int().nullable(),
    currency: text,
    lines: z.array(statementLineSchema),
  }),
  charts: z.array(chartSchema),
});

export type ClientData = z.infer<typeof clientDataSchema>;
export type IcTransaction = z.infer<typeof icTransactionSchema>;
export type FinancialTransaction = z.infer<typeof financialTransactionSchema>;
export type FtBenchmark = z.infer<typeof ftBenchmarkSchema>;
export type GeneralQuestion = z.infer<typeof generalQuestionSchema>;

export type Severity = "error" | "warning" | "info";
export type ReportItem = { severity: Severity; sheet: string; message: string; cell?: string };

export type ImportReport = {
  items: ReportItem[];
  counts: {
    entities: number;
    icTransactions: number;
    icLines: number;
    financialTransactions: number;
    benchmarks: number;
    generalQuestions: number;
  };
  matching?: {
    icNew: string[];
    icMatched: string[];
    icGone: string[];
    ftNew: string[];
    ftMatched: string[];
    ftGone: string[];
  };
};
