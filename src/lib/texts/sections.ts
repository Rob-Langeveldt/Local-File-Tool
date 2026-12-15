/**
 * Sectie-indeling van de local file, afgeleid van de ingelezen client data
 * sheet. Volgt het voorstel dat Rob heeft gekregen (soorten A/S/R/H):
 *   S = standaardtekst uit de bibliotheek, R = regeltekst (hangt af van een
 *   keuze in de sheet), H = handmatig. Automatische onderdelen (A: tabellen,
 *   organogrammen) staan als `auto` bij de tekst waar ze in Word op volgen.
 *
 * Sectiesleutels zijn stabiel over de jaren heen: transactieteksten hangen
 * aan de transactiesleutel die de import bij elk jaar opnieuw koppelt.
 */
import type { ClientData, FinancialTransaction, IcTransaction } from "@/lib/import/schema";
import { methodRows, ruleSetFor, RULE_SET_LABEL } from "./methods";
import { TEMPLATE_BY_KEY } from "./defaults";
import type { TableRef } from "./tables";

export type SectionKind = "S" | "R" | "H" | "A";

export type SectionDef = {
  key: string;
  title: string;
  /** S standaardtekst, R regeltekst, H handmatig, A alleen tabel(len) uit de sheet. */
  kind: SectionKind;
  /** S en R: welke bibliotheektekst. */
  templateKey?: string;
  /** R: de keuze in de sheet waarop de regeltekst is gebaseerd. */
  basis?: string;
  /** H: schrijfwijzer. */
  guidance?: string;
  /** H: blijft in Word weg als er geen tekst is. */
  optional?: boolean;
  /** Tabblad General: vraagnummers die bij deze sectie horen. */
  general?: number[];
  /** Tabellen en organogrammen uit de sheet, op de plek waar ze in het Word-sjabloon staan. */
  tables?: TableRef[];
  /** Tabellen staan in het sjabloon vóór de tekst in plaats van erna. */
  tablesFirst?: boolean;
  /** Melding bij deze sectie (bijvoorbeeld: geen regeltekst voor deze methode). */
  warning?: string;
  /** Extra invulvelden (transactienaam en -nummer). */
  values?: Record<string, string>;
};

export type SectionGroup = { id: string; title: string; sections: SectionDef[] };

const S = (templateKey: string, extra: Partial<SectionDef> = {}): SectionDef => ({
  key: templateKey,
  title: TEMPLATE_BY_KEY.get(templateKey)?.title ?? templateKey,
  kind: "S",
  templateKey,
  ...extra,
});
const H = (key: string, title: string, guidance: string, extra: Partial<SectionDef> = {}): SectionDef => ({ key, title, kind: "H", guidance, ...extra });

const yes = (v: string | null | undefined) => !!v && /^y(es)?$|^ja$/i.test(v.trim());

/** Waarschuwing als de standaardtekst "geen ..." niet past bij het antwoord in tabblad General. */
function contradicts(data: ClientData | null, q: number, what: string): string | undefined {
  const g = data?.general.find((x) => x.number === q);
  return yes(g?.answer) ? `In tabblad General is vraag ${q} met Yes beantwoord, maar deze standaardtekst zegt dat er ${what}. Pas de tekst aan.` : undefined;
}

function icSections(data: ClientData, t: IcTransaction): SectionDef[] {
  const p = `ic:${t.key}`;
  const values = { transactie: t.name ?? `Transaction ${t.number}`, transactienummer: String(t.number) };
  const v = { values };
  const ic = t.key;
  const out: SectionDef[] = [
    H(`${p}.description`, "Description and characterization", "Beschrijf wat er wordt geleverd of verricht, tussen welke partijen en op welke contractuele basis. Vermeld wijzigingen ten opzichte van vorig jaar.", v),
    H(`${p}.cost_recharge`, "Cost recharge and allocation", "Beschrijf hoe de kosten worden bepaald en doorbelast (directe/indirecte toerekening, verdeelsleutel, pass-through kosten). Laat leeg als dit niet van toepassing is.", { ...v, optional: true }),
    H(`${p}.policy`, "Transfer pricing policy", "Beschrijf het toegepaste beleid (bijvoorbeeld kostprijs plus een opslag gelijk aan de mediaan van de benchmark). De karakteriseringstabel komt automatisch uit de sheet.", { ...v, tables: [{ kind: "ic_characterisation", ic }] }),
    S("std.ic.method_intro", { key: `${p}.method_intro`, title: "Transfer Pricing Method selection", ...v, tables: [{ kind: "ic_method_summary", ic }] }),
    S("std.ic.tested_party", { key: `${p}.tested_party`, ...v }),
  ];

  const set = ruleSetFor(t.tpMethod);
  if (set) {
    for (const r of methodRows(set)) {
      out.push({
        key: `${p}.method.${r.row}`,
        title: `Overwegingentabel, rij ${r.label} (methode in sheet: ${RULE_SET_LABEL[set]})`,
        kind: "R",
        templateKey: r.templateKey,
        basis: set,
        values,
      });
    }
  } else {
    out.push(H(`${p}.method.manual`, "Overwegingen per methode", "Voor de gekozen methode bestaat geen regeltekst. Beschrijf per methode (CUP, RPM, CPLM, PSM, TNMM) waarom deze wel of niet is gekozen.", {
      ...v,
      warning: `Methode in de sheet: ${t.tpMethod ?? "niet ingevuld"}. Hiervoor is geen regeltekst; schrijf de overwegingen zelf.`,
    }));
  }

  const bench = data.benchmarks.find((b) => b.transactionNumber === t.number && yes(b.performed));
  out.push(S("std.ic.economic_intro", { key: `${p}.economic_intro`, title: "Economic Analysis", ...v }));
  out.push(H(`${p}.economic`, "Economic Analysis (toelichting)", "Licht de benchmark toe: de activiteiten van de tested party, de zoekstrategie en de gebruikte winstindicator (bijvoorbeeld Mark-up = Operating profit / (Personnel costs + Operating costs)). De benchmarktabel komt automatisch uit de sheet; zonder benchmark staat daar de standaardtekst over marktconforme praktijk.", {
    ...v,
    tables: [{ kind: "ic_benchmark", ic }],
    warning: yes(t.hasBenchmark) && !bench ? "In de sheet staat dat er een benchmark is, maar in het tabblad met benchmarks is die niet als uitgevoerd ingevuld." : undefined,
  }));
  if (bench) {
    out.push(S("std.ic.multiyear", { key: `${p}.multiyear`, title: "Multi-year analysis", ...v }));
    const adj = yes(bench.comparabilityAdjustments) ? "yes" : "no";
    out.push({
      key: `${p}.adjustments`,
      title: `Comparability Adjustments (${adj === "yes" ? "wel" : "niet"} toegepast volgens de sheet)`,
      kind: "R",
      templateKey: `rule.ic.adjustments.${adj}`,
      basis: adj,
      values,
    });
  }
  out.push(H(`${p}.corroborative`, "Corroborative analysis", "Optioneel: een aanvullende onderbouwing (bijvoorbeeld een vergelijking met brancheonderzoek). Blijft in Word weg als je niets invult.", { ...v, optional: true }));
  out.push(S("std.ic.conclusion", { key: `${p}.conclusion`, title: "Conclusion", ...v }));
  return out;
}

function ftSections(t: FinancialTransaction): SectionDef[] {
  const p = `ft:${t.key}`;
  const name = [t.categoryName ?? t.category, t.lender && t.borrower ? `${t.lender} → ${t.borrower}` : null].filter(Boolean).join(", ");
  const values = { transactie: name || t.code, transactienummer: t.code };
  const v = { values };
  const out: SectionDef[] = [
    H(`${p}.description`, "Achtergrond van de financiering", "Beschrijf waarom de financiering is verstrekt, hoe de groep investeringen financiert (mix van eigen en vreemd vermogen, senior/junior) en welke lening in deze paragraaf wordt geanalyseerd.", v),
    S("std.ft.terms_intro", { key: `${p}.terms_intro`, ...v, tables: [{ kind: "ft_terms", ft: t.key }] }),
  ];
  const set = ruleSetFor(t.tpMethod);
  if (set === "internal_cup" || set === "external_cup" || /cup/i.test(t.tpMethod ?? "")) {
    out.push(S("std.ft.method_cup", { key: `${p}.method`, title: "Transfer Pricing Method selection", ...v }));
  } else {
    out.push(H(`${p}.method`, "Transfer Pricing Method selection", "Voor deze methode bestaat geen standaardtekst bij financiële transacties. Beschrijf de gekozen methode en waarom.", {
      ...v,
      warning: `Methode in de sheet: ${t.tpMethod ?? "niet ingevuld"}. Alleen voor CUP is een standaardtekst beschikbaar.`,
    }));
  }
  if (yes(t.hasBenchmark)) out.push(S("std.ft.economic_intro", { key: `${p}.economic_intro`, title: "Economic Analysis", ...v }));
  else out.push(H(`${p}.economic`, "Economic Analysis", "Er is volgens de sheet geen benchmark. Onderbouw de rente of vergoeding op een andere manier.", v));
  out.push(S("std.ft.conclusion", { key: `${p}.conclusion`, title: "Conclusion", ...v }));
  return out;
}

/**
 * Indeling volgens het Word-sjabloon van Borgen: per hoofdstuk de vaste tekst,
 * met de tabellen uit de client data sheet op dezelfde plek als in het sjabloon.
 */
export function buildSections(data: ClientData | null): SectionGroup[] {
  const groups: SectionGroup[] = [
    { id: "front", title: "Abbreviations", sections: [{ key: "a.abbreviations", title: "Abbreviations", kind: "A", tables: [{ kind: "abbreviations" }] }] },
    { id: "ch1", title: "1 Objectives and Scope", sections: [S("std.ch1.objectives"), S("std.ch1.masterfile"), S("std.ch1.localfile")] },
    {
      id: "ch2",
      title: "2 Executive Summary",
      sections: [
        S("std.ch2.intro"),
        H("h.ch2.background", "2.1 Company background", "Korte achtergrond van de groep en de lokale entiteit(en): ontstaan, activiteiten, markten en belangrijke ontwikkelingen in het boekjaar."),
        S("std.ch2.transactions_intro", { tables: [{ kind: "ic_summary" }, { kind: "ft_summary" }] }),
        H("h.ch2.fa_summary", "2.3 Summary of Functional Analysis", "Vat in enkele alinea's de functionele analyse uit hoofdstuk 4 samen en noem de karakterisering per entiteit."),
        S("std.ch2.summary_intro", { tables: [{ kind: "ic_volumes" }, { kind: "ft_volumes" }] }),
        S("std.ch2.conclusion"),
      ],
    },
    {
      id: "ch3",
      title: "3 Local Entity ({klantnaam})",
      sections: [
        S("std.ch3.intro"),
        S("std.ch3.entities_intro", { tables: [{ kind: "entities" }] }),
        H("h.ch3.background", "3.2 Background and history", "Beschrijf de entiteit(en): rechtsvorm, vestiging, aandeelhouder en doel. Gebruik zo nodig de subkoppen 3.2.1 History en 3.2.2 Description of business activities."),
        S("std.ch3.legal_intro", { tables: [{ kind: "legal_chart" }] }),
        S("std.ch3.workforce_intro", { tables: [{ kind: "workforce" }] }),
        S("std.ch3.orgchart_intro", { tables: [{ kind: "org_chart" }] }),
        H("h.ch3.management", "3.5 Local organisation chart (toelichting)", "Beschrijf door wie de lokale activiteiten worden geleid, aan wie het management rapporteert en waar die personen kantoor houden."),
        H("h.ch3.strategy", "3.6 Description of business strategies", "Beschrijf de bedrijfsstrategie van de lokale entiteit en wijzigingen ten opzichte van vorig jaar."),
        S("std.ch3.restructurings_intro", { general: [1, 2] }),
        S("std.ch3.restructurings_none", { general: [1], warning: contradicts(data, 1, "geen herstructureringen waren") }),
        S("std.ch3.intangibles_none", { general: [2], warning: contradicts(data, 2, "geen immateriële activa zijn overgedragen") }),
        S("std.ch3.competitors_intro", { tables: [{ kind: "competitors" }] }),
      ],
    },
    {
      id: "ch4",
      title: "4 Functional Analysis",
      sections: [
        S("std.ch4.intro"),
        S("std.ch4.functions_intro"),
        H("h.ch4.functions", "4.1 Functions", "Beschrijf per bedrijfsproces (bijvoorbeeld inkoop, productie, R&D, marketing, verkoop, management, financiering) welke entiteit welke functies uitvoert. Gebruik subkoppen per proces."),
        H("h.ch4.assets_tangible", "4.2.1 Tangible Assets", "Beschrijf de materiële activa die elke entiteit gebruikt of bezit."),
        H("h.ch4.assets_intangible", "4.2.2 Intangible Assets", "Beschrijf de immateriële activa (merken, knowhow, klantrelaties) en wie die bezit."),
        S("std.ch4.risks_intro"),
        H("h.ch4.risks", "4.3 Risks Assumed (per risico)", "Beschrijf per economisch significant risico (markt, voorraad, krediet, valuta, liquiditeit) welke entiteit het beheerst en draagt."),
        H("h.ch4.conclusion", "4.4 Conclusion", "Concludeer de karakterisering per entiteit op basis van functies, activa en risico's."),
      ],
    },
    { id: "ch5", title: "5 Transfer Pricing Methods", sections: [S("std.ch5.methods")] },
    {
      id: "ch6",
      title: "6 Controlled Transactions",
      sections: [
        S("std.ch6.intro"),
        S("std.ch6.volumes_intro", { tables: [{ kind: "ic_volumes" }, { kind: "ft_volumes" }] }),
        S("std.ch6.policies_intro", { tables: [{ kind: "ic_summary" }, { kind: "ft_summary" }], general: [3] }),
      ],
    },
  ];

  for (const t of data?.icTransactions ?? []) {
    groups.push({ id: `ic:${t.key}`, title: `6.3.${t.number} Transaction ${t.number}: ${t.name ?? ""}`.trim(), sections: icSections(data!, t) });
  }
  (data?.financialTransactions ?? []).forEach((t, i) => {
    groups.push({ id: `ft:${t.key}`, title: `6.4.${i + 1} Financial Transaction ${t.code}: ${t.categoryName ?? t.category}${t.lender && t.borrower ? ` (${t.lender} → ${t.borrower})` : ""}`, sections: ftSections(t) });
  });

  groups.push({
    id: "ch7",
    title: "7 Financial Information",
    sections: [
      S("std.ch7.position_intro", { tables: [{ kind: "statements" }], tablesFirst: true }),
      S("std.ch7.tax_position", { general: [4], warning: contradicts(data, 4, "geen APA's of rulings zijn") }),
    ],
  });
  return groups;
}

export function placeholderValues(data: ClientData | null, fiscalYear: number): Record<string, string> {
  const klant = data?.coveredGroup.name ?? data?.groupName ?? null;
  const out: Record<string, string> = { boekjaar: String(fiscalYear) };
  if (klant) out.klantnaam = klant;
  const afk = data?.coveredGroup.abbreviation ?? klant;
  if (afk) out.afkorting = afk;
  if (data?.groupName) out.groep = data.groupName;
  return out;
}

export function allSections(groups: SectionGroup[]): SectionDef[] {
  return groups.flatMap((g) => g.sections);
}
