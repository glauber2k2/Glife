'use dom';
// Corpo da nota: CodeMirror 6 num componente DOM do Expo (webview no Android, DOM direto na web). O texto é o próprio
// markdown; o preview só esconde marcações e desenha links. O editor é dono do texto enquanto aberto: o app recebe as
// mudanças em lote (`onChange`) e só troca o texto de fora com `replaceAll` (ex.: sync com o editor sem foco).
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { Annotation, Compartment, EditorSelection, EditorState, Transaction } from '@codemirror/state';
import { EditorView, keymap, placeholder as placeholderExt } from '@codemirror/view';
import { DMMono_400Regular } from '@expo-google-fonts/dm-mono';
import { Outfit_400Regular, Outfit_600SemiBold, Outfit_700Bold } from '@expo-google-fonts/outfit';
import { useDOMImperativeHandle, type DOMImperativeFactory, type DOMProps } from 'expo/dom';
import { useFonts } from 'expo-font';
import { useEffect, useLayoutEffect, useRef, type Ref } from 'react';

import { applyCommand, linkQueryAt, type EditorCommand, type LinkQuery } from './commands';
import { editorTheme, type EditorPalette, type EditorType } from './editorTheme';
import { livePreview, plainClipboard, setTitles, smartBackspace, titlesField, type LinkTitles } from './extensions';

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
/** Texto vindo do app (sync): não volta como mudança nem entra no desfazer. */
const external = Annotation.define<boolean>();

/** Aplica um comando da barra (ou atalho) na seleção atual. */
function runCommand(view: EditorView, command: EditorCommand): boolean {
  const { from, to } = view.state.selection.main;
  const r = applyCommand(view.state.doc.toString(), { from, to }, command);
  view.dispatch({ changes: r.changes, selection: EditorSelection.range(r.selection.from, r.selection.to), scrollIntoView: true, userEvent: 'input.format' });
  return true;
}

export default function NoteBodyEditor(props: NoteBodyEditorProps) {
  const { ref, initial, raw, titles, palette, type, placeholder, maxLength } = props;
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const callbacks = useRef(props);
  useLayoutEffect(() => {
    callbacks.current = props;
  });
  const compartments = useRef({ preview: new Compartment(), theme: new Compartment() });
  useFonts({ Outfit_400Regular, Outfit_600SemiBold, Outfit_700Bold, DMMono_400Regular });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending = false;
    let lastQuery = 'null';
    const flush = (view: EditorView) => {
      if (!pending) return;
      pending = false;
      clearTimeout(timer);
      void callbacks.current.onChange(view.state.doc.toString());
    };
    const { preview, theme } = compartments.current;
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: initial,
        extensions: [
          titlesField.init(() => titles),
          history(),
          keymap.of([
            { key: 'Backspace', run: smartBackspace },
            { key: 'Mod-b', run: (v) => runCommand(v, 'bold') },
            { key: 'Mod-i', run: (v) => runCommand(v, 'italic') },
            { key: 'Mod-u', run: (v) => runCommand(v, 'underline') },
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({ autocapitalize: 'sentences', autocorrect: 'on', spellcheck: 'true', 'aria-label': 'Texto da nota' }),
          placeholderExt(placeholder),
          EditorState.changeFilter.of((tr) => tr.newDoc.length <= maxLength || tr.newDoc.length <= tr.startState.doc.length),
          preview.of(raw ? [] : livePreview),
          theme.of(editorTheme(palette, type, raw)),
          plainClipboard,
          EditorView.domEventHandlers({
            mousedown(event) {
              const chip = (event.target as HTMLElement).closest<HTMLElement>('.cm-chip');
              if (!chip) return false;
              event.preventDefault();
              void callbacks.current.onOpenLink(chip.dataset.type ?? '', chip.dataset.ref ?? '');
              return true;
            },
          }),
          EditorView.focusChangeEffect.of((state, focusing) => {
            void callbacks.current.onFocusChange(focusing);
            if (!focusing) {
              void callbacks.current.onLinkQuery(null);
              lastQuery = 'null';
            }
            return null;
          }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !u.transactions.some((tr) => tr.annotation(external))) {
              pending = true;
              clearTimeout(timer);
              timer = setTimeout(() => flush(u.view), CHANGE_DELAY);
            }
            if (u.focusChanged && !u.view.hasFocus) flush(u.view);
            if (!u.view.hasFocus || !(u.docChanged || u.selectionSet || u.focusChanged)) return;
            const head = u.state.selection.main.head;
            const query = u.state.selection.main.empty ? linkQueryAt(u.state.doc.toString(), head) : null;
            const key = JSON.stringify(query);
            if (key !== lastQuery) {
              lastQuery = key;
              void callbacks.current.onLinkQuery(query);
            }
            u.view.requestMeasure({
              read: (v) => {
                const c = v.coordsAtPos(head);
                const top = v.dom.getBoundingClientRect().top;
                return c ? { top: c.top - top, bottom: c.bottom - top } : null;
              },
              write: (c) => { if (c) void callbacks.current.onCaret(c.top, c.bottom); },
            });
          }),
        ],
      }),
    });
    viewRef.current = view;
    void callbacks.current.onReady(initial);
    return () => {
      flush(view);
      view.destroy();
      viewRef.current = null;
    };
    // O editor nasce uma vez por nota; texto, cores e modo mudam por efeitos abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: setTitles.of(titles) });
  }, [titles]);

  useEffect(() => {
    const { preview, theme } = compartments.current;
    viewRef.current?.dispatch({ effects: [preview.reconfigure(raw ? [] : livePreview), theme.reconfigure(editorTheme(palette, type, raw))] });
  }, [raw, palette, type]);

  const handle = (): NoteBodyEditorHandle => ({
    run(command) {
      const view = viewRef.current;
      if (!view) return;
      runCommand(view, command);
      view.focus();
    },
    insertLink(from, to, text) {
      const view = viewRef.current;
      if (!view) return;
      const sel = view.state.selection.main;
      // A posição da consulta pode ter mudado com teclas digitadas depois dela: vale a de agora.
      const now = sel.empty ? linkQueryAt(view.state.doc.toString(), sel.head) : null;
      const range = now ?? { from, to };
      view.dispatch({ changes: { from: range.from, to: range.to, insert: text }, selection: { anchor: range.from + text.length }, scrollIntoView: true, userEvent: 'input.link' });
      view.focus();
    },
    replaceAll(markdown, force) {
      const view = viewRef.current;
      if (!view || (view.hasFocus && !force) || view.state.doc.toString() === markdown) return;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: markdown }, annotations: [external.of(true), Transaction.addToHistory.of(false)] });
    },
    insertText(text) {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch(view.state.replaceSelection(text), { scrollIntoView: true, userEvent: 'input' });
      view.focus();
    },
    focus() {
      viewRef.current?.focus();
    },
    blur() {
      viewRef.current?.contentDOM.blur();
    },
  });
  // A ponte tipa os comandos como funções de valores JSON; os nossos só recebem números, textos e nomes de comando.
  useDOMImperativeHandle((ref ?? null) as Ref<DOMImperativeFactory>, handle as unknown as () => DOMImperativeFactory, []);

  return <div ref={host} style={{ width: '100%' }} />;
}
