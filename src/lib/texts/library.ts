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

export function isKnownTemplate(key: string): boolean {
  return TEMPLATE_BY_KEY.has(key);
}
