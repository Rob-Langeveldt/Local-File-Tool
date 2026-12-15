/**
 * Koppen in het Word-rapport per sectie, volgens Robs Word-sjabloon.
 * Sleutel = sectiesleutel; voor transacties het deel na "ic:<id>." of "ft:<id>.".
 * h1/h2/h3 zijn genummerde koppen (1., 1.1., 1.1.1.), sub is een ongenummerde tussenkop.
 */
export type HeadingSpec = { h1?: string; h2?: string; h3?: string; sub?: string };

export const CHAPTER_HEADINGS: Record<string, HeadingSpec> = {
  "std.ch1.objectives": { h1: "Objectives and Scope" },
  "std.ch1.masterfile": { h2: "Master File" },
  "std.ch1.localfile": { h2: "Local File" },
  "std.ch2.intro": { h1: "Executive summary" },
  "h.ch2.background": { h2: "Company background" },
  "std.ch2.transactions_intro": { h2: "Controlled transactions" },
  "h.ch2.fa_summary": { h2: "Summary of Functional Analysis" },
  "std.ch2.summary_intro": { h2: "Controlled Transactions Summary" },
  "std.ch2.conclusion": { h2: "Conclusion" },
  // Hoofdstuk 3 heet in het sjabloon naar de klant
  "std.ch3.intro": { h1: "{klantnaam}" },
  "std.ch3.entities_intro": { h2: "Local Entities covered by the Local File" },
  "h.ch3.background": { h2: "Background and history" },
  "std.ch3.legal_intro": { h2: "Group legal structure" },
  "std.ch3.workforce_intro": { h2: "Local workforce" },
  "std.ch3.orgchart_intro": { h2: "Local organization chart" },
  "h.ch3.strategy": { h2: "Description of business strategies" },
  "std.ch3.restructurings_intro": { h2: "Business Restructurings and Intangible Transfers" },
  "r.ch3.restructurings": { h3: "Business Restructurings" },
  "r.ch3.intangibles": { h3: "Intangible Transfers" },
  "std.ch3.competitors_intro": { h2: "Key Competitors" },
  "std.ch4.intro": { h1: "Functional Analysis" },
  "std.ch4.functions_intro": { h2: "Functions" },
  "std.ch4.assets_intro": { h2: "Assets Employed" },
  "h.ch4.assets_tangible": { h3: "Tangible Assets" },
  "h.ch4.assets_intangible": { h3: "Intangible Assets" },
  "std.ch4.risks_intro": { h2: "Risks Assumed" },
  "h.ch4.conclusion": { h2: "Conclusion" },
  "std.ch5.methods": { h1: "Transfer Pricing Methods" },
  "std.ch6.intro": { h1: "Controlled transactions" },
  "std.ch6.volumes_intro": { h2: "Volumes of the controlled transactions" },
  "std.ch6.policies_intro": { h2: "Transfer pricing policies" },
  "std.ch7.position_intro": { h1: "Financial information", h2: "Financial position of {klantnaam}" },
  "r.ch7.tax_position": { h2: "Tax position" },
};

export const IC_HEADINGS: Record<string, HeadingSpec> = {
  description: { sub: "Description and characterization" },
  cost_recharge: { sub: "Cost recharge and allocation" },
  policy: { sub: "Transfer pricing policy" },
  method_intro: { sub: "Transfer Pricing Method selection" },
  economic_intro: { sub: "Economic Analysis" },
  multiyear: { sub: "Multi-year analysis" },
  adjustments: { sub: "Comparability Adjustments" },
  corroborative: { sub: "Corroborative analysis" },
  conclusion: { sub: "Conclusion" },
};

export const FT_HEADINGS: Record<string, HeadingSpec> = {
  method: { sub: "Transfer Pricing Method selection" },
  economic_intro: { sub: "Economic Analysis" },
  economic: { sub: "Economic Analysis" },
  conclusion: { sub: "Conclusion" },
};

export const APPENDICES = ["Appendix A: Annual Accounts", "Appendix B: Benchmark studies", "Appendix C: Intercompany agreements"];

export function headingFor(key: string): HeadingSpec | undefined {
  const m = key.match(/^(ic|ft):[^.]+\.(.+)$/);
  if (!m) return CHAPTER_HEADINGS[key];
  const rest = m[2];
  if (m[1] === "ic") return rest.startsWith("method.") ? undefined : IC_HEADINGS[rest];
  return FT_HEADINGS[rest];
}
