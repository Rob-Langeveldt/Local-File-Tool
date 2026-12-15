#!/usr/bin/env python3
"""
Maakt een dummyversie van Rob's client data sheet: een exacte kopie van het
sjabloon (tabbladen, opmaak, dropdowns, afbeeldingen, formules), waarin alleen
de invoercellen fictieve waarden krijgen. Bewerkt de XML rechtstreeks, zodat
niets van de opmaak verloren gaat.

Gebruik:  python3 -I scripts/make_dummy_sheet.py sjabloon.xlsx dummy.xlsx

Het sjabloon zelf hoort NIET in de repository. De celadressen hieronder volgen
de versie van het sjabloon van 15 dec 2026 (na scripts/extend_client_sheet.py:
landcel D17, 20 transacties van 30 regels). Bij een gewijzigd sjabloon moeten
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

DATA = {
    "intro": {
        "D15": "Dummy Group", "D16": 2025, "D17": "Netherlands",
        "D22": "Dummy Group Netherlands", "E22": "DNL",
        "D24": "Dummy Holding B.V.", "E24": "DHB",
        "D25": "Dummy Production B.V.", "E25": "DPB",
        "D26": "Dummy Sales B.V.", "E26": "DSB",
        "D27": "Dummy R&D B.V.", "E27": "DRB",
        "C38": "Dummy Holding B.V.", "C39": "Dummy Production B.V.", "C40": "Dummy Sales B.V.", "C41": "Dummy R&D B.V.",
        "D38": "Holding and financing activities",
        "D39": "Manufacturing of dummy products",
        "D40": "Sales and distribution in the Benelux",
        "D41": "Contract research and development",
        "C54": "Example Competitor One N.V.", "D54": "www.competitor-one.example",
        "C55": "Example Competitor Two GmbH", "D55": "www.competitor-two.example",
        "C67": "Management", "D67": 4,
        "C68": "Finance", "D68": 6,
        "C69": "Sales", "D69": 18,
        "C70": "Production", "D70": 42,
        "C71": "R&D", "D71": 9,
        "C72": "Logistics", "D72": 11,
        "D76": 90,
    },
    "general": {
        "E15": "Yes", "B18": YES_TEXT,
        "B20": "Dummy: as of 1 July 2025 the sales function of Dummy Production B.V. was transferred to Dummy Sales B.V. Customers, staff (6 FTE) and contracts moved; no compensation was paid.",
        "E42": "No", "B45": NO_TEXT.format(n=2),
        "E69": "Yes", "B72": YES_TEXT,
        "B74": "Dummy: from 2025 the mark-up on IT support services was increased from 5% to 7% following a new benchmark study.",
        "E96": "No", "B99": NO_TEXT.format(n=4),
    },
    "ic": {"G14": 7},
    "ft": {"G15": 3},
    "fs": {
        "I13": 2025, "I14": "EUR",
        "I17": 25000000, "I18": -17500000, "I20": 7500000, "I22": -5250000, "I24": 2250000,
        "I26": 15000, "I27": -320000, "I28": 0, "I29": 0, "I31": 1945000, "I33": -480000,
        "I35": 1465000, "I37": 0.09,
    },
    "bm": {},
}

# Intercompany-transacties: (startrij, naam, kenmerken, regels)
IC = [
    (25, "Provision of management services",
     dict(M="Service provider", O="Service recipient", Q="TNMM", S="Net Cost Plus Margin", U="Cost plus 5%", W="Yes", Y="Service provider"),
     [("DHB", "DPB", "EUR", 450000), ("DHB", "DSB", "EUR", 275000), ("DHB", "DRB", "EUR", 125000)]),
    (56, "Sale of finished products",
     dict(M="Contract manufacturer", O="Limited risk distributor", Q="TNMM", S="Net Cost Plus Margin", U="Cost plus 6%", W="Yes", Y="Contract manufacturer"),
     [("DPB", "DSB", "EUR", 12500000), ("DPB", "Dummy GmbH", "EUR", 4800000)]),
    (87, "Licence of trademarks",
     dict(M="Licensor", O="Licensee", Q="External CUP", S="N/a", U="Royalty 3% of net sales", W="No", Y="N/a"),
     [("DHB", "DSB", "EUR", 350000)]),
    (118, "IT support services",
     dict(M="Service provider", O="Service recipient", Q="TNMM", S="Net Cost Plus Margin", U="Cost plus 7%", W="Yes", Y="Service provider"),
     [("DSB", "DPB", "EUR", 180000), ("DSB", "DRB", "EUR", 60000)]),
    (149, "Contract research and development",
     dict(M="Contract R&D service provider", O="Principal", Q="TNMM", S="Net Cost Plus Margin", U="Cost plus 8%", W="Yes", Y="Contract R&D service provider"),
     [("DRB", "DHB", "EUR", 2100000)]),
    (180, "Purchase of raw materials",
     dict(M="Entrepreneur", O="Contract manufacturer", Q="Internal CUP", S="N/a", U="Market price", W="No", Y="N/a"),
     [("Dummy Ltd", "DPB", "GBP", 950000)]),
    # Transactie 7 (voorbij het oude maximum van 6) met 12 regels: regels 11 en 12 staan in het ingeklapte deel
    (211, "Recharge of shared office costs",
     dict(M="Service provider", O="Service recipient", Q="TNMM", S="Net Cost Plus Margin", U="Cost plus 5%", W="Yes", Y="Service provider"),
     [("DHB", f"Dummy Branch {i}", "EUR", 10000 + 1000 * i) for i in range(1, 13)]),
]

# Financiële transacties: (startrij, letter, categorienaam, regels)
FT = [
    (26, "A", "Long-term intercompany loans", [
        dict(E="DHB", G="DPB", I="Netherlands", K="EUR", M=225000, O=5000000, Q=0.045, S=date(2023, 1, 1), U=date(2030, 12, 31), W="Fixed", Y="Unsecured", AA="No", AC="BBB", AE="External CUP", AG="Yes", AI="Financing of new production line", AK="Lender", AM="Borrower"),
        dict(E="DHB", G="DSB", I="Netherlands", K="EUR", M=96000, O=2400000, Q=0.04, S=date(2024, 7, 1), U=date(2029, 6, 30), W="Fixed", Y="Unsecured", AA="No", AC="BBB", AG="Yes", AI="Working capital", AK="Lender", AM="Borrower"),
        dict(E="DHB", G="Dummy GmbH", I="Germany", K="EUR", M=150000, O=3000000, Q=0.05, S=date(2025, 3, 1), U=date(2032, 2, 28), W="Floating", Y="Secured", AA="Yes", AC="BBB-", AG="Yes", AI="Acquisition financing", AK="Lender", AM="Borrower"),
    ]),
    (57, "B", "Cash pool (zero balancing)", [
        dict(E="DHB", G="DPB", I="Netherlands", K="EUR", M=12500, O=1000000, Q=0.0125, S=date(2025, 1, 1), U=date(2025, 12, 31), W="Floating", Y="Unsecured", AA="No", AC="A-", AE="External CUP", AG="Yes", AI="Short-term liquidity", AK="Cash Pool Leader", AM="Borrower"),
        dict(E="DHB", G="DSB", I="Netherlands", K="EUR", M=6250, O=500000, Q=0.0125, S=date(2025, 1, 1), U=date(2025, 12, 31), W="Floating", Y="Unsecured", AA="No", AC="A-", AG="Yes", AI="Short-term liquidity", AK="Cash Pool Leader", AM="Borrower"),
    ]),
    (88, "C", "Parent company guarantee", [
        dict(E="DHB", G="DPB", I="Netherlands", K="EUR", M=15000, O=3000000, Q=0.005, S=date(2025, 1, 1), U=date(2027, 12, 31), W="Fixed", Y="Unsecured", AA="No", AC="BBB", AE="External CUP", AG="Yes", AI="Guarantee for bank facility", AK="Guarantor", AM="Guarantee"),
    ]),
]

# Benchmarks per transactie (blokken elke 29 rijen vanaf rij 13)
BENCH = {
    1: dict(performed="Yes", year=2024, n=24, mx=0.142, q3=0.081, med=0.052, q1=0.031, mn=0.004, years="2021-2023", adj="No"),
    2: dict(performed="Yes", year=2023, n=18, mx=0.118, q3=0.072, med=0.055, q1=0.038, mn=0.011, years="2020-2022", adj="No"),
    3: dict(performed="No"),
    4: dict(performed="Yes", year=2025, n=31, mx=0.155, q3=0.09, med=0.068, q1=0.045, mn=0.012, years="2022-2024", adj="Yes"),
    5: dict(performed="Yes", year=2024, n=15, mx=0.21, q3=0.12, med=0.085, q1=0.06, mn=0.02, years="2021-2023", adj="No"),
    6: dict(performed="No"),
    7: dict(performed="Yes", year=2025, n=20, mx=0.13, q3=0.075, med=0.05, q1=0.035, mn=0.01, years="2022-2024", adj="No"),
}


def build_cells():
    ic = DATA["ic"]
    for k, (start, name, attrs, lines) in enumerate(IC, 1):
        ic[f"C{start}"] = name
        if k > 1:
            ic[f"B{start}"] = k  # uitkomst van IF($G$14>=k,k,"")
        for col, v in attrs.items():
            ic[f"{col}{start}"] = v
        for i, (s, b, cur, amt) in enumerate(lines):
            r = start + i
            ic[f"E{r}"], ic[f"G{r}"], ic[f"I{r}"], ic[f"K{r}"] = s, b, cur, ("plain", amt)
    ft = DATA["ft"]
    for start, letter, catname, lines in FT:
        ft[f"C{start}"] = catname
        for i, line in enumerate(lines):
            r = start + i
            if i > 0:
                ft[f"B{r}"] = f"{letter}{i + 1}"  # uitkomst van IF(E..="","","A2")
            for col, v in line.items():
                ft[f"{col}{r}"] = serial(v) if isinstance(v, date) else v
    bm = DATA["bm"]
    for k in range(1, len(IC) + 1):
        s = 13 + 29 * (k - 1)
        name = IC[k - 1][1]
        bm[f"B{s + 1}"] = k
        bm[f"C{s + 1}"] = name
        b = BENCH[k]
        bm[f"G{s + 3}"] = b["performed"]
        vals = {f"G{s + 5}": "year", f"E{s + 11}": "n", f"E{s + 13}": "mx", f"E{s + 15}": "q3", f"E{s + 17}": "med",
                f"E{s + 19}": "q1", f"E{s + 21}": "mn", f"G{s + 23}": "years", f"G{s + 25}": "adj"}
        for ref, key in vals.items():
            bm[ref] = b.get(key, CLEAR)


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


def main(src, dst):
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
    main(sys.argv[1], sys.argv[2])
