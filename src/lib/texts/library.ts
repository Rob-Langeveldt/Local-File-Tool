/**
 * Bibliotheek: ingebouwde teksten uit de code, overschreven door de versies
 * die de superuser in de app opslaat (tabel text_templates).
 */
import { fromMarkup, sanitizeDoc, type RichDoc } from "./richtext";
import { TEMPLATE_BY_KEY, TEMPLATES, type TemplateDef } from "./defaults";

export type TemplateRow = { key: string; content: unknown; version: number; updated_at: string };

export type LibraryEntry = {
  key: string;
  title: string;
  group: string;
  doc: RichDoc;
  builtinDoc: RichDoc;
  /** 0 = ingebouwde tekst, anders versie uit de app. */
  version: number;
  /** Ingebouwde tekst die Rob nog niet heeft beoordeeld. Vervalt zodra hij de tekst opslaat. */
  draft: boolean;
  hash: string;
  updatedAt: string | null;
  /** Tekst komt uit de client data sheet (toelichting in tabblad General), niet uit de bibliotheek. */
  generated?: boolean;
};

/** Korte, stabiele vingerafdruk van een document (FNV-1a, 32 bits). */
export function docHash(doc: RichDoc): string {
  // Eerst normaliseren, zodat dezelfde tekst uit de editor dezelfde vingerafdruk geeft.
  const s = JSON.stringify(sanitizeDoc(doc) ?? doc);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function entry(def: TemplateDef, row: TemplateRow | undefined): LibraryEntry {
  const builtinDoc = fromMarkup(def.markup);
  const stored = row ? sanitizeDoc((row.content as { doc?: unknown } | null)?.doc) : null;
  const doc = stored ?? builtinDoc;
  return {
    key: def.key,
    title: def.title,
    group: def.group,
    doc,
    builtinDoc,
    version: stored ? row!.version : 0,
    draft: !stored && !!def.draft,
    hash: docHash(doc),
    updatedAt: stored ? row!.updated_at : null,
  };
}

export function buildLibrary(rows: TemplateRow[]): Map<string, LibraryEntry> {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  return new Map(TEMPLATES.map((d) => [d.key, entry(d, byKey.get(d.key))]));
}

/** Platte tekst uit de sheet als document: elke regel een alinea. */
export function plainToDoc(text: string): RichDoc {
  const paras = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return paras.length
    ? { type: "doc", content: paras.map((p) => ({ type: "paragraph" as const, content: [{ type: "text" as const, text: p }] })) }
    : { type: "doc", content: [{ type: "paragraph" }] };
}

/** Bibliotheek aangevuld met teksten die uit de sheet komen (per dossier). */
export function withGenerated(library: Map<string, LibraryEntry>, generated: { key: string; title: string; text: string }[]): Map<string, LibraryEntry> {
  if (!generated.length) return library;
  const out = new Map(library);
  for (const g of generated) {
    const doc = plainToDoc(g.text);
    out.set(g.key, { key: g.key, title: g.title, group: "Uit de client data sheet", doc, builtinDoc: doc, version: 0, draft: false, hash: docHash(doc), updatedAt: null, generated: true });
  }
  return out;
}

export function isKnownTemplate(key: string): boolean {
  return TEMPLATE_BY_KEY.has(key);
}
