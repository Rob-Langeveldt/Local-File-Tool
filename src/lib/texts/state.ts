/**
 * Toestand van één sectie in een dossier: welke tekst er staat en welke
 * meldingen erbij horen. Puur (geen database), zodat het te testen is.
 */
import { sanitizeDoc, EMPTY_DOC, type RichDoc } from "./richtext";
import { docHash, type LibraryEntry } from "./library";
import type { SectionDef } from "./sections";

export type TextStatus = "concept" | "overgenomen" | "beoordeeld";

/** Wat in dossier_texts.content staat. */
export type StoredText = { doc: RichDoc; templateKey?: string; templateHash?: string; basis?: string };

export type TextRow = { section_key: string; content: unknown; status: TextStatus; version: number; updated_at: string; carried_from: string | null };

export type SectionState = {
  def: SectionDef;
  doc: RichDoc;
  /** Nog niet in het dossier vastgelegd (alleen te zien, nog niets bewaard). */
  stored: boolean;
  status: TextStatus | null;
  version: number;
  updatedAt: string | null;
  /** S/R: dossiertekst wijkt af van de standaardtekst waarop hij is gebaseerd. */
  differs: boolean;
  /** S/R: de bibliotheek heeft inmiddels een andere standaardtekst. */
  newerStandard: boolean;
  /** R: de keuze in de sheet is veranderd sinds de regeltekst is overgenomen. */
  basisChanged: boolean;
  /** Bibliotheektekst is nog concept (niet door Rob beoordeeld). */
  draftTemplate: boolean;
  /** De tekst komt uit de client data sheet (toelichting in tabblad General). */
  generated: boolean;
};

export function readStored(content: unknown): StoredText {
  const c = (content ?? {}) as Partial<StoredText>;
  return {
    doc: sanitizeDoc(c.doc) ?? EMPTY_DOC,
    templateKey: typeof c.templateKey === "string" ? c.templateKey : undefined,
    templateHash: typeof c.templateHash === "string" ? c.templateHash : undefined,
    basis: typeof c.basis === "string" ? c.basis : undefined,
  };
}

/** Nieuwe opgeslagen tekst op basis van de bibliotheek. */
export function fromLibrary(def: SectionDef, lib: LibraryEntry): StoredText {
  return { doc: lib.doc, templateKey: lib.key, templateHash: lib.hash, ...(def.basis ? { basis: def.basis } : {}) };
}

export function sectionState(def: SectionDef, row: TextRow | undefined, library: Map<string, LibraryEntry>): SectionState {
  const lib = def.templateKey ? library.get(def.templateKey) : undefined;
  if (!row) {
    return {
      def,
      doc: lib?.doc ?? EMPTY_DOC,
      stored: false,
      status: null,
      version: 0,
      updatedAt: null,
      differs: false,
      newerStandard: false,
      basisChanged: false,
      draftTemplate: !!lib?.draft,
      generated: !!lib?.generated,
    };
  }
  const s = readStored(row.content);
  const sameTemplate = !!lib && s.templateKey === lib.key;
  return {
    def,
    doc: s.doc,
    stored: true,
    status: row.status,
    version: row.version,
    updatedAt: row.updated_at,
    differs: !!s.templateHash && docHash(s.doc) !== s.templateHash,
    newerStandard: sameTemplate && !!s.templateHash && s.templateHash !== lib!.hash,
    basisChanged: def.kind === "R" && (!sameTemplate || (def.basis ?? null) !== (s.basis ?? null)),
    draftTemplate: sameTemplate && !!lib?.draft && !(!!s.templateHash && docHash(s.doc) !== s.templateHash),
    generated: !!lib?.generated,
  };
}
