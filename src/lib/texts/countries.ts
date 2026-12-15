/**
 * Landen in de keuzelijst van de client data sheet (cel "Country" op het
 * introtabblad). De wettekst in 1.2 hangt af van het land: per land een eigen
 * regeltekst (rule.legal_basis.<code>) zodra die is aangeleverd en beoordeeld;
 * anders de algemene OECD-tekst met een waarschuwing.
 */
export type Country = { code: string; name: string; region: "EU" | "Europe" | "Americas" | "Asia-Pacific" | "Other" };

const C = (code: string, name: string, region: Country["region"]): Country => ({ code, name, region });

export const COUNTRIES: Country[] = [
  // Europese Unie (27)
  C("at", "Austria", "EU"), C("be", "Belgium", "EU"), C("bg", "Bulgaria", "EU"), C("hr", "Croatia", "EU"),
  C("cy", "Cyprus", "EU"), C("cz", "Czech Republic", "EU"), C("dk", "Denmark", "EU"), C("ee", "Estonia", "EU"),
  C("fi", "Finland", "EU"), C("fr", "France", "EU"), C("de", "Germany", "EU"), C("gr", "Greece", "EU"),
  C("hu", "Hungary", "EU"), C("ie", "Ireland", "EU"), C("it", "Italy", "EU"), C("lv", "Latvia", "EU"),
  C("lt", "Lithuania", "EU"), C("lu", "Luxembourg", "EU"), C("mt", "Malta", "EU"), C("nl", "Netherlands", "EU"),
  C("pl", "Poland", "EU"), C("pt", "Portugal", "EU"), C("ro", "Romania", "EU"), C("sk", "Slovakia", "EU"),
  C("si", "Slovenia", "EU"), C("es", "Spain", "EU"), C("se", "Sweden", "EU"),
  // Overig Europa (Rob, 15 dec)
  C("gb", "United Kingdom", "Europe"), C("ch", "Switzerland", "Europe"), C("no", "Norway", "Europe"),
  // Noord- en Midden-Amerika
  C("us", "United States", "Americas"), C("ca", "Canada", "Americas"), C("mx", "Mexico", "Americas"),
  C("bz", "Belize", "Americas"), C("cr", "Costa Rica", "Americas"), C("sv", "El Salvador", "Americas"),
  C("gt", "Guatemala", "Americas"), C("hn", "Honduras", "Americas"), C("ni", "Nicaragua", "Americas"), C("pa", "Panama", "Americas"),
  // Azië en Oceanië
  C("cn", "China", "Asia-Pacific"), C("hk", "Hong Kong", "Asia-Pacific"), C("in", "India", "Asia-Pacific"),
  C("jp", "Japan", "Asia-Pacific"), C("kr", "South Korea", "Asia-Pacific"), C("sg", "Singapore", "Asia-Pacific"),
  C("au", "Australia", "Asia-Pacific"), C("nz", "New Zealand", "Asia-Pacific"),
  // Overig
  C("tr", "Turkey", "Other"),
];

const ALIASES: Record<string, string> = {
  "united states of america": "us", usa: "us", us: "us", "u.s.": "us", "u.s.a.": "us", "verenigde staten": "us",
  "the netherlands": "nl", nederland: "nl", holland: "nl",
  czechia: "cz", uk: "gb", "great britain": "gb", "verenigd koninkrijk": "gb", "england": "gb", zwitserland: "ch", noorwegen: "no", "korea": "kr", "republic of korea": "kr", "korea, republic of": "kr",
  turkiye: "tr", "türkiye": "tr", "hong kong sar": "hk", "people's republic of china": "cn", prc: "cn",
};

/** Code van het land uit de sheet; null = niet ingevuld, "other" = Overig of onbekend. */
export function countryCode(name: string | null | undefined): string | null {
  if (!name || !name.trim()) return null;
  const n = name.trim().toLowerCase();
  if (ALIASES[n]) return ALIASES[n];
  return COUNTRIES.find((c) => c.name.toLowerCase() === n)?.code ?? "other";
}

export function countryName(code: string | null): string {
  return COUNTRIES.find((c) => c.code === code)?.name ?? "the relevant jurisdiction";
}
