# Borgen Tax · Local File tool

Webapp voor het opstellen van transfer pricing Local Files. Deze versie bevat het
**fundament**: inloggen, gebruikersbeheer, klanten, dossiers en vergrendeling per
dossier. Import van de client data sheet en het genereren van Word volgen in
latere fasen.

> Nooit klantdata, client data sheets of Word-bestanden in deze repository
> zetten. `.gitignore` blokkeert de gangbare bestandstypen. Uitzondering: het
> lege basissjabloon in `src/lib/word/skeleton/` (stijlen, nummering, voettekst,
> logo's en voorblad met alleen invulvelden), afgeleid met
> `scripts/make_word_skeleton.py`. Daar staat geen klantinhoud in.

## Wat het fundament doet

- **Alleen op uitnodiging.** De superuser nodigt collega's uit; alleen adressen op
  `@borgentax.nl` worden geaccepteerd (gecontroleerd in de app én in de database).
- **Verplichte MFA.** Na het wachtwoord koppelt iedereen een authenticator-app
  (TOTP). Zonder MFA geeft de database geen enkele rij terug.
- **Rollen.** Superuser (alles), Bewerker (dossiers aanmaken en bewerken), Lezer
  (alleen inzien).
- **Gebruikersbeheer** voor de superuser: uitnodigen, rol wijzigen, blokkeren,
  MFA resetten, verwijderen. De laatste actieve superuser kan zichzelf niet
  buitensluiten.
- **Vergrendeling per dossier.** Wie een dossier opent, krijgt de vergrendeling.
  Collega's zien "*naam* werkt sinds *tijd* in dit dossier" en kunnen alleen
  inzien. De vergrendeling vervalt automatisch 2 minuten nadat de browser stopt
  met hartslagen (venster dicht, of 20 minuten geen activiteit). De superuser
  kan een vergrendeling geforceerd vrijgeven.
- **Audit-log** van inloggen-gerelateerd beheer, wijzigingen aan klanten en
  dossiers en alle vergrendelingen.

## Techniek

| Onderdeel | Keuze |
| --- | --- |
| Webapp | Next.js 16 (App Router), TypeScript, Tailwind |
| Database en inloggen | Supabase (PostgreSQL, Auth met TOTP-MFA), regio West EU (Ierland) |
| Hosting | Vercel, functieregio Dublin (`dub1`, vastgelegd in `vercel.json`), eigen domein |
| Later aan te zetten | Inloggen via Microsoft 365 (Entra ID) via Supabase; gebruikers zijn op e-mailadres gekoppeld |

Beveiliging zit in twee lagen: de app controleert sessie, MFA en rol
(`src/lib/auth.ts`), en de database dwingt hetzelfde af met Row Level Security
(`supabase/migrations`). De geheime Supabase-sleutel wordt alleen op de server
gebruikt, uitsluitend in beheeracties die eerst controleren dat de aanroeper
superuser is.

## Inrichten (eenmalig)

1. **Supabase-project** in een EU-regio (gekozen: *West EU (Ireland)*).
2. **Database**: voer alle bestanden in `supabase/migrations/` op volgorde uit in
   *SQL Editor*.
3. **Authentication > Sign In / Providers**: *Allow new users to sign up* uit;
   e-mail aan.
4. **Authentication > Multi-Factor**: TOTP aan.
5. **Authentication > URL Configuration**: *Site URL* = het eigen domein;
   *Redirect URLs* = `https://<domein>/auth/confirm`.
6. **Authentication > Email Templates**: laat de links in *Invite user* en
   *Reset password* naar de app wijzen:
   - Invite: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/account/wachtwoord`
   - Reset: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/account/wachtwoord`
   Onderwerp en tekst (TP-pro): zie `supabase/templates/invite.html` (onderwerp
   "Uitnodiging voor TP-pro") en `supabase/templates/recovery.html` (onderwerp
   "Wachtwoord herstellen voor TP-pro").
7. **Authentication > SMTP**: stel een eigen mailserver in (de ingebouwde
   Supabase-mail is beperkt tot een paar berichten per uur).
8. **Vercel**: importeer deze repository (functieregio Dublin staat in `vercel.json`) en
   vul de omgevingsvariabelen uit `.env.example` in. Koppel het eigen domein.
9. **Eerste superuser**: nodig jezelf uit via Supabase *Authentication > Users >
   Invite user*, en voer daarna in de SQL Editor uit:
   `update public.profiles set role = 'superuser' where email = '<jouw adres>';`

## Ontwikkelen

```bash
npm install
cp .env.example .env.local   # vul de waarden van een test-project in
npm run dev
```

Controles:

```bash
npx tsc --noEmit && npm run lint && npm test && npm run build
```

### Import van de client data sheet

De import (`src/lib/import/`) zoekt op labels en kopteksten, niet op vaste
celadressen. Regels en transacties mogen worden ingevoegd; een sectie eindigt
bij het eerstvolgende label "Example" (of "Total" bij personeel).
Intercompany-transacties beginnen bij een volgnummer in de #-kolom; elke
regel op het tabblad Financial Transactions met een geldgever, geldnemer of
bedrag wordt een afzonderlijke financiële transactie. Het geuploade bestand
wordt niet bewaard, alleen naam, hash, de gegevens en het controleverslag.
Tabblad General wordt getoond met een beoordelingsmarkering en gaat bewust
niet automatisch naar Word.

Elke transactie krijgt een vaste sleutel. Bij een nieuwe import of een nieuw
boekjaar wordt een bestaande transactie herkend (intercompany op naam,
financieel op categorie + partijen + valuta), zodat de bijbehorende teksten
behouden blijven.

`npm test` draait de importtests op synthetische dummybestanden
(`src/lib/import/__tests__/fixture.ts`). Zet nooit echte clientbestanden in de
repository.

Client data sheet versie 15 dec 2026 (Rob): landcel D17 op het introtabblad
(keuzelijst met de landen uit `src/lib/texts/countries.ts` plus "Other"), 20
intercompany- en 20 financiële transacties (aantal in G14 resp. G15), elk 30
regels waarvan 20 ingeklapt, en 20 benchmarkblokken per soort (IC per transactie,
financieel per categorie A-T). Ombouwen van het sjabloon:
`python3 -I scripts/extend_client_sheet.py <sjabloon.xlsx> <nieuw.xlsx>`;
dummy maken: `python3 -I scripts/make_dummy_sheet.py <nieuw.xlsx> <dummy.xlsx>`.
Sinds 16 dec ook: entiteiten, activiteiten en headcount op het introtabblad 15
regels (inklapbaar; intro- en FT-tab staan 'Rijen opmaken' toe zodat de plusjes
op een beveiligd blad werken) en kolom C op IC/FT breder. De import leest de
FT-benchmarks per categorie (`ftBenchmarks`); Word toont per financiële transactie
de interkwartielrange van haar categorie en waarschuwt als de rente erbuiten valt.
Sinds 16 dec (Rob): één paragraaf 6.3.x per FT-categorie; gelijksoortige leningen
staan samen in één voorwaardentabel (één lening: de bekende label/waarde-tabel).
De app waarschuwt als leningen binnen een categorie verschillen in methode, valuta,
vast/variabel, zekerheid of achterstelling, en noemt per lening een rente buiten
de range. Sectiesleutels: `ft:cat-<letter>.<deel>`.
De dummy vult alle 20 IC-transacties, 6 FT-categorieën en ook ingeklapte regels.
Komt er een land bij in `countries.ts`, draai het ombouwscript dan opnieuw op
het oude sjabloon (of vul de lijst op tabblad Dropdown data, kolom D, aan).

### Jaardossiers

Een dossier is klant + boekjaar. "Nieuw jaar aanmaken op basis van dit jaar"
(`roll_forward_dossier`) neemt alle gegevens en teksten over; teksten krijgen
de status `overgenomen` als niet-blokkerende markering. Een dossier met status
`definitief` is bevroren (ook voor de server); alleen de superuser kan het
heropenen.

### Databasetests

`supabase/tests/foundation_test.sql` test de domeinbeperking, MFA-eis, rollen,
vergrendeling en audit-log tegen een kale PostgreSQL 16, met een nagebootst
auth-schema (`supabase/tests/auth_stub.sql`):

```bash
createdb lf_test
psql -d lf_test -v ON_ERROR_STOP=1 \
  -f supabase/tests/auth_stub.sql \
  -f supabase/migrations/20261206000000_foundation.sql \
  -f supabase/migrations/20261206120000_explicit_grants.sql \
  -f supabase/migrations/20261206140000_import_and_rollforward.sql \
  -f supabase/tests/foundation_test.sql \
  -f supabase/tests/import_rollforward_test.sql
```

Gebruik `auth_stub.sql` nooit in Supabase zelf.

## Teksten (onderdeel 2)

- Indeling per dossier: `src/lib/texts/sections.ts` (hoofdstukken, per IC- en per financiële transactie). Soorten: S standaardtekst, R regeltekst (afhankelijk van methode of benchmarkkeuze, zie `methods.ts`), H handmatig.
- Ingebouwde teksten: `src/lib/texts/defaults.ts`. De superuser past ze aan via Beheer > Tekstbibliotheek (tabel `text_templates`, migratie `20261206160000_text_templates.sql`).
- Opent een bewerker met vergrendeling de tekstpagina, dan worden ontbrekende S/R-teksten in het dossier vastgelegd. Latere bibliotheekwijzigingen veranderen een dossier niet stil: de sectie toont "nieuwere standaardtekst".
- Invulvelden zoals `{klantnaam}` en `{afkorting}` blijven in de opgeslagen tekst staan en worden bij weergave (en straks in Word) gevuld.
- Database-test: `supabase/tests/text_templates_test.sql`.

## Word-rapport (onderdeel 3)

- Dossier → **Word-rapport maken** toont de aandachtspunten (lege secties, nog te beoordelen General-teksten, gewijzigde keuzes) en downloadt het .docx.
- Opbouw: voorblad uit het basissjabloon, inhoudsopgave (veld, wordt bij openen in Word bijgewerkt; de kop zelf heeft geen nummer), afkortingen, hoofdstukken 1–7 met de teksten uit het dossier en de tabellen uit de client data sheet, per transactie 6.3.x (financiële transacties doorgenummerd), bijlagen.
- Voetnoten in teksten: `[^tekst]` in de standaardteksten, knop **Voetnoot** in de editor.
- Afbeeldingen uit tabblad Charts worden bij de import bewaard (kolom `charts`, migratie `20261215090000_chart_images.sql`) en gaan mee met roll-forward. Vormen en SmartArt kunnen niet worden overgenomen.
- Basissjabloon opnieuw afleiden na een wijziging van het Word-sjabloon: `python3 -I scripts/make_word_skeleton.py <sjabloon.docx> src/lib/word/skeleton`.
  Let op: daarna het Borgen-logo opnieuw aanbrengen. Op 15 dec is in `media/image1.png` het oude woordmerk wit gemaakt (x 55–279, y 0–54 px), is `media/logo_borgen.png` toegevoegd (rel `rIdLogoBorgen`) en staat in `cover.xml` een zwevende afbeelding over die plek.
- Test: `npx vitest run src/lib/word` (met `WORD_DUMMY=<dummy.xlsx>` wordt ook het dummybestand opgebouwd).
