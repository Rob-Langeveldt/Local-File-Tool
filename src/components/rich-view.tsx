import type { ReactNode } from "react";
import type { Block, Inline, ListItem, RichDoc } from "@/lib/texts/richtext";

/** Alleen-lezen weergave van een opgemaakte tekst. Invulvelden die nog niet gevuld zijn, worden gemarkeerd. */
function inline(n: Inline, i: number): ReactNode {
  if (n.type === "hardBreak") return <br key={i} />;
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

function item(li: ListItem, i: number): ReactNode {
  return <li key={i}>{li.content.map((b, j) => block(b, j))}</li>;
}

function block(b: Block, i: number): ReactNode {
  switch (b.type) {
    case "paragraph":
      return <p key={i}>{(b.content ?? []).map(inline)}</p>;
    case "heading":
      return b.attrs.level === 3
        ? <h3 key={i} className="font-semibold text-petrol">{(b.content ?? []).map(inline)}</h3>
        : <h4 key={i} className="font-semibold italic">{(b.content ?? []).map(inline)}</h4>;
    case "bulletList":
      return <ul key={i} className="list-disc pl-6">{b.content.map(item)}</ul>;
    case "orderedList":
      return <ol key={i} className="list-decimal pl-6">{b.content.map(item)}</ol>;
  }
}

export function RichView({ doc }: { doc: RichDoc }) {
  return <div className="rich flex flex-col gap-2 text-sm leading-relaxed">{doc.content.map(block)}</div>;
}
