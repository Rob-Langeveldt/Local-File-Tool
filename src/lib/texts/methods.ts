/**
 * Koppeling van de keuzelijst "Transfer Pricing Method applied" in de client
 * data sheet aan de regelteksten (tabblad "TP method data sheet" van het
 * oude Excel-tool). Per gekozen methode bestaat een set overwegingen, één per
 * rij van de methodetabel in het rapport.
 */
export type RuleSet = "internal_cup" | "external_cup" | "cplm" | "rpm" | "psm" | "tnmm";
export type MethodRow = { row: string; label: string; templateKey: string };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

const MAP: [RegExp, RuleSet][] = [
  [/^internalcup/, "internal_cup"],
  [/^externalcup/, "external_cup"],
  [/^costplus|^cplm/, "cplm"],
  [/^resaleprice|^rpm/, "rpm"],
  [/^profitsplit|^psm/, "psm"],
  [/^tnmm|^transactionalnetmargin/, "tnmm"],
];

export const RULE_SET_LABEL: Record<RuleSet, string> = {
  internal_cup: "Internal CUP",
  external_cup: "External CUP",
  cplm: "Cost Plus Method",
  rpm: "Resale Price Minus method",
  psm: "Profit Split Method",
  tnmm: "TNMM",
};

/** null = geen regeltekst (US-methoden, Other, N/a of leeg): handmatig schrijven. */
export function ruleSetFor(method: string | null | undefined): RuleSet | null {
  if (!method) return null;
  const n = norm(method);
  for (const [re, set] of MAP) if (re.test(n)) return set;
  return null;
}

export function methodRows(set: RuleSet): MethodRow[] {
  if (set === "internal_cup" || set === "external_cup") {
    return [
      { row: "cup", label: "CUP", templateKey: `rule.method.${set}.cup` },
      { row: "others", label: "RPM / CPLM / PSM / TNMM", templateKey: `rule.method.${set}.others` },
    ];
  }
  return (["cup", "rpm", "cplm", "psm", "tnmm"] as const).map((m) => ({
    row: m,
    label: m.toUpperCase(),
    templateKey: `rule.method.${set}.${m}`,
  }));
}
