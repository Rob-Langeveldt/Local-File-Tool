"""Maakt het Word-basissjabloon voor de webapp uit Robs Word-sjabloon.

Gebruik: python3 -I scripts/make_word_skeleton.py sjabloon.docx src/lib/word/skeleton

Neemt alleen over wat de huisstijl bepaalt: stijlen, nummering, thema,
lettertypen, voettekst met logo, voorblad en de sectie-instellingen. Alle
inhoud van het sjabloon (met resten van eerdere klanten), opmerkingen,
auteursnamen, de koppeling naar het Excel-tool (mail merge) en de gekoppelde
Excel-objecten worden NIET overgenomen.
"""
import re
import shutil
import sys
import zipfile
from pathlib import Path

from lxml import etree

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
w = lambda t: f"{{{W}}}{t}"

src, out = sys.argv[1], Path(sys.argv[2])
if out.exists():
    shutil.rmtree(out)
(out / "word/_rels").mkdir(parents=True)
(out / "word/media").mkdir()
(out / "word/theme").mkdir()
z = zipfile.ZipFile(src)
read = lambda n: z.read(n)

# 1. Ongewijzigde huisstijlonderdelen
for name in ["word/styles.xml", "word/numbering.xml", "word/theme/theme1.xml", "word/fontTable.xml",
             "word/webSettings.xml", "word/endnotes.xml", "word/footer1.xml", "word/_rels/footer1.xml.rels"]:
    (out / name).write_bytes(read(name))

# Afbeeldingen: voettekstlogo + voorblad
doc_rels = etree.fromstring(read("word/_rels/document.xml.rels"))
rels = {r.get("Id"): r for r in doc_rels}
foot_rels = etree.fromstring(read("word/_rels/footer1.xml.rels"))
for r in foot_rels:
    if r.get("Type").endswith("/image"):
        (out / "word" / r.get("Target")).write_bytes(read("word/" + r.get("Target")))

# 2. Instellingen zonder mail merge en zonder koppeling naar het Excel-tool
settings = etree.fromstring(read("word/settings.xml"))
for tag in ["mailMerge", "attachedTemplate", "rsids", "documentProtection", "trackRevisions"]:
    for el in settings.findall(w(tag)):
        settings.remove(el)
upd = etree.Element(w("updateFields")); upd.set(w("val"), "true")
# Volgens het schema direct voor hdrShapeDefaults/footnotePr (anders weigert strikte validatie het bestand)
anchor = next((el for el in settings if el.tag in (w("hdrShapeDefaults"), w("footnotePr"), w("endnotePr"), w("compat"))), None)
settings.insert(list(settings).index(anchor) if anchor is not None else len(settings), upd)
(out / "word/settings.xml").write_bytes(etree.tostring(settings, xml_declaration=True, encoding="UTF-8", standalone=True))

# 3. Voetnoten: alleen de scheidingslijnen (met w:type); de app voegt de rest toe
fn = etree.fromstring(read("word/footnotes.xml"))
for f in list(fn):
    if f.get(w("type")) is None:
        fn.remove(f)
(out / "word/footnotes.xml").write_bytes(etree.tostring(fn, xml_declaration=True, encoding="UTF-8", standalone=True))

# 4. Voorblad (eerste elementen tot de kop Abbreviations) en sectie-instellingen
doc = etree.fromstring(read("word/document.xml"))
body = doc.find(w("body"))
els = list(body)
stop = next(i for i, e in enumerate(els) if "".join(t.text or "" for t in e.iter(w("t"))).strip() == "Abbreviations")
cover = els[:stop]
used = set()
for e in cover:
    # samengestelde velden (MERGEFIELD) vervangen door {{Veldnaam}}
    for r in list(e.iter(w("r"))):
        if r.find(w("fldChar")) is not None or r.find(w("instrText")) is not None:
            r.getparent().remove(r)
    for t in e.iter(w("t")):
        if t.text:
            t.text = re.sub(r"«([A-Za-z_]+)»", r"{{\1}}", t.text)
    for x in e.iter():
        for k, v in x.attrib.items():
            if k.startswith(f"{{{R}}}") and v in rels:
                used.add(v)
    for c in e.iter(w("commentRangeStart"), w("commentRangeEnd"), w("commentReference")):
        c.getparent().remove(c)
sect = els[-1]
assert sect.tag == w("sectPr")
for x in sect.iter():
    for k, v in x.attrib.items():
        if k.startswith(f"{{{R}}}") and v in rels:
            used.add(v)

ns = " ".join(f'xmlns:{p}="{u}"' for p, u in doc.nsmap.items() if p)
frag = lambda els: "".join(etree.tostring(e, encoding="unicode") for e in els)
# Alleen de namespaces van de root weghalen; inline declaraties (a:, pic:, a14:) blijven staan
root_ns = {p for p in doc.nsmap if p}
strip_ns = lambda s: re.sub(r' xmlns:(\w+)="[^"]+"', lambda m: "" if m.group(1) in root_ns else m.group(0), s)
(out / "word/cover.xml").write_text(strip_ns(frag(cover)), encoding="utf-8")
(out / "word/sectPr.xml").write_text(strip_ns(frag([sect])), encoding="utf-8")
# Kop van document.xml (alle namespaces van het sjabloon)
root_open = etree.tostring(doc, encoding="unicode").split(">", 1)[0] + ">"
(out / "word/document-open.xml").write_text(root_open, encoding="utf-8")

# Relaties die het voorblad en de sectie nodig hebben, plus vaste onderdelen
keep = {"styles", "numbering", "settings", "fontTable", "webSettings", "theme", "footnotes", "endnotes"}
new_rels = etree.Element(doc_rels.tag, nsmap=doc_rels.nsmap)
for r in doc_rels:
    kind = r.get("Type").rsplit("/", 1)[1]
    if r.get("Id") in used or kind in keep:
        if r.get("TargetMode") == "External":
            continue
        new_rels.append(r)
        if kind == "image":
            (out / "word" / r.get("Target")).write_bytes(read("word/" + r.get("Target")))
(out / "word/_rels/document.xml.rels").write_bytes(etree.tostring(new_rels, xml_declaration=True, encoding="UTF-8", standalone=True))
print("voorblad:", stop, "elementen; relaties:", sorted(r.get("Id") + ":" + r.get("Target") for r in new_rels))
