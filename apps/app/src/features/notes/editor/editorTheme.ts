// Aparência do editor (CodeMirror) a partir dos tokens do tema, que o app passa prontos (cores e medidas): nada de cor
// solta aqui. Fontes: as mesmas do app (Outfit; DM Mono no código), carregadas pelo expo-font dentro do editor.
import type { HighlightColor } from '@glife/domain/bible';
import { EditorView } from '@codemirror/view';

export interface EditorPalette {
  text: string;
  textSecondary: string;
  textTertiary: string;
  accent: string;
  accentInk: string;
  tonal: string;
  card: string;
  hairline: string;
  highlight: Record<HighlightColor, string>;
}

export interface EditorMetric { size: number; line: number }
export interface EditorType {
  body: EditorMetric;
  h1: EditorMetric;
  h2: EditorMetric;
  h3: EditorMetric;
  mono: EditorMetric;
  /** raio dos chips e do bloco de código */
  radius: number;
  /** respiro interno de chips e código */
  pad: number;
}

const SANS = 'Outfit_400Regular, system-ui, sans-serif';
const SEMIBOLD = 'Outfit_600SemiBold, system-ui, sans-serif';
const BOLD = 'Outfit_700Bold, system-ui, sans-serif';
const MONO = 'DMMono_400Regular, ui-monospace, monospace';
const px = (n: number) => `${n}px`;

export function editorTheme(c: EditorPalette, t: EditorType, raw: boolean) {
  const hl = Object.fromEntries(
    (Object.keys(c.highlight) as HighlightColor[]).map((k) => [`.cm-hl-${k}`, { backgroundColor: c.highlight[k] }]),
  );
  return EditorView.theme({
    '&': { color: c.text, backgroundColor: 'transparent', fontSize: px(raw ? t.mono.size : t.body.size) },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { fontFamily: raw ? MONO : SANS, lineHeight: px(raw ? t.mono.line + t.pad : t.body.line), overflow: 'visible' },
    '.cm-content': { padding: '0', caretColor: c.accent, minHeight: px(t.body.line * 3) },
    '.cm-line': { padding: '0' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: c.accent, borderLeftWidth: '2px' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: c.tonal },
    '.cm-placeholder': { color: c.textTertiary },
    '.cm-h1': { fontFamily: BOLD, fontWeight: '700', fontSize: px(t.h1.size), lineHeight: px(t.h1.line), paddingTop: px(t.pad) },
    '.cm-h2': { fontFamily: SEMIBOLD, fontWeight: '600', fontSize: px(t.h2.size), lineHeight: px(t.h2.line), paddingTop: px(t.pad) },
    '.cm-h3': { fontFamily: SEMIBOLD, fontWeight: '600', fontSize: px(t.h3.size), lineHeight: px(t.h3.line), color: c.textSecondary },
    '.cm-quote': { color: c.textSecondary, borderLeft: `2px solid ${c.accentInk}`, paddingLeft: `${px(t.pad * 2)} !important` },
    '.cm-bold': { fontFamily: SEMIBOLD, fontWeight: '600' },
    '.cm-italic': { fontStyle: 'italic' },
    '.cm-underline': { textDecoration: 'underline' },
    '.cm-strike': { textDecoration: 'line-through', color: c.textSecondary },
    '.cm-highlight': { borderRadius: px(t.pad / 2), padding: `0 ${px(t.pad / 4)}` },
    ...hl,
    '.cm-code': { fontFamily: MONO, fontSize: px(t.mono.size), backgroundColor: c.card, borderRadius: px(t.pad / 2), padding: `${px(t.pad / 4)} ${px(t.pad / 2)}` },
    '.cm-codeblock': { fontFamily: MONO, fontSize: px(t.mono.size), lineHeight: px(t.mono.line + t.pad / 2), backgroundColor: c.card, padding: `0 ${px(t.pad * 1.5)} !important` },
    '.cm-fence': { fontSize: px(t.pad), lineHeight: px(t.pad) },
    '.cm-chip': {
      color: c.accentInk, backgroundColor: c.tonal, borderRadius: px(t.radius), padding: `${px(t.pad / 4)} ${px(t.pad)}`,
      fontFamily: SEMIBOLD, fontWeight: '600', cursor: 'pointer', whiteSpace: 'nowrap',
    },
    '.cm-bullet': { color: c.textTertiary, display: 'inline-block', width: px(t.pad * 2.5) },
  });
}
