/**
 * Opgemaakte tekst wordt opgeslagen als TipTap/ProseMirror-JSON. Alleen deze
 * elementen zijn toegestaan; de opmaak (lettertype, kleur) komt in Word uit de
 * huisstijl.
 */
export type Mark = { type: "bold" | "italic" | "underline" };
export type TextNode = { type: "text"; text: string; marks?: Mark[] };
export type HardBreak = { type: "hardBreak" };
/** Voetnoot: in Word een echte voetnoot, in de app een genummerd merkteken. */
export type Footnote = { type: "footnote"; attrs: { text: string } };
export type Inline = TextNode | HardBreak | Footnote;
export type Paragraph = { type: "paragraph"; content?: Inline[] };
export type Heading = { type: "heading"; attrs: { level: 3 | 4 }; content?: Inline[] };
export type ListItem = { type: "listItem"; content: (Paragraph | BulletList | OrderedList)[] };
export type BulletList = { type: "bulletList"; content: ListItem[] };
export type OrderedList = { type: "orderedList"; attrs?: { start?: number }; content: ListItem[] };
export type Block = Paragraph | Heading | BulletList | OrderedList;
export type RichDoc = { type: "doc"; content: Block[] };

export const EMPTY_DOC: RichDoc = { type: "doc", content: [{ type: "paragraph" }] };

function inline(s: string): Inline[] {
  // **vet**, *cursief* en [^voetnoottekst]
  const out: Inline[] = [];
  const re = /(\[\^[^\]]+\]|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last = 0;
  for (const m of s.matchAll(re)) {
    if (m.index! > last) out.push({ type: "text", text: s.slice(last, m.index) });
    const tok = m[0];
    if (tok.startsWith("[^")) out.push({ type: "footnote", attrs: { text: tok.slice(2, -1).trim() } });
    else if (tok.startsWith("**")) out.push({ type: "text", text: tok.slice(2, -2), marks: [{ type: "bold" }] });
    else out.push({ type: "text", text: tok.slice(1, -1), marks: [{ type: "italic" }] });
    last = m.index! + tok.length;
  }
  if (last < s.length) out.push({ type: "text", text: s.slice(last) });
  return out.filter((n) => n.type !== "text" || n.text.length > 0);
}

/**
 * Eenvoudige opmaaktaal voor standaardteksten in de code:
 * lege regel = nieuwe alinea, "- " = opsomming, "1. " = genummerd,
 * "### " = subkop, "#### " = kleinere subkop, [^tekst] = voetnoot, **vet**, *cursief*.
 */
export function fromMarkup(src: string): RichDoc {
  const blocks: Block[] = [];
  const chunks = src.trim().split(/\n\s*\n/);
  for (const chunk of chunks) {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.every((l) => l.startsWith("- "))) {
      blocks.push({ type: "bulletList", content: lines.map((l) => ({ type: "listItem", content: [{ type: "paragraph", content: inline(l.slice(2)) }] })) });
    } else if (lines.every((l) => /^\d+\.\s/.test(l))) {
      blocks.push({ type: "orderedList", content: lines.map((l) => ({ type: "listItem", content: [{ type: "paragraph", content: inline(l.replace(/^\d+\.\s/, "")) }] })) });
    } else if (lines.length === 1 && lines[0].startsWith("#### ")) {
      blocks.push({ type: "heading", attrs: { level: 4 }, content: inline(lines[0].slice(5)) });
    } else if (lines.length === 1 && lines[0].startsWith("### ")) {
      blocks.push({ type: "heading", attrs: { level: 3 }, content: inline(lines[0].slice(4)) });
    } else {
      blocks.push({ type: "paragraph", content: inline(lines.join(" ")) });
    }
  }
  return { type: "doc", content: blocks.length ? blocks : EMPTY_DOC.content };
}

/** Platte tekst (voor vergelijken, zoeken en tests). */
export function toPlain(doc: RichDoc | { content?: unknown[] } | null | undefined): string {
  const walk = (n: unknown): string => {
    if (!n || typeof n !== "object") return "";
    const o = n as { type?: string; text?: string; content?: unknown[] };
    if (o.type === "text") return o.text ?? "";
    if (o.type === "hardBreak") return "\n";
    if (o.type === "footnote") return "";
    const inner = (o.content ?? []).map(walk).join(o.type === "doc" || o.type?.endsWith("List") ? "\n" : "");
    return o.type === "listItem" ? `• ${inner}` : inner;
  };
  return walk(doc).trim();
}

export function isEmptyDoc(doc: RichDoc | null | undefined): boolean {
  return toPlain(doc).length === 0;
}

/** Invulvelden {naam} vervangen; onbekende velden blijven zichtbaar staan. */
export function fillPlaceholders(doc: RichDoc, values: Record<string, string | null | undefined>): RichDoc {
  const map = (n: unknown): unknown => {
    if (!n || typeof n !== "object") return n;
    const o = n as Record<string, unknown>;
    const fill = (t: string) => t.replace(/\{([a-z_]+)\}/g, (m, k: string) => values[k] ?? m);
    if (o.type === "text" && typeof o.text === "string") return { ...o, text: fill(o.text) };
    if (o.type === "footnote") return { ...o, attrs: { text: fill(String((o.attrs as { text?: string } | undefined)?.text ?? "")) } };
    if (Array.isArray(o.content)) return { ...o, content: o.content.map(map) };
    return o;
  };
  return map(doc) as RichDoc;
}

export const PLACEHOLDERS: Record<string, string> = {
  klantnaam: "Naam van de groep in de local file (Name total group covered)",
  afkorting: "Afkorting daarvan",
  groep: "Naam MNE-groep",
  boekjaar: "Boekjaar van het dossier",
  transactie: "Naam van de transactie (alleen in transactieteksten)",
  transactienummer: "Nummer van de transactie (alleen in transactieteksten)",
  beleid: "Toegepast TP-beleid uit de sheet (alleen in transactieteksten)",
  verkoper: "Verkoper/dienstverlener van de transactie uit de sheet (alleen in transactieteksten)",
  koper: "Koper/afnemer van de transactie uit de sheet (alleen in transactieteksten)",
  land: "Land van de local file uit de sheet",
};

/** Controleert dat een document alleen toegestane elementen bevat (invoer uit de browser). */
export function sanitizeDoc(input: unknown): RichDoc | null {
  const okMarks = new Set(["bold", "italic", "underline"]);
  const cleanInline = (n: unknown): Inline | null => {
    if (!n || typeof n !== "object") return null;
    const o = n as Record<string, unknown>;
    if (o.type === "hardBreak") return { type: "hardBreak" };
    if (o.type === "footnote") {
      const text = String((o.attrs as { text?: unknown } | undefined)?.text ?? "").trim().slice(0, 2000);
      return text ? { type: "footnote", attrs: { text } } : null;
    }
    if (o.type !== "text" || typeof o.text !== "string") return null;
    const marks = Array.isArray(o.marks)
      ? (o.marks as { type?: string }[]).filter((m) => m && okMarks.has(String(m.type))).map((m) => ({ type: m.type as Mark["type"] }))
      : [];
    return marks.length ? { type: "text", text: o.text.slice(0, 20000), marks } : { type: "text", text: o.text.slice(0, 20000) };
  };
  const inl = (c: unknown) => (Array.isArray(c) ? c.map(cleanInline).filter((x): x is Inline => x !== null) : []);
  const cleanBlock = (n: unknown, depth: number): Block | null => {
    if (!n || typeof n !== "object" || depth > 6) return null;
    const o = n as Record<string, unknown>;
    if (o.type === "paragraph") return { type: "paragraph", content: inl(o.content) };
    if (o.type === "heading") {
      const level = (o.attrs as { level?: number } | undefined)?.level === 4 ? 4 : 3;
      return { type: "heading", attrs: { level }, content: inl(o.content) };
    }
    if (o.type === "bulletList" || o.type === "orderedList") {
      const items = (Array.isArray(o.content) ? o.content : [])
        .map((li) => {
          const l = li as Record<string, unknown>;
          if (!l || l.type !== "listItem") return null;
          const content = (Array.isArray(l.content) ? l.content : [])
            .map((b) => cleanBlock(b, depth + 1))
            .filter((b): b is Paragraph | BulletList | OrderedList => !!b && b.type !== "heading");
          return { type: "listItem" as const, content: content.length ? content : [{ type: "paragraph" as const }] };
        })
        .filter((x): x is ListItem => x !== null);
      return o.type === "bulletList" ? { type: "bulletList", content: items } : { type: "orderedList", content: items };
    }
    return null;
  };
  if (!input || typeof input !== "object" || (input as { type?: string }).type !== "doc") return null;
  const content = ((input as { content?: unknown[] }).content ?? []).map((b) => cleanBlock(b, 0)).filter((b): b is Block => b !== null);
  if (JSON.stringify(content).length > 500_000) return null;
  return { type: "doc", content: content.length ? content : EMPTY_DOC.content };
}
