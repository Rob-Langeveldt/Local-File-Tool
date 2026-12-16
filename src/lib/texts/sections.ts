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
import { countryCode, countryName } from "./countries";
import { TEMPLATE_BY_KEY } from "./defaults";
import { ftBenchmarkFor, type TableRef } from "./tables";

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
  /** R: tekst komt uit de client data sheet (templateKey begint met "gen."). */
  generatedText?: string;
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

/**
 * Secties die afhangen van een ja/nee-vraag in tabblad General (Rob, 15 dec):
 * bij No de standaardtekst ("geen ..."), bij Yes de toelichting die in het
 * tekstvak in de client data sheet staat.
 */
function generalRule(data: ClientData | null, key: string, title: string, q: number, noTemplate: string): SectionDef {
  const g = data?.general.find((x) => x.number === q);
  const base = { key, title, general: [q] };
  if (!yes(g?.answer)) return { ...base, kind: "R", templateKey: noTemplate, basis: "no" };
  const text = g?.explanation?.trim();
  if (!text) {
    return {
      ...base,
      kind: "H",
      guidance: `In tabblad General is vraag ${q} met Yes beantwoord, maar het tekstvak met de toelichting is leeg. Schrijf de tekst hier zelf of vul de toelichting in de sheet in en lees die opnieuw in.`,
      warning: `Vraag ${q} is met Yes beantwoord zonder toelichting in de sheet.`,
    };
  }
  return { ...base, kind: "R", templateKey: `gen.general.q${q}`, basis: "yes", generatedText: text };
}

/** Eerste percentage uit een beleidsomschrijving, bijvoorbeeld "Cost plus 5%" -> 0,05. */
export function policyPercent(policy: string | null | undefined): number | null {
  const m = policy?.match(/(-?\d+(?:[.,]\d+)?)\s*%/);
  return m ? Number(m[1].replace(",", ".")) / 100 : null;
}

/** Teksten uit de sheet die als bibliotheektekst dienen (voor withGenerated). */
export function generatedTexts(groups: SectionGroup[]): { key: string; title: string; text: string }[] {
  return allSections(groups)
    .filter((d) => d.generatedText && d.templateKey)
    .map((d) => ({ key: d.templateKey!, title: d.title, text: d.generatedText! }));
}

function icSections(data: ClientData, t: IcTransaction): SectionDef[] {
  const p = `ic:${t.key}`;
  const parties = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].join(" and ");
  const seller = parties(t.lines.map((l) => l.seller));
  const buyer = parties(t.lines.map((l) => l.buyer));
  const values = {
    transactie: t.name ?? `Transaction ${t.number}`,
    transactienummer: String(t.number),
    ...(t.tpPolicy ? { beleid: t.tpPolicy } : {}),
    ...(seller ? { verkoper: seller } : {}),
    ...(buyer ? { koper: buyer } : {}),
  };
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

  const internalCup = set === "internal_cup";
  // Bij een interne CUP vervangt de vergelijkbaarheidsanalyse de economische analyse (Rob, 15 dec).
  const bench = internalCup ? undefined : data.benchmarks.find((b) => b.transactionNumber === t.number && yes(b.performed));
  if (internalCup) {
    out.push(S("std.ic.comparability_internal_cup", { key: `${p}.comparability`, title: "Comparability Analysis", ...v }));
  } else {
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
  }
  out.push(H(`${p}.corroborative`, "Corroborative analysis", "Optioneel: een aanvullende onderbouwing (bijvoorbeeld een vergelijking met brancheonderzoek). Blijft in Word weg als je niets invult.", { ...v, optional: true }));
  // Conclusie: tekstvoorstel dat de transactie zakelijk is, afhankelijk van de benchmark.
  const basis = internalCup ? "internal_cup" : bench ? "benchmark" : "no_benchmark";
  let warning: string | undefined;
  const pct = policyPercent(t.tpPolicy);
  if (bench && pct !== null && bench.lowerQuartile !== null && bench.upperQuartile !== null && (pct < bench.lowerQuartile - 1e-9 || pct > bench.upperQuartile + 1e-9)) {
    const f = (x: number) => `${(x * 100).toFixed(2).replace(".", ",")}%`;
    warning = `Het beleid (${f(pct)}) valt buiten de interkwartielrange van de benchmark (${f(bench.lowerQuartile)} tot ${f(bench.upperQuartile)}). De standaardconclusie klopt dan niet; pas de tekst aan.`;
  }
  out.push({ key: `${p}.conclusion`, title: "Conclusion", kind: "R", templateKey: `rule.ic.conclusion.${basis}`, basis, values, warning });
  return out;
}

/** Financiële transacties per categorie (A, B, ...): gelijksoortige leningen worden samen behandeld (Rob, 16 dec). */
export type FtCategory = { category: string; name: string; items: FinancialTransaction[] };

export function ftCategories(data: ClientData | null | undefined): FtCategory[] {
  const out: FtCategory[] = [];
  for (const t of data?.financialTransactions ?? []) {
    let c = out.find((x) => x.category === t.category);
    if (!c) out.push((c = { category: t.category, name: t.categoryName ?? t.category, items: [] }));
    c.items.push(t);
  }
  return out;
}

/** Voorwaarden die binnen één categorie gelijk horen te zijn; verschillen = mogelijk niet gelijksoortig. */
const SIMILAR: [keyof FinancialTransaction, string][] = [
  ["tpMethod", "methode"],
  ["currency", "valuta"],
  ["fixedFloating", "vast/variabel"],
  ["secured", "zekerheid"],
  ["subordinated", "achterstelling"],
];

function ftSections(data: ClientData, cat: FtCategory): SectionDef[] {
  const p = `ft:cat-${cat.category.toLowerCase()}`;
  const first = cat.items[0];
  const many = cat.items.length > 1;
  const values = { transactie: cat.name, transactienummer: cat.category };
  const v = { values };
  const differs = SIMILAR.filter(([k]) => new Set(cat.items.map((t) => String(t[k] ?? ""))).size > 1).map(([, label]) => label);
  const out: SectionDef[] = [
    H(`${p}.description`, "Achtergrond van de financiering", many
      ? `Beschrijf waarom de financiering is verstrekt, hoe de groep investeringen financiert (mix van eigen en vreemd vermogen, senior/junior) en welke ${cat.items.length} leningen in deze paragraaf samen worden geanalyseerd.`
      : "Beschrijf waarom de financiering is verstrekt, hoe de groep investeringen financiert (mix van eigen en vreemd vermogen, senior/junior) en welke lening in deze paragraaf wordt geanalyseerd.", v),
    S("std.ft.terms_intro", {
      key: `${p}.terms_intro`,
      ...v,
      tables: many
        ? [{ kind: "ft_category_terms", category: cat.category }, { kind: "ft_category_other_terms", category: cat.category }]
        : [{ kind: "ft_terms", ft: first.key }],
      warning: differs.length
        ? `De transacties in categorie ${cat.category} verschillen in ${differs.join(", ")}. Ze worden samen behandeld; controleer of ze echt gelijksoortig zijn, en zet ze anders in de sheet in een eigen categorie.`
        : undefined,
    }),
  ];
  const method = first.tpMethod;
  const set = ruleSetFor(method);
  if (set === "internal_cup" || set === "external_cup" || /cup/i.test(method ?? "")) {
    out.push(S("std.ft.method_cup", { key: `${p}.method`, title: "Transfer Pricing Method selection", ...v }));
  } else {
    out.push(H(`${p}.method`, "Transfer Pricing Method selection", "Voor deze methode bestaat geen standaardtekst bij financiële transacties. Beschrijf de gekozen methode en waarom.", {
      ...v,
      warning: `Methode in de sheet: ${method ?? "niet ingevuld"}. Alleen voor CUP is een standaardtekst beschikbaar.`,
    }));
  }
  // Benchmark per categorie (client data sheet v2): tabel met de interkwartielrange.
  const bench = ftBenchmarkFor(data, first);
  if (cat.items.some((t) => yes(t.hasBenchmark)) || bench) {
    out.push(S("std.ft.economic_intro", {
      key: `${p}.economic_intro`,
      title: "Economic Analysis",
      ...v,
      tables: [{ kind: "ft_benchmark", ft: first.key }],
      warning: !bench ? `In de sheet staat dat er een benchmark is, maar in het tabblad met benchmarks is die voor categorie ${cat.category} niet als uitgevoerd ingevuld.` : undefined,
    }));
  } else out.push(H(`${p}.economic`, "Economic Analysis", "Er is volgens de sheet geen benchmark. Onderbouw de rente of vergoeding op een andere manier.", v));
  let warning: string | undefined;
  if (bench && bench.lowerQuartile !== null && bench.upperQuartile !== null) {
    const lo = bench.lowerQuartile;
    const hi = bench.upperQuartile;
    const f = (x: number) => `${(x * 100).toFixed(2).replace(".", ",")}%`;
    const outside = cat.items.filter((t) => t.interestRate !== null && (t.interestRate < lo - 1e-9 || t.interestRate > hi + 1e-9));
    if (outside.length) {
      warning = `${outside.length === 1 ? "De rente van" : "De rentes van"} ${outside.map((t) => `${t.code} (${f(t.interestRate!)})`).join(", ")} ${outside.length === 1 ? "valt" : "vallen"} buiten de interkwartielrange van de benchmark voor categorie ${cat.category} (${f(lo)} tot ${f(hi)}). De standaardconclusie geldt dan niet voor ${outside.length === 1 ? "die lening" : "die leningen"}; pas de tekst aan.`;
    }
  }
  out.push(S("std.ft.conclusion", { key: `${p}.conclusion`, title: "Conclusion", ...v, warning }));
  return out;
}

/**
 * Indeling volgens het Word-sjabloon van Borgen: per hoofdstuk de vaste tekst,
 * met de tabellen uit de client data sheet op dezelfde plek als in het sjabloon.
 */
/**
 * Landen waar de local-file-plicht afhangt van een drempel of vrijstelling. Rob (15 dec):
 * geen aparte tekstvariant voor kleine entiteiten, wel een waarschuwing per dossier.
 * Bedragen uit de bronnen in het beoordelingsdocument; per boekjaar te controleren.
 */
export const LOCAL_FILE_THRESHOLDS: Record<string, string> = {
  at: "Oostenrijk: de VPDG-plicht (Master File en Local File) geldt alleen bij een omzet van meer dan EUR 50 mln in elk van de twee voorgaande jaren. Daaronder geldt alleen de algemene documentatieplicht op grond van de BAO.",
  mt: "Malta: de Transfer Pricing Rules gelden alleen boven EUR 6 mln (inkomsten) of EUR 20 mln (kapitaal) aan grensoverschrijdende transacties in het voorgaande jaar, en tot 2027 alleen voor afspraken die vanaf 1 januari 2024 zijn aangegaan of wezenlijk gewijzigd.",
  ie: "Ierland: de Local File is alleen verplicht bij een geconsolideerde groepsomzet van ten minste EUR 50 mln (Master File: EUR 250 mln).",
  ee: "Estland: de aanvullende documentatie (art. 18 Regulation 53) geldt bij 250 of meer werknemers, een omzet van EUR 50 mln of meer of een balanstotaal van EUR 43 mln of meer, telkens inclusief gelieerde partijen, en altijd voor financiële instellingen en transacties met niet-coöperatieve jurisdicties.",
  gb: "Verenigd Koninkrijk: de Master File- en Local File-plicht geldt alleen voor leden van een groep die onder Country-by-Country Reporting valt (boekjaren vanaf 1 april 2023). Daaronder geldt alleen de algemene administratieplicht.",
  dk: "Denemarken: kleinere ondernemingen (minder dan 250 werknemers en balanstotaal onder DKK 195 mln of omzet onder DKK 391 mln, op groepsniveau) hebben een beperkte documentatieplicht; vanaf 2025 geldt een vrijstelling onder DKK 5 mln grensoverschrijdende gecontroleerde transacties.",
  fi: "Finland: mkb-ondernemingen (minder dan 250 werknemers en omzet max. EUR 50 mln of balans max. EUR 43 mln, op groepsniveau) zijn vrijgesteld; bij max. EUR 500.000 per gelieerde partij geldt vereenvoudigde documentatie (geen vrijstelling).",
  se: "Zweden: vrijgesteld bij minder dan 250 werknemers en een omzet van max. SEK 450 mln of een balanstotaal van max. SEK 400 mln, op groepsniveau (39 kap. 16 a § SFL); transacties onder SEK 5 mln per gelieerde partij hoeven niet in de Local File (behalve immateriële activa).",
  no: "Noorwegen: vrijstelling als de onderneming met gelieerde partijen minder dan 250 werknemers heeft en een omzet onder NOK 400 mln of een balanstotaal onder NOK 350 mln.",
  pl: "Polen: de Local File geldt per soort transactie boven PLN 10 mln (goederen, financieel) of PLN 2 mln (diensten, overig); lagere drempels bij transacties met belastingparadijzen.",
  pt: "Portugal: vrijstelling als de netto-omzet en overige opbrengsten samen onder EUR 10 mln blijven.",
  lt: "Litouwen: de Local File geldt bij een omzet boven EUR 3 mln (financiële instellingen altijd); vrijstelling onder EUR 90.000 aan gecontroleerde transacties.",
  cy: "Cyprus: de Local File geldt per categorie transacties boven een drempel; de drempels zijn in 2024 en bij de belastinghervorming 2026 gewijzigd. Controleer de bedragen voor het boekjaar.",
  hu: "Hongarije: transacties onder HUF 50 mln per jaar zijn vrijgesteld van documentatie. Controleer de versie van het decreet die voor het boekjaar geldt.",
  ro: "Roemenië: het dossier geldt per soort transactie boven drempels die afhangen van de grootte van de belastingplichtige. Voor transacties vanaf 1 januari 2026 geldt ANAF-order 828/2026 (nieuwe drempels; grote belastingplichtigen dienen het dossier actief in via SPV).",
  bg: "Bulgarije: de Local File geldt per soort transactie boven een drempel en alleen voor grotere ondernemingen (twee van drie criteria: activa, omzet, werknemers). Bulgarije heeft sinds 2026 de euro; controleer de bedragen.",
  jp: "Japan: de contemporaine Local File is niet verplicht als de transacties met één gelieerde partij in het voorgaande jaar onder JPY 5 mrd (immateriële activa: JPY 300 mln) bleven. Op verzoek moet de onderbouwing dan nog steeds worden overgelegd.",
  kr: "Zuid-Korea: Master File en Local File zijn verplicht bij een omzet van KRW 100 mrd of meer en grensoverschrijdende gelieerde transacties van KRW 50 mrd of meer; indienen binnen 12 maanden na het boekjaar.",
  in: "India: documentatie is niet verplicht als de internationale transacties samen niet meer dan INR 1 crore bedragen (Rule 10D(2)). Let op: India kent alleen het fiscale jaar april-maart. Voor belastingjaren vanaf 1 april 2026 geldt de Income-tax Act 2025 (o.a. sections 161-173, documentatie section 171, Income-tax Rules 2026); pas dan de tekst aan.",
  sg: "Singapore: verplichte documentatie (s. 34F) alleen bij een bruto-omzet van meer dan SGD 10 mln of als er voor het voorgaande jaar al documentatie verplicht was; daarnaast vrijstellingen per categorie transacties onder de drempels van de TP Documentation Rules 2018. De IRAS-richtlijnen (8e editie) staan onder voorwaarden vereenvoudigde documentatie toe.",
  hk: "Hongkong: vrijgesteld bij twee van drie: omzet max. HKD 400 mln, activa max. HKD 300 mln, gemiddeld max. 100 werknemers. Verder per soort transactie onder HKD 220 mln (goederen), HKD 110 mln (financiële activa, immateriële activa) of HKD 44 mln (overig).",
  au: "Australië: documentatie is niet verplicht maar nodig voor penalty protection; de Local File in ATO-formaat geldt alleen voor Country-by-Country reporting entities (groepsinkomen boven AUD 1 mrd). Vereenvoudigde opties in PCG 2017/2.",
  nz: "Nieuw-Zeeland: geen wettelijke Local File-plicht; documentatie op verzoek. Kleine bedrijven kunnen soms volstaan met de transfer pricing questionnaire van Inland Revenue.",
  tr: "Turkije: het jaarlijkse transfer pricing report geldt voor belastingplichtigen bij het Large Taxpayers Office (alle gelieerde transacties) en voor andere vennootschappen alleen voor transacties met buitenlandse gelieerde partijen en vrijhandelszones. Master File pas vanaf TRY 500 mln omzet en activa.",
  mx: "Mexico: de documentatieplicht van art. 76, IX LISR vervalt bij omzet vorig jaar tot MXN 13 mln (MXN 3 mln bij beroepsdiensten), met uitzonderingen. De afzonderlijke Local File-aangifte van art. 76-A geldt alleen boven de drempel van art. 32-H CFF (geïndexeerd, ca. MXN 1,06 mrd); indienen uiterlijk 15 mei. Controleer wijzigingen voor 2026.",
  bz: "Belize: geen specifieke transfer pricing-wetgeving gevonden; algemene administratie- en onderbouwingsplicht blijft gelden. Controleer per dossier de geconsolideerde wetgeving.",
  cr: "Costa Rica: de jaarlijkse informatieaangifte (resolutie MH-DGT-RES-0026-2025) geldt voor grote belastingplichtigen en vrijezonebedrijven met gelieerde transacties vanaf 1.000 basissalarissen; indienen binnen zes maanden na het boekjaar. Master File en Local File aanleveren binnen 10 werkdagen na verzoek, in het Spaans.",
  sv: "El Salvador: informatieaangifte F-982 bij gelieerde transacties vanaf USD 571.429 (uiterlijk 31 maart). De studie moet beschikbaar zijn bij de aangifte. De OECD-verwijzing in art. 62-A is in 2018 door het Constitutionele Hof vernietigd: OECD alleen als guidance.",
  gt: "Guatemala: alleen transacties met niet-ingezeten gelieerde partijen (art. 57); geen drempel. Documentatie in het Spaans, binnen 20 dagen na verzoek (art. 65).",
  hn: "Honduras: geen studie nodig als alle gelieerde partijen in Honduras zitten (art. 113 Código Tributario), tenzij een gelieerde partij onder een bijzonder fiscaal regime valt. Kleine belastingplichtigen onder USD 1 mln aan transacties zijn vrijgesteld van de informatieaangifte (Acuerdo DEI-SG-004-2016), niet per se van de studie. Studie alleen op verzoek.",
  ni: "Nicaragua: geldt ook voor transacties met vrijezonebedrijven. Toepassing vanaf 30 juni 2017 (Ley 922). Inhoud van de wijziging bij Ley 987 en het precieze documentatieartikel niet primair geverifieerd.",
  pa: "Panama: informatieaangifte formulier 930 binnen zes maanden na het boekjaar; studie binnen 45 dagen na verzoek, in het Spaans. Geldt ook voor binnenlandse transacties met gelieerde partijen in vrije zones en bijzondere economische gebieden (art. 762-L).",
  ca: "Canada: de tekst volgt het oude art. 247 (boekjaren die beginnen vóór 5 november 2025; aanlevering binnen drie maanden). Voor latere boekjaren geldt het nieuwe regime van S.C. 2026, c. 3 (o.a. aanlevering binnen 30 dagen, vereenvoudigd regime Part XCVIII ITR nog in ontwerp); pas dan de tekst aan.",
};

/**
 * Laatste alinea van 1.2: de wettelijke grondslag in het land van de local file.
 * Zonder landcel (oudere sheets) geldt Nederland; voor een land zonder eigen
 * tekst de algemene OECD-tekst met een waarschuwing.
 */
/**
 * Taaleis voor de Local File per land (Rob, 15 dec): waarschuwing als het rapport
 * niet (zonder meer) in het Engels kan worden aangeleverd. "local": lokale taal
 * vereist; "translation": Engels toegestaan, maar een vertaling kan worden
 * gevraagd. Landen zonder vermelding: Engels toegestaan. Bronnen per land in het
 * beoordelingsdocument "Taaleisen Local File".
 */
export const LOCAL_FILE_LANGUAGE: Record<string, { kind: "local" | "translation"; text: string }> = {
  de: { kind: "local", text: "Duits; Engels alleen na schriftelijk verzoek en toestemming van de Finanzamt." },
  fr: { kind: "local", text: "in beginsel Frans; de belastingdienst kan een vertaling vragen." },
  it: { kind: "local", text: "Italiaans (voor penalty protection); alleen de Master File mag in het Engels." },
  lu: { kind: "local", text: "wettelijk Frans, Duits of Luxemburgs; Engels wordt in de praktijk vaak geaccepteerd." },
  pl: { kind: "local", text: "Pools; alleen de Master File mag in het Engels (Poolse vertaling binnen 30 dagen op verzoek)." },
  pt: { kind: "local", text: "Portugees; een andere taal alleen op verzoek en met instemming van de belastingdienst." },
  ro: { kind: "local", text: "uitsluitend Roemeens." },
  bg: { kind: "local", text: "Bulgaars." },
  hr: { kind: "local", text: "Kroatisch." },
  cz: { kind: "local", text: "Tsjechisch (art. 76 Belastingprocedurewet); Engels alleen met Tsjechische vertaling, tenzij de belastingdienst daarvan afziet." },
  cn: { kind: "local", text: "Chinees (Local File en Master File)." },
  kr: { kind: "local", text: "Koreaans; de Master File mag eerst in het Engels, met Koreaanse vertaling binnen een maand." },
  tr: { kind: "local", text: "Turks; een Engelse versie alleen naast een Turkse versie." },
  mx: { kind: "local", text: "Spaans (Local File-aangifte); alleen de Master File mag in het Engels." },
  cr: { kind: "local", text: "Spaans." },
  gt: { kind: "local", text: "Spaans (documentatie in een andere taal vertaald naar het Spaans)." },
  pa: { kind: "local", text: "Spaans." },
  sv: { kind: "local", text: "Spaans (niet specifiek geverifieerd; algemene regel voor stukken aan de belastingdienst)." },
  hn: { kind: "local", text: "Spaans (niet specifiek geverifieerd; algemene regel voor stukken aan de belastingdienst)." },
  ni: { kind: "local", text: "Spaans (niet specifiek geverifieerd; algemene regel voor stukken aan de belastingdienst)." },
  es: { kind: "translation", text: "geen wettelijke taaleis; Engels wordt meestal geaccepteerd, maar een Spaanse vertaling kan worden gevraagd." },
  at: { kind: "translation", text: "Duits of Engels; bij Engels kan een Duitse vertaling op eigen kosten worden gevraagd." },
  gr: { kind: "translation", text: "Grieks; Engels is toegestaan voor buitenlandse groepen, maar een vertaling kan worden gevraagd." },
  cy: { kind: "translation", text: "Engels toegestaan; vertaling naar het Grieks op verzoek." },
  sk: { kind: "translation", text: "andere taal toegestaan; Slowaakse vertaling binnen 15 dagen op verzoek." },
  si: { kind: "translation", text: "andere taal toegestaan; Sloveense versie op verzoek." },
  ee: { kind: "translation", text: "andere taal toegestaan; Estse vertaling op verzoek." },
  lv: { kind: "translation", text: "Engels toegestaan vanaf 1 mei 2025; Letse vertaling binnen 30 dagen op verzoek." },
  lt: { kind: "translation", text: "Engels geaccepteerd; de belastingdienst kan een Litouwse vertaling vragen." },
  ch: { kind: "translation", text: "geen strikte regel (taal van het kanton); Engels wordt geaccepteerd." },
};

export function languageWarning(code: string | null): string | undefined {
  if (!code) return undefined;
  const l = LOCAL_FILE_LANGUAGE[code];
  if (!l) return undefined;
  const name = countryName(code);
  return l.kind === "local"
    ? `Taal: in ${name} moet de Local File in de lokale taal worden aangeleverd: ${l.text} Een Engelstalig rapport volstaat daar niet zonder vertaling.`
    : `Taal: ${name}: ${l.text}`;
}

/** Keuze "Other" in de keuzelijst van de sheet. */
const isOtherChoice = (name: string) => /^(other|overig)$/i.test(name.trim());
const otherLabel = (name: string | null | undefined) =>
  name && !isOtherChoice(name) ? `Voor ${name.trim()}` : 'Land "Other" gekozen';

function legalBasis(data: ClientData | null): SectionDef {
  const code = data?.country === undefined ? "nl" : countryCode(data.country);
  const own = code && TEMPLATE_BY_KEY.has(`rule.legal_basis.${code}`) ? code : "other";
  const basisWarning =
    code === null
      ? "Het land is niet ingevuld in de client data sheet; de algemene OECD-tekst wordt gebruikt."
      : own === "other"
        ? `${otherLabel(data?.country)}: er is geen landspecifieke wettekst; de algemene tekst wordt gebruikt. Vul het land en de lokale wet- en regelgeving aan.`
        : code && LOCAL_FILE_THRESHOLDS[code]
          ? `${LOCAL_FILE_THRESHOLDS[code]} Beoordeel per dossier of de tekst in 1.2 ("aim to meet") past.`
          : undefined;
  const language =
    own === "other" && code
      ? `Taal: controleer of de Local File in dit land in het Engels mag worden aangeleverd.`
      : languageWarning(code);
  const warning = [basisWarning, language].filter(Boolean).join(" ") || undefined;
  return { key: "r.ch1.legal_basis", title: "1.2 Wettelijke grondslag (afhankelijk van het land)", kind: "R", templateKey: `rule.legal_basis.${own}`, basis: own, warning };
}

/** Operating margin buiten (0%, 50%): in de tabel "n.a.", maar wel melden (negatieve marge kan een rode vlag zijn). */
function marginWarning(data: ClientData | null): string | undefined {
  const om = data?.financialStatements.lines.find((l) => l.key === "operating_margin")?.value;
  if (om === null || om === undefined || (om > 0 && om < 0.5)) return undefined;
  const pct = `${(om * 100).toFixed(2).replace(".", ",")}%`;
  return om <= 0
    ? `De operating margin is ${pct}. In de tabel staat "n.a."; een negatieve of nulmarge kan voor een routinematige entiteit een rode vlag zijn. Overweeg dit in de tekst toe te lichten.`
    : `De operating margin is ${pct} (50% of hoger). In de tabel staat "n.a."; controleer de cijfers.`;
}

/** De Amerikaanse paragrafen 5.7-5.16 komen alleen in het rapport als het land United States is. */
export function isUnitedStates(country: string | null | undefined): boolean {
  return countryCode(country) === "us";
}

export function buildSections(data: ClientData | null): SectionGroup[] {
  const groups: SectionGroup[] = [
    { id: "front", title: "Abbreviations", sections: [{ key: "a.abbreviations", title: "Abbreviations", kind: "A", tables: [{ kind: "abbreviations" }] }] },
    { id: "ch1", title: "1 Objectives and Scope", sections: [S("std.ch1.objectives"), S("std.ch1.masterfile"), S("std.ch1.localfile"), legalBasis(data)] },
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
        generalRule(data, "r.ch3.restructurings", "3.7.1 Business Restructurings", 1, "std.ch3.restructurings_none"),
        generalRule(data, "r.ch3.intangibles", "3.7.2 Intangible Transfers", 2, "std.ch3.intangibles_none"),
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
        S("std.ch4.assets_intro"),
        H("h.ch4.assets_tangible", "4.2.1 Tangible Assets", "Beschrijf de materiële activa die elke entiteit gebruikt of bezit."),
        H("h.ch4.assets_intangible", "4.2.2 Intangible Assets", "Beschrijf de immateriële activa (merken, knowhow, klantrelaties) en wie die bezit."),
        S("std.ch4.risks_intro"),
        H("h.ch4.risks", "4.3 Risks Assumed (per risico)", "Beschrijf per economisch significant risico (markt, voorraad, krediet, valuta, liquiditeit) welke entiteit het beheerst en draagt."),
        H("h.ch4.conclusion", "4.4 Conclusion", "Concludeer de karakterisering per entiteit op basis van functies, activa en risico's."),
      ],
    },
    { id: "ch5", title: "5 Transfer Pricing Methods", sections: [S("std.ch5.methods"), ...(isUnitedStates(data?.country) ? [S("std.ch5.us")] : [])] },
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
  // Financiële transacties nummeren door na de intercompany-transacties (6.3.21, 6.3.22, ...): één paragraaf per
  // categorie; gelijksoortige leningen staan samen in één paragraaf (Rob, 16 dec).
  const icCount = Math.max(0, data?.icTransactions.length ?? 0, ...(data?.icTransactions ?? []).map((t) => t.number));
  ftCategories(data).forEach((c, i) => {
    const t = c.items[0];
    const detail = c.items.length > 1 ? ` (${c.items.length} transactions)` : t.lender && t.borrower ? ` (${t.lender} → ${t.borrower})` : "";
    groups.push({ id: `ft:cat-${c.category.toLowerCase()}`, title: `6.3.${icCount + i + 1} Financial Transaction ${c.category}: ${c.name}${detail}`, sections: ftSections(data!, c) });
  });

  groups.push({
    id: "ch7",
    title: "7 Financial Information",
    sections: [
      S("std.ch7.position_intro", { tables: [{ kind: "statements" }], tablesFirst: true, warning: marginWarning(data) }),
      generalRule(data, "r.ch7.tax_position", "7.2 Tax position", 4, "std.ch7.tax_position"),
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
  const code = data?.country === undefined ? "nl" : countryCode(data?.country);
  if (code && code !== "other") out.land = countryName(code);
  else if (data?.country && !isOtherChoice(data.country)) out.land = data.country;
  else if (code === "other") out.land = "the relevant jurisdiction";
  return out;
}

export function allSections(groups: SectionGroup[]): SectionDef[] {
  return groups.flatMap((g) => g.sections);
}
