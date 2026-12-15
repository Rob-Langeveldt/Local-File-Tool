import type { ReactNode } from "react";
import type { Block, Inline, ListItem, RichDoc } from "@/lib/texts/richtext";

/** Alleen-lezen weergave van een opgemaakte tekst. Invulvelden die nog niet gevuld zijn, worden gemarkeerd. */
type Ctx = { notes: string[] };

function inline(ctx: Ctx, n: Inline, i: number): ReactNode {
  if (n.type === "hardBreak") return <br key={i} />;
  if (n.type === "footnote") {
    ctx.notes.push(n.attrs.text);
    return <sup key={i} title={n.attrs.text} className="cursor-help font-semibold text-petrol">{ctx.notes.length}</sup>;
  }
  const parts = n.text.split(/(\{[a-z_]+\})/g);
  let node: ReactNode = parts.map((p, j) =>
    /^\{[a-z_]+\}$/.test(p) ? <mark key={j} className="rounded bg-amber-100 px-0.5 text-amber-900">{p}</mark> : p,
  );
  for (const m of n.marks ?? []) {
    if (m.type === "bold") node = <strong>{node}</strong>;
    else if (m.type === "italic") node = <em>{node}</em>;
    else if (m.type === "underline") node = <u>{node}</u>;
  }
  return <span key={i}>{node}</span>;
}

function item(ctx: Ctx, li: ListItem, i: number): ReactNode {
  return <li key={i}>{li.content.map((b, j) => block(ctx, b, j))}</li>;
}

function block(ctx: Ctx, b: Block, i: number): ReactNode {
  const inl = (n: Inline, j: number) => inline(ctx, n, j);
  const it = (li: ListItem, j: number) => item(ctx, li, j);
  switch (b.type) {
    case "paragraph":
      return <p key={i}>{(b.content ?? []).map(inl)}</p>;
    case "heading":
      return b.attrs.level === 3
        ? <h3 key={i} className="font-semibold text-petrol">{(b.content ?? []).map(inl)}</h3>
        : <h4 key={i} className="font-semibold italic">{(b.content ?? []).map(inl)}</h4>;
    case "bulletList":
      return <ul key={i} className="list-disc pl-6">{b.content.map(it)}</ul>;
    case "orderedList":
      return <ol key={i} className="list-decimal pl-6">{b.content.map(it)}</ol>;
  }
}

export function RichView({ doc }: { doc: RichDoc }) {
  const ctx: Ctx = { notes: [] };
  const body = doc.content.map((b, i) => block(ctx, b, i));
  return (
    <div className="rich flex flex-col gap-2 text-sm leading-relaxed">
      {body}
      {ctx.notes.length ? (
        <ol className="mt-1 list-decimal border-t border-gray-200 pl-5 pt-1 text-xs text-gray-600">
          {ctx.notes.map((t, i) => <li key={i}>{t}</li>)}
        </ol>
      ) : null}
    </div>
  );
}
