// Esquema do editor de texto rico das notas (TipTap). Os nomes de nós e marcas são os do JSON de
// `markdownToDoc`/`docToMarkdown` (@glife/domain/notes); os atributos de origem (`prefix`, `open`, `close`, `raw`)
// não aparecem: só guardam como o markdown estava escrito, para gravar de volta igual.
import { wikilinkFromText } from '@glife/domain/notes';
import { Extension, Mark, Node, markInputRule, markPasteRule, nodeInputRule, nodePasteRule, type Extensions } from '@tiptap/core';
import { Code } from '@tiptap/extension-code';
import { Placeholder } from '@tiptap/extensions';
import { Plugin } from '@tiptap/pm/state';
import { StarterKit } from '@tiptap/starter-kit';

export interface WikilinkAttrs {
  type: string;
  ref: string;
  label: string | null;
  raw: string | null;
}

export interface NoteExtensionsOptions {
  placeholder: string;
  /** limite do markdown gravado: a edição que passaria dele não entra */
  maxLength: number;
  /** markdown do documento (para conferir o limite) */
  toMarkdown(doc: unknown): string;
  /** texto do chip de um link (título do item, rótulo ou referência) */
  label(attrs: WikilinkAttrs): string;
  /** tocar no chip */
  open(attrs: WikilinkAttrs): void;
}

/** Atributos que só guardam a escrita original (não vão para a tela). */
const SourceAttrs = Extension.create({
  name: 'sourceAttrs',
  addGlobalAttributes() {
    const hidden = { default: null, rendered: false };
    return [
      { types: ['heading'], attributes: { prefix: hidden } },
      { types: ['listItem'], attributes: { prefix: hidden } },
      { types: ['codeBlock'], attributes: { open: hidden, close: hidden } },
    ];
  },
});

/** Marca-texto nas cores da Bíblia (o nome da cor fica no atributo; a cor vem do tema por classe). */
export const Highlight = Mark.create({
  name: 'highlight',
  addAttributes() {
    return {
      color: {
        default: 'yellow',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-color') ?? 'yellow',
        renderHTML: (attrs: { color?: string }) => ({ 'data-color': attrs.color, class: `hl hl-${attrs.color ?? 'yellow'}` }),
      },
    };
  },
  parseHTML() {
    return [{ tag: 'mark' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['mark', HTMLAttributes, 0];
  },
  addInputRules() {
    return [markInputRule({ find: /(?:^|\s)(==(?!\s+==)([^=]+)==(?!\s+==))$/, type: this.type })];
  },
  addPasteRules() {
    return [markPasteRule({ find: /(?:^|\s)(==(?!\s+==)([^=]+)==(?!\s+==))/g, type: this.type })];
  },
});

// Sem grupo de captura: com grupo, a regra de digitação troca só o grupo (sobrariam os colchetes em volta do chip).
// O conteúdo tem de ter alguma letra (`[[ ]]` fica texto).
export const LINK_INPUT = /\[\[(?=[^[\]\n]*[^[\]\s])[^[\]\n]+?\]\]$/;
const LINK_PASTE = /\[\[(?=[^[\]\n]*[^[\]\s])[^[\]\n]+?\]\]/g;

function linkAttrsOf(text: string): WikilinkAttrs | null {
  const node = wikilinkFromText(text);
  return node ? (node.attrs as unknown as WikilinkAttrs) : null;
}

/** Link `[[tipo:ref]]` como chip atômico: o cursor passa por ele como por uma letra. */
function wikilink(opts: Pick<NoteExtensionsOptions, 'label' | 'open'>) {
  return Node.create({
    name: 'wikilink',
    group: 'inline',
    inline: true,
    atom: true,
    selectable: false,
    addAttributes() {
      const attr = (name: string) => ({ default: null, parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`), renderHTML: () => ({}) });
      return { type: attr('type'), ref: attr('ref'), label: attr('label'), raw: attr('raw') };
    },
    parseHTML() {
      return [{ tag: 'span[data-wikilink]' }];
    },
    renderHTML({ node }) {
      const a = node.attrs as WikilinkAttrs;
      const data = { 'data-wikilink': '', 'data-type': a.type, 'data-ref': a.ref, ...(a.label ? { 'data-label': a.label } : {}), ...(a.raw ? { 'data-raw': a.raw } : {}) };
      return ['span', { ...data, class: 'chip' }, opts.label(a)];
    },
    renderText({ node }) {
      return opts.label(node.attrs as WikilinkAttrs);
    },
    addNodeView() {
      return ({ node }) => {
        const a = node.attrs as WikilinkAttrs;
        const dom = document.createElement('span');
        dom.className = 'chip';
        dom.dataset.wikilink = '';
        dom.dataset.type = a.type;
        dom.dataset.ref = a.ref;
        if (a.label) dom.dataset.label = a.label;
        dom.textContent = opts.label(a);
        dom.setAttribute('role', 'link');
        dom.contentEditable = 'false';
        dom.addEventListener('mousedown', (event) => {
          event.preventDefault();
          opts.open(a);
        });
        return { dom, ignoreMutation: () => true };
      };
    },
    addInputRules() {
      return [nodeInputRule({ find: LINK_INPUT, type: this.type, getAttributes: (m) => linkAttrsOf(m[0]) ?? {} })];
    },
    addPasteRules() {
      return [nodePasteRule({ find: LINK_PASTE, type: this.type, getAttributes: (m) => linkAttrsOf(m[0]) ?? {} })];
    },
  });
}

/** A edição que deixaria o markdown maior que o limite não entra (apagar sempre entra). */
function maxLength(opts: Pick<NoteExtensionsOptions, 'maxLength' | 'toMarkdown'>) {
  return Extension.create({
    name: 'noteMaxLength',
    addProseMirrorPlugins() {
      return [
        new Plugin({
          filterTransaction: (tr, state) => {
            if (!tr.docChanged || tr.doc.content.size <= state.doc.content.size) return true;
            // Conta só quando pode chegar perto (converter a cada tecla numa nota curta é desperdício).
            if (tr.doc.content.size * 50 < opts.maxLength) return true;
            return opts.toMarkdown(tr.doc.toJSON()).length <= opts.maxLength;
          },
        }),
      ];
    },
  });
}

/** Extensões do editor de notas: o que o markdown das notas sabe guardar, nada além. */
export function noteExtensions(opts: NoteExtensionsOptions): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      // Sem equivalente no markdown das notas (ou que mudaria o texto sozinho).
      orderedList: false,
      horizontalRule: false,
      link: false,
      trailingNode: false,
      dropcursor: false,
      code: false,
    }),
    // Código pode estar dentro de negrito, marca-texto… (`**a `b` c**` é válido no markdown das notas).
    Code.extend({ excludes: '' }),
    SourceAttrs,
    Highlight,
    wikilink(opts),
    maxLength(opts),
    Placeholder.configure({ placeholder: opts.placeholder }),
  ];
}
