'use dom';
// Corpo da nota: editor de texto rico (TipTap/ProseMirror) num componente DOM do Expo (webview no Android, DOM direto
// na web). Nada de marcação na tela: o cursor anda sobre o texto formatado. O markdown continua sendo o que se grava:
// converte ao abrir (`markdownToDoc`) e a cada lote de edição (`docToMarkdown`). O editor é dono do texto enquanto
// aberto: o app recebe as mudanças em lote (`onChange`) e só troca o texto de fora com `replaceAll` (sync).
// "Markdown integral" (`raw`) troca o editor por um campo de texto simples com o markdown.
import { DMMono_400Regular } from '@expo-google-fonts/dm-mono';
import { Outfit_400Regular, Outfit_600SemiBold, Outfit_700Bold } from '@expo-google-fonts/outfit';
import { markdownToPlain } from '@glife/domain/links';
import { docToMarkdown, markdownToDoc, wikilinkFromText, type RichNode } from '@glife/domain/notes';
import { Editor } from '@tiptap/core';
import { Node as PMNode } from '@tiptap/pm/model';
import { TextSelection } from '@tiptap/pm/state';
import { useDOMImperativeHandle, type DOMImperativeFactory, type DOMProps } from 'expo/dom';
import { useFonts } from 'expo-font';
import { useEffect, useLayoutEffect, useMemo, useRef, type Ref } from 'react';

import { linkQueryAt, type EditorCommand, type LinkQuery } from './commands';
import { editorCss, type EditorPalette, type EditorType } from './editorTheme';
import { linkLabel, type LinkTitles } from './linkLabel';
import { runCommand, sliceDoc, toMarkdown } from './richCommands';
import { noteExtensions, type WikilinkAttrs } from './richExtensions';

/** Comandos do app para o editor (pela ponte do componente DOM: só valores JSON). */
export interface NoteBodyEditorHandle {
  run(command: EditorCommand): void;
  /** Troca o `[[…` sob o cursor (recalculado aqui; `from`/`to` só valem se o cursor saiu dele). */
  insertLink(from: number, to: number, text: string): void;
  /** Texto de fora (sync). Com o campo focado só entra com `force` (troca única do texto da lista pelo gravado). */
  replaceAll(markdown: string, force?: boolean): void;
  insertText(text: string): void;
  focus(): void;
  blur(): void;
}

export interface NoteBodyEditorProps {
  ref?: Ref<NoteBodyEditorHandle>;
  initial: string;
  raw: boolean;
  titles: LinkTitles;
  palette: EditorPalette;
  type: EditorType;
  placeholder: string;
  maxLength: number;
  /** o editor montou: a partir daqui o texto de fora só entra por `replaceAll` */
  onReady(markdown: string): Promise<void>;
  onChange(markdown: string): Promise<void>;
  onFocusChange(focused: boolean): Promise<void>;
  onLinkQuery(query: LinkQuery | null): Promise<void>;
  onOpenLink(type: string, ref: string): Promise<void>;
  /** topo e base da linha do cursor, em px desde o topo do editor (para a tela rolar acima do teclado) */
  onCaret(top: number, bottom: number): Promise<void>;
  dom?: DOMProps;
}

/** Junta as teclas de um mesmo instante numa mudança só (curto: sair da nota logo depois não perde texto). */
const CHANGE_DELAY = 60;
/** Transação com texto vindo do app (sync): não volta como mudança. */
const EXTERNAL = 'glifeExternal';
/** Campo de texto simples cresce com o texto (a rolagem é a da tela). */
function grow(area: HTMLTextAreaElement) {
  area.style.height = 'auto';
  area.style.height = `${area.scrollHeight}px`;
}

/** Topo e base da linha do cursor num campo de texto (cópia invisível com o mesmo estilo, medida até o cursor). */
function textareaCaret(area: HTMLTextAreaElement): { top: number; bottom: number } {
  const style = getComputedStyle(area);
  const mirror = document.createElement('div');
  for (const p of ['fontFamily', 'fontSize', 'lineHeight', 'letterSpacing', 'padding', 'border', 'boxSizing', 'whiteSpace', 'wordWrap'] as const) mirror.style[p] = style[p];
  mirror.style.position = 'absolute';
  mirror.style.visibility = 'hidden';
  mirror.style.width = `${area.clientWidth}px`;
  mirror.textContent = area.value.slice(0, area.selectionEnd);
  const marker = document.createElement('span');
  marker.textContent = '​';
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const line = parseFloat(style.lineHeight) || marker.offsetHeight;
  const top = marker.offsetTop;
  mirror.remove();
  return { top, bottom: top + line };
}

export default function NoteBodyEditor(props: NoteBodyEditorProps) {
  const { ref, initial, raw, titles, palette, type, placeholder, maxLength } = props;
  const host = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const callbacks = useRef(props);
  useLayoutEffect(() => {
    callbacks.current = props;
  });
  const titlesRef = useRef(titles);
  /** O markdown de agora (do editor ou do campo do "Markdown integral"). */
  const markdown = useRef(initial);
  useFonts({ Outfit_400Regular, Outfit_600SemiBold, Outfit_700Bold, DMMono_400Regular });
  const css = useMemo(() => editorCss(palette, type), [palette, type]);

  const label = (a: WikilinkAttrs) => linkLabel({ type: a.type ?? 'note_title', ref: a.ref ?? '', ...(a.label ? { label: a.label } : {}) }, titlesRef.current);

  // Mudanças em lote (do editor ou do campo): uma só chamada por instante, e nada fica para trás ao sair.
  // Quem mudou o texto por último decide de onde ele vem (o editor converte; o campo já é markdown).
  const pending = useRef<'editor' | 'field' | null>(null);
  /** O campo do "Markdown integral" mudou o texto desde que abriu (ao voltar, o editor relê). */
  const fieldEdited = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = () => {
    const from = pending.current;
    if (!from) return;
    pending.current = null;
    clearTimeout(timer.current);
    const editor = editorRef.current;
    if (from === 'editor' && editor) markdown.current = docToMarkdown(editor.getJSON() as RichNode);
    void callbacks.current.onChange(markdown.current);
  };
  const flushRef = useRef(flush);
  useLayoutEffect(() => {
    flushRef.current = flush;
  });
  const changed = (from: 'editor' | 'field') => {
    pending.current = from;
    if (from === 'field') fieldEdited.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => flushRef.current(), CHANGE_DELAY);
  };

  useEffect(() => {
    let lastQuery = 'null';
    const report = (editor: Editor) => {
      if (!editor.isFocused) return;
      const { $head, empty } = editor.state.selection;
      let query: LinkQuery | null = null;
      if (empty && $head.parent.isTextblock && $head.parent.type.name !== 'codeBlock') {
        const q = linkQueryAt($head.parent.textBetween(0, $head.parent.content.size, undefined, '￼'), $head.parentOffset);
        if (q) query = { query: q.query, from: $head.start() + q.from, to: $head.start() + q.to };
      }
      const key = JSON.stringify(query);
      if (key !== lastQuery) {
        lastQuery = key;
        void callbacks.current.onLinkQuery(query);
      }
      requestAnimationFrame(() => {
        if (editor.isDestroyed) return;
        const c = editor.view.coordsAtPos(editor.state.selection.head);
        const top = editor.view.dom.getBoundingClientRect().top;
        void callbacks.current.onCaret(c.top - top, c.bottom - top);
      });
    };
    const editor = new Editor({
      element: host.current!,
      extensions: noteExtensions({
        placeholder,
        maxLength,
        toMarkdown,
        label,
        open: (a) => void callbacks.current.onOpenLink(a.type ?? 'note_title', a.ref ?? ''),
      }),
      content: markdownToDoc(initial),
      editorProps: {
        attributes: { autocapitalize: 'sentences', autocorrect: 'on', spellcheck: 'true', 'aria-label': 'Texto da nota' },
        // Copiar à mão leva o texto limpo (links pelo título); de dentro de um bloco de código, o texto como está.
        clipboardTextSerializer: (slice, view) => view.state.selection.$from.parent.type.name === 'codeBlock'
          ? slice.content.textBetween(0, slice.content.size, '\n')
          : markdownToPlain(docToMarkdown(sliceDoc(slice)), (t, r) => titlesRef.current[`${t}:${r}`] ?? undefined),
      },
    });
    editor.on('update', ({ transaction }) => {
      if (!transaction.getMeta(EXTERNAL)) changed('editor');
      report(editor);
    });
    editor.on('selectionUpdate', () => report(editor));
    editor.on('focus', () => {
      void callbacks.current.onFocusChange(true);
      report(editor);
    });
    editor.on('blur', () => {
      void callbacks.current.onFocusChange(false);
      void callbacks.current.onLinkQuery(null);
      lastQuery = 'null';
      flushRef.current();
    });
    editorRef.current = editor;
    void callbacks.current.onReady(initial);
    return () => {
      flushRef.current();
      editor.destroy();
      editorRef.current = null;
    };
    // O editor nasce uma vez por nota; texto, cores e modo mudam por efeitos abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Títulos dos links chegam depois (e mudam): atualiza o texto dos chips já desenhados.
  useEffect(() => {
    titlesRef.current = titles;
    const editor = editorRef.current;
    if (!editor) return;
    editor.view.dom.querySelectorAll<HTMLElement>('[data-wikilink]').forEach((chip) => {
      chip.textContent = label({ type: chip.dataset.type ?? '', ref: chip.dataset.ref ?? '', label: chip.dataset.label ?? null, raw: null });
    });
  }, [titles]);

  // Troca de modo: o campo do "Markdown integral" abre com o texto gravado (não o reescrito pelo editor); ao voltar,
  // o editor só relê se o campo mudou algo. Na montagem não faz nada (o editor já nasceu com o texto).
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    flushRef.current();
    const editor = editorRef.current;
    if (raw) {
      fieldEdited.current = false;
      if (area.current) {
        area.current.value = markdown.current;
        grow(area.current);
      }
    } else if (editor && fieldEdited.current) {
      fieldEdited.current = false;
      setDoc(editor, markdown.current, true);
    }
  }, [raw]);

  const handle = (): NoteBodyEditorHandle => ({
    run(command) {
      const editor = editorRef.current;
      if (!editor || raw) return;
      runCommand(editor, command);
    },
    insertLink(from, to, text) {
      const editor = editorRef.current;
      const node = wikilinkFromText(text);
      if (!editor || !node || raw) return;
      // A posição da consulta pode ter mudado com teclas digitadas depois dela: vale a de agora.
      const { $head, empty } = editor.state.selection;
      const q = empty ? linkQueryAt($head.parent.textBetween(0, $head.parent.content.size, undefined, '￼'), $head.parentOffset) : null;
      const range = q ? { from: $head.start() + q.from, to: $head.start() + q.to } : { from, to };
      editor.chain().focus().insertContentAt(range, node).run();
    },
    replaceAll(next, force) {
      if (raw) {
        const field = area.current;
        if (!field || (document.activeElement === field && !force) || field.value === next) return;
        field.value = next;
        markdown.current = next;
        grow(field);
        return;
      }
      const editor = editorRef.current;
      if (!editor || (editor.isFocused && !force)) return;
      if (docToMarkdown(editor.getJSON() as RichNode) === next) return;
      markdown.current = next;
      setDoc(editor, next, false);
    },
    insertText(text) {
      const field = area.current;
      if (raw && field) {
        field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end');
        markdown.current = field.value;
        changed('field');
        field.focus();
        return;
      }
      editorRef.current?.chain().focus().insertContent({ type: 'text', text }).run();
    },
    focus() {
      if (raw) area.current?.focus();
      else editorRef.current?.commands.focus();
    },
    blur() {
      if (raw) area.current?.blur();
      else editorRef.current?.commands.blur();
    },
  });
  // A ponte tipa os comandos como funções de valores JSON; os nossos só recebem números, textos e nomes de comando.
  useDOMImperativeHandle((ref ?? null) as Ref<DOMImperativeFactory>, handle as unknown as () => DOMImperativeFactory, [raw]);

  const reportArea = (field: HTMLTextAreaElement) => {
    const c = textareaCaret(field);
    void callbacks.current.onCaret(c.top, c.bottom);
  };

  return (
    <div style={{ width: '100%' }}>
      <style>{css}</style>
      <div ref={host} className="note-editor" style={{ display: raw ? 'none' : 'block' }} />
      {raw && (
        <textarea
          ref={area}
          className="note-raw"
          aria-label="Markdown da nota"
          placeholder={placeholder}
          maxLength={maxLength}
          spellCheck={false}
          autoCapitalize="sentences"
          rows={3}
          onInput={(e) => {
            const field = e.currentTarget;
            markdown.current = field.value;
            grow(field);
            changed('field');
            reportArea(field);
          }}
          onSelect={(e) => reportArea(e.currentTarget)}
          onFocus={() => void callbacks.current.onFocusChange(true)}
          onBlur={() => {
            void callbacks.current.onFocusChange(false);
            flushRef.current();
          }}
        />
      )}
    </div>
  );
}

/** Troca o documento inteiro pelo markdown. `history`: entra no desfazer (volta do "Markdown integral"). */
function setDoc(editor: Editor, markdown: string, history: boolean) {
  const doc = PMNode.fromJSON(editor.schema, markdownToDoc(markdown));
  const { state } = editor;
  const tr = state.tr.replaceWith(0, state.doc.content.size, doc.content).setMeta(EXTERNAL, true);
  if (!history) tr.setMeta('addToHistory', false);
  const pos = Math.min(state.selection.head, tr.doc.content.size);
  tr.setSelection(TextSelection.near(tr.doc.resolve(pos)));
  editor.view.dispatch(tr);
}
