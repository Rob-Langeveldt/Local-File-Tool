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

export type SectionKind = "S" | "R" | "H";
export type AutoPart =
  | "ic_overview"
  | "ic_summary"
  | "entities"
  | "legal_chart"
  | "workforce"
  | "org_chart"
  | "competitors"
  | "volumes"
  | "policies"
  | "ic_policy"
  | "benchmark"
  | "ft_terms"
  | "statements";

export const AUTO_LABEL: Record<AutoPart, string> = {
  ic_overview: "Tabel transacties en partijen",
  ic_summary: "Tabel volumes en beleid per transactie",
  entities: "Tabel entiteiten met afkortingen",
  legal_chart: "Juridische structuur (afbeelding uit tabblad Charts)",
  workforce: "Tabel FTE per afdeling",
  org_chart: "Organogram (afbeelding uit tabblad Charts)",
  competitors: "Tabel concurrenten",
  volumes: "Tabel volumes per transactie",
  policies: "Tabel methoden en beleid per transactie",
  ic_policy: "Tabel karakterisering, methode, PLI, beleid en tested party",
  benchmark: "Benchmarktabel (aantal, kwartielen, jaren)",
  ft_terms: "Tabel voorwaarden (hoofdsom, rente, looptijd, rating, zekerheid)",
  statements: "Tabel jaarcijfers",
};

export type SectionDef = {
  key: string;
  title: string;
  kind: SectionKind;
  /** S en R: welke bibliotheektekst. */
  templateKey?: string;
  /** R: de keuze in de sheet waarop de regeltekst is gebaseerd. */
  basis?: string;
  /** H: schrijfwijzer. */
  guidance?: string;
  /** Tabblad General: vraagnummers die bij deze sectie horen. */
  general?: number[];
  auto?: AutoPart[];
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

function icSections(data: ClientData, t: IcTransaction): SectionDef[] {
  const p = `ic:${t.key}`;
  const values = { transactie: t.name ?? `Transaction ${t.number}`, transactienummer: String(t.number) };
  const v = { values };
  const out: SectionDef[] = [
    H(`${p}.description`, "Omschrijving van de transactie", "Beschrijf wat er wordt geleverd of verricht, tussen welke partijen, de contractuele basis en (indien van toepassing) hoe de kosten worden doorbelast. Vermeld wijzigingen ten opzichte van vorig jaar.", v),
    H(`${p}.policy`, "Karakterisering en TP-beleid (toelichting)", "Licht de karakterisering van beide partijen en het toegepaste beleid toe. De tabel met karakterisering, methode, PLI, beleid en tested party komt automatisch uit de sheet.", { ...v, auto: ["ic_policy"] }),
    S("std.ic.method_intro", { key: `${p}.method_intro`, ...v }),
    S("std.ic.tested_party", { key: `${p}.tested_party`, ...v }),
  ];

  const set = ruleSetFor(t.tpMethod);
  if (set) {
    for (const r of methodRows(set)) {
      out.push({
        key: `${p}.method.${r.row}`,
        title: `Overweging ${r.label} (methode in sheet: ${RULE_SET_LABEL[set]})`,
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
  if (yes(t.hasBenchmark) || bench) {
    out.push(S("std.ic.economic_intro", { key: `${p}.economic_intro`, ...v, auto: ["benchmark"] }));
    if (!bench) out[out.length - 1].warning = "In de sheet staat dat er een benchmark is, maar in het tabblad met benchmarks is die niet als uitgevoerd ingevuld.";
    out.push(S("std.ic.multiyear", { key: `${p}.multiyear`, ...v }));
    const adj = yes(bench?.comparabilityAdjustments) ? "yes" : "no";
    out.push({
      key: `${p}.adjustments`,
      title: `Vergelijkbaarheidsaanpassingen (${adj === "yes" ? "wel" : "niet"} toegepast volgens de sheet)`,
      kind: "R",
      templateKey: `rule.ic.adjustments.${adj}`,
      basis: adj,
      values,
    });
  } else {
    out.push(H(`${p}.economic`, "Economische analyse", "Er is volgens de sheet geen benchmark. Onderbouw hier waarom de vergoeding zakelijk is (bijvoorbeeld interne vergelijking, safe harbour voor laagwaardige diensten of een eerdere studie).", v));
  }
  out.push(H(`${p}.conclusion`, "Conclusie", "Concludeer of de vergoeding binnen de zakelijke bandbreedte valt en noem zo nodig de uitkomst ten opzichte van de mediaan.", v));
  return out;
}

function ftSections(t: FinancialTransaction): SectionDef[] {
  const p = `ft:${t.key}`;
  const name = [t.categoryName ?? t.category, t.lender && t.borrower ? `${t.lender} → ${t.borrower}` : null].filter(Boolean).join(", ");
  const values = { transactie: name || t.code, transactienummer: t.code };
  const v = { values };
  const out: SectionDef[] = [
    S("std.ft.terms_intro", { key: `${p}.terms_intro`, ...v, auto: ["ft_terms"] }),
    H(`${p}.description`, "Achtergrond en doel", "Beschrijf het doel van de financiering, de rol van verstrekker en ontvanger en eventuele bijzondere voorwaarden.", v),
  ];
  const set = ruleSetFor(t.tpMethod);
  if (set === "internal_cup" || set === "external_cup" || /cup/i.test(t.tpMethod ?? "")) {
    out.push(S("std.ft.method_cup", { key: `${p}.method`, ...v }));
  } else {
    out.push(H(`${p}.method`, "Methodekeuze", "Voor deze methode bestaat geen standaardtekst bij financiële transacties. Beschrijf de gekozen methode en waarom.", {
      ...v,
      warning: `Methode in de sheet: ${t.tpMethod ?? "niet ingevuld"}. Alleen voor CUP is een standaardtekst beschikbaar.`,
    }));
  }
  if (yes(t.hasBenchmark)) out.push(S("std.ft.economic_intro", { key: `${p}.economic_intro`, ...v }));
  else out.push(H(`${p}.economic`, "Economische analyse", "Er is volgens de sheet geen benchmark. Onderbouw de rente of vergoeding op een andere manier.", v));
  out.push(S("std.ft.conclusion", { key: `${p}.conclusion`, ...v }));
  return out;
}

export function buildSections(data: ClientData | null): SectionGroup[] {
  const groups: SectionGroup[] = [
    { id: "ch1", title: "1 Objectives and Scope", sections: [S("std.ch1.objectives"), S("std.ch1.masterfile"), S("std.ch1.localfile")] },
    {
      id: "ch2",
      title: "2 Executive Summary",
      sections: [
        S("std.ch2.intro"),
        H("h.ch2.background", "2.1 Company background", "Korte achtergrond van de groep en de lokale entiteit(en): ontstaan, activiteiten, markten en belangrijke ontwikkelingen in het boekjaar."),
        S("std.ch2.transactions_intro", { auto: ["ic_overview"] }),
        H("h.ch2.fa_summary", "2.3 Summary of Functional Analysis", "Vat in enkele alinea's de functionele analyse uit hoofdstuk 4 samen en noem de karakterisering per entiteit."),
        S("std.ch2.summary_intro", { auto: ["ic_summary"] }),
        S("std.ch2.conclusion"),
      ],
    },
    {
      id: "ch3",
      title: "3 Local Entity",
      sections: [
        S("std.ch3.intro"),
        S("std.ch3.entities_intro", { auto: ["entities"] }),
        H("h.ch3.background", "3.2 Background, history and business activities", "Beschrijf de geschiedenis en de bedrijfsactiviteiten van de lokale entiteit(en). De activiteiten uit de sheet staan hieronder ter referentie."),
        H("h.ch3.legal_structure", "3.3 Group legal structure", "Licht de juridische structuur toe. Het organogram komt automatisch uit het tabblad Charts.", { auto: ["legal_chart"] }),
        S("std.ch3.workforce_intro", { auto: ["workforce"] }),
        S("std.ch3.orgchart_intro", { auto: ["org_chart"] }),
        H("h.ch3.management", "3.5 Management structure (toelichting)", "Beschrijf aan wie het lokale management rapporteert en in welke landen die personen hun hoofdkantoor hebben."),
        H("h.ch3.strategy", "3.6 Business strategies", "Beschrijf de bedrijfsstrategie van de lokale entiteit en wijzigingen ten opzichte van vorig jaar."),
        H("h.ch3.restructurings", "3.7 Business restructurings and intangible transfers", "Beschrijf herstructureringen en overdrachten van immateriële activa in of rond het boekjaar. Gebruik de antwoorden uit het tabblad General hiernaast; die gaan niet automatisch het rapport in.", { general: [1, 2] }),
        S("std.ch3.competitors_intro", { auto: ["competitors"] }),
      ],
    },
    {
      id: "ch4",
      title: "4 Functional Analysis",
      sections: [
        S("std.ch4.intro"),
        H("h.ch4.functions", "4.1 Functions performed", "Beschrijf per bedrijfsproces (bijvoorbeeld inkoop, productie, R&D, marketing, verkoop, management) welke entiteit welke functies uitvoert."),
        H("h.ch4.assets", "4.2 Assets used", "Beschrijf de materiële en immateriële activa die elke entiteit gebruikt of inbrengt."),
        S("std.ch4.risks_intro"),
        H("h.ch4.risks", "4.3 Risks assumed (per risico)", "Beschrijf per economisch significant risico (markt, voorraad, krediet, valuta, product) wie het risico beheerst, wie de financiële capaciteit heeft en wie de gevolgen draagt."),
        H("h.ch4.conclusion", "4.4 Conclusion", "Concludeer de karakterisering per entiteit op basis van functies, activa en risico's."),
      ],
    },
    { id: "ch5", title: "5 Transfer Pricing Methods", sections: [S("std.ch5.methods")] },
    {
      id: "ch6",
      title: "6 Controlled Transactions",
      sections: [
        S("std.ch6.intro"),
        S("std.ch6.volumes_intro", { auto: ["volumes"] }),
        S("std.ch6.policies_intro", { auto: ["policies"], general: [3] }),
      ],
    },
  ];

  for (const t of data?.icTransactions ?? []) {
    groups.push({ id: `ic:${t.key}`, title: `6.3.${t.number} ${t.name ?? `Transaction ${t.number}`}`, sections: icSections(data!, t) });
  }
  (data?.financialTransactions ?? []).forEach((t, i) => {
    groups.push({ id: `ft:${t.key}`, title: `6.4.${i + 1} ${t.code} ${t.categoryName ?? t.category}${t.lender && t.borrower ? ` (${t.lender} → ${t.borrower})` : ""}`, sections: ftSections(t) });
  });

  groups.push({
    id: "ch7",
    title: "7 Financial Information",
    sections: [
      S("std.ch7.position_intro", { auto: ["statements"] }),
      H("h.ch7.tax_position", "7.2 Tax position", "Beschrijf relevante fiscale posities, zoals rulings (APA's) en lopende procedures. Gebruik het antwoord uit het tabblad General hiernaast.", { general: [4] }),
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
