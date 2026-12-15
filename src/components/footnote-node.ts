import { mergeAttributes, Node } from "@tiptap/core";

/**
 * Voetnoot als klein, niet-bewerkbaar merkteken in de tekst. De voetnoottekst
 * staat in het attribuut; in Word wordt het een echte voetnoot.
 */
export const FootnoteNode = Node.create({
  name: "footnote",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return { text: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "sup[data-footnote]", getAttrs: (el) => ({ text: (el as HTMLElement).getAttribute("title") ?? "" }) }];
  },
  renderHTML({ HTMLAttributes, node }) {
    return [
      "sup",
      mergeAttributes(HTMLAttributes, {
        "data-footnote": "",
        title: node.attrs.text,
        class: "cursor-help rounded bg-petrol-light px-1 font-semibold text-petrol",
      }),
      "vn",
    ];
  },
});
