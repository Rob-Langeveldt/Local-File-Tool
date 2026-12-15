import type { TableModel } from "@/lib/texts/tables";

export type TableItem = { table: TableModel } | { figure: string; caption?: string };

/** Voorbeeld van een tabel zoals die in het Word-rapport komt (huisstijlkleur petrol). */
export function TableView({ item }: { item: TableItem }) {
  if ("figure" in item) {
    return (
      <figure className="rounded border border-dashed border-petrol/50 bg-petrol-light/40 px-4 py-6 text-center text-sm text-petrol">
        {item.figure}
        {item.caption ? <figcaption className="mt-1 text-xs italic text-gray-600">{item.caption}</figcaption> : null}
      </figure>
    );
  }
  const t = item.table;
  const num = new Set(t.numeric ?? []);
  const bold = new Set(t.boldRows ?? []);
  const cols = Math.max(t.head.length, ...t.rows.map((r) => r.length), 1);
  return (
    <figure className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr>
            <th colSpan={cols} className="bg-petrol px-2 py-1.5 text-left text-sm font-semibold text-white">{t.title}</th>
          </tr>
          {t.head.length ? (
            <tr>
              {t.head.map((h, i) => (
                <th key={i} className={`border-b-2 border-petrol px-2 py-1 font-semibold text-petrol ${num.has(i) ? "text-right" : "text-left"}`}>{h}</th>
              ))}
            </tr>
          ) : null}
        </thead>
        <tbody>
          {t.note ? (
            <tr><td colSpan={cols} className="px-2 py-2 italic">{t.note}</td></tr>
          ) : t.rows.length === 0 ? (
            <tr><td colSpan={cols} className="px-2 py-2 italic text-gray-500">Geen gegevens in de client data sheet.</td></tr>
          ) : (
            t.rows.map((r, i) => (
              <tr key={i} className={`border-b border-gray-200 ${bold.has(i) ? "font-semibold" : ""}`}>
                {r.map((c, j) => (
                  <td key={j} className={`px-2 py-1 align-top ${num.has(j) ? "text-right tabular-nums" : ""} ${!t.head.length && j === 0 ? "text-petrol" : ""}`}>{c}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
      {t.caption ? <figcaption className="mt-1 text-xs italic text-gray-600">{t.caption}</figcaption> : null}
    </figure>
  );
}
