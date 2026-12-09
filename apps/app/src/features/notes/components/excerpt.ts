import { formatRef, parseBibleRef, parseOsis } from '@glife/domain/bible';
import { markdownToPlain } from '@glife/domain/links';

/** Nome do item quando a prévia não sabe o título (a lista não consulta outros módulos). */
const KIND_WORDS: Record<string, string> = {
  note: 'nota',
  event: 'evento',
  reminder: 'lembrete',
  tx: 'lançamento',
  asset: 'investimento',
  meal: 'refeição',
  meal_plan: 'refeição do plano',
};

function linkWord(type: string, ref: string): string {
  if (type === 'note_title') return ref;
  if (type === 'bible') {
    const parsed = parseOsis(ref) ?? parseBibleRef(ref);
    return parsed ? formatRef(parsed, 'name') : ref;
  }
  return KIND_WORDS[type] ?? 'item';
}

/** Texto corrido para a prévia da lista: sem marcação de markdown, numa linha, cortado com reticências. */
export function noteExcerpt(markdown: string, max = 160): string {
  const text = markdownToPlain(markdown, linkWord)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // [texto](url) e imagens
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '') // listas e o que sobrar de títulos/citações
    .replace(/(\*\*|__|\*|_|~~|\+\+|==|`)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}
