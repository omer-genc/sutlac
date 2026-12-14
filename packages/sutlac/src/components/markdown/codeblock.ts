import { Extension } from "@tiptap/core";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { common, createLowlight } from "lowlight";

// Kod blokları: dilli bloklar lowlight (highlight.js'in yaygın dilleri) ile renklendirilir,
// dili `mermaid` olan blok diyagram olarak çizilir. Markdown tarafı değişmez; düğümün adı
// `codeBlock` kaldığı için tiptap-markdown onu yine ```dil bloğu olarak okur ve yazar.
//
// Mermaid bloğu: imleç dışındayken yalnız diyagram görünür; tıklamak ya da ok tuşlarıyla
// girmek kaynağı açar, yazarken diyagram altta güncellenir. Mermaid büyük bir kütüphane;
// ancak ilk mermaid bloğu ekrana geldiğinde ayrı parça olarak indirilir (build.ts: splitting).

const lowlight = createLowlight(common);

const isMermaid = (node: PMNode) => node.type.name === "codeBlock" && String(node.attrs.language ?? "").toLowerCase() === "mermaid";

type Mermaid = typeof import("mermaid").default;
let mermaidLoad: Promise<Mermaid> | null = null;
const loadMermaid = () => (mermaidLoad ??= import("mermaid").then((m) => m.default));

let seq = 0;

/** Kaynağı SVG'ye çevirir; geçersiz kaynakta mermaid'in hatasını fırlatır. */
async function renderMermaid(source: string): Promise<string> {
  const mermaid = await loadMermaid();
  const dark = document.documentElement.classList.contains("dark");
  mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "default" });
  const id = `sutlac-mermaid-${++seq}`;
  try {
    return (await mermaid.render(id, source)).svg;
  } finally {
    // Hata halinde mermaid geçici kabını body'de bırakabiliyor.
    document.getElementById(`d${id}`)?.remove();
    document.getElementById(id)?.remove();
  }
}

// İmlecin içinde olduğu mermaid bloğu işaretlenir; düğüm görünümü bunu `update`teki
// dekorasyonlardan okur (seçim değişimi tek başına görünüme ulaşmaz).
const editingKey = new PluginKey("mermaidEditing");
const MermaidEditing = Extension.create({
  name: "mermaidEditing",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: editingKey,
        props: {
          decorations(state) {
            const { $from, $to } = state.selection;
            for (let d = $from.depth; d > 0; d--) {
              const node = $from.node(d);
              if (!isMermaid(node)) continue;
              const pos = $from.before(d);
              if ($to.pos > pos + node.nodeSize) return null;
              return DecorationSet.create(state.doc, [Decoration.node(pos, pos + node.nodeSize, {}, { mermaidEditing: true })]);
            }
            return null;
          },
        },
      }),
    ];
  },
});

class MermaidView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private preview: HTMLElement;
  private node: PMNode;
  private rendered: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private themeObserver: MutationObserver;

  constructor(
    node: PMNode,
    private view: EditorView,
    private getPos: () => number | undefined,
  ) {
    this.node = node;
    this.dom = document.createElement("div");
    this.dom.className = "mermaid-block";
    this.preview = document.createElement("div");
    this.preview.className = "mermaid-preview";
    this.preview.contentEditable = "false";
    this.preview.addEventListener("mousedown", this.onPreviewDown);
    const pre = document.createElement("pre");
    this.contentDOM = document.createElement("code");
    this.contentDOM.className = "language-mermaid";
    pre.append(this.contentDOM);
    this.dom.append(pre, this.preview);
    // Tema değişince diyagram yeni renklerle yeniden çizilir.
    this.themeObserver = new MutationObserver(() => {
      this.rendered = null;
      this.schedule(0);
    });
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    this.schedule(0);
  }

  /** Diyagrama tıklamak kaynağı açar: imleç kaynağın sonuna konur. */
  private onPreviewDown = (e: MouseEvent) => {
    if (!this.view.editable) return;
    e.preventDefault();
    const pos = this.getPos();
    if (pos == null) return;
    const end = pos + this.node.nodeSize - 1;
    this.view.dispatch(this.view.state.tr.setSelection(TextSelection.create(this.view.state.doc, end)));
    this.view.focus();
  };

  private schedule(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.render(), ms);
  }

  private async render() {
    // Editöre bağlı olmayan görünüm (testler, kurulum anı) çizilmez; bağlanınca tekrar denenir.
    if (!this.dom.isConnected) return this.schedule(200);
    const source = this.node.textContent;
    if (source === this.rendered) return;
    this.rendered = source;
    if (!source.trim()) {
      this.preview.replaceChildren(Object.assign(document.createElement("div"), { className: "mermaid-empty", textContent: "Empty diagram" }));
      return;
    }
    try {
      const svg = await renderMermaid(source);
      if (this.rendered !== source) return; // bu arada kaynak değişti
      this.preview.innerHTML = svg;
    } catch (err) {
      if (this.rendered !== source) return;
      const msg = (err instanceof Error ? err.message : String(err)).trim();
      this.preview.replaceChildren(Object.assign(document.createElement("pre"), { className: "mermaid-error", textContent: msg }));
    }
  }

  update(node: PMNode, decorations: readonly Decoration[]) {
    if (!isMermaid(node)) return false;
    const changed = node.textContent !== this.node.textContent;
    this.node = node;
    const editing = decorations.some((d) => (d as Decoration & { spec: { mermaidEditing?: boolean } }).spec.mermaidEditing);
    this.dom.classList.toggle("is-editing", editing);
    if (changed) this.schedule(editing ? 400 : 0);
    return true;
  }

  stopEvent(e: Event) {
    return this.preview.contains(e.target as Node);
  }

  ignoreMutation(m: MutationRecord | { type: "selection"; target: Node }) {
    return this.preview.contains(m.target);
  }

  destroy() {
    clearTimeout(this.timer);
    this.themeObserver.disconnect();
    this.preview.removeEventListener("mousedown", this.onPreviewDown);
  }
}

/** Düz kod bloğu: CodeBlock'un renderHTML'iyle aynı `<pre><code class="language-x">`. */
function plainView(node: PMNode) {
  const dom = document.createElement("pre");
  const contentDOM = document.createElement("code");
  if (node.attrs.language) contentDOM.className = `language-${node.attrs.language}`;
  dom.append(contentDOM);
  return { dom, contentDOM, update: (next: PMNode) => next.type === node.type && next.attrs.language === node.attrs.language };
}

const CodeBlock = CodeBlockLowlight.extend({
  addNodeView() {
    return ({ node, view, getPos }) =>
      isMermaid(node) ? new MermaidView(node, view, getPos as () => number | undefined) : plainView(node);
  },
}).configure({ lowlight, defaultLanguage: null });

export const codeBlockExtensions = [CodeBlock, MermaidEditing];
