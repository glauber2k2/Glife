// Aparência do editor (texto rico) a partir dos tokens do tema, que o app passa prontos (cores e medidas): nada de cor
// solta aqui. Fontes: as mesmas do app (Outfit; DM Mono no código), carregadas pelo expo-font dentro do editor.
import type { HighlightColor } from '@glife/domain/bible';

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

/** CSS do editor (`.note-editor` = texto rico; `.note-raw` = campo do "Markdown integral"). */
export function editorCss(c: EditorPalette, t: EditorType): string {
  const hl = (Object.keys(c.highlight) as HighlightColor[]).map((k) => `.note-editor mark.hl-${k} { background-color: ${c.highlight[k]}; }`).join('\n');
  return `
html, body { margin: 0; padding: 0; background: transparent; }
.note-editor .ProseMirror, .note-raw {
  color: ${c.text}; caret-color: ${c.accent}; outline: none; border: none; background: transparent;
  font-family: ${SANS}; font-size: ${px(t.body.size)}; line-height: ${px(t.body.line)};
  min-height: ${px(t.body.line * 3)}; padding: 0; margin: 0; word-wrap: break-word; white-space: pre-wrap;
  -webkit-tap-highlight-color: transparent;
}
.note-editor ::selection, .note-raw::selection { background-color: ${c.tonal}; }
.note-editor p { margin: 0; }
.note-editor p.is-editor-empty:first-child::before {
  content: attr(data-placeholder); color: ${c.textTertiary}; float: left; height: 0; pointer-events: none;
}
.note-editor h1, .note-editor h2, .note-editor h3 { margin: 0; }
.note-editor h1 { font-family: ${BOLD}; font-weight: 700; font-size: ${px(t.h1.size)}; line-height: ${px(t.h1.line)}; padding-top: ${px(t.pad)}; }
.note-editor h2 { font-family: ${SEMIBOLD}; font-weight: 600; font-size: ${px(t.h2.size)}; line-height: ${px(t.h2.line)}; padding-top: ${px(t.pad)}; }
.note-editor h3 { font-family: ${SEMIBOLD}; font-weight: 600; font-size: ${px(t.h3.size)}; line-height: ${px(t.h3.line)}; color: ${c.textSecondary}; }
.note-editor blockquote { margin: 0; color: ${c.textSecondary}; border-left: 2px solid ${c.accentInk}; padding-left: ${px(t.pad * 2)}; }
.note-editor ul { margin: 0; padding-left: ${px(t.pad * 2.5)}; }
.note-editor li::marker { color: ${c.textTertiary}; }
.note-editor strong { font-family: ${SEMIBOLD}; font-weight: 600; }
.note-editor em { font-style: italic; }
.note-editor u { text-decoration: underline; }
.note-editor s { text-decoration: line-through; color: ${c.textSecondary}; }
.note-editor mark { color: inherit; border-radius: ${px(t.pad / 2)}; padding: 0 ${px(t.pad / 4)}; }
${hl}
.note-editor code {
  font-family: ${MONO}; font-size: ${px(t.mono.size)}; background-color: ${c.card};
  border-radius: ${px(t.pad / 2)}; padding: ${px(t.pad / 4)} ${px(t.pad / 2)};
}
.note-editor pre {
  margin: 0; font-family: ${MONO}; font-size: ${px(t.mono.size)}; line-height: ${px(t.mono.line + t.pad / 2)};
  background-color: ${c.card}; border-radius: ${px(t.radius)}; padding: ${px(t.pad)} ${px(t.pad * 1.5)}; white-space: pre-wrap;
}
.note-editor pre code { background: none; padding: 0; border-radius: 0; font-size: inherit; }
.note-editor .chip {
  color: ${c.accentInk}; background-color: ${c.tonal}; border-radius: ${px(t.radius)}; padding: ${px(t.pad / 4)} ${px(t.pad)};
  font-family: ${SEMIBOLD}; font-weight: 600; cursor: pointer; white-space: nowrap; user-select: none;
}
.note-raw {
  display: block; width: 100%; box-sizing: border-box; resize: none; overflow: hidden;
  font-family: ${MONO}; font-size: ${px(t.mono.size)}; line-height: ${px(t.mono.line + t.pad)};
}
.note-raw::placeholder { color: ${c.textTertiary}; }
`;
}
