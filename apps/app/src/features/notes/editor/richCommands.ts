// Comandos da barra aplicados no editor de texto rico (TipTap) e cópia de trechos como documento. Fora do componente
// DOM para servir também aos testes.
import { docToMarkdown, type RichNode } from '@glife/domain/notes';
import type { Editor } from '@tiptap/core';
import type { Slice } from '@tiptap/pm/model';

import { wordAround, type EditorCommand } from './commands';

export const toMarkdown = (doc: unknown) => docToMarkdown(doc as RichNode);

const INLINE = new Set(['text', 'wikilink', 'hardBreak']);

/** Pedaço copiado como documento (trecho de dentro de um parágrafo vem sem o bloco em volta). */
export function sliceDoc(slice: Slice): RichNode {
  const content = (slice.content.toJSON() ?? []) as RichNode[];
  return { type: 'doc', content: content.length && content.every((n) => INLINE.has(n.type)) ? [{ type: 'paragraph', content }] : content };
}

/** Aplica um comando da barra (ou atalho) na seleção; sem seleção, marcas valem para a palavra do cursor. */
export function runCommand(editor: Editor, command: EditorCommand) {
  const { state } = editor;
  const { from, to, empty, $from, $to } = state.selection;
  const chain = editor.chain().focus();
  const onWord = (apply: (c: typeof chain) => typeof chain) => {
    const word = empty && $from.parent.isTextblock ? wordAround($from.parent.textBetween(0, $from.parent.content.size, undefined, '￼'), $from.parentOffset) : null;
    if (!word) return apply(chain).run();
    const start = $from.start();
    return apply(chain.setTextSelection({ from: start + word.from, to: start + word.to })).setTextSelection(from).run();
  };
  if (command.startsWith('highlight:')) {
    const color = command.slice('highlight:'.length);
    onWord((c) => c.setMark('highlight', { color }));
    return;
  }
  switch (command) {
    case 'bold': onWord((c) => c.toggleBold()); return;
    case 'italic': onWord((c) => c.toggleItalic()); return;
    case 'underline': onWord((c) => c.toggleUnderline()); return;
    case 'strike': onWord((c) => c.toggleStrike()); return;
    case 'unhighlight': onWord((c) => c.unsetMark('highlight')); return;
    case 'h1': chain.toggleHeading({ level: 1 }).run(); return;
    case 'h2': chain.toggleHeading({ level: 2 }).run(); return;
    case 'h3': chain.toggleHeading({ level: 3 }).run(); return;
    case 'list': chain.toggleBulletList().run(); return;
    case 'quote': chain.toggleBlockquote().run(); return;
    case 'code':
      // Trecho dentro de uma linha vira código em linha; sem seleção ou em várias linhas, bloco de código.
      if (!empty && $from.sameParent($to) && to > from) chain.toggleCode().run();
      else chain.toggleCodeBlock().run();
  }
}

