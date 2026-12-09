// Extensões do CodeMirror para o corpo da nota: esconde as marcações (atômicas: o cursor pula por cima), desenha links
// como chips com título, apaga a letra visível em vez da marcação escondida e copia texto limpo. As regras de onde
// fica cada marcação vêm de `previewPieces` (@glife/domain/links), as mesmas da cópia e dos testes.
import { findClusterBreak, StateEffect, StateField, type EditorState, type Extension, type Range } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view';
import { markdownToPlain, previewPieces, type PreviewLink, type PreviewPiece } from '@glife/domain/links';

/** `tipo:ref` → título, resolvido pelo app (notas, Bíblia, eventos…). */
export type LinkTitles = Record<string, string>;

export const setTitles = StateEffect.define<LinkTitles>();

export const titlesField = StateField.define<LinkTitles>({
  create: () => ({}),
  update: (value, tr) => tr.effects.reduce((v, e) => (e.is(setTitles) ? e.value : v), value),
});

const UUID_RE = /^[0-9a-f]{8}-/i;

export function linkLabel(link: PreviewLink, titles: LinkTitles): string {
  if (link.label) return link.label;
  const title = titles[`${link.type}:${link.ref}`];
  if (title) return title;
  if (link.type === 'note_title' || link.type === 'bible') return link.ref;
  return UUID_RE.test(link.ref) ? 'Item não encontrado' : link.ref;
}

class LinkWidget extends WidgetType {
  constructor(readonly label: string, readonly link: PreviewLink) { super(); }
  eq(other: LinkWidget) { return other.label === this.label && other.link.type === this.link.type && other.link.ref === this.link.ref; }
  toDOM() {
    const span = document.createElement('span');
    span.className = 'cm-chip';
    span.dataset.type = this.link.type;
    span.dataset.ref = this.link.ref;
    span.textContent = this.label;
    span.setAttribute('role', 'link');
    return span;
  }
  ignoreEvent() { return false; }
}

class BulletWidget extends WidgetType {
  eq() { return true; }
  toDOM() {
    const span = document.createElement('span');
    span.className = 'cm-bullet';
    span.textContent = '•';
    return span;
  }
}
const BULLET = new BulletWidget();

interface Preview { pieces: PreviewPiece[]; deco: DecorationSet; atomic: DecorationSet }

function build(state: EditorState): Preview {
  const text = state.doc.toString();
  const titles = state.field(titlesField);
  const pieces = previewPieces(text);
  const deco: Range<Decoration>[] = [];
  const atomic: Range<Decoration>[] = [];
  const atom = Decoration.mark({});
  for (const p of pieces) {
    if (p.kind === 'line') {
      const line = state.doc.lineAt(p.from);
      const fence = p.style === 'codeblock' && pieces.some((h) => h.kind === 'hide' && h.from === line.from && h.to === line.to && h.to > h.from);
      deco.push(Decoration.line({ class: `cm-${p.style}${fence ? ' cm-fence' : ''}` }).range(p.from));
    } else if (p.kind === 'hide') {
      if (p.to > p.from) { deco.push(Decoration.replace({}).range(p.from, p.to)); atomic.push(atom.range(p.from, p.to)); }
    } else if (p.kind === 'link' && p.link) {
      deco.push(Decoration.replace({ widget: new LinkWidget(linkLabel(p.link, titles), p.link) }).range(p.from, p.to));
      atomic.push(atom.range(p.from, p.to));
    } else if (p.kind === 'bullet') {
      deco.push(Decoration.replace({ widget: BULLET }).range(p.from, p.to));
      atomic.push(atom.range(p.from, p.to));
    } else if (p.to > p.from) {
      const cls = p.style === 'highlight' ? `cm-highlight cm-hl-${p.color ?? 'yellow'}` : `cm-${p.style}`;
      deco.push(Decoration.mark({ class: cls }).range(p.from, p.to));
    }
  }
  return { pieces, deco: Decoration.set(deco, true), atomic: Decoration.set(atomic, true) };
}

export const previewField = StateField.define<Preview>({
  create: build,
  update: (value, tr) => (tr.docChanged || tr.effects.some((e) => e.is(setTitles)) ? build(tr.state) : value),
  provide: (f) => [EditorView.decorations.from(f, (v) => v.deco), EditorView.atomicRanges.of((view) => view.state.field(f).atomic)],
});

/**
 * Apagar logo depois de uma marcação escondida apaga a última letra visível (não a marcação). Se era a única letra do
 * trecho formatado, o trecho sai inteiro (não sobra `****` à vista).
 */
export function smartBackspace(view: EditorView): boolean {
  const sel = view.state.selection.main;
  if (!sel.empty) return false;
  const { pieces } = view.state.field(previewField);
  let pos = sel.head;
  for (let moved = true; moved;) {
    moved = false;
    for (const p of pieces) if (p.kind === 'hide' && p.to === pos && p.from < p.to) { pos = p.from; moved = true; }
  }
  if (pos === sel.head) return false;
  const line = view.state.doc.lineAt(pos);
  if (pos <= line.from) return false;
  if (pieces.some((p) => (p.kind === 'link' || p.kind === 'bullet') && p.to === pos)) return false;
  const from = line.from + findClusterBreak(line.text, pos - line.from, false);
  const only = pieces.find((p) => p.kind === 'style' && p.from === from && p.to === pos);
  if (only) {
    const open = pieces.find((p) => p.kind === 'hide' && p.to === only.from);
    const close = pieces.find((p) => p.kind === 'hide' && p.from === only.to);
    if (open && close) {
      view.dispatch({ changes: { from: open.from, to: close.to }, selection: { anchor: open.from }, userEvent: 'delete.backward', scrollIntoView: true });
      return true;
    }
  }
  view.dispatch({ changes: { from, to: pos }, selection: { anchor: sel.head - (pos - from) }, userEvent: 'delete.backward', scrollIntoView: true });
  return true;
}

/** Copiar à mão leva o texto limpo (links pelo título). */
export const plainClipboard: Extension = EditorView.clipboardOutputFilter.of((text, state) => {
  const titles = state.field(titlesField);
  return markdownToPlain(text, (type, ref) => titles[`${type}:${ref}`]);
});

export const livePreview: Extension = previewField;
