#!/usr/bin/env python3
"""
Bouwt Rob's client data sheet om naar de versie van 15 dec 2026:

- Tab "Local File input sheet intro": rij 17 "Country" met keuzelijst (alle
  landen uit de app plus "Other").
- Tab "Intercompany Transactions": 20 transacties (aantal in G14), elk 30
  regels; regels 11-30 ingeklapt onder een plusje.
- Tab "Financial Transactions": 20 categorieën A-T (aantal in G15), elk 30
  regels; regels 11-30 ingeklapt.
- Tab "Benchmark study": blokken voor transactie 7-20 toegevoegd (na blok 6);
  financiële benchmarkblokken: één per categorie A-T (in het sjabloon verwezen
  ze alle tien naar categorie A).
- Tab "Dropdown data": lijsten 0-20 (aantal transacties) en landen.
- Intro (16 dec): entiteiten en activiteiten 15 regels (5 zichtbaar, 10
  ingeklapt), headcount 15 regels (8 zichtbaar, 7 ingeklapt; totaal telt alle 15).
- Kolom C (transactienaam) op de transactietabbladen breder.

Alles gebeurt rechtstreeks in de XML, zodat opmaak, beveiliging, dropdowns en
afbeeldingen behouden blijven. De transactieblokken worden opnieuw opgebouwd
met de opmaak van de bestaande blokken; restwaarden van eerdere dossiers in
die blokken vervallen daarbij.

Gebruik:  python3 -I scripts/extend_client_sheet.py sjabloon.xlsx nieuw.xlsx
"""
import os
import re
import sys
import zipfile
from xml.sax.saxutils import escape

N_TX = 20          # aantal transacties / categorieën
N_LINES = 30       # regels per transactie
N_VISIBLE = 10     # zichtbare regels; de rest ingeklapt

SHEET = {
    "intro": "xl/worksheets/sheet2.xml",
    "ic": "xl/worksheets/sheet3.xml",
    "ft": "xl/worksheets/sheet4.xml",
    "bm": "xl/worksheets/sheet8.xml",
    "dd": "xl/worksheets/sheet9.xml",
}

ROW_RE = re.compile(r'<row r="(\d+)"([^>]*?)(?:/>|>(.*?)</row>)', re.S)
CELL_RE = re.compile(r'<c r="([A-Z]+)(\d+)"([^>]*?)(?:/>|>(.*?)</c>)', re.S)


def countries():
    here = os.path.dirname(os.path.abspath(__file__))
    src = open(os.path.join(here, "..", "src", "lib", "texts", "countries.ts"), encoding="utf-8").read()
    names = re.findall(r'C\("[a-z]{2}", "([^"]+)"', src)
    if len(names) < 40:
        raise SystemExit("Landenlijst niet gevonden in countries.ts")
    return sorted(names) + ["Other"]


def rows_of(xml):
    return {int(m.group(1)): m for m in ROW_RE.finditer(xml)}


def cells_of(row_inner):
    out = {}
    for m in CELL_RE.finditer(row_inner or ""):
        style = re.search(r's="(\d+)"', m.group(3))
        out[m.group(1)] = style.group(1) if style else None
    return out


def col_index(col):
    n = 0
    for ch in col:
        n = n * 26 + ord(ch) - 64
    return n


def cell(ref, style, value=None, formula=None):
    s = f' s="{style}"' if style else ""
    if formula is not None:
        if isinstance(value, str) or value is None:
            return f'<c r="{ref}"{s} t="str"><f>{escape(formula)}</f><v>{escape(value or "")}</v></c>'
        return f'<c r="{ref}"{s}><f>{escape(formula)}</f><v>{value}</v></c>'
    if value is None:
        return f'<c r="{ref}"{s}/>'
    if isinstance(value, str):
        return f'<c r="{ref}"{s} t="inlineStr"><is><t xml:space="preserve">{escape(value)}</t></is></c>'
    return f'<c r="{ref}"{s}><v>{value}</v></c>'


def row_xml(r, attrs, cells):
    cells = sorted(cells, key=lambda c: col_index(re.match(r'<c r="([A-Z]+)', c).group(1)))
    return f'<row r="{r}"{attrs}>{"".join(cells)}</row>'


def row_attrs(template_attrs, hidden=False, level=0, collapsed=False):
    a = re.sub(r'\s(hidden|outlineLevel|collapsed)="\d"', "", template_attrs)
    a = re.sub(r'\sspans="[^"]*"', "", a)
    extra = ""
    if hidden:
        extra += ' hidden="1"'
    if level:
        extra += f' outlineLevel="{level}"'
    if collapsed:
        extra += ' collapsed="1"'
    # x14ac:dyDescent achteraan houden zoals Excel het schrijft
    m = re.search(r'\sx14ac:dyDescent="[^"]*"', a)
    dy = m.group(0) if m else ""
    a = a.replace(dy, "")
    return a + extra + dy


def replace_rows(xml, first_row, new_rows):
    """Vervangt alle rijen vanaf first_row door new_rows (lijst XML-strings)."""
    start = xml.index("<sheetData>") + len("<sheetData>")
    end = xml.index("</sheetData>")
    kept = [m.group(0) for m in ROW_RE.finditer(xml[start:end]) if int(m.group(1)) < first_row]
    return xml[:start] + "".join(kept) + "".join(new_rows) + xml[end:]


def set_x14_validation(xml, formula, sqref):
    """Zet het sqref van de x14-validatie met deze formule (of voegt hem toe)."""
    pat = re.compile(r"(<x14:dataValidation [^>]*>\s*<x14:formula1>\s*<xm:f>%s</xm:f>\s*</x14:formula1>\s*<xm:sqref>)(.*?)(</xm:sqref>)" % re.escape(formula), re.S)
    if pat.search(xml):
        return pat.sub(lambda m: m.group(1) + sqref + m.group(3), xml, count=1)
    new = (f'<x14:dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1">'
           f"<x14:formula1><xm:f>{formula}</xm:f></x14:formula1><xm:sqref>{sqref}</xm:sqref></x14:dataValidation>")
    xml = xml.replace("</x14:dataValidations>", new + "</x14:dataValidations>")
    return fix_x14_count(xml)


def fix_x14_count(xml):
    n = xml.count("<x14:dataValidation ")
    return re.sub(r'<x14:dataValidations count="\d+"', f'<x14:dataValidations count="{n}"', xml)


def set_dimension(xml, ref):
    return re.sub(r'<dimension ref="[^"]*"/>', f'<dimension ref="{ref}"/>', xml)


# ---------------------------------------------------------------------------
# Intercompany Transactions
# ---------------------------------------------------------------------------
IC_START = 25


def ic_first_row(k):
    return IC_START + (k - 1) * (N_LINES + 1)


def build_ic(xml, g14):
    rows = rows_of(xml)
    t_first1 = cells_of(rows[25].group(3))     # eerste regel blok 1
    t_first = cells_of(rows[46].group(3))      # eerste regel overige blokken
    t_mid = cells_of(rows[26].group(3))
    t_hid = cells_of(rows[35].group(3))
    t_hid_last = cells_of(rows[44].group(3))
    t_close = cells_of(rows[45].group(3))
    a_vis, a_hid, a_close = rows[26].group(2), rows[35].group(2), rows[45].group(2)
    new = []
    for k in range(1, N_TX + 1):
        r0 = ic_first_row(k)
        for i in range(N_LINES):
            r = r0 + i
            styles = (t_first1 if k == 1 else t_first) if i == 0 else t_mid if i < N_VISIBLE else t_hid_last if i == N_LINES - 1 else t_hid
            cells = []
            for col, st in styles.items():
                if col in ("A", "B"):
                    continue
                v = None
                if i == 0 and col == "L":
                    v = "N/a"  # bron van de keuzelijst 'Tested party' (L:O)
                cells.append(cell(f"{col}{r}", st, v))
            if i == 0:
                if k == 1:
                    cells.append(cell(f"B{r}", None, 1))
                else:
                    cells.append(cell(f"B{r}", None, k if g14 >= k else "", f'IF($G$14>={k},{k},"")'))
            hidden = i >= N_VISIBLE
            new.append(row_xml(r, row_attrs(a_hid if hidden else a_vis, hidden=hidden, level=1 if hidden else 0), cells))
        rc = r0 + N_LINES
        cells = [cell(f"{col}{rc}", st) for col, st in t_close.items() if col not in ("A", "B", "D")]
        new.append(row_xml(rc, row_attrs(a_close, collapsed=True), cells))
    last = ic_first_row(N_TX) + N_LINES
    xml = replace_rows(xml, IC_START, new)

    firsts = [ic_first_row(k) for k in range(1, N_TX + 1)]
    lines = [f"I{r}:I{r + N_LINES - 1}" for r in firsts]
    one = lambda col: " ".join(f"{col}{r}" for r in firsts)
    xml = set_x14_validation(xml, "'Dropdown data'!$B$7:$B$12", "G14:H14")
    xml = xml.replace("<xm:f>'Dropdown data'!$B$7:$B$12</xm:f>", "<xm:f>'Dropdown data'!$C$7:$C$26</xm:f>")
    xml = set_x14_validation(xml, "'Dropdown data'!$B$38:$B$40", one("W"))
    xml = set_x14_validation(xml, "'Dropdown data'!$B$44:$B$63", one("M") + " " + one("O") + " M22:M23 O22:O23")
    xml = set_x14_validation(xml, "'Dropdown data'!$B$66:$B$72", one("S"))
    xml = set_x14_validation(xml, "'Dropdown data'!$B$83:$B$107", " ".join(lines))
    xml = set_x14_validation(xml, "'Dropdown data'!$B$20:$B$33", one("Q"))
    # Gewone validaties: 'Tested party' kiest uit L:O van de eigen regel
    dv = "".join(
        f'<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="Y{r}"><formula1>$L${r}:$O${r}</formula1></dataValidation>'
        for r in firsts)
    xml = re.sub(r"<dataValidations count=\"\d+\">.*?</dataValidations>", f'<dataValidations count="{N_TX}">{dv}</dataValidations>', xml, flags=re.S)
    xml = set_dimension(xml, f"A2:Y{last}")
    return xml, last


# ---------------------------------------------------------------------------
# Financial Transactions
# ---------------------------------------------------------------------------
FT_START = 26


def ft_first_row(k):
    return FT_START + (k - 1) * (N_LINES + 1)


def build_ft(xml, g15):
    rows = rows_of(xml)
    t_first = cells_of(rows[26].group(3))
    t_mid = cells_of(rows[27].group(3))
    t_hid = cells_of(rows[33].group(3))
    t_close = cells_of(rows[36].group(3))
    a_vis, a_hid, a_close = rows[27].group(2), rows[33].group(2), rows[36].group(2)
    new = []
    for k in range(1, N_TX + 1):
        letter = chr(64 + k)
        r0 = ft_first_row(k)
        for i in range(N_LINES):
            r = r0 + i
            styles = t_first if i == 0 else t_mid if i < N_VISIBLE else t_hid
            cells = [cell(f"{col}{r}", st) for col, st in styles.items() if col not in ("A", "B", "D")]
            if i == 0:
                code = f"{letter}1"
                cells.append(cell(f"B{r}", None, code if g15 >= k else "", f'IF($G$15>={k},"{code}","")'))
            else:
                cells.append(cell(f"B{r}", None, "", f'IF(E{r}="","","{letter}{i + 1}")'))
            hidden = i >= N_VISIBLE
            new.append(row_xml(r, row_attrs(a_hid if hidden else a_vis, hidden=hidden, level=1 if hidden else 0), cells))
        rc = r0 + N_LINES
        cells = [cell(f"{col}{rc}", st) for col, st in t_close.items() if col not in ("A", "B", "D")]
        new.append(row_xml(rc, row_attrs(a_close, collapsed=True), cells))
    last = ft_first_row(N_TX) + N_LINES
    xml = replace_rows(xml, FT_START, new)
    xml = re.sub(r'outlineLevelRow="\d"', 'outlineLevelRow="1"', xml)

    firsts = [ft_first_row(k) for k in range(1, N_TX + 1)]
    rng = lambda c1, c2=None: " ".join(f"{c1}{r}:{c2 or c1}{r + N_LINES - 1}" for r in firsts)
    xml = xml.replace("<xm:f>'Dropdown data'!$B$6:$B$10</xm:f>", "<xm:f>'Dropdown data'!$C$6:$C$26</xm:f>")
    xml = set_x14_validation(xml, "'Dropdown data'!$B$83:$B$107", rng("K"))
    xml = set_x14_validation(xml, "'Dropdown data'!$B$44:$B$63", "X23:X24 " + rng("X"))
    xml = set_x14_validation(xml, "'Dropdown data'!$B$38:$B$40", rng("AG", "AJ"))
    xml = set_x14_validation(xml, "'Dropdown data'!$B$136:$B$139", "W23:W24 " + rng("W"))
    xml = set_x14_validation(xml, "'Dropdown data'!$B$143:$B$145", "Y23:Z24 " + rng("Y", "Z"))
    xml = set_x14_validation(xml, "'Dropdown data'!$B$113:$B$131", rng("AC"))
    xml = set_x14_validation(xml, "'Dropdown data'!$B$56:$B$62", "AK23:AK24 AM23:AM24 " + rng("AK") + " " + rng("AM"))
    xml = set_x14_validation(xml, "'Dropdown data'!$B$76:$B$78", "AA23:AA24 " + rng("AA"))
    # Kapotte verwijzing (#REF!) in het sjabloon: methodekeuze voor alle categorieën
    xml = re.sub(r"<x14:dataValidation [^>]*>\s*<x14:formula1>\s*<xm:f>'Dropdown data'!#REF!</xm:f>.*?</x14:dataValidation>", "", xml, flags=re.S)
    xml = set_x14_validation(xml, "'Dropdown data'!$B$20:$B$33", rng("AE"))
    xml = fix_x14_count(xml)
    xml = set_dimension(xml, f"A2:AM{last}")
    return xml, last


# ---------------------------------------------------------------------------
# Benchmark study: blokken 7-20 na blok 6 invoegen
# ---------------------------------------------------------------------------
BM_START, BM_SIZE, BM_OLD = 13, 29, 6


def shift_ref_rows(text, at, by):
    """Verschuift celverwijzingen naar rijen >= at binnen hetzelfde blad."""
    def sub(m):
        if m.group(1):  # verwijzing naar ander blad: ongemoeid
            return m.group(0)
        row = int(m.group(4))
        return f"{m.group(2)}{m.group(3)}{row + by if row >= at else row}"
    return re.sub(r"('[^']+'!|[A-Za-z]+!)?(\$?[A-Z]{1,3})(\$?)(\d+)(?![\d(])", sub, text)


def clear_inputs(row):
    """Nieuw benchmarkblok: invoercellen (E, G) leeg, formule-uitkomsten leeg."""
    row = re.sub(r'(<c r="[EG]\d+"(?: s="\d+")?)(?: t="\w+")?>(?:<v>[^<]*</v>|<is>.*?</is>)</c>', r"\1/>", row)
    row = re.sub(r'(<c r="[A-Z]+\d+"(?: s="\d+")?)(?: t="\w+")?>(<f>[^<]*</f>)<v>[^<]*</v></c>', r'\1 t="str">\2<v></v></c>', row)
    return row


def build_bm(xml):
    at = BM_START + BM_OLD * BM_SIZE          # eerste rij na blok 6
    add = (N_TX - BM_OLD) * BM_SIZE
    start = xml.index("<sheetData>") + len("<sheetData>")
    end = xml.index("</sheetData>")
    data = xml[start:end]
    rows = list(ROW_RE.finditer(data))
    block6 = [m for m in rows if at - BM_SIZE <= int(m.group(1)) < at]

    def move_row(m, by, src_offset=0):
        r = int(m.group(1)) + by
        attrs = m.group(2)
        inner = m.group(3) or ""
        inner = re.sub(r'<c r="([A-Z]+)(\d+)"', lambda c: f'<c r="{c.group(1)}{int(c.group(2)) + by}"', inner)
        inner = re.sub(r"<f>(.*?)</f>", lambda f: "<f>" + shift_ref_rows(f.group(1), at - src_offset, by) + "</f>", inner)
        if m.group(3) is None:
            return f'<row r="{r}"{attrs}/>'
        return f'<row r="{r}"{attrs}>{inner}</row>'

    out = []
    for m in rows:
        if int(m.group(1)) < at:
            # blok 1-6: restwaarden van eerdere dossiers leegmaken, net als op het IC-tabblad
            out.append(clear_inputs(m.group(0)) if int(m.group(1)) >= BM_START else m.group(0))
    for k in range(BM_OLD + 1, N_TX + 1):
        by = (k - BM_OLD) * BM_SIZE
        icr = ic_first_row(k)
        for m in block6:
            x = move_row(m, by, src_offset=BM_SIZE * 100)
            x = clear_inputs(x)
            x = re.sub(r"'Intercompany Transactions'!B\d+", f"'Intercompany Transactions'!B{icr}", x)
            x = re.sub(r"'Intercompany Transactions'!C\d+", f"'Intercompany Transactions'!C{icr}", x)
            out.append(x)
    for m in rows:
        if int(m.group(1)) >= at:
            out.append(move_row(m, add))
    xml = xml[:start] + "".join(out) + xml[end:]
    # Verwijzingen van blok 1-6 naar de nieuwe rijen van het IC-tabblad
    for k in range(1, BM_OLD + 1):
        s = BM_START + (k - 1) * BM_SIZE + 1
        icr = ic_first_row(k)
        xml = re.sub(r"(<c r=\"B%d\"[^>]*><f>)'Intercompany Transactions'!B\d+" % s, r"\g<1>'Intercompany Transactions'!B%d" % icr, xml)
        xml = re.sub(r"(<c r=\"C%d\"[^>]*><f>)'Intercompany Transactions'!C\d+" % s, r"\g<1>'Intercompany Transactions'!C%d" % icr, xml)

    # Samengevoegde cellen, validaties en afmeting verschuiven/aanvullen
    def shift_sqref(sq):
        return " ".join(shift_ref_rows(p, at, add) for p in sq.split())
    xml = re.sub(r'<mergeCell ref="([^"]+)"/>', lambda m: f'<mergeCell ref="{shift_ref_rows(m.group(1), at, add)}"/>', xml)
    xml = re.sub(r"<xm:sqref>(.*?)</xm:sqref>", lambda m: f"<xm:sqref>{shift_sqref(m.group(1))}</xm:sqref>", xml)
    starts = [BM_START + (k - 1) * BM_SIZE for k in range(1, N_TX + 1)]
    merges = "".join(f'<mergeCell ref="E{s + 1}:F{s + 1}"/>' for s in starts[BM_OLD:])
    xml = xml.replace("</mergeCells>", merges + "</mergeCells>")
    xml = re.sub(r'<mergeCells count="\d+">', lambda m: f'<mergeCells count="{xml.count("<mergeCell ref=")}">', xml)
    # 'Performed' (G+3) en 'comparability adjustments' (G+25) per IC-blok
    def add_sqref(xml, formula, refs):
        pat = re.compile(r"(<xm:f>%s</xm:f>\s*</x14:formula1>\s*<xm:sqref>)(.*?)(</xm:sqref>)" % re.escape(formula), re.S)
        def sub(m):
            have = set(m.group(2).split())
            return m.group(1) + " ".join(list(m.group(2).split()) + [r for r in refs if r not in have]) + m.group(3)
        return pat.sub(sub, xml, count=1)
    xml = add_sqref(xml, "'Dropdown data'!$B$38:$B$40", [f"G{s + 3}" for s in starts])
    xml = add_sqref(xml, "'Dropdown data'!$B$76:$B$78", [f"G{s + 25}" for s in starts])
    xml, ft_starts = build_bm_ft(xml, add)
    xml = add_sqref(xml, "'Dropdown data'!$B$38:$B$40", [f"G{s + 3}" for s in ft_starts])
    xml = add_sqref(xml, "'Dropdown data'!$B$76:$B$78", [f"G{s + 25}" for s in ft_starts])
    last = ft_starts[-1] + BM_SIZE - 1
    dim = re.search(r'<dimension ref="([A-Z]+\d+):([A-Z]+)(\d+)"/>', xml)
    if dim:
        xml = set_dimension(xml, f"{dim.group(1)}:{dim.group(2)}{last}")
    return xml, at, add


# Benchmarkblokken financiële transacties: één blok per categorie A-T
BM_FT_FIRST, BM_FT_OLD = 190, 10   # eerste blok (naamrij) en aantal in het sjabloon


def copy_row(row_xml, by):
    m = ROW_RE.match(row_xml)
    r = int(m.group(1)) + by
    if m.group(3) is None:
        return f'<row r="{r}"{m.group(2)}/>'
    inner = re.sub(r'<c r="([A-Z]+)(\d+)"', lambda c: f'<c r="{c.group(1)}{int(c.group(2)) + by}"', m.group(3))
    return f'<row r="{r}"{m.group(2)}>{inner}</row>'


def build_bm_ft(xml, add):
    first = BM_FT_FIRST + add
    last_old = first + (BM_FT_OLD - 1) * BM_SIZE
    start = xml.index("<sheetData>") + len("<sheetData>")
    end = xml.index("</sheetData>")
    rows = list(ROW_RE.finditer(xml[start:end]))
    out = []
    block10 = []
    for m in rows:
        r = int(m.group(1))
        x = m.group(0)
        if r >= first:
            x = clear_inputs(x)  # restwaarden van eerdere dossiers
        if last_old <= r < last_old + BM_SIZE:
            block10.append(x)
        out.append(x)
    for j in range(1, N_TX - BM_FT_OLD + 1):
        out.extend(copy_row(x, j * BM_SIZE) for x in block10)
    xml = xml[:start] + "".join(out) + xml[end:]
    starts = [first + (k - 1) * BM_SIZE for k in range(1, N_TX + 1)]
    for k, s in enumerate(starts, 1):
        ftr = ft_first_row(k)
        for ref, target in ((f"B{s}", f"C{ftr}"), (f"B{s + 1}", f"B{ftr}")):
            xml = re.sub(r'<c r="%s"([^>]*?)(?: t="\w+")?>(?:<f>[^<]*</f>)?(?:<v>[^<]*</v>|<v/>)?</c>' % ref,
                         lambda m: f'<c r="{ref}"{re.sub(chr(32) + "t=" + chr(34) + "[a-z]+" + chr(34), "", m.group(1))} t="str"><f>\'Financial Transactions\'!{target}</f><v></v></c>', xml)
    new_merges = "".join(f'<mergeCell ref="E{s + 1}:F{s + 1}"/>' for s in starts[BM_FT_OLD:])
    xml = xml.replace("</mergeCells>", new_merges + "</mergeCells>")
    xml = re.sub(r'<mergeCells count="\d+">', lambda m: f'<mergeCells count="{xml.count("<mergeCell ref=")}">', xml)
    return xml, starts


# ---------------------------------------------------------------------------
# Intro: rij 17 Country
# ---------------------------------------------------------------------------
def build_intro(xml, n_countries):
    rows = rows_of(xml)
    if 17 in rows:
        raise SystemExit("Rij 17 op het introtabblad is al in gebruik; sjabloon gewijzigd?")
    tpl = cells_of(rows[16].group(3))
    cells = []
    for col, st in tpl.items():
        v = None
        if col == "C":
            v = "Country"
        elif col == "G":
            v = 'Please select the country of the local tax payer(s) from the drop down menu. Select "Other" if the country is not listed.'
        cells.append(cell(f"{col}17", st, v))
    new = row_xml(17, rows[16].group(2), cells)
    xml = xml.replace(rows[16].group(0), rows[16].group(0) + new, 1)
    dv = (f'<dataValidations count="1"><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="D17">'
          f"<formula1>'Dropdown data'!$D$6:$D${5 + n_countries}</formula1></dataValidation></dataValidations>")
    if "<dataValidations" in xml:
        raise SystemExit("Introtabblad heeft al validaties; sjabloon gewijzigd?")
    xml = xml.replace("<pageMargins", dv + "<pageMargins", 1)
    return xml


# ---------------------------------------------------------------------------
# Intro: entiteiten, activiteiten en headcount naar 15 regels (Rob, 16 dec)
# ---------------------------------------------------------------------------
N_ENT = 15


def insert_rows(xml, at, n, template):
    """Voegt n rijen in vóór rij `at` (kopie van de opmaak van rij `template`)."""
    start = xml.index("<sheetData>") + len("<sheetData>")
    end = xml.index("</sheetData>")
    rows = list(ROW_RE.finditer(xml[start:end]))
    tpl = next(m for m in rows if int(m.group(1)) == template)
    tcells = cells_of(tpl.group(3))
    out = []
    for m in rows:
        r = int(m.group(1))
        if r == at:
            for i in range(n):
                nr = at + i
                out.append(row_xml(nr, row_attrs(tpl.group(2)), [cell(f"{c}{nr}", st) for c, st in tcells.items()]))
        if r < at:
            out.append(m.group(0))
        else:
            x = copy_row(m.group(0), n)
            x = re.sub(r"<f([^>]*)>(.*?)</f>", lambda f: "<f" + re.sub(r'ref="([^"]+)"', lambda a: f'ref="{shift_ref_rows(a.group(1), at, n)}"', f.group(1)) + ">" + shift_ref_rows(f.group(2), at, n) + "</f>", x)
            out.append(x)
    xml = xml[:start] + "".join(out) + xml[end:]
    # formules boven het invoegpunt die naar rijen eronder verwijzen
    head = xml[:start]
    body = xml[start:xml.index("</sheetData>")]
    tail = xml[xml.index("</sheetData>"):]
    body = re.sub(r'(<row r="(\d+)".*?</row>)', lambda m: m.group(1) if int(m.group(2)) >= at else re.sub(r"<f([^>]*)>(.*?)</f>", lambda f: "<f" + f.group(1) + ">" + shift_ref_rows(f.group(2), at, n) + "</f>", m.group(1)), body, flags=re.S)
    tail = re.sub(r'<mergeCell ref="([^"]+)"/>', lambda m: f'<mergeCell ref="{shift_ref_rows(m.group(1), at, n)}"/>', tail)
    tail = re.sub(r'sqref="([^"]+)"', lambda m: 'sqref="' + " ".join(shift_ref_rows(p, at, n) for p in m.group(1).split()) + '"', tail)
    xml = head + body + tail
    dim = re.search(r'<dimension ref="([A-Z]+\d+):([A-Z]+)(\d+)"/>', xml)
    if dim:
        xml = set_dimension(xml, f"{dim.group(1)}:{dim.group(2)}{int(dim.group(3)) + n}")
    return xml


def set_row_cells(xml, r, values, attrs=None):
    """Zet waarden/formules in bestaande cellen van rij r (opmaak blijft); attrs vervangt de rij-attributen."""
    m = next(x for x in ROW_RE.finditer(xml) if int(x.group(1)) == r)
    styles = cells_of(m.group(3))
    cells = {c: cell(f"{c}{r}", st) for c, st in styles.items()}
    keep = {cm.group(1): cm.group(0) for cm in CELL_RE.finditer(m.group(3) or "")}
    cells.update({c: keep[c] for c in keep if c not in values})
    for c, v in values.items():
        st = styles.get(c)
        if isinstance(v, tuple):  # ("f", formule, uitkomst)
            cells[c] = cell(f"{c}{r}", st, v[2], v[1])
        else:
            cells[c] = cell(f"{c}{r}", st, v)
    new = row_xml(r, attrs if attrs is not None else m.group(2), list(cells.values()))
    return xml.replace(m.group(0), new, 1)


def build_intro_tables(xml):
    rows = rows_of(xml)
    # Huidige opbouw controleren (sjabloon 6 dec + rij 17)
    def text_at(r, col):
        m = rows.get(r)
        return m and re.search(r'<c r="%s%d"' % (col, r), m.group(3) or "")
    if not (text_at(30, "C") and text_at(44, "C") and text_at(74, "C") and re.search(r"<f>SUM\(D67:D74\)</f>", xml)):
        raise SystemExit("Entiteiten/activiteiten/headcount niet op de verwachte plek; sjabloon gewijzigd?")
    # van onder naar boven invoegen
    xml = insert_rows(xml, 75, 7, 74)            # headcount: 8 -> 15 invoerregels
    xml = insert_rows(xml, 44, N_ENT - 7, 43)    # activiteiten: 7 -> 15
    xml = insert_rows(xml, 30, N_ENT - 7, 29)    # entiteiten: 7 -> 15
    d = N_ENT - 7
    ent0, act0, hc0 = 24, 38 + d, 67 + 2 * d
    base = lambda a: re.sub(r'\s(hidden|outlineLevel|collapsed)="\d"', "", a)
    def attrs_for(r, hidden):
        a = base(rows_of(xml)[r].group(2))
        return row_attrs(a, hidden=hidden, level=1 if hidden else 0)
    # entiteiten
    for n in range(1, N_ENT + 1):
        r = ent0 + n - 1
        vals = {"B": n}
        if n >= 2:
            vals["C"] = f"Name Legal entity/Tax Payer included ({n - 1})"
        xml = set_row_cells(xml, r, vals, attrs_for(r, n > 5))
    r = ent0 + N_ENT
    xml = set_row_cells(xml, r, {}, row_attrs(base(rows_of(xml)[r].group(2)), collapsed=True))
    # activiteiten (naam = formule naar de entiteit)
    for n in range(1, N_ENT + 1):
        r = act0 + n - 1
        xml = set_row_cells(xml, r, {"B": n, "C": ("f", f"D{ent0 + n - 1}", "")}, attrs_for(r, n > 5))
    r = act0 + N_ENT
    xml = set_row_cells(xml, r, {}, row_attrs(base(rows_of(xml)[r].group(2)), collapsed=True))
    # headcount: 15 regels, 8 zichtbaar; totaal over alle regels
    for n in range(1, 16):
        r = hc0 + n - 1
        xml = set_row_cells(xml, r, {}, attrs_for(r, n > 8))
    r = hc0 + 15
    xml = set_row_cells(xml, r, {}, row_attrs(base(rows_of(xml)[r].group(2)), collapsed=True))
    xml = re.sub(r"<f>SUM\(D\d+:D\d+\)</f>", f"<f>SUM(D{hc0}:D{hc0 + 14})</f>", xml)
    return xml


def widen_col(xml, col, width):
    return re.sub(r'<col min="%d" max="%d" width="[^"]*"' % (col, col), f'<col min="{col}" max="{col}" width="{width}"', xml)


# ---------------------------------------------------------------------------
# Dropdown data: aantallen 0-20 (kolom C) en landen (kolom D)
# ---------------------------------------------------------------------------
def build_dd(xml, names):
    rows = rows_of(xml)
    values = {5: ("Number of transactions", "Countries")}
    for i in range(0, N_TX + 1):
        values.setdefault(6 + i, [None, None])
    for i in range(0, N_TX + 1):
        values[6 + i] = (i, None)
    for j, name in enumerate(names):
        r = 6 + j
        c = values.get(r, (None, None))
        values[r] = (c[0], name)
    for r, (cv, dv) in sorted(values.items()):
        add = []
        if cv is not None:
            add.append(cell(f"C{r}", None, cv))
        if dv is not None:
            add.append(cell(f"D{r}", None, dv))
        if r in rows:
            m = rows[r]
            have = cells_of(m.group(3))
            if "C" in have or "D" in have:
                raise SystemExit(f"Dropdown data C/D{r} al in gebruik; sjabloon gewijzigd?")
            inner = m.group(3) or ""
            cells = [x.group(0) for x in CELL_RE.finditer(inner)] + add
            xml = xml.replace(m.group(0), row_xml(r, m.group(2), cells), 1)
        else:
            # nieuwe rij op de juiste plek invoegen
            later = [x for x in rows if x > r]
            if later:
                anchor = rows[min(later)].group(0)
                xml = xml.replace(anchor, row_xml(r, "", add) + anchor, 1)
            else:
                xml = xml.replace("</sheetData>", row_xml(r, "", add) + "</sheetData>", 1)
            rows = rows_of(xml)
    return xml


def flatten_outline(xml):
    """Groeperingen weghalen en alle gegroepeerde regels tonen.

    Excel staat uitklappen (plusjes) op een beveiligd blad niet toe; de
    instelling EnableOutlining wordt niet in het bestand bewaard. Met deze
    optie blijven de bladen beveiligd en zijn alle regels zichtbaar.
    """
    def fix(m):
        a = m.group(2)
        if not re.search(r'\s(outlineLevel|collapsed)="\d"', a):
            return m.group(0)
        return f'<row r="{m.group(1)}"' + re.sub(r'\s(hidden|outlineLevel|collapsed)="\d"', "", a) + ">"
    xml = re.sub(r'<row r="(\d+)"([^>]*)>', fix, xml)
    return re.sub(r'\s*outlineLevelRow="\d"', "", xml)


def main(src, dst, plusjes=True):
    zin = zipfile.ZipFile(src)
    infos = [i for i in zin.infolist() if i.filename != "xl/calcChain.xml"]
    files = {i.filename: zin.read(i.filename) for i in infos}
    x = {k: files[v].decode("utf-8") for k, v in SHEET.items()}
    g14 = int(re.search(r'<c r="G14"[^>]*><v>(\d+)</v>', x["ic"]).group(1))
    g15 = int(re.search(r'<c r="G15"[^>]*><v>(\d+)</v>', x["ft"]).group(1))
    names = countries()
    x["intro"] = build_intro(x["intro"], len(names))
    x["intro"] = build_intro_tables(x["intro"])
    # Uitklappen op het beveiligde intro-blad toestaan, net als op de IC-tab:
    # 'Rijen opmaken' toestaan (formatRows="0"); het wachtwoord blijft gelijk.
    x["intro"] = re.sub(r'(<sheetProtection (?![^>]*formatRows)[^>]*?)(\s*/>)', r'\1 formatRows="0"\2', x["intro"], count=1)
    x["ic"], ic_last = build_ic(x["ic"], g14)
    x["ft"], _ = build_ft(x["ft"], g15)
    # Kolom C (transactienaam) breder (Rob, 16 dec)
    x["ic"] = widen_col(x["ic"], 3, "48.7109375")
    x["ft"] = widen_col(x["ft"], 3, "48.7109375")
    if not plusjes:
        for k in ("intro", "ic", "ft"):
            x[k] = flatten_outline(x[k])
    # FT-tab beveiligen zoals de IC-tab (Rob, 16 dec): zelfde wachtwoord-hash,
    # zelfde rechten (o.a. 'Rijen opmaken' toegestaan, zodat de plusjes werken).
    # Invoercellen op de FT-tab zijn in het sjabloon al ontgrendeld.
    ic_prot = re.search(r"<sheetProtection [^>]*/>", x["ic"]).group(0)
    x["ft"] = re.sub(r"<sheetProtection [^>]*/>", lambda _: ic_prot, x["ft"], count=1)
    x["bm"], _, _ = build_bm(x["bm"])
    x["dd"] = build_dd(x["dd"], names)
    for k, v in SHEET.items():
        files[v] = x[k].encode("utf-8")

    wb = files["xl/workbook.xml"].decode("utf-8")
    wb = re.sub(r"('Intercompany Transactions'!\$A\$25:\$Y\$)\d+", lambda m: f"{m.group(1)}{ic_last}", wb)
    wb = re.sub(r"<calcPr ([^/]*?)/>", lambda m: "<calcPr " + re.sub(r'\s*fullCalcOnLoad="\d"', "", m.group(1)) + ' fullCalcOnLoad="1"/>', wb)
    files["xl/workbook.xml"] = wb.encode("utf-8")
    ct = files["[Content_Types].xml"].decode("utf-8")
    files["[Content_Types].xml"] = re.sub(r'<Override PartName="/xl/calcChain.xml"[^>]*/>', "", ct).encode("utf-8")
    rels = files["xl/_rels/workbook.xml.rels"].decode("utf-8")
    files["xl/_rels/workbook.xml.rels"] = re.sub(r'<Relationship [^>]*Target="calcChain.xml"/>', "", rels).encode("utf-8")

    with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
        for info in infos:
            zout.writestr(info, files[info.filename])


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    main(args[0], args[1], plusjes="--zonder-plusjes" not in sys.argv)
