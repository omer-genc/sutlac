import { Extension } from "@tiptap/core";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { common, createLowlight } from "lowlight";

// Kod blokları: dilli bloklar lowlight (highlight.js'in yaygın dilleri) ile renklendirilir,
// dili `mermaid` olan blok diyagram olarak çizilir. Markdown tarafı değişmez; düğümün adı
// `codeBlock` kaldığı için tiptap-markdown onu yine ```dil bloğu olarak okur ve yazar.
//
// Mermaid bloğu: editör odaktayken imleç içindeyse kaynak ve canlı önizleme, aksi halde
// yalnız diyagram görünür; tıklamak ya da ok tuşlarıyla girmek kaynağı açar. Mermaid büyük
// bir kütüphane; ilk mermaid bloğu ekrana geldiğinde ayrı parça olarak indirilir
// (build.ts: splitting).

// Tiptap eklentisi dili tanınmayan blokta (dilsiz, `mermaid`, yazım hatası) highlightAuto'ya
// düşer: her değişiklikte bütün dilleri dener ve tahminle renklendirir. Yalnız tanınan dil
// renklendirilsin diye o yol boş sonuç döner.
const lowlight = { ...createLowlight(common), highlightAuto: () => ({ type: "root" as const, children: [] }) };

const isMermaid = (node: PMNode | null | undefined) =>
  node?.type.name === "codeBlock" && String(node.attrs.language ?? "").toLowerCase() === "mermaid";

const isDark = () => document.documentElement.classList.contains("dark");

type Mermaid = typeof import("mermaid").default;
let mermaidLoad: Promise<Mermaid> | null = null;
// Başarısız yükleme (ör. sürüm değişince eski parça adı 404) önbellekte kalmaz; sonraki çizim yeniden dener.
const loadMermaid = () =>
  (mermaidLoad ??= import("mermaid").then(
    (m) => m.default,
    (err: unknown) => {
      mermaidLoad = null;
      throw err;
    },
  ));

let seq = 0;

/** Kaynağı SVG'ye çevirir; geçersiz kaynakta mermaid'in hatasını fırlatır. */
async function renderMermaid(source: string, dark: boolean): Promise<string> {
  const mermaid = await loadMermaid();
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
// dekorasyonlardan okur (seçim değişimi tek başına görünüme ulaşmaz). Yalnız odaktaki
// düzenlenebilir editörde: açılıştaki seçim belge başında durur, odak gidince de kalır;
// salt okunur görünümde ise hiç odak olmaz.
const editingKey = new PluginKey<boolean>("mermaidEditing");

function editingDecorations(state: EditorState) {
  if (!editingKey.getState(state)) return null;
  const { $from, $to } = state.selection;
  if (!isMermaid($from.parent) || !$from.sameParent($to)) return null;
  const pos = $from.before();
  return DecorationSet.create(state.doc, [Decoration.node(pos, pos + $from.parent.nodeSize, {}, { mermaidEditing: true })]);
}

const ARROWS: Record<string, "up" | "down" | "left" | "right"> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

/**
 * Kapalı mermaid bloğunun kaynağı gizlidir ve tarayıcı imleci gizli öğeye koyamaz; ok tuşu
 * bloğun hemen önünden/arkasından basıldığında imleç kaynağın içine elle konur.
 */
function enterMermaid(view: EditorView, e: KeyboardEvent): boolean {
  const dir = ARROWS[e.key];
  if (!dir || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return false;
  const { state } = view;
  const { $head, empty } = state.selection;
  if (!empty || !view.endOfTextblock(dir)) return false;
  const forward = dir === "down" || dir === "right";
  // Bulunulan blokta komşu yoksa bir üst düzeye çıkılır (listenin son maddesi gibi).
  for (let d = $head.depth; d > 0; d--) {
    const at = forward ? $head.after(d) : $head.before(d);
    const $at = state.doc.resolve(at);
    const next = forward ? $at.nodeAfter : $at.nodeBefore;
    if (!next) continue;
    if (!isMermaid(next)) return false;
    const inside = forward ? at + 1 : at - 1;
    view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, inside)).scrollIntoView());
    return true;
  }
  return false;
}

const MermaidEditing = Extension.create({
  name: "mermaidEditing",
  addProseMirrorPlugins() {
    return [
      new Plugin<boolean>({
        key: editingKey,
        state: {
          init: () => false,
          apply: (tr, focused) => (tr.getMeta(editingKey) as boolean | undefined) ?? focused,
        },
        props: {
          decorations: editingDecorations,
          handleKeyDown: enterMermaid,
          handleDOMEvents: {
            focus(view) {
              if (view.editable && !editingKey.getState(view.state)) view.dispatch(view.state.tr.setMeta(editingKey, true));
              return false;
            },
            blur(view) {
              if (editingKey.getState(view.state)) view.dispatch(view.state.tr.setMeta(editingKey, false));
              return false;
            },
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
  private dark = isDark();
  private visible = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private themeObserver: MutationObserver;
  private visibility: IntersectionObserver | null = null;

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
    // Tema değişince (yalnız `dark` sınıfı) diyagram yeni renklerle yeniden çizilir.
    this.themeObserver = new MutationObserver(() => {
      if (isDark() === this.dark) return;
      this.dark = isDark();
      this.rendered = null;
      this.schedule(0);
    });
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    // Çizim blok ekrana yaklaşınca başlar: sayfaya bağlanmamış görünüm (testler) hiç çizilmez,
    // aşağıda kalan diyagram için mermaid boşuna indirilmez.
    if (typeof IntersectionObserver !== "undefined") {
      this.visibility = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          this.visible = true;
          this.visibility?.disconnect();
          this.schedule(0);
        },
        { rootMargin: "300px" },
      );
      this.visibility.observe(this.dom);
    }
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
    if (!this.visible || !this.dom.isConnected) return;
    const source = this.node.textContent;
    if (source === this.rendered) return;
    this.rendered = source;
    if (!source.trim()) {
      this.preview.replaceChildren(Object.assign(document.createElement("div"), { className: "mermaid-empty", textContent: "Empty diagram" }));
      return;
    }
    try {
      const svg = await renderMermaid(source, this.dark);
      if (this.rendered !== source) return; // bu arada kaynak ya da tema değişti
      this.preview.innerHTML = svg;
    } catch (err) {
      if (this.rendered !== source) return;
      const msg = (err instanceof Error ? err.message : String(err)).trim();
      this.preview.replaceChildren(Object.assign(document.createElement("pre"), { className: "mermaid-error", textContent: msg }));
      // Yükleme hatasında aynı kaynak sonra yeniden denenebilsin.
      this.rendered = null;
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
    this.visibility?.disconnect();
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
