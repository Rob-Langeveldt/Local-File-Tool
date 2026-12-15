/**
 * Standaard- en regelteksten (de tekstbibliotheek). Dit zijn de beginwaarden;
 * de superuser past ze aan in de app (tabel text_templates). Bron: de
 * generieke Borgen-teksten uit het Word-sjabloon en de regelteksten uit het
 * tabblad "TP method data sheet" van het Excel-tool. Klantspecifieke passages
 * uit het oude sjabloon zijn bewust NIET overgenomen. Kleine taalfouten uit het
 * sjabloon ("ln" voor "In", ontbrekende invulvelden) zijn hersteld.
 *
 * Invulvelden: {klantnaam} {afkorting} {groep} {boekjaar} {transactie} {transactienummer}
 */
export type TemplateDef = {
  key: string;
  title: string;
  group: string;
  markup: string;
  /** Nog door Rob te beoordelen. */
  draft?: boolean;
};

const T = (key: string, group: string, title: string, markup: string, draft = false): TemplateDef => ({ key, group, title, markup, draft });

export const TEMPLATES: TemplateDef[] = [
  // ---------------------------------------------------------------- Hoofdstuk 1
  T("std.ch1.objectives", "1 Objectives and Scope", "1 Objectives and Scope", `
Borgen Tax ("Borgen"), a member of the Taxand Global Network, has been engaged to assist in documenting the transfer pricing policies of {klantnaam} ({afkorting}) for the financial year ended 31 December {boekjaar}.

The transfer pricing documentation for {afkorting} follows the Transfer Pricing Guidelines of the Organisation for Economic Co-operation and Development ("OECD Guidelines")[^Organisation for Economic Co-operation and Development (2022), Transfer Pricing Guidelines for Multinational Enterprises and Tax Administrations 2022, OECD Publishing, Paris. The OECD Guidelines assist taxpayers and tax authorities in determining transfer prices that meet the "arm's length principle". In short, transactions between related parties must take place under the same conditions that would have prevailed if the parties to the transactions were independent of each other.] and comprises:

1. the Master File; and
2. the Local File.

The Master File together with the Local File aim at meeting the relevant local transfer pricing documentation requirements in the Netherlands, where {afkorting} runs its business and is subject to local transfer pricing documentation requirements. The transfer pricing documentation should be prepared or updated for each new financial year to verify continued compliance with facts and circumstances as well as with relevant transfer pricing rules.

This report was prepared using information provided by the {groep} Group (the "Group") and/or their representatives and does not include independent verification of the information used. Borgen has relied upon the management of the Group to fairly represent the facts and circumstances provided. Management has advised that the Group will ensure that all information provided to Borgen is true and not misleading, that all statements or expressions of opinion, intention, and expectation are honestly held and made on reasonable grounds and that no fact nor matter whose omission would mislead Borgen in any way was omitted from the information provided.

The results and conclusions may be materially affected to the extent that actual facts and circumstances vary from those represented to Borgen. The report is based on the facts as presented and the law as it is currently in effect. While Borgen believes that the conclusions in this report are supportable, there can be no guarantee that tax authorities will agree. Since tax laws are continually being revised, subsequent legislation and interpretations could significantly affect the tax consequences. This report is not intended to provide insurance that the Group's transfer prices over the tested period will withstand scrutiny by any tax authority. In the event of a transfer pricing adjustment by a tax authority, Borgen can provide no guarantee that penalties will not be assessed.

Moreover, the report contains information obtained from third-party sources such as information databases, filed annual accounts, and industry relevant publications. Although Borgen uses its experience to assess, as far as is reasonably possible, the reliability and suitability of such third-party data, we cannot guarantee its accuracy.`),
  T("std.ch1.masterfile", "1 Objectives and Scope", "1.1 Master File", `
The Master File provides an overview of the Group's business, including the nature of its global business operations, its overall transfer pricing policies and its global allocation of income and economic activity for the financial year under review. The objective of the Master File is to provide a high-level overview in order to place the Group's transfer pricing practices in their global economic, legal and financial context. The information in the Master File provides a blueprint of the Group and contains relevant information that can be grouped in five categories:

1. Group's history and organisational structure;
2. Description of the Group's business;
3. Intangibles of the Group;
4. Intercompany financial transactions of the Group; and
5. Financial and tax positions of the Group.

The Master File has been drafted as a separate document.`),
  T("std.ch1.localfile", "1 Objectives and Scope", "1.2 Local File", `
Supplementary to the Master File, the transfer pricing documentation of {afkorting} consists of the Local File. While the Master File provides a high-level overview of the Group's business, the objective of the Local File is to provide more detailed information regarding the local entity and in particular its activities, its management and organisational structure, its business strategy, its key competitors, its financial information and a detailed analysis of the related party transactions, including the economic analysis supporting the selected transfer pricing method for each controlled transaction.

The information included in the Local File supplements the Master File and helps to meet the objective of assuring that {afkorting} has complied with the arm's length principle in its material transfer pricing positions in the local region. The arm's length principle is defined by the OECD in its Model Tax Convention[^Organisation for Economic Co-operation and Development (2022), Transfer Pricing Guidelines for Multinational Enterprises and Tax Administrations 2022, OECD Publishing, Paris. The OECD Guidelines assist taxpayers and tax authorities in determining transfer prices that meet the "arm's length principle". In short, transactions between related parties must take place under the same conditions that would have prevailed if the parties to the transactions were independent of each other.] and further elaborated on in the OECD Guidelines[^OECD (2022), Transfer Pricing Guidelines, Section 1.6.]. The information included in this Local File can be grouped as follows:

- Local entity;
- Controlled transactions; and
- Financial information.`),
  // Wettelijke grondslag per land (1.2, laatste alinea). Alleen Nederland is door Rob beoordeeld;
  // overige landen zijn concept en moeten met bron worden aangeleverd of beoordeeld.
  T("rule.legal_basis.nl", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Nederland", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines and in Article 8b and Article 29b of the Dutch Corporate Income Tax Act[^Dutch corporate income tax act 1969 (Wet op de vennootschapsbelasting 1969).] and the Dutch Decree nr. 2022-0000139020[^Decree of the State Secretary for Finance of 14 June 2022, no. 2022-0000139020, laying down rules on the application of the arm's length principle and the Transfer Pricing Guidelines for Multinational Enterprises and Tax Administrations (OECD Guidelines).] regarding the practical application of the arm's length principle and the exact contents of the Local File.`),
  T("rule.legal_basis.us", "1 Objectives and Scope", "1.2 Wettelijke grondslag: United States", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements of Section 482 of the U.S. Internal Revenue Code ("IRC")[^U.S. Internal Revenue Code of 1986, as amended, Section 482.] and the related Treasury Regulations, in particular Treas. Reg. § 1.482-1[^Treasury Regulations, 26 CFR § 1.482-1, allocation of income and deductions among taxpayers (general principles, arm's length standard and best method rule).], as well as the documentation requirements for penalty protection under Section 6662(e) IRC and Treas. Reg. § 1.6662-6(d)[^IRC Section 6662(e) and Treasury Regulations, 26 CFR § 1.6662-6(d), documentation requirements to avoid the net adjustment penalty.].

Contrary to the OECD Local File, U.S. law does not impose a general obligation to prepare transfer pricing documentation. However, contemporaneous documentation that meets the requirements of Treas. Reg. § 1.6662-6(d) is required to avoid transfer pricing penalties. This document has been prepared to meet those requirements and follows the structure of the OECD Guidelines.`, true),
  T("rule.legal_basis.be", "1 Objectives and Scope", "1.2 Wettelijke grondslag: België", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Article 185, §2 of the Belgian Income Tax Code 1992[^Belgian Income Tax Code 1992 (Wetboek van de inkomstenbelastingen 1992 / Code des impôts sur les revenus 1992), Article 185, §2.] and Articles 321/1 to 321/7 of the Belgian Income Tax Code 1992, in particular Article 321/5 regarding the Local File[^Articles 321/1 to 321/7 of the Belgian Income Tax Code 1992, introduced by the Programme Law of 1 July 2016 (Belgian Official Gazette of 4 July 2016).].

In Belgium, the Local File is filed by means of the prescribed Local File form (form 275 LF), the content of which has most recently been amended by the Royal Decree of 7 December 2025[^Royal Decree of 7 December 2025, published in the Belgian Official Gazette of 19 December 2025, applicable to financial years starting on or after 1 January 2025.]. This report does not replace that form; it contains the underlying analysis and supporting documentation of the information reported in it. The Belgian tax administration has confirmed in its Circular 2020/C/35 of 25 February 2020[^Circular 2020/C/35 of 25 February 2020 on transfer pricing (Belgian tax administration).] that it adheres to the OECD Guidelines.`, true),
  T("rule.legal_basis.de", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Duitsland", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Section 1 of the German Foreign Tax Act (Außensteuergesetz, "AStG")[^German Foreign Tax Act (Außensteuergesetz), Section 1.] and Section 90(3) and (4) of the German General Tax Code (Abgabenordnung, "AO")[^German General Tax Code (Abgabenordnung), Section 90(3) (documentation obligation) and Section 90(4) (submission of the documentation), as amended with effect from 1 January 2025.] in conjunction with the Profit Allocation Documentation Ordinance (Gewinnabgrenzungsaufzeichnungsverordnung, "GAufzV")[^Gewinnabgrenzungsaufzeichnungsverordnung of 12 July 2017, Federal Tax Gazette (BStBl) I 2017, p. 2367.], taking into account the Administrative Principles 2020 on the duties to cooperate (Verwaltungsgrundsätze 2020)[^Federal Ministry of Finance (BMF), Verwaltungsgrundsätze 2020, letter of 3 December 2020, BStBl I 2020, p. 1325.] and the Administrative Principles on Transfer Pricing 2024 (Verwaltungsgrundsätze Verrechnungspreise 2024)[^Federal Ministry of Finance (BMF), Verwaltungsgrundsätze Verrechnungspreise 2024, letter of 12 December 2024.].`, true),
  T("rule.legal_basis.lu", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Luxemburg", `
This document contains the Local File for {afkorting}. Luxembourg tax law applies the arm's length principle in Articles 56 and 56bis of the Luxembourg Income Tax Law[^Luxembourg Income Tax Law (Loi concernant l'impôt sur le revenu, "LIR"), Articles 56 and 56bis; Article 56bis was introduced by the Law of 23 December 2016.]. Under paragraph 171 of the Luxembourg General Tax Law (Abgabenordnung)[^Luxembourg General Tax Law (Abgabenordnung), paragraph 171, regarding the taxpayer's duty to cooperate and to substantiate its tax positions, including transactions between associated enterprises.], taxpayers must be able to substantiate their tax positions, including the arm's length nature of transactions with associated enterprises, upon request of the tax authorities.

Luxembourg tax law currently does not contain a formal obligation to prepare a Local File in line with Annex II to Chapter V of the OECD Guidelines. This document has therefore been prepared on a voluntary basis, following the structure of the OECD Guidelines, to substantiate the transfer pricing positions of {afkorting} in line with the general documentation obligation set out above.`, true),
  T("rule.legal_basis.fr", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Frankrijk", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Article 57 of the French Tax Code (Code général des impôts, "CGI")[^French Tax Code (Code général des impôts), Article 57.] and Article L13 AA of the French Tax Procedure Code (Livre des procédures fiscales, "LPF")[^French Tax Procedure Code (Livre des procédures fiscales), Article L13 AA, as amended with effect for financial years opened on or after 1 January 2024.] regarding the obligation to maintain transfer pricing documentation, and Article R13 AA-1 LPF[^French Tax Procedure Code (Livre des procédures fiscales), Article R13 AA-1.] regarding the contents of the Master File and the Local File.`, true),
  T("rule.legal_basis.es", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Spanje", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Article 18 of the Spanish Corporate Income Tax Law[^Law 27/2014 of 27 November 2014 on Corporate Income Tax (Ley del Impuesto sobre Sociedades), Article 18.] and Article 16 of the Spanish Corporate Income Tax Regulations[^Corporate Income Tax Regulations approved by Royal Decree 634/2015 of 10 July 2015 (Reglamento del Impuesto sobre Sociedades), Article 16; Articles 13 to 15 govern the Country-by-Country Report and the Master File.] regarding the contents of the entity-specific transfer pricing documentation (Local File).`, true),
  T("rule.legal_basis.it", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Italië", `
This document contains the Local File for {afkorting} and has been prepared with regard to the arm's length principle laid down in Article 110, paragraph 7 of the Italian Income Tax Code[^Italian Income Tax Code (Testo Unico delle Imposte sui Redditi, "TUIR"), Presidential Decree No. 917 of 22 December 1986, Article 110, paragraph 7.] and the Ministerial Decree of 14 May 2018[^Decree of the Ministry of Economy and Finance of 14 May 2018 laying down the guidelines for the application of Article 110, paragraph 7 TUIR.], as well as the OECD Guidelines.

In Italy, the preparation of transfer pricing documentation is not mandatory. Taxpayers that prepare documentation in accordance with the Provision of the Italian Revenue Agency of 23 November 2020[^Provision of the Italian Revenue Agency of 23 November 2020, No. 360494, on transfer pricing documentation.] and notify its availability in the annual tax return may benefit from protection against administrative penalties under Article 1, paragraph 6 of Legislative Decree No. 471 of 18 December 1997[^Legislative Decree No. 471 of 18 December 1997, Article 1, paragraph 6 and Article 2, paragraph 4-ter.] (penalty protection). This document has been prepared with the aim to qualify as the country-specific documentation (Documentazione Nazionale) for that purpose.`, true),
  T("rule.legal_basis.cn", "1 Objectives and Scope", "1.2 Wettelijke grondslag: China", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements of Chapter VI of the Enterprise Income Tax Law of the People's Republic of China, in particular Articles 41 and 43[^Enterprise Income Tax Law of the People's Republic of China, Chapter VI (Special Tax Adjustments), Articles 41 and 43.], Articles 109 to 111 and 114 of the Regulations on the Implementation of the Enterprise Income Tax Law[^Regulations on the Implementation of the Enterprise Income Tax Law of the People's Republic of China, Articles 109 (related parties), 110 (arm's length principle), 111 (transfer pricing methods) and 114 (information to be provided).], and State Taxation Administration Public Notice [2016] No. 42 regarding the reporting of related party transactions and the contents of the contemporaneous transfer pricing documentation (Local File)[^State Taxation Administration Public Notice No. 42 of 2016 on Matters Relating to Improving the Administration of Related Party Transaction Reporting and Contemporaneous Documentation.]. The OECD Guidelines have been used as a supplementary frame of reference.`, true),
  // Groep 2 (15 dec): overige EU-landen, VK, Zwitserland en Noorwegen. Concept, nog te beoordelen door Rob.
  T("rule.legal_basis.at", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Oostenrijk", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Section 6, item 6 of the Austrian Income Tax Act (Einkommensteuergesetz 1988, "EStG")[^Austrian Income Tax Act 1988 (Einkommensteuergesetz 1988), Section 6, item 6.], the Austrian Transfer Pricing Documentation Act (Verrechnungspreisdokumentationsgesetz, "VPDG")[^Austrian Transfer Pricing Documentation Act (Verrechnungspreisdokumentationsgesetz), Federal Law Gazette (BGBl.) I No. 77/2016, in particular Section 3 (scope) and Section 7 (Local File).] and the VPDG Implementing Regulation (VPDG-Durchführungsverordnung, "VPDG-DV") regarding the contents of the Local File[^Verrechnungspreisdokumentationsgesetz-Durchführungsverordnung, Federal Law Gazette (BGBl.) II No. 419/2016, published on 21 December 2016.], taking into account the Austrian Transfer Pricing Guidelines 2021 (Verrechnungspreisrichtlinien 2021)[^Federal Ministry of Finance, Verrechnungspreisrichtlinien 2021 (Austrian Transfer Pricing Guidelines 2021). The guidelines express the view of the Ministry and are not binding law.].

Where the thresholds of the VPDG are not met, the transfer pricing positions must be substantiated under the general documentation and cooperation obligations of the Austrian Federal Fiscal Code (Bundesabgabenordnung, "BAO")[^Austrian Federal Fiscal Code (Bundesabgabenordnung), in particular Section 124 et seq.]. This document follows the structure of the VPDG Local File in both cases.`, true),
  T("rule.legal_basis.bg", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Bulgarije", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Article 15 of the Bulgarian Corporate Income Tax Act[^Bulgarian Corporate Income Tax Act (Закон за корпоративното подоходно облагане), Article 15.] and Chapter Eight "a" (Article 71a et seq.) of the Bulgarian Tax and Social Insurance Procedure Code regarding the transfer pricing documentation (Master File and Local File)[^Bulgarian Tax and Social Insurance Procedure Code (Данъчно-осигурителен процесуален кодекс), Chapter Eight "a", Article 71a et seq., as introduced by the amendments published in State Gazette No. 64 of 13 August 2019.]. The transfer pricing methods applied are those set out in Ordinance No. H-9 of 14 August 2006[^Ordinance No. H-9 of 14 August 2006 of the Minister of Finance on the order and manner of applying the methods for determining market prices. The Ordinance governs the transfer pricing methods, not the contents of the documentation.].`, true),
  T("rule.legal_basis.hr", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Kroatië", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Article 13 of the Croatian Profit Tax Act (Zakon o porezu na dobit)[^Croatian Profit Tax Act (Zakon o porezu na dobit), Article 13.] and Article 40 of the Croatian Profit Tax Ordinance (Pravilnik o porezu na dobit)[^Croatian Profit Tax Ordinance (Pravilnik o porezu na dobit), Article 40, regarding the transfer pricing methods and the contents of the transfer pricing documentation. Under Article 40, paragraph 12, the OECD Guidelines are applied for the interpretation of these provisions.] regarding the contents of the transfer pricing documentation.`, true),
  T("rule.legal_basis.cy", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Cyprus", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines and Section 33 of the Cyprus Income Tax Law[^Cyprus Income Tax Law of 2002, as amended, Section 33, as amended with effect from 1 January 2022. Section 33 provides that the arm's length principle is interpreted in accordance with the OECD Guidelines, as amended from time to time.], in conjunction with the Income Tax (Transfer Pricing Documentation File and Advance Pricing Arrangement) Regulations of 2022 regarding the Cyprus Local File[^Οι περί Φορολογίας του Εισοδήματος (Φάκελος Τεκμηρίωσης Τιμών Ελεγχόμενων Συναλλαγών και Προέγκριση Μεθοδολογίας Τιμολόγησης Ελεγχόμενων Συναλλαγών) Κανονισμοί του 2022, K.D.P. 273/2022, issued under Sections 33(12) and 33C(2) of the Income Tax Law and effective from 1 January 2022.].`, true),
  T("rule.legal_basis.cz", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Tsjechië", `
This document contains the Local File for {afkorting}. Czech tax law applies the arm's length principle in Section 23, paragraph 7 of the Czech Income Taxes Act[^Czech Income Taxes Act No. 586/1992 Coll. (zákon o daních z příjmů), Section 23, paragraph 7.]. Under Section 92 of the Czech Tax Code[^Czech Tax Code No. 280/2009 Coll. (daňový řád), Section 92, regarding the burden of proof.], the taxpayer bears the burden of proof for its tax positions, including the arm's length nature of transactions with associated enterprises. This obligation applies regardless of the form of the documentation.

Czech tax law does not prescribe the form or contents of transfer pricing documentation. The Czech tax administration recommends documentation in line with the OECD Guidelines in its Guidance D-334[^General Financial Directorate, Guidance D-334 on the recommended scope of transfer pricing documentation.] and sets out its approach to the transfer pricing methods in Guidance D-34[^General Financial Directorate, Guidance D-34 on the international standards for taxation of transactions between associated enterprises (transfer pricing methods).]. This document follows the structure recommended in Guidance D-334 to substantiate the transfer pricing positions of {afkorting}.`, true),
  T("rule.legal_basis.dk", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Denemarken", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Section 2 of the Danish Tax Assessment Act (Ligningsloven)[^Danish Tax Assessment Act (Ligningsloven), Section 2.] and Section 39 of the Danish Tax Control Act (Skattekontrolloven) regarding the obligation to prepare transfer pricing documentation[^Danish Tax Control Act (Skattekontrolloven), Sections 37 to 42; Section 39 contains the documentation obligation and Section 40 the limited obligation and exemptions for smaller enterprises.] in conjunction with Executive Order No. 468 of 19 April 2022 on the documentation of the pricing of controlled transactions[^Bekendtgørelse nr. 468 af 19. april 2022 om dokumentation af prisfastsættelsen af kontrollerede transaktioner, in particular Section 5 regarding the contents of the Local File.].`, true),
  T("rule.legal_basis.ee", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Estland", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Section 50, subsections 4 and 7 of the Estonian Income Tax Act (Tulumaksuseadus)[^Estonian Income Tax Act (Tulumaksuseadus), Section 50, subsections 4 and 7.] and Regulation No. 53 of the Minister of Finance on the methods for determining the value of transactions between associated persons[^Regulation No. 53 of the Minister of Finance, in force since 1 January 2007, in particular Article 18 regarding the additional documentation requirements.].`, true),
  T("rule.legal_basis.fi", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Finland", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Section 31 of the Finnish Act on Assessment Procedure (Laki verotusmenettelystä 1558/1995)[^Finnish Act on Assessment Procedure (Laki verotusmenettelystä 1558/1995), Section 31, as amended with effect from 1 January 2022.] and Sections 14 a to 14 c of the same Act regarding the transfer pricing documentation[^Finnish Act on Assessment Procedure, Sections 14 a (scope), 14 b (Master File and Local File) and 14 c (submission of the documentation).], taking into account the guidance of the Finnish Tax Administration on transfer pricing documentation[^Finnish Tax Administration, detailed guidance "Transfer pricing documentation" of 28 April 2022, applicable to tax years beginning on or after 1 January 2022.].`, true),
  T("rule.legal_basis.gr", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Griekenland", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Article 50 of the Greek Income Tax Code (Law 4172/2013)[^Greek Income Tax Code, Law 4172/2013, Article 50. Under paragraph 2, the provision is interpreted in accordance with the OECD Guidelines.] and Article 25 of the Greek Tax Procedure Code (Law 5104/2024)[^Greek Tax Procedure Code, Law 5104/2024, Article 25, applicable from 19 April 2024; it replaced Article 21 of Law 4174/2013.], in conjunction with Decision POL.1097/2014 regarding the contents of the transfer pricing documentation file[^Decision POL.1097/2014, as amended by Decision POL.1144/2014, on the contents of the transfer pricing documentation file (Master File and Greek Local File).].`, true),
  T("rule.legal_basis.hu", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Hongarije", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Section 18 of the Hungarian Act LXXXI of 1996 on Corporate Tax and Dividend Tax[^Hungarian Act LXXXI of 1996 on Corporate Tax and Dividend Tax (Tao. tv.), Section 18 and Section 31, paragraph 2.] and Decree 32/2017 of the Minister for National Economy on transfer pricing documentation requirements[^Decree 32/2017 (X. 18.) of the Minister for National Economy (NGM) on the obligation to document transfer prices.].`, true),
  T("rule.legal_basis.ie", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Ierland", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines and Part 35A of the Irish Taxes Consolidation Act 1997 ("TCA 1997"), in particular Section 835C regarding the arm's length principle[^Irish Taxes Consolidation Act 1997, Part 35A, Section 835C, as substituted by Section 27 of the Finance Act 2019.], Section 835D regarding the construction of these rules in accordance with the OECD Guidelines[^Irish Taxes Consolidation Act 1997, Section 835D (principles for construing rules in accordance with the OECD Guidelines).] and Section 835G regarding the transfer pricing documentation (Master File and Local File)[^Irish Taxes Consolidation Act 1997, Section 835G, as substituted by Section 27 of the Finance Act 2019 and amended by Section 104 of the Finance Act 2022.].`, true),
  T("rule.legal_basis.lv", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Letland", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Section 4, paragraph 2, clause 2, sub-clause (e) of the Latvian Enterprise Income Tax Law[^Latvian Enterprise Income Tax Law (Uzņēmumu ienākuma nodokļa likums), Section 4, paragraph 2, clause 2, sub-clause (e), regarding transactions with related persons at a price other than the market price.], Section 15.2 of the Latvian law On Taxes and Duties (Par nodokļiem un nodevām)[^Latvian law On Taxes and Duties (Par nodokļiem un nodevām), Section 15.2, regarding transfer pricing documentation.] and Cabinet Regulation No. 802 of 18 December 2018 regarding the contents of the Local File[^Cabinet Regulation No. 802 of 18 December 2018, Transfer Pricing Documentation and Procedures for Concluding an Advance Agreement between a Taxpayer and the Tax Administration on the Determination of the Arm's Length Price (Value) for a Transaction or Type of Transactions.].`, true),
  T("rule.legal_basis.lt", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Litouwen", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Article 40 of the Lithuanian Law on Corporate Income Tax[^Lithuanian Law on Corporate Income Tax (Pelno mokesčio įstatymas), Article 40.] and the Transfer Pricing Rules approved by Order No. 1K-123 of the Minister of Finance of 9 April 2004, as amended, regarding the contents of the Master File and the Local File[^Order No. 1K-123 of the Minister of Finance of the Republic of Lithuania of 9 April 2004 approving the rules for the assessment and documentation of transfer prices, as amended.].`, true),
  T("rule.legal_basis.mt", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Malta", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines and the Maltese Transfer Pricing Rules[^Transfer Pricing Rules, Subsidiary Legislation 123.207, introduced by Legal Notice 284 of 2022 and amended by Legal Notice 9 of 2024.], to the extent that these rules apply to the arrangements of {afkorting}. The rules apply to arrangements entered into or materially altered on or after 1 January 2024, apply to all arrangements in scope from 1 January 2027, and do not apply below the thresholds set out therein.

The Guidelines issued by the Commissioner for Tax and Customs[^Guidelines issued by the Commissioner for Tax and Customs under Article 96(2) of the Income Tax Act (Chapter 123 of the Laws of Malta), published on 19 January 2024.] provide that transfer pricing documentation is to be prepared in line with Chapter V of the OECD Guidelines and made available upon request. These Guidelines are administrative guidance and not legislation; this document follows their structure.`, true),
  T("rule.legal_basis.pl", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Polen", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Article 11c of the Polish Corporate Income Tax Act[^Polish Corporate Income Tax Act of 15 February 1992 (ustawa o podatku dochodowym od osób prawnych), Article 11c.] and Article 11k of the same Act regarding the obligation to prepare a Local File[^Polish Corporate Income Tax Act, Article 11k (Local File) and Article 11n (exemptions).], in conjunction with the Regulation of the Minister of Finance of 21 December 2018 on transfer pricing documentation for corporate income tax purposes[^Rozporządzenie Ministra Finansów z dnia 21 grudnia 2018 r. w sprawie dokumentacji cen transferowych w zakresie podatku dochodowego od osób prawnych, Journal of Laws 2018, item 2479, issued under Article 11q(4) of the Corporate Income Tax Act.].`, true),
  T("rule.legal_basis.pt", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Portugal", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Article 63 of the Portuguese Corporate Income Tax Code (Código do Imposto sobre o Rendimento das Pessoas Coletivas, "CIRC")[^Portuguese Corporate Income Tax Code (CIRC), Article 63; paragraph 6 contains the obligation to keep transfer pricing documentation, and Article 130 the obligation to keep the tax file.] and Ministerial Order No. 268/2021 of 26 November 2021 regarding the transfer pricing documentation[^Ministerial Order (Portaria) No. 268/2021 of 26 November 2021, in particular Articles 17 and 18 regarding the Master File and the Local File.].`, true),
  T("rule.legal_basis.ro", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Roemenië", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Article 11, paragraph 4 of the Romanian Fiscal Code (Law No. 227/2015)[^Romanian Fiscal Code, Law No. 227/2015, Article 11, paragraph 4.] and Article 108, paragraph 2 of the Romanian Fiscal Procedure Code (Law No. 207/2015)[^Romanian Fiscal Procedure Code, Law No. 207/2015, Article 108, paragraph 2, regarding the transfer pricing file.] in conjunction with the Order of the President of the National Agency for Fiscal Administration (ANAF) regarding the contents of the transfer pricing file[^Order No. 442/2016 of the President of the National Agency for Fiscal Administration; for transactions as from 1 January 2026 replaced by Order No. 828/2026 of the President of the National Agency for Fiscal Administration.].`, true),
  T("rule.legal_basis.sk", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Slowakije", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Section 17, paragraphs 5 and 7 and Section 18, paragraph 1 of the Slovak Income Tax Act (Act No. 595/2003 Coll.)[^Slovak Income Tax Act No. 595/2003 Coll. (zákon o dani z príjmov), Section 17, paragraphs 5 and 7, and Section 18, paragraph 1.] and the guidance of the Ministry of Finance of the Slovak Republic No. MF/020061/2022-724 regarding the contents of the transfer pricing documentation[^Guidance of the Ministry of Finance of the Slovak Republic No. MF/020061/2022-724 on the contents of the documentation under Section 17, paragraph 7 and Section 18, paragraph 1 of the Income Tax Act.].`, true),
  T("rule.legal_basis.si", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Slovenië", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Article 16 of the Slovenian Corporate Income Tax Act (ZDDPO-2)[^Slovenian Corporate Income Tax Act (Zakon o davku od dohodkov pravnih oseb, ZDDPO-2), Article 16 (transactions with non-resident associated persons); Article 17 governs transactions between resident associated persons and applies only in the cases listed therein.], Article 382 of the Slovenian Tax Procedure Act (ZDavP-2)[^Slovenian Tax Procedure Act (Zakon o davčnem postopku, ZDavP-2), Article 382, regarding the Master File and the Local File.] and the Rules on Transfer Prices (Pravilnik o transfernih cenah)[^Rules on Transfer Prices (Pravilnik o transfernih cenah), as amended.].`, true),
  T("rule.legal_basis.se", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Zweden", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Chapter 14, Sections 19 and 20 of the Swedish Income Tax Act (Inkomstskattelagen 1999:1229)[^Swedish Income Tax Act (Inkomstskattelagen 1999:1229), Chapter 14, Sections 19 and 20.] and Chapter 39, Sections 15 to 16 f of the Swedish Tax Procedures Act (Skatteförfarandelagen 2011:1244) regarding the transfer pricing documentation[^Swedish Tax Procedures Act (Skatteförfarandelagen 2011:1244), Chapter 39, Sections 15, 16 and 16 a to 16 f, as amended by SFS 2017:185 with effect from 1 April 2017; Section 16 b distinguishes the group-wide part (Master File) and the company-specific part (Local File).].`, true),
  T("rule.legal_basis.gb", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Verenigd Koninkrijk", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Part 4 of the Taxation (International and Other Provisions) Act 2010 ("TIOPA 2010"), in particular Section 147 regarding the arm's length principle[^Taxation (International and Other Provisions) Act 2010, Part 4 (transfer pricing), Section 147. Section 164 TIOPA 2010 requires Part 4 to be construed in a manner that best secures consistency with the OECD Guidelines.], and The Transfer Pricing Records Regulations 2023 regarding the Master File and the Local File[^The Transfer Pricing Records Regulations 2023, SI 2023/818, applicable for corporation tax purposes to accounting periods beginning on or after 1 April 2023. Regulation 5 links the Master File and the Local File to Annexes I and II to Chapter V of the OECD Guidelines.].`, true),
  T("rule.legal_basis.ch", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Zwitserland", `
This document contains the Local File for {afkorting}. Swiss tax law applies the arm's length principle on the basis of Article 58 of the Federal Act on Direct Federal Tax (DBG)[^Federal Act on Direct Federal Tax (Bundesgesetz über die direkte Bundessteuer, DBG), Article 58, paragraph 1, letters b and c.] and Article 24 of the Federal Act on the Harmonisation of Direct Cantonal and Communal Taxes (StHG)[^Federal Act on the Harmonisation of Direct Cantonal and Communal Taxes (Steuerharmonisierungsgesetz, StHG), Article 24, paragraph 1, letters a and b.]. Under Article 124 DBG and Article 42 StHG, taxpayers must provide the information required to assess their taxable income, including information on transactions with associated enterprises.

Apart from Country-by-Country Reporting, Swiss tax law currently does not contain a specific obligation to prepare a Local File. This document has therefore been prepared on a voluntary basis, following the structure of the OECD Guidelines, to substantiate the transfer pricing positions of {afkorting}.`, true),
  T("rule.legal_basis.no", "1 Objectives and Scope", "1.2 Wettelijke grondslag: Noorwegen", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, Section 13-1 of the Norwegian Taxation Act (Skatteloven)[^Norwegian Taxation Act (Skatteloven), Section 13-1. Under this section, the OECD Guidelines are part of Norwegian law for the application of the arm's length principle.] and Section 8-11 of the Norwegian Tax Administration Act (Skatteforvaltningsloven)[^Norwegian Tax Administration Act (Skatteforvaltningsloven), Section 8-11, paragraphs 1 (disclosure) and 2 (documentation).] in conjunction with Section 8-11-1 et seq. of the Tax Administration Regulation (Skatteforvaltningsforskriften) regarding the contents of the transfer pricing documentation[^Tax Administration Regulation (Skatteforvaltningsforskriften), Section 8-11-1 et seq.].`, true),
  T("rule.legal_basis.other", "1 Objectives and Scope", "1.2 Wettelijke grondslag: algemeen (land zonder eigen tekst)", `
This document contains the Local File for {afkorting} and is prepared with the aim to meet the requirements set out by the OECD Guidelines, in particular Annex II to Chapter V regarding the contents of the Local File[^OECD (2022), Transfer Pricing Guidelines, Chapter V, Annex II.], and the transfer pricing documentation requirements applicable in {land}.`, true),

  // ---------------------------------------------------------------- Hoofdstuk 2
  T("std.ch2.intro", "2 Executive summary", "2 Executive summary (inleiding)", `
The purpose of this section is to provide a background of the operations of {afkorting} in recent years and to provide a summary of the performed functional analysis. This section describes the Group's business and operational structure. For a detailed Group overview relevant to {afkorting}, we refer to the Master File.`),
  T("std.ch2.transactions_intro", "2 Executive summary", "2.2 Controlled transactions (inleiding)", `
This Local File examines the following material intercompany transactions as mentioned in the table below:`),
  T("std.ch2.summary_intro", "2 Executive summary", "2.4 Controlled transactions summary (inleiding)", `
The table below provides a summary of the volumes and policies applied with respect to the intercompany transactions.`),
  T("std.ch2.conclusion", "2 Executive summary", "2.5 Conclusion", `
{afkorting} complies with the local transfer pricing documentation requirements. With respect to the transactions under review, the applied transfer pricing policies are supported by economic analyses and as such can be considered at arm's length.`),

  // ---------------------------------------------------------------- Hoofdstuk 3
  T("std.ch3.intro", "3 Local entity", "3 Local entity (inleiding)", `
This section provides information on {afkorting}. First, background information on {afkorting} is provided. Secondly, a local organisation chart and a description of the management structure of {afkorting} is provided, together with a description of the individuals to whom local management reports and the countries in which such individuals maintain their principal offices. In addition, this section includes a detailed description of the business of {afkorting} and the business strategy as determined and pursued by {afkorting}. Furthermore, an overview is provided of all business restructurings and transfers of intangibles affecting {afkorting}. Finally, information on key competitors is provided.`),
  T("std.ch3.entities_intro", "3 Local entity", "3.1 Local entities (inleiding)", `
Below is an overview of all entities included and covered by this Local File.`),
  T("std.ch3.legal_intro", "3 Local entity", "3.3 Group legal structure", `
The legal structure of the Group is shown below.`),
  T("std.ch3.workforce_intro", "3 Local entity", "3.4 Local workforce (inleiding)", `
An overview of the local workforce is depicted in the table below:`),
  T("std.ch3.orgchart_intro", "3 Local entity", "3.5 Local organisation chart (inleiding)", `
An overview of the local organisation chart is depicted below:`),
  T("std.ch3.restructurings_intro", "3 Local entity", "3.7 Business restructurings and intangible transfers (inleiding)", `
This section provides an overview of the business restructurings and transfers of intangibles which have taken place in the year under review as well as the preceding year.`),
  T("std.ch3.restructurings_none", "3 Local entity", "3.7.1 Business restructurings", `
No business restructurings have taken place in the year under review as well as the preceding year.`),
  T("std.ch3.intangibles_none", "3 Local entity", "3.7.2 Intangible transfers", `
No intangibles have been transferred in the year under review as well as the preceding year.`),
  T("std.ch3.competitors_intro", "3 Local entity", "3.8 Key competitors (inleiding)", `
Whether a company operates in a competitive market, its position within that market and how it approaches this market can have an important impact on intercompany pricing. Below an overview of the company's main competitors is given.`),

  // ---------------------------------------------------------------- Hoofdstuk 4
  T("std.ch4.intro", "4 Functional analysis", "4 Functional analysis (inleiding)", `
This section provides a detailed functional analysis of the major business processes related to the intercompany transactions in which {afkorting} is involved, as well as the roles of any relevant associated enterprises. This includes any changes compared to prior years.

In order to obtain the information needed to conduct the functional analysis, Borgen used information received from representatives of {afkorting}. In order to thoroughly understand the business of {afkorting}, Borgen interviewed key personnel within the organisation. Based on the information on the contractual arrangements and interviews with key personnel, a functional analysis regarding the major business processes is included in this section.

The functional analysis seeks to identify the economically significant activities performed, assets used or contributed, and risks assumed by the parties to the transactions. The analysis focuses on what the parties actually do and the capabilities they provide.[^OECD (2022), Transfer Pricing Guidelines, Section 1.51.] A functional analysis aims to determine how the business activities are organised within a multinational group and to identify the value-added activities in the supply chain. This involves identifying the contribution of each group member in terms of functions performed, risks assumed and (intangible) assets utilised. The outcome of a functional analysis serves as a basis for characterising the contribution of each entity to the intercompany transactions, which is necessary to determine an appropriate transfer pricing method (as described in Section 6).`),
  T("std.ch4.functions_intro", "4 Functional analysis", "4.1 Functions (inleiding)", `
This part of the functional analysis provides an overview of the major business processes.`),
  T("std.ch4.assets_intro", "4 Functional analysis", "4.2 Assets employed (inleiding)", `
This part of the functional analysis describes the important tangible and intangible assets including their ownership as well as the parties involved performing the Development, Enhancement, Maintenance, Protection and Exploitation of the asset.`),
  T("std.ch4.risks_intro", "4 Functional analysis", "4.3 Risks assumed (inleiding)", `
A functional analysis is incomplete unless the material risks assumed by each party have been identified and considered, since the actual assumption of risks would influence the prices and other conditions of transactions between third-party enterprises. Usually, in the open market, the assumption of increased risk would also be compensated by an increase in the expected return, although the actual return may or may not increase depending on the degree to which the risks are actually realised. The level and assumption of risk, therefore, are economically relevant characteristics that can be significant in determining the outcome of a transfer pricing analysis.

In this analysis the functions in relation to risk of the associated enterprises that are parties to the transaction are analysed. The analysis provides information about how the associated enterprises operate in relation to the assumption and management of the specific, economically significant risks, and in particular about which enterprise or enterprises perform control functions and risk mitigation functions, which enterprise or enterprises encounter upside or downside consequences of risk outcomes, and which enterprise or enterprises have the financial capacity to assume the risk.[^OECD (2022), Transfer Pricing Guidelines, Section 1.82.]`),

  // ---------------------------------------------------------------- Hoofdstuk 5
  T("std.ch5.methods", "5 Transfer pricing methods", "5 Transfer pricing methods (volledig hoofdstuk)", `
### 5.1 Explanation of transfer pricing methods

The OECD Guidelines specify five transfer pricing methods that can be categorised into "traditional transaction methods" and "transactional profit methods".

Traditional transaction methods include the following:

- Comparable Uncontrolled Price ("CUP") method;
- Resale Price Method ("RPM"); and
- Cost Plus Method ("CPLM").

Transactional profit methods include the following:

- Profit Split Method ("PSM"); and
- Transactional Net Margin Method ("TNMM").

The OECD Guidelines specify, in Section 2.3, that the traditional transaction methods are the most direct and preferred means of establishing whether conditions in the commercial and financial relationship between associated enterprises are at arm's length. The OECD Guidelines also specify that in situations where there is insufficient data or the quality of the data is unreliable, it may be impossible to apply one of the traditional transaction methods. When it is not practical to apply a traditional transaction method, the OECD Guidelines then suggest the use of a transactional profit method.

Below follows a discussion on the transfer pricing methods in relation to the intercompany transactions under review and the potential comparable transactions or companies that are considered in the analysis. Following the recommendations of the OECD Guidelines, the selection of the appropriate transfer pricing method begins with examining the traditional transaction methods. Subsequently, the transactional profit methods are analysed.

### 5.2 Comparable Uncontrolled Price ("CUP")

#### 5.2.1 General description

The CUP method compares the price of a controlled transaction, such as that between one company and another, to the price charged in a comparable uncontrolled transaction (between unrelated parties or between an affiliated company and an unrelated party). The CUP method generally provides the most direct and reliable measure of an arm's length price if no differences exist between the comparable uncontrolled transaction and the controlled transaction that would affect the price, or if only minor differences exist and appropriate adjustments can be made.

Most tax authorities acknowledge the use of the CUP method, and if applicable it should be used as the preferred method. Although not specifically mentioned in the Dutch legislation, the applicability and use of the CUP method should be based on the principles from the OECD Guidelines. The OECD Guidelines state that not only must the products or services be similar to compare the prices directly, but also the associated functions and risks, contractual terms, economic conditions and geographic markets must be similar. However, if certain differences between the compared transactions exist, the CUP method remains the most adequate approach in case one of the following conditions is fulfilled:

- None of the existing differences could materially affect prices in the open market; or
- Reasonably accurate adjustments can be made to eliminate and/or explain the material effects of such differences.

Consequently, in such cases, the CUP method is the preferred method, prevailing over all other methods. Any price difference in a controlled transaction from the price in a comparable uncontrolled transaction should be directly traceable to the commercial and financial relations made or imposed between the enterprises. There are generally two types of CUPs, internal and external:

- Internal CUPs exist when a related party (controlled transaction) buys/sells products from/to an unrelated party (uncontrolled transaction). In this case, assuming that the transfer to an unrelated party is of a similar product and takes place under similar circumstances to the related party transaction, the price set on the uncontrolled transaction should provide evidence of arm's length pricing that can be applied to the controlled transaction.
- External CUPs exist where it is possible to determine from public sources the prices paid for the transfer of similar products between two unrelated parties. In order for third-party transactions to be considered as external CUPs, one should first look at the comparability of the respective transactions. If the transactions meet the comparability conditions, an in-depth analysis should be made of the prices set and/or margins realised for third-party transactions and the intercompany transactions.

#### 5.2.2 Comparability analysis

A comparability analysis is at the heart of the application of the arm's length principle. Application of the arm's length principle is based on a comparison of the conditions in a controlled transaction with the conditions that would have been made had the parties been independent and undertaking a comparable transaction under comparable circumstances.

There are two key aspects in such an analysis: the first aspect is to identify the commercial or financial relations between the associated enterprises and the conditions and economically relevant circumstances attaching to those relations, in order that the controlled transaction is accurately delineated, which is done in the functional analysis; the second aspect is to compare the conditions and the economically relevant circumstances of the controlled transaction as accurately delineated with the conditions and the economically relevant circumstances of comparable transactions between independent enterprises. The economically relevant characteristics or comparability factors can be broadly categorised as follows:

- The contractual terms of the transaction.
- The functions performed by each of the parties to the transaction, taking into account assets used and risks assumed, including how those functions relate to the wider generation of value by the MNE group to which the parties belong, the circumstances surrounding the transaction, and industry practices.
- The characteristics of property transferred or services provided.
- The economic circumstances of the parties and of the market in which the parties operate.
- The business strategies pursued by the parties.

#### Characteristics of property or services

Differences in the specific characteristics of property or services often account, at least in part, for differences in their value in the open market.[^OECD (2022), Transfer Pricing Guidelines, Section 1.107.] Comparison of these features may therefore be useful in determining the comparability of controlled and uncontrolled transactions. Characteristics of property that may be important to consider include the physical features of the property, its quality and reliability, the availability and volume of supply, etc. More specifically, it should be examined whether the kinds of products or services have unique characteristics and whether their substance may be dissimilar due to various reasons: size of the product, solidity of the product, solubility, storage characteristics, etc. In the case of the provision of services, the nature and extent of the services; and in the case of intangible property, the form of transaction (e.g. licensing or sale), the type of property (e.g. patent, trademark, or know-how), the duration and degree of protection, and the anticipated benefits from the use of the property may be important characteristics.

#### Functions, risks and assets

In commercial transactions between two independent enterprises, compensation usually will reflect the functions that each enterprise performs (taking into account assets used and risks assumed).[^OECD (2022), Transfer Pricing Guidelines, Section 1.51.] In determining whether controlled and uncontrolled transactions are comparable, one has to perform an analysis that seeks to identify and to compare the economically significant activities and responsibilities undertaken by the independent and associated companies. Not only may it be relevant to compare functions performed and assets used, but also to consider the risks assumed by the respective parties.

#### Contractual terms

Where a transaction has been formalised by the associated enterprises through written contractual agreements, those agreements provide the starting point for delineating the transaction between them and how the responsibilities, risks, and anticipated outcomes arising from their interaction were intended to be divided at the time of entering into the contract. The terms of a transaction may also be found in communications between the parties other than a written contract.[^OECD (2022), Transfer Pricing Guidelines, Section 1.42.]

If the characteristics of the transaction that are economically relevant are inconsistent with the written contract between the associated enterprises, the actual transaction should generally be delineated for purposes of the transfer pricing analysis in accordance with the characteristics of the transaction reflected in the conduct of the parties.[^OECD (2022), Transfer Pricing Guidelines, Section 1.45.] The most prominent differences in contractual terms are normally seen within the purchase/sales volume, credit terms granted, and the economic facts involved. If differences in such are experienced, one could expect that the bargaining power may be lying with e.g. the supplier for the intercompany products and with the buyer for the third-party products. As such, from an economic perspective one might expect that purchase prices of the products obtained intercompany, i.e. from a party that due to its position and the volumes procured has the bargaining power, will be at a higher level than purchase prices of products that were purchased from a smaller (independent) player.

Differences in the contractual terms are also commonly related to the credit terms granted. Ideally, credit terms should be at the same level, in order to achieve comparability. However, concerning this factor it is often possible to adjust for any differences in the credit terms, taking each of the variables into account.

#### Economic circumstances

Arm's length prices may vary across different markets even for transactions involving the same property or services.[^OECD (2022), Transfer Pricing Guidelines, Section 1.130.] To achieve sufficient comparability, the OECD Guidelines require that the markets (i.e. the economic conditions), in which the products of independent and associated companies are sold, are comparable, and that differences do not have a material effect on the prices or that appropriate adjustments can be made. Economic circumstances that may be relevant to determining market comparability include the geographic location, the size of the markets, the extent of competition in the markets and the relative competitive positions of the buyers and sellers.

#### Business strategies

Business strategies would take into account many aspects of an enterprise, such as innovation and new products development, degree of diversification, risk aversion, market penetration schemes, assessment of political changes, input of existing and planned labour laws, and other factors bearing upon the daily conduct of business.[^OECD (2022), Transfer Pricing Guidelines, Section 1.134.] However, the impact of the business strategies is very difficult to quantify as well as it is uncommon to be able to make adjustments for any differences. Comparability on business strategies is thereby rare and very difficult to achieve in practice.

### 5.3 Resale Price Method ("RPM")

The RPM compares the resale price applied to an independent enterprise to a resale price that would be applied to an associated enterprise. This method effectively compares the gross margins earned on the resale of products with the gross margins earned by similar uncontrolled sales companies. For this analysis, it is very important that the functions performed by the two types of sales companies (controlled and uncontrolled) are similar, because differences in functions may lead to differences in gross margins. The RPM will generally be appropriate in circumstances in which the reseller has not used relatively unique assets (such as highly valuable intangibles) that add significant value to the product being transferred. The RPM is generally used for transactions involving selling entities or distributors.

### 5.4 Cost Plus Method ("CPLM")

The CPLM starts with the costs incurred by the supplier of property or services in a controlled transaction. An appropriate mark-up is added to this cost to make an appropriate profit in light of the functions performed and the market conditions. After adding the mark-up to the above costs, an arm's length price of the original controlled transaction results. This method is most useful where semi-finished goods are sold between related parties, where related parties have concluded joint facility agreements or long-term buy-and-supply arrangements, or where the controlled transaction is the provision of services.

### 5.5 Profit Split Method ("PSM")

The PSM examines the combination of the operating profit of two related parties and splits this profit between the two companies based on the relative value of each company's contribution to the operating profit. The PSM is mostly used in situations where both parties own significant intangible assets. There are generally two approaches to this method:

- Contribution analysis: divides the total profit in the controlled transaction based on the relative value of the functions performed by each of the associated enterprises participating in the transaction, supported by external market data from independent enterprises.
- Residual analysis: divides the total profit in the controlled transaction in two stages. In the first stage, each participant is allocated sufficient profit for a basic return appropriate to its routine functions. In the second stage any residual profit (or loss) is allocated based on an analysis of the facts and circumstances that might indicate how this residual would be divided between independent enterprises.

### 5.6 Transactional Net Margin Method ("TNMM")

The TNMM examines the net profit margin relative to an appropriate base (e.g. costs, sales, assets) that a taxpayer realises from a controlled transaction. Ideally, the net margin of the tested party should be established by referring to the net margin that the same tested party earns in comparable uncontrolled transactions. If such a comparison is not possible, the net margin may be compared to net margins earned in comparable transactions by independent enterprises.

Net margins are less affected by transactional differences than prices in the CUP method. The net margins may also be more tolerant to some functional differences between the controlled and uncontrolled transactions than gross profit margins. Differences in the functions performed between companies are often reflected in variations in operating expenses. Consequently, enterprises may have a wide range of gross profit margins but still earn broadly similar levels of net profits.

The TNMM is typically applied to only one of the related parties. The related party should be the entity for which reliable data on the most closely comparable transactions can be identified. This will often entail selecting the related party that is the least complex of the entities involved in the controlled transaction and that does not own valuable intangible property or unique assets.`),

  T("std.ch5.us", "5 Transfer pricing methods", "5.7-5.16 U.S. transfer pricing methods (alleen bij land United States)", `
### 5.7 Explanation of U.S. Transfer Pricing Methods

This transfer pricing documentation report has been prepared in accordance with the requirements of Section 482 of the U.S. Internal Revenue Code ("IRC") and the related Treasury Regulations, specifically Treas. Reg. § 1.482-1 through § 1.482-9, and the penalty protection documentation rules outlined in Treas. Reg. § 1.6662-6(d). These regulations establish the standards for determining whether transactions between related parties are consistent with the arm's length principle.

The report provides contemporaneous documentation and supports the transfer pricing positions taken with respect to its intercompany transactions. The analysis demonstrates that the pricing of these controlled transactions is consistent with the arm's length principle under U.S. tax law and reflects the application of the "best method rule" as prescribed under Treas. Reg. § 1.482-1(c). Although the Group prepares OECD-compliant documentation, this report constitutes a standalone U.S. local file tailored specifically to the requirements of the U.S. transfer pricing regime.

### 5.8 Overview of U.S. Transfer Pricing Methods

U.S. transfer pricing rules and the OECD Transfer Pricing Guidelines both follow the arm's length principle but differ in methodology and terminology. The U.S. Treasury Regulations prescribe specific methods for tangible property, intangible property, and services, and impose a requirement to use the method that provides the most reliable measure of an arm's length result under the facts and circumstances of the transaction (the "best method rule"; Treas. Reg. § 1.482-1(c)).

U.S. regulations place particular emphasis on functional comparability, the quality of data and assumptions, and the necessity of contemporaneous documentation to establish reasonable cause and good faith for penalty protection under IRC § 6662(e) and Treas. Reg. § 1.6662-6(d).

### 5.9 Best Method Rule – Treas. Reg. § 1.482-1(c)

The best method rule mandates that the selected transfer pricing method must, given the facts and circumstances, provide the most reliable measure of an arm's length result. No method is inherently preferred over another. Reliability is assessed based on the degree of comparability between the controlled and uncontrolled transactions, the quality of data, and the sensitivity of the results to deficiencies in inputs. Where multiple methods yield inconsistent results, the method providing the most reliable outcome must be used. Secondary methods may be used to corroborate results.

### 5.10 Comparable Uncontrolled Price (CUP) Method – Treas. Reg. § 1.482-3(b)

The CUP method evaluates whether the price charged in a controlled transaction involving tangible property is arm's length by reference to the price charged in comparable uncontrolled transactions. CUP is the most direct method where highly reliable comparables exist. Reliable application requires a high degree of comparability in product characteristics, contractual terms, and economic conditions. Adjustments may be made for material differences. This method is most reliable when only minimal adjustments are required.

### 5.11 Comparable Uncontrolled Transaction (CUT) Method – Treas. Reg. § 1.482-4(c)

For transfers of intangible property, the U.S. uses the Comparable Uncontrolled Transaction (CUT) method, which is analogous to the CUP method but specific to intangibles. Under the CUT method, the arm's length price is determined by reference to royalty rates or other terms charged in comparable uncontrolled transactions involving similar intangible property under similar circumstances. Due to the unique nature of intangibles, comparability is often difficult to achieve, and adjustments may be necessary to account for differences in rights, duration, geographic scope, and market potential.

### 5.12 Resale Price Method (RPM) – Treas. Reg. § 1.482-3(c)

The RPM determines the arm's length price of a controlled sale by subtracting an appropriate gross profit margin from the resale price charged to unrelated parties. It is generally appropriate where the reseller performs limited value-added functions and does not own significant intangibles. Comparability factors include the nature of the functions performed, contractual terms, and the risks borne. The method's reliability depends on the availability of comparable resellers and the ability to make reliable adjustments.

### 5.13 Cost Plus Method – Treas. Reg. § 1.482-3(d)

The Cost Plus Method evaluates whether a controlled transfer of tangible property or services is arm's length by adding an appropriate gross profit markup to the production or service costs incurred by the controlled party. It is commonly applied in manufacturing and routine service arrangements. Key comparability factors include the functions performed, risks assumed, and assets employed. The method is more reliable when comparable markups can be identified and when cost structures are similarly defined.

### 5.14 Comparable Profits Method (CPM) – Treas. Reg. § 1.482-5

The CPM assesses the arm's length nature of a controlled transaction by comparing the operating profit of the tested party to that of independent companies performing similar functions and bearing similar risks. The method relies on Profit Level Indicators (PLIs), such as operating margin, return on assets, or return on total costs. The CPM is frequently used when direct transactional comparables are unavailable and is typically applied to the least complex party. The reliability of CPM depends on the quality and consistency of the comparables and the accuracy of the PLI used.

### 5.15 Profit Split Method – Treas. Reg. § 1.482-6

The Profit Split Method allocates the combined operating profit (or loss) derived from controlled transactions among the related parties based on the relative value of each party's contributions. This method is appropriate when both parties contribute unique intangibles or perform highly integrated functions. There are two principal approaches: the Comparable Profit Split (based on the profit allocations observed in comparable uncontrolled ventures) and the Residual Profit Split (which allocates routine returns first and then divides the residual profit based on relative contributions). The method requires a robust functional and value chain analysis.

### 5.16 Documentation and Penalty Protection – Treas. Reg. § 1.6662-6(d)

To secure protection against penalties under IRC § 6662(e), taxpayers must maintain contemporaneous documentation meeting the standards outlined in Treas. Reg. § 1.6662-6(d). The documentation must include, at minimum, the principal documents listed in Treas. Reg. § 1.6662-6(d)(2)(iii)(B), such as a description of the business, industry analysis, transaction details, functional and risk analysis, method selection and justification, comparables, and financial data. This report has been prepared to meet those standards.`, true),
  // ---------------------------------------------------------------- Hoofdstuk 6
  T("std.ch6.intro", "6 Controlled transactions", "6 Controlled transactions (inleiding)", `
The first part of this section provides an overview of the controlled transactions and the transaction amounts in the year under review. The second part of this section provides a detailed analysis of all the controlled transactions. First, a description of every transaction is provided, including the context in which the transactions take place as well as a characterisation of the entities involved. Secondly, the most appropriate transfer pricing method for the category of transaction and the reasons for selecting that method are included. Thirdly, the economic analysis of the transaction is provided, which presents the results of comparable transactions and profit level results for independent companies operating in a similar manner as the group entities. Information on important assumptions made and an explanation of performing a multi-year analysis (if applicable) is also included. Finally, a conclusion on the arm's length character of the transactions is included.`),
  T("std.ch6.volumes_intro", "6 Controlled transactions", "6.1 Volumes (inleiding)", `
In the table below an overview is provided of the volumes of the controlled transactions, split out per transaction.[^Please note, only material controlled transactions have been included in the overviews.] Please note that the overview below excludes pass-through costs, as these are excludable from the denominator of the net profit indicator, based on Section 2.99 of the OECD Guidelines. The transaction amounts below do include any mark-ups applied.`),
  T("std.ch6.policies_intro", "6 Controlled transactions", "6.2 Transfer pricing policies (inleiding)", `
The table below provides an overview of the transfer pricing methods and policies applied per transaction.`),

  // ------------------------------------------------- Per intercompany-transactie
  T("std.ic.method_intro", "6.3 Per intercompany-transactie", "Methodekeuze (inleiding)", `
This section aims to identify the most appropriate method to establish an arm's length remuneration for intercompany transaction {transactienummer}. The transfer pricing methodology has been assessed based on the above sections of the report; no further assumptions have been made in this respect. In summary, the method selection is as follows:`),
  T("std.ic.tested_party", "6.3 Per intercompany-transactie", "Tested party", `
From the functional analysis, it was identified that the tested party as displayed above can be considered the least complex party within this transaction. The tested party was selected because it satisfies the following requirements:

- The tested party performs a more narrowly defined and simpler range of functions and bears lesser risk in relation to the specific intercompany transaction.
- The tested party has been selected, as to this entity the transfer pricing method can be applied in the most reliable manner.[^OECD (2022), Transfer Pricing Guidelines, Section 3.18.]

The table below includes considerations in relation to the various transfer pricing methods:`),
  T("std.ic.economic_intro", "6.3 Per intercompany-transactie", "Economische analyse (inleiding)", `
To support the arm's length nature of an intercompany transaction an economic analysis can be performed. Below the economic analysis has been provided.`),
  T("std.ic.comparability_internal_cup", "6.3 Per intercompany-transactie", "Comparability analysis (bij Internal CUP, in plaats van Economic Analysis)", `
### Comparability Analysis

The application of the CUP method requires an examination of the five comparability factors. Given the fact that all of the five comparability factors show relevant and material similarities, it has been observed that comparable transactions between {verkoper} or {koper} and independent third parties can be considered a CUP for the {transactie}. Based on the amounts involved, the volume of the transactions as well as the available data, these uncontrolled transactions have been analysed and were used to examine the five comparability factors. These transactions can be considered a reliable CUP, as independent parties have engaged in similar transactions under similar conditions.

#### Characteristics of property or services

Characteristics of the property or service that may be important to consider include the physical features of the property, the nature and extent of the service, its quality and reliability, the availability and volume of supply, etc.

#### Functional analysis

In determining whether controlled and uncontrolled transactions are comparable, one has to perform an analysis that seeks to identify and to compare the economically significant activities undertaken, the risks controlled and assets owned by independent and associated companies.

#### Contractual terms

The contractual terms of a transaction generally define explicitly or implicitly how the responsibilities, risks and benefits are divided between the parties. Where there are material differences between contractual terms and the conduct of the enterprises in their relations with one another, the functions they actually perform, the assets they actually use, and the risks they actually assume, considered in the context of the contractual terms, should ultimately determine the factual substance and accurately delineate the actual transaction.

#### Economic conditions

Economic circumstances that may be relevant to determining market comparability include the geographic location, the size of the markets, the extent of competition in the markets and the relative competitive positions of the buyers and sellers.

#### Business strategy

In determining the comparability for transfer pricing purposes, business strategies must also be examined. Business strategies would take into account many aspects of an enterprise, such as innovation, new product development, degree of diversification, risk aversion, assessment of political changes, input of existing and planned labor laws, duration of arrangements, and other factors bearing upon the daily conduct of business.

#### Conclusion comparability analysis

The comparability analysis shows that the intercompany transaction under review is comparable to the available independent uncontrolled transactions. As such the pricing applied for the uncontrolled transactions can also be applied for the intercompany transaction.`, true),
  T("std.ic.multiyear", "6.3 Per intercompany-transactie", "Multi-year analysis", `
An arm's length result usually requires examination of a number of years of data, so that the effect of differences in business or product life cycles and random market fluctuations on single period enterprise profits are taken into consideration, providing a more accurate representation of the long-run rate of return of the taxpayer and comparable companies and ensuring an appropriate level of comparability. Furthermore, a multi-year analysis was performed to identify a larger pool of observations from which a set of companies would be selected as potentially comparable to the tested party.`),
  T("rule.ic.adjustments.no", "6.3 Per intercompany-transactie", "Vergelijkbaarheidsaanpassingen: niet toegepast", `
Comparability adjustments should be considered if (and only if) they are expected to increase the reliability of the results. Relevant considerations in this regard include the materiality of the difference for which an adjustment is being considered, the quality of the data subject to adjustment, the purpose of the adjustment and the reliability of the approach used to make the adjustment.[^OECD (2022), Transfer Pricing Guidelines, Section 3.50.]

In light of the above, for the intercompany transaction under review, no comparability adjustments were deemed necessary due to the absence of significant differences warranting adjustment.`),
  T("rule.ic.adjustments.yes", "6.3 Per intercompany-transactie", "Vergelijkbaarheidsaanpassingen: wel toegepast", `
Comparability adjustments should be considered if (and only if) they are expected to increase the reliability of the results. Relevant considerations in this regard include the materiality of the difference for which an adjustment is being considered, the quality of the data subject to adjustment, the purpose of the adjustment and the reliability of the approach used to make the adjustment.[^OECD (2022), Transfer Pricing Guidelines, Section 3.50.]

In light of the above, for the intercompany transaction under review, comparability adjustments have been applied in the benchmark study to increase the reliability of the results. The adjustments applied are described in the benchmark study report included in the appendix.`, true),

  T("rule.ic.conclusion.benchmark", "6.3 Per intercompany-transactie", "Conclusie: met benchmark", `
With respect to the {transactie}, the applied transfer pricing policy ({beleid}) is supported by the economic analysis. As the transfer pricing policy falls within the interquartile range of the benchmark study, the transaction is considered to be at arm's length.`, true),
  T("rule.ic.conclusion.internal_cup", "6.3 Per intercompany-transactie", "Conclusie: interne CUP", `
With respect to the {transactie}, the applied transfer pricing policy ({beleid}) is in line with the conditions agreed in the comparable uncontrolled transactions, as demonstrated by the comparability analysis. Therefore, the transaction is considered to be at arm's length.`, true),
  T("rule.ic.conclusion.no_benchmark", "6.3 Per intercompany-transactie", "Conclusie: zonder benchmark", `
With respect to the {transactie}, the applied transfer pricing policy ({beleid}) is supported by the comparability analysis and is in line with industry-standard and market-common practices. Therefore, the transfer pricing policy can be considered to be at arm's length.`, true),

  // ------------------------------------------------- Per financiële transactie
  T("std.ft.terms_intro", "6.4 Per financiële transactie", "Voorwaarden (inleiding)", `
The following table provides the context and characteristics of the intercompany transaction and the main terms and conditions:`),
  T("std.ft.method_cup", "6.4 Per financiële transactie", "Methodekeuze (CUP)", `
The CUP method was selected to establish the interest rate applied to the transaction. The CUP method uses comparable market prices, making reference to third-party companies providing loans with similar terms and conditions to those of the tested transaction and under similar circumstances.

In applying the CUP method, the lender's ability to bear and manage the risks inherent in the financing transaction has been taken into account.[^OECD (2022), Transfer Pricing Guidelines on Financial Transactions, Section C.1.2.1.]

The OECD guidance on financial transactions reiterates the central role of a credit analysis of the borrower when pricing an intra-group loan, including through application of commercial "synthetic" credit rating tools and methodologies. The "implicit support" derived by an individual entity from its membership in a multinational group should be considered, with the entity's stand-alone credit rating adjusted if the facts and circumstances support doing so.`),
  T("std.ft.economic_intro", "6.4 Per financiële transactie", "Economische analyse", `
To support the arm's length nature of an intercompany transaction an economic analysis can be performed. Below the economic analysis has been provided. For additional details on the benchmark study we refer to the appendix.`),
  T("std.ft.conclusion", "6.4 Per financiële transactie", "Conclusie", `
With respect to {transactie}, the applied transfer pricing policy is supported by the economic analysis and as such can be considered at arm's length.

By applying market rates based on the individual characteristics of the intercompany financing, {afkorting} makes sure the transfer prices are comparable to independent third-party situations.`),

  // ---------------------------------------------------------------- Hoofdstuk 7
  T("std.ch7.position_intro", "7 Financial information", "7.1 Financial position of {klantnaam}", `
A complete overview of the most recent annual financial statements is included in the appendix.`),
  T("std.ch7.tax_position", "7 Financial information", "7.2 Tax position", `
There are no unilateral or bilateral/multilateral advance pricing agreements ("APAs") or other tax rulings to which the local tax administration is not a party, and which are related to the controlled transactions described in this Local File.`),

  // --------------------------------------------- Regelteksten methodekeuze (Excel-tool)
  T("rule.method.internal_cup.cup", "Methodekeuze: Internal CUP gekozen", "CUP", `
As sufficiently comparable transactions with third parties have been identified, the internal CUP was selected as the most appropriate method.`),
  T("rule.method.internal_cup.others", "Methodekeuze: Internal CUP gekozen", "RPM / CPLM / PSM / TNMM", `
As the CUP, being the most direct and reliable method, has been selected, other methods have not been taken into consideration.`),
  T("rule.method.external_cup.cup", "Methodekeuze: External CUP gekozen", "CUP", `
As no comparable transactions with third parties have been identified, the internal CUP could not be selected. After consideration of the respective functions performed, assets employed and risks assumed as well as the availability of comparable data, the external CUP method was selected as the most appropriate method.`),
  T("rule.method.external_cup.others", "Methodekeuze: External CUP gekozen", "RPM / CPLM / PSM / TNMM", `
As the CUP, being the most direct and reliable method, has been selected, other methods have not been taken into consideration.`),
  T("rule.method.psm.cup", "Methodekeuze: PSM gekozen", "CUP", `
As no comparable transactions with third parties have been identified and there are no potential comparable uncontrolled transactions that could constitute valid comparable uncontrolled prices, the CUP could not be selected as the most appropriate transfer pricing method.`),
  T("rule.method.psm.rpm", "Methodekeuze: PSM gekozen", "RPM", `
In light of the above facts and circumstances and considering the nature of the intercompany transactions under review, the RPM is not considered an appropriate method to test the arm's length character of the remuneration.`),
  T("rule.method.psm.cplm", "Methodekeuze: PSM gekozen", "CPLM", `
In light of the above facts and circumstances and considering the nature of the intercompany transactions under review, the CPLM is not considered an appropriate method to test the arm's length character of the remuneration. The CPLM is furthermore not selected due to differences in accounting practices across countries. As a consequence, close comparability between the affiliated entities and potential comparable companies in relation to direct costs is difficult to obtain. As a result, insufficient reliable data was identified to consider the use of a gross profit level indicator such as the CPLM.`),
  T("rule.method.psm.psm", "Methodekeuze: PSM gekozen", "PSM", `
As both affiliated entities make valuable contributions and because the transaction is integrated, the PSM is considered to be a suitable transfer pricing method and has therefore been selected as the most appropriate transfer pricing method.`),
  T("rule.method.psm.tnmm", "Methodekeuze: PSM gekozen", "TNMM", `
As both entities make valuable contributions to the transaction, the TNMM was not considered the most appropriate transfer pricing method.`),
  T("rule.method.tnmm.cup", "Methodekeuze: TNMM gekozen", "CUP", `
As no comparable transactions with third parties have been identified and there are no potential comparable uncontrolled transactions that could constitute valid comparable uncontrolled prices, the CUP could not be selected as the most appropriate transfer pricing method.`),
  T("rule.method.tnmm.rpm", "Methodekeuze: TNMM gekozen", "RPM", `
In light of the above facts and circumstances and considering the nature of the intercompany transactions under review, the RPM is not considered an appropriate method to test the arm's length nature of the remuneration.`),
  T("rule.method.tnmm.cplm", "Methodekeuze: TNMM gekozen", "CPLM", `
In light of the above facts and circumstances and considering the nature of the intercompany transactions under review, the CPLM is not considered an appropriate method to test the arm's length nature of the remuneration. The CPLM is furthermore not selected due to differences in accounting practices across countries. As a consequence, close comparability between the affiliated entities and potential comparable companies in relation to direct costs is difficult to obtain. As a result, insufficient reliable data was identified to consider the use of a gross profit level indicator such as the CPLM.`),
  T("rule.method.tnmm.psm", "Methodekeuze: TNMM gekozen", "PSM", `
As the affiliated entities do not both make valuable contributions and the transaction cannot be considered integrated, the PSM is not considered to be a suitable transfer pricing method to test the arm's length nature of the transaction.`),
  T("rule.method.tnmm.tnmm", "Methodekeuze: TNMM gekozen", "TNMM", `
Due to the previously discussed shortcomings of the CUP, RPM, CPLM and PSM, it is reasonable to conclude that the TNMM is the most appropriate transfer pricing method to test the arm's length nature of the transaction.`),
  T("rule.method.rpm.cup", "Methodekeuze: RPM gekozen", "CUP", `
As no comparable transactions with third parties have been identified and there are no potential comparable uncontrolled transactions that could constitute valid comparable uncontrolled prices, the CUP could not be selected as the most appropriate transfer pricing method.`),
  T("rule.method.rpm.rpm", "Methodekeuze: RPM gekozen", "RPM", `
As the tested party purchases products from an associated enterprise and resells them to independent parties without adding substantial value to these products, and reliable information on the gross margins earned by comparable independent resellers is available, the RPM is considered the most appropriate transfer pricing method to test the arm's length nature of the transaction.`, true),
  T("rule.method.rpm.cplm", "Methodekeuze: RPM gekozen", "CPLM", `
As the RPM has been selected as the most appropriate transfer pricing method for this transaction, the CPLM has not been considered further.`, true),
  T("rule.method.rpm.psm", "Methodekeuze: RPM gekozen", "PSM", `
As the affiliated entities do not both make valuable contributions and the transaction cannot be considered integrated, the PSM is not considered to be a suitable transfer pricing method to test the arm's length nature of the transaction.`),
  T("rule.method.rpm.tnmm", "Methodekeuze: RPM gekozen", "TNMM", `
In line with paragraph 2.3 of the OECD Guidelines, a traditional transaction method is preferred over a transactional profit method where both can be applied in an equally reliable manner. As a traditional transaction method can be applied reliably to this transaction, the TNMM has not been selected as the most appropriate transfer pricing method.`, true),
  T("rule.method.cplm.cup", "Methodekeuze: CPLM gekozen", "CUP", `
As no comparable transactions with third parties have been identified and there are no potential comparable uncontrolled transactions that could constitute valid comparable uncontrolled prices, the CUP could not be selected as the most appropriate transfer pricing method.`),
  T("rule.method.cplm.rpm", "Methodekeuze: CPLM gekozen", "RPM", `
As the CPLM has been selected as the most appropriate transfer pricing method for this transaction, the RPM, which is primarily suited to resale transactions, has not been considered further.`, true),
  T("rule.method.cplm.cplm", "Methodekeuze: CPLM gekozen", "CPLM", `
As the tested party manufactures products or provides services for an associated enterprise, its direct and indirect costs can be reliably identified, and reliable information on the gross mark-ups earned by comparable independent companies is available, the CPLM is considered the most appropriate transfer pricing method to test the arm's length nature of the transaction.`, true),
  T("rule.method.cplm.psm", "Methodekeuze: CPLM gekozen", "PSM", `
As the affiliated entities do not both make valuable contributions and the transaction cannot be considered integrated, the PSM is not considered to be a suitable transfer pricing method to test the arm's length nature of the transaction.`),
  T("rule.method.cplm.tnmm", "Methodekeuze: CPLM gekozen", "TNMM", `
In line with paragraph 2.3 of the OECD Guidelines, a traditional transaction method is preferred over a transactional profit method where both can be applied in an equally reliable manner. As a traditional transaction method can be applied reliably to this transaction, the TNMM has not been selected as the most appropriate transfer pricing method.`, true),
];

export const TEMPLATE_BY_KEY = new Map(TEMPLATES.map((t) => [t.key, t]));
