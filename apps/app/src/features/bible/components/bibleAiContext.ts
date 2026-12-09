import { fitAttachments } from '@glife/domain/ai';
import { getBook } from '@glife/domain/bible';

import type { AiContext, PromptAttachment } from '@/shared/lib/aiPrompt';

import { rangeLabel } from './passageLabel';

export interface BibleAiContext {
  label: string;
  translation: string;
  attachments: readonly PromptAttachment[];
  notices: readonly string[];
}

/** Captura só texto já carregado. Não depende da seleção ou tradução após abrir a pergunta. */
export function bibleAiContext(input: {
  book: string; chapter: number; verses: readonly number[]; texts: readonly string[];
  translation: { abbr: string; name: string };
}): BibleAiContext | null {
  const { book, chapter, texts, translation } = input;
  const info = getBook(book);
  if (!info || !Number.isInteger(chapter) || chapter < 1 || chapter > info.chapters) return null;
  const selected = [...new Set(input.verses)].sort((a, b) => a - b);
  if (selected.some((v) => !Number.isInteger(v) || v < 1 || !texts[v - 1]?.trim())) return null;
  const numbers = selected.length ? selected : texts.map((_, i) => i + 1).filter((n) => texts[n - 1]?.trim());
  if (!numbers.length) return null;
  const label = selected.length ? rangeLabel(book, chapter, selected) : `${info.name} ${chapter}`;
  const text = `${label} · ${translation.abbr} — ${translation.name}\n\n${numbers.map((n) => `${n}. ${texts[n - 1]}`).join('\n')}`;
  const fitted = fitAttachments([{ name: `${label} (${translation.abbr}).txt`, text }]);
  return { label, translation: translation.abbr, attachments: fitted.kept, notices: fitted.notices };
}

/** Assunto só com a referência (ex.: a leitura do dia do plano): o anexo diz ao Glife qual trecho estudar. */
export function referenceAiContext(label: string): AiContext {
  return { label, topic: 'bible', attachments: [{ name: `${label}.txt`, text: `Trecho em estudo: ${label}. Use o texto bíblico dessa referência.` }] };
}
