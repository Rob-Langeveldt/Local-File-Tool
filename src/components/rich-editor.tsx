"use client";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { RichDoc } from "@/lib/texts/richtext";

/**
 * Teksteditor met alleen de opmaak die in Word wordt overgenomen: vet,
 * cursief, onderstreept, subkoppen, opsommingen en genummerde lijsten.
 * Lettertype en kleur komen uit de huisstijl.
 */
export function RichEditor({ initial, onChange }: { initial: RichDoc; onChange: (doc: RichDoc) => void }) {
  const editor = useEditor({
    immediatelyRender: false,
    // Knoppen tonen of opmaak actief is: daarvoor bij elke wijziging opnieuw tekenen (kleine teksten, dus goedkoop).
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: { levels: [3, 4] },
        code: false,
        codeBlock: false,
        blockquote: false,
        horizontalRule: false,
        strike: false,
        link: false,
      }),
    ],
    content: initial,
    editorProps: {
      attributes: {
        class: "rich min-h-32 rounded-b border border-gray-300 bg-white px-3 py-2 text-sm leading-relaxed focus:border-petrol focus:outline-none",
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getJSON() as RichDoc),
  });

  if (!editor) return <div className="min-h-32 rounded border border-gray-300 bg-gray-50" />;
  const e = editor;
  const s = {
    bold: e.isActive("bold"),
    italic: e.isActive("italic"),
    underline: e.isActive("underline"),
    h3: e.isActive("heading", { level: 3 }),
    h4: e.isActive("heading", { level: 4 }),
    bullet: e.isActive("bulletList"),
    ordered: e.isActive("orderedList"),
    canUndo: e.can().undo(),
    canRedo: e.can().redo(),
  };
  const btn = (active: boolean, label: string, title: string, run: () => void, disabled = false) => (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(ev) => ev.preventDefault()}
      onClick={run}
      className={`min-w-8 rounded px-2 py-1 text-sm disabled:opacity-40 ${active ? "bg-petrol text-white" : "hover:bg-petrol-light"}`}
    >
      {label}
    </button>
  );
  const c = () => editor.chain().focus();
  return (
    <div>
      <div className="flex flex-wrap gap-1 rounded-t border border-b-0 border-gray-300 bg-gray-50 p-1" role="toolbar" aria-label="Opmaak">
        {btn(s.bold, "B", "Vet (Ctrl+B)", () => c().toggleBold().run())}
        {btn(s.italic, "I", "Cursief (Ctrl+I)", () => c().toggleItalic().run())}
        {btn(s.underline, "U", "Onderstreept (Ctrl+U)", () => c().toggleUnderline().run())}
        <span className="mx-1 border-l border-gray-300" />
        {btn(s.h3, "Kop", "Subkop", () => c().toggleHeading({ level: 3 }).run())}
        {btn(s.h4, "Kop 2", "Kleinere subkop", () => c().toggleHeading({ level: 4 }).run())}
        <span className="mx-1 border-l border-gray-300" />
        {btn(s.bullet, "• Lijst", "Opsomming", () => c().toggleBulletList().run())}
        {btn(s.ordered, "1. Lijst", "Genummerde lijst", () => c().toggleOrderedList().run())}
        <span className="mx-1 border-l border-gray-300" />
        {btn(false, "↶", "Ongedaan maken (Ctrl+Z)", () => c().undo().run(), !s.canUndo)}
        {btn(false, "↷", "Opnieuw (Ctrl+Y)", () => c().redo().run(), !s.canRedo)}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
