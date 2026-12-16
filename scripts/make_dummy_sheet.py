#!/usr/bin/env python3
"""
Maakt een dummyversie van Rob's client data sheet: een exacte kopie van het
sjabloon (tabbladen, opmaak, dropdowns, afbeeldingen, formules), waarin alleen
de invoercellen fictieve waarden krijgen. Bewerkt de XML rechtstreeks, zodat
niets van de opmaak verloren gaat.

Gebruik:  python3 -I scripts/make_dummy_sheet.py sjabloon.xlsx dummy.xlsx [--2026]
          (--2026: variant voor het volgende jaar, om de roll-forward te testen)

Het sjabloon zelf hoort NIET in de repository. De celadressen hieronder volgen
de versie van het sjabloon van 15 dec 2026 (na scripts/extend_client_sheet.py:
landcel D17, 20 transacties van 30 regels; 16 dec: intro-tabellen van 15
regels, benchmarks voor financiële transacties per categorie). De dummy vult
alle 20 IC-transacties, 6 categorieën financiële transacties en ook regels in
de ingeklapte delen. Bij een gewijzigd sjabloon moeten
ze mogelijk worden bijgewerkt. (De import zelf werkt op labels, niet op deze
adressen.)
"""
import re
import sys
import zipfile
from datetime import date
from xml.sax.saxutils import escape

SHEETS = {
    "general": "xl/worksheets/sheet1.xml",
    "intro": "xl/worksheets/sheet2.xml",
    "ic": "xl/worksheets/sheet3.xml",
    "ft": "xl/worksheets/sheet4.xml",
    "fs": "xl/worksheets/sheet6.xml",
    "bm": "xl/worksheets/sheet8.xml",
}

CLEAR = object()  # cel leegmaken (opmaak blijft)


def serial(d: date) -> int:
    return (d - date(1899, 12, 30)).days


# ---------------------------------------------------------------------------
# Dummywaarden per cel.  Een formulecel houdt haar formule; alleen de in het
# bestand opgeslagen uitkomst wordt bijgewerkt (Excel rekent bij openen opnieuw).
# Met ("plain", waarde) wordt een formule vervangen door een gewone waarde.
# ---------------------------------------------------------------------------
NO_TEXT = "Your answer to question {n} is 'No' you therefore do not have to provide additional information."
YES_TEXT = "Please provide details on your anwer in the box below:"

# 15 entiteiten (maximum van het sjabloon): de eerste 5 zichtbaar, 6-15 in het ingeklapte deel.
ENTITIES = [
    ("Dummy Holding B.V.", "DHB", "Holding and financing activities"),
    ("Dummy Production B.V.", "DPB", "Manufacturing of dummy products"),
    ("Dummy Sales B.V.", "DSB", "Sales and distribution in the Benelux"),
    ("Dummy R&D B.V.", "DRB", "Contract research and development"),
    ("Dummy Logistics B.V.", "DLB", "Warehousing and transport services"),
    ("Dummy IT Services B.V.", "DIT", "Group IT support and hosting"),
    ("Dummy Procurement B.V.", "DPR", "Central procurement of raw materials"),
    ("Dummy IP B.V.", "DIP", "Ownership and licensing of trademarks"),
    ("Dummy Finance B.V.", "DFB", "Group treasury and cash pooling"),
    ("Dummy Packaging B.V.", "DPK", "Packaging of finished products"),
    ("Dummy Retail B.V.", "DRT", "Operation of dummy retail outlets"),
    ("Dummy Engineering B.V.", "DEB", "Engineering and maintenance services"),
    ("Dummy Marketing B.V.", "DMB", "Group marketing services"),
    ("Dummy Real Estate B.V.", "DRE", "Ownership and lease of real estate"),
    ("Dummy Services B.V.", "DSV", "Shared service centre (HR, finance)"),
]
COMPETITORS = [
    ("Example Competitor One N.V.", "www.competitor-one.example"),
    ("Example Competitor Two GmbH", "www.competitor-two.example"),
    ("Example Competitor Three S.A.", "www.competitor-three.example"),
    ("Example Competitor Four Ltd", "www.competitor-four.example"),
]
# 15 afdelingen: 8 zichtbaar, 7 in het ingeklapte deel
HEADCOUNT = [("Management", 4), ("Finance", 6), ("Sales", 18), ("Production", 42), ("R&D", 9), ("Logistics", 11),
             ("IT", 7), ("Procurement", 5), ("Marketing", 6), ("HR", 4), ("Legal", 2), ("Quality control", 8),
             ("Engineering", 10), ("Customer service", 12), ("Facility management", 3)]

DATA = {
    "intro": {"D15": "Dummy Group", "D16": 2025, "D17": "Netherlands", "D22": "Dummy Group Netherlands", "E22": "DNL"},
    "general": {
        "E15": "Yes", "B18": YES_TEXT,
        "B20": "Dummy: as of 1 July 2025 the sales function of Dummy Production B.V. was transferred to Dummy Sales B.V. Customers, staff (6 FTE) and contracts moved; no compensation was paid.",
        "E42": "No", "B45": NO_TEXT.format(n=2),
        "E69": "Yes", "B72": YES_TEXT,
        "B74": "Dummy: from 2025 the mark-up on IT support services was increased from 5% to 7% following a new benchmark study.",
        "E96": "No", "B99": NO_TEXT.format(n=4),
    },
    "ic": {},
    "ft": {},
    "fs": {
        "I13": 2025, "I14": "EUR",
        "I17": 25000000, "I18": -17500000, "I20": 7500000, "I22": -5250000, "I24": 2250000,
        "I26": 15000, "I27": -320000, "I28": 0, "I29": 0, "I31": 1945000, "I33": -480000,
        "I35": 1465000, "I37": 0.09,
    },
    "bm": {},
}

ABBR = [e[1] for e in ENTITIES]
FOREIGN = ["Dummy GmbH", "Dummy Ltd", "Dummy SAS", "Dummy S.r.l.", "Dummy Inc.", "Dummy Sp. z o.o."]


def spread(seller, n, base, cur="EUR"):
    """n regels van seller naar de andere entiteiten (en buitenlandse groepsentiteiten)."""
    buyers = [a for a in ABBR if a != seller] + FOREIGN
    return [(seller, buyers[i % len(buyers)], cur, base + 1250 * i) for i in range(n)]


TNMM = lambda markup, m="Service provider", o="Service recipient": dict(M=m, O=o, Q="TNMM", S="Net Cost Plus Margin", U=f"Cost plus {markup}%", W="Yes", Y=m)

# Intercompany-transacties: (naam, kenmerken, regels). Alle 20 blokken van het sjabloon gevuld;
# meer dan 10 regels betekent dat regels in het ingeklapte deel staan.
IC = [
    ("Provision of management services", TNMM(5), spread("DHB", 14, 125000)),
    ("Sale of finished products", dict(M="Contract manufacturer", O="Limited risk distributor", Q="TNMM", S="Net Cost Plus Margin", U="Cost plus 6%", W="Yes", Y="Contract manufacturer"),
     [("DPB", "DSB", "EUR", 12500000), ("DPB", "Dummy GmbH", "EUR", 4800000), ("DPB", "Dummy SAS", "EUR", 2100000)]),
    ("Licence of trademarks", dict(M="Licensor", O="Licensee", Q="External CUP", S="N/a", U="Royalty 3% of net sales", W="No", Y="N/a"), spread("DIP", 6, 350000)),
    ("IT support services", TNMM(7), spread("DIT", 12, 60000)),
    ("Contract research and development", dict(M="Contract R&D service provider", O="Principal", Q="TNMM", S="Net Cost Plus Margin", U="Cost plus 8%", W="Yes", Y="Contract R&D service provider"),
     [("DRB", "DHB", "EUR", 2100000)]),
    ("Purchase of raw materials", dict(M="Entrepreneur", O="Contract manufacturer", Q="Internal CUP", S="N/a", U="Market price", W="No", Y="N/a"),
     [("Dummy Ltd", "DPB", "GBP", 950000), ("DPR", "DPB", "EUR", 1450000)]),
    ("Recharge of shared office costs", TNMM(5), spread("DHB", 30, 10000)),  # alle 30 regels
    ("Logistics services", TNMM(6), spread("DLB", 11, 85000)),
    ("Distribution of finished products", dict(M="Entrepreneur", O="Limited risk distributor", Q="Resale Price Minus method", S="Gross margin", U="Gross margin 25%", W="Yes", Y="Limited risk distributor"),
     [("DSB", f, "EUR", 1500000 + 250000 * i) for i, f in enumerate(FOREIGN)]),
    ("Toll manufacturing of packaging", dict(M="Toll manufacturer", O="Principal", Q="Cost Plus Method", S="Gross mark-up", U="Cost plus 10% on direct costs", W="No", Y="N/a"),
     [("DPK", "DPB", "EUR", 640000)]),
    ("Engineering and maintenance services", TNMM(8), spread("DEB", 4, 220000)),
    ("Marketing services", TNMM(6), spread("DMB", 20, 30000)),
    ("Shared service centre services", TNMM(5), spread("DSV", 9, 45000)),
    ("Lease of real estate", dict(M="Lessor", O="Lessee", Q="External CUP", S="N/a", U="Market rent", W="No", Y="N/a"), spread("DRE", 5, 180000)),
    ("Joint development of new product line", dict(M="Entrepreneur", O="Entrepreneur", Q="Profit Split Method", S="N/a", U="Residual profit split 60/40", W="No", Y="N/a"),
     [("DRB", "Dummy Inc.", "USD", 780000), ("DPB", "Dummy Inc.", "USD", 420000)]),
    ("Central procurement services", TNMM(4), spread("DPR", 3, 95000)),
    ("Retail support services", TNMM(5), spread("DSB", 2, 70000)),
    ("Quality control services", TNMM(7), spread("DPB", 16, 15000)),
    ("Recharge of insurance premiums", dict(M="Service provider", O="Service recipient", Q="Cost Plus Method", S="N/a", U="Cost plus 0% (pass-through)", W="No", Y="N/a"), spread("DHB", 8, 22000)),
    ("Provision of HR services", TNMM(5), spread("DSV", 1, 140000)),
]

# Financiële transacties per categorie (blok k = categorie k): (categorienaam, regels)
LOAN = lambda lender, borrower, country, principal, rate, start, end, **kw: dict(
    E=lender, G=borrower, I=country, K="EUR", M=round(principal * rate), O=principal, Q=rate, S=start, U=end,
    W=kw.get("W", "Fixed"), Y=kw.get("Y", "Unsecured"), AA=kw.get("AA", "No"), AC=kw.get("AC", "BBB"),
    AG=kw.get("AG", "Yes"), AI=kw.get("AI", "Working capital"), AK=kw.get("AK", "Lender"), AM=kw.get("AM", "Borrower"))
FT = [
    ("Long-term intercompany loans", [
        LOAN("DHB", "DPB", "Netherlands", 5000000, 0.045, date(2023, 1, 1), date(2030, 12, 31), AI="Financing of new production line"),
        LOAN("DHB", "DSB", "Netherlands", 2400000, 0.04, date(2024, 7, 1), date(2029, 6, 30)),
        LOAN("DHB", "Dummy GmbH", "Germany", 3000000, 0.05, date(2025, 3, 1), date(2032, 2, 28), W="Floating", Y="Secured", AA="Yes", AC="BBB-", AI="Acquisition financing"),
        LOAN("DFB", "DLB", "Netherlands", 1800000, 0.0475, date(2025, 1, 1), date(2031, 12, 31), AI="Purchase of warehouse equipment"),
        LOAN("DFB", "DRE", "Netherlands", 7500000, 0.0425, date(2022, 6, 1), date(2034, 5, 31), Y="Secured", AI="Purchase of office building"),
    ]),
    ("Cash pool (zero balancing)", [
        LOAN("DFB", a, "Netherlands", 250000 + 50000 * i, 0.0125, date(2025, 1, 1), date(2025, 12, 31), W="Floating", AC="A-", AI="Short-term liquidity", AK="Cash Pool Leader")
        for i, a in enumerate([a for a in ABBR if a != "DFB"])
    ]),  # 14 deelnemers: regels 11-14 in het ingeklapte deel
    ("Parent company guarantee", [
        LOAN("DHB", "DPB", "Netherlands", 3000000, 0.005, date(2025, 1, 1), date(2027, 12, 31), AI="Guarantee for bank facility", AK="Guarantor", AM="Guarantee"),
        LOAN("DHB", "DSB", "Netherlands", 1500000, 0.006, date(2025, 4, 1), date(2028, 3, 31), AI="Guarantee for lease obligations", AK="Guarantor", AM="Guarantee"),
    ]),
    ("Short-term intercompany loans", [
        LOAN("DFB", ["DPB", "DSB", "DRB", "DLB", "DIT"][i % 5], "Netherlands", 100000 + 25000 * i, 0.035 + 0.0005 * (i % 6), date(2025, 1 + i % 12, 1), date(2025, 12, 31), AI="Bridge financing")
        for i in range(30)
    ]),  # alle 30 regels
    ("Revolving credit facility", [
        LOAN("DFB", "Dummy SAS", "France", 4000000, 0.052, date(2024, 1, 1), date(2028, 12, 31), W="Floating", AI="Revolving credit facility"),
        LOAN("DFB", "Dummy S.r.l.", "Italy", 2500000, 0.055, date(2025, 1, 1), date(2029, 12, 31), W="Floating", AI="Revolving credit facility"),
        LOAN("DFB", "Dummy Sp. z o.o.", "Poland", 1200000, 0.061, date(2025, 7, 1), date(2028, 6, 30), W="Floating", AC="BB+", AI="Revolving credit facility"),
    ]),
    ("Subordinated shareholder loan", [
        LOAN("DHB", "Dummy Inc.", "United States", 6000000, 0.072, date(2023, 9, 1), date(2033, 8, 31), AA="Yes", AC="BB", AG="No", AI="Expansion in the United States"),
    ]),
]

# Benchmarks per IC-transactie (blokken elke 29 rijen vanaf rij 13); None = niet uitgevoerd
def bench(year, n, mx, q3, med, q1, mn, years, adj="No"):
    return dict(performed="Yes", year=year, n=n, mx=mx, q3=q3, med=med, q1=q1, mn=mn, years=years, adj=adj)


BENCH = {
    1: bench(2024, 24, 0.142, 0.081, 0.052, 0.031, 0.004, "2021-2023"),
    2: bench(2023, 18, 0.118, 0.072, 0.055, 0.038, 0.011, "2020-2022"),
    4: bench(2025, 31, 0.155, 0.09, 0.068, 0.045, 0.012, "2022-2024", "Yes"),
    5: bench(2024, 15, 0.21, 0.12, 0.085, 0.06, 0.02, "2021-2023"),
    7: bench(2025, 20, 0.13, 0.075, 0.05, 0.035, 0.01, "2022-2024"),
    8: bench(2025, 22, 0.14, 0.085, 0.061, 0.04, 0.008, "2022-2024"),
    9: bench(2024, 12, 0.36, 0.29, 0.24, 0.2, 0.11, "2021-2023"),
    11: bench(2025, 17, 0.16, 0.11, 0.082, 0.055, 0.015, "2022-2024", "Yes"),
    12: bench(2024, 26, 0.12, 0.074, 0.058, 0.041, 0.009, "2021-2023"),
    13: bench(2025, 33, 0.1, 0.068, 0.049, 0.032, 0.006, "2022-2024"),
    16: bench(2025, 14, 0.09, 0.06, 0.045, 0.03, 0.01, "2022-2024"),
    17: bench(2024, 19, 0.11, 0.07, 0.05, 0.035, 0.012, "2021-2023"),
    18: bench(2025, 21, 0.15, 0.095, 0.072, 0.05, 0.014, "2022-2024"),
    20: bench(2025, 28, 0.105, 0.065, 0.049, 0.033, 0.007, "2022-2024"),
}
# Benchmarks per categorie financiële transacties (blokken elke 29 rijen vanaf rij 596)
FT_BENCH = {
    1: bench(2025, 42, 0.071, 0.056, 0.047, 0.039, 0.028, "2024-2025"),
    2: bench(2025, 15, 0.024, 0.017, 0.013, 0.01, 0.006, "2025"),
    3: bench(2024, 11, 0.009, 0.0065, 0.0052, 0.0041, 0.002, "2023-2024"),
    4: bench(2025, 37, 0.052, 0.041, 0.037, 0.033, 0.022, "2025"),
    5: bench(2025, 25, 0.069, 0.06, 0.054, 0.049, 0.035, "2024-2025", "Yes"),
    # categorie 6 (achtergestelde lening): geen benchmark
}


def ic_first_row(k):
    return 25 + (k - 1) * 31


def ft_first_row(k):
    return 26 + (k - 1) * 31


def put_bench(bm, q, b):
    """Antwoorden van een benchmarkblok; q = rij van vraag 1 ('Has a benchmark study been performed')."""
    vals = {f"G{q + 2}": "year", f"E{q + 8}": "n", f"E{q + 10}": "mx", f"E{q + 12}": "q3", f"E{q + 14}": "med",
            f"E{q + 16}": "q1", f"E{q + 18}": "mn", f"G{q + 20}": "years", f"G{q + 22}": "adj"}
    bm[f"G{q}"] = b["performed"] if b else "No"
    for ref, key in vals.items():
        bm[ref] = b.get(key, CLEAR) if b else CLEAR


def build_cells():
    intro = DATA["intro"]
    for i, (name, abbr, activity) in enumerate(ENTITIES):
        intro[f"D{24 + i}"], intro[f"E{24 + i}"] = name, abbr
        intro[f"C{46 + i}"], intro[f"D{46 + i}"] = name, activity  # C = formule =D24.. (uitkomst)
    for i, (name, web) in enumerate(COMPETITORS):
        intro[f"C{70 + i}"], intro[f"D{70 + i}"] = name, web
    for i, (dept, fte) in enumerate(HEADCOUNT):
        intro[f"C{83 + i}"], intro[f"D{83 + i}"] = dept, fte
    intro["D99"] = sum(f for _, f in HEADCOUNT)  # uitkomst van SUM(D83:D97)

    ic = DATA["ic"]
    ic["G14"] = len(IC)
    for k, (name, attrs, lines) in enumerate(IC, 1):
        start = ic_first_row(k)
        assert len(lines) <= 30, name
        ic[f"C{start}"] = name
        if k > 1:
            ic[f"B{start}"] = k  # uitkomst van IF($G$14>=k,k,"")
        for col, v in attrs.items():
            ic[f"{col}{start}"] = v
        for i, (s, b, cur, amt) in enumerate(lines):
            r = start + i
            ic[f"E{r}"], ic[f"G{r}"], ic[f"I{r}"], ic[f"K{r}"] = s, b, cur, ("plain", amt)
    ft = DATA["ft"]
    ft["G15"] = len(FT)
    for k, (catname, lines) in enumerate(FT, 1):
        start, letter = ft_first_row(k), chr(64 + k)
        assert len(lines) <= 30, catname
        ft[f"C{start}"] = catname
        ft[f"AE{start}"] = "External CUP"
        ft[f"B{start}"] = f"{letter}1"  # uitkomst van IF($G$15>=k,"A1","")
        for i, line in enumerate(lines):
            r = start + i
            if i > 0:
                ft[f"B{r}"] = f"{letter}{i + 1}"  # uitkomst van IF(E..="","","A2")
            for col, v in line.items():
                ft[f"{col}{r}"] = serial(v) if isinstance(v, date) else v
    bm = DATA["bm"]
    for k in range(1, len(IC) + 1):
        s = 13 + 29 * (k - 1) + 1
        bm[f"B{s}"] = k  # uitkomst van ='Intercompany Transactions'!B..
        bm[f"C{s}"] = IC[k - 1][0]
        put_bench(bm, s + 2, BENCH.get(k))
    for k in range(1, len(FT) + 1):
        s = 596 + 29 * (k - 1)
        bm[f"B{s}"] = FT[k - 1][0]  # uitkomst van ='Financial Transactions'!C..
        bm[f"B{s + 1}"] = f"{chr(64 + k)}1"  # uitkomst van ='Financial Transactions'!B..
        put_bench(bm, s + 3, FT_BENCH.get(k))


# ---------------------------------------------------------------------------
# XML-bewerking
# ---------------------------------------------------------------------------
def col_index(col: str) -> int:
    n = 0
    for ch in col:
        n = n * 26 + ord(ch) - 64
    return n


def split_ref(ref: str):
    m = re.match(r"([A-Z]+)(\d+)$", ref)
    return m.group(1), int(m.group(2))


def render(ref, style, value, formula):
    s = f' s="{style}"' if style else ""
    plain = isinstance(value, tuple) and value[0] == "plain"
    if plain:
        value, formula = value[1], None
    if value is CLEAR:
        return f'<c r="{ref}"{s}/>' if not formula else f'<c r="{ref}"{s}>{formula}<v></v></c>'
    if isinstance(value, str):
        if formula:
            return f'<c r="{ref}"{s} t="str">{formula}<v>{escape(value)}</v></c>'
        return f'<c r="{ref}"{s} t="inlineStr"><is><t xml:space="preserve">{escape(value)}</t></is></c>'
    num = repr(value) if isinstance(value, float) else str(value)
    return f'<c r="{ref}"{s}>{formula or ""}<v>{num}</v></c>'


def set_cell(xml: str, ref: str, value) -> str:
    cell_re = re.compile(r'<c r="%s"(?P<attrs>[^>]*?)(?:/>|>(?P<body>.*?)</c>)' % ref, re.S)
    m = cell_re.search(xml)
    if m:
        style = re.search(r's="(\d+)"', m.group("attrs"))
        body = m.group("body") or ""
        f = re.search(r"<f[^>]*/>|<f[^>]*>.*?</f>", body, re.S)
        new = render(ref, style.group(1) if style else None, value, f.group(0) if f else None)
        return xml[: m.start()] + new + xml[m.end():]
    col, row = split_ref(ref)
    row_re = re.compile(r'(<row r="%d"[^>]*?)(/>|>(.*?)</row>)' % row, re.S)
    rm = row_re.search(xml)
    if not rm:
        raise SystemExit(f"Rij {row} bestaat niet voor {ref}; sjabloon gewijzigd?")
    new = render(ref, None, value, None)
    if rm.group(2) == "/>":
        repl = rm.group(1) + ">" + new + "</row>"
    else:
        inner = rm.group(3)
        pos = len(inner)
        for cm in re.finditer(r'<c r="([A-Z]+)%d"' % row, inner):
            if col_index(cm.group(1)) > col_index(col):
                pos = cm.start()
                break
        repl = rm.group(1) + ">" + inner[:pos] + new + inner[pos:] + "</row>"
    return xml[: rm.start()] + repl + xml[rm.end():]


def as_next_year():
    """Variant voor het testen van de roll-forward: boekjaar 2026, hogere bedragen,
    transactie 19 vervangen door een nieuwe transactie en een extra garantie in C."""
    DATA["intro"]["D16"] = 2026
    fs = DATA["fs"]
    fs["I13"] = 2026
    for k in ("I17", "I18", "I20", "I22", "I24", "I31", "I33", "I35"):
        fs[k] = round(fs[k] * 1.08)
    for k, (name, attrs, lines) in enumerate(IC):
        IC[k] = (name, attrs, [(s_, b_, cur, round(amt * 1.1)) for s_, b_, cur, amt in lines])
    IC[18] = ("Provision of treasury services", TNMM(4), spread("DFB", 6, 55000))
    BENCH[19] = bench(2026, 23, 0.09, 0.062, 0.046, 0.031, 0.008, "2023-2025")
    FT[2][1].append(LOAN("DHB", "DLB", "Netherlands", 1000000, 0.0055, date(2026, 1, 1), date(2028, 12, 31), AI="Guarantee for bank facility", AK="Guarantor", AM="Guarantee"))


def main(src, dst):
    if "--2026" in sys.argv:
        as_next_year()
    build_cells()
    zin = zipfile.ZipFile(src)
    files = {i.filename: zin.read(i.filename) for i in zin.infolist()}
    infos = zin.infolist()
    for key, path in SHEETS.items():
        xml = files[path].decode("utf-8")
        for ref, value in DATA[key].items():
            xml = set_cell(xml, ref, value)
        files[path] = xml.encode("utf-8")

    # Niet meer gebruikte gedeelde teksten leegmaken (resten van eerdere dossiers).
    used = set()
    for name, data in files.items():
        if name.startswith("xl/worksheets/sheet"):
            for m in re.finditer(rb'<c [^>]*t="s"[^>]*>\s*<v>(\d+)</v>', data):
                used.add(int(m.group(1)))
    ss = files["xl/sharedStrings.xml"].decode("utf-8")
    items = list(re.finditer(r"<si>.*?</si>", ss, re.S))
    out, last = [], 0
    for i, m in enumerate(items):
        out.append(ss[last:m.start()])
        out.append(m.group(0) if i in used else "<si><t></t></si>")
        last = m.end()
    out.append(ss[last:])
    files["xl/sharedStrings.xml"] = "".join(out).encode("utf-8")

    # Excel laat alle formules opnieuw berekenen bij openen.
    wb = files["xl/workbook.xml"].decode("utf-8")
    wb = re.sub(r"<calcPr ([^/]*?)/>", lambda m: "<calcPr " + re.sub(r'\s*fullCalcOnLoad="\d"', "", m.group(1)) + ' fullCalcOnLoad="1"/>', wb)
    files["xl/workbook.xml"] = wb.encode("utf-8")

    with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
        for info in infos:
            zout.writestr(info, files[info.filename])


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    main(args[0], args[1])
