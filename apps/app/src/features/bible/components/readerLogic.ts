// Regras puras do leitor fiel ao protótipo: níveis de entrelinhas, progresso por rolagem, capítulos lidos em planos,
// vínculo automático com o plano do capítulo e texto completo para copiar/compartilhar.
import { getBook, schedule, type PlanDay } from '@glife/domain/bible';
import type { IsoDate } from '@glife/domain/time';

import { reading } from '@/shared/ui/theme/tokens';

import type { PlanView } from '../hooks/usePlanStatuses';

export type LineSpaceIndex = 0 | 1 | 2;

export const LINE_SPACE_LABELS = ['Compacto', 'Normal', 'Amplo'] as const;

/** Mapeia qualquer entrelinha salva (mesmo de versões antigas) para o nível mais próximo: Compacto, Normal ou Amplo. */
export function lineHeightPresetIndex(lineHeight: number): LineSpaceIndex {
  const presets = reading.lineHeightPresets;
  let best: LineSpaceIndex = 1;
  let min = Infinity;
  for (let i = 0; i < presets.length; i++) {
    const d = Math.abs(lineHeight - presets[i]!);
    if (d < min) {
      min = d;
      best = i as LineSpaceIndex;
    }
  }
  return best;
}

/** Espaço vertical entre versículos conforme o nível de entrelinhas (2, 4 ou 8 px, como no protótipo). */
export function verseGapForLineHeight(lineHeight: number): number {
  return reading.verseGaps[lineHeightPresetIndex(lineHeight)];
}

/**
 * Estima em qual versículo o leitor está pela posição de rolagem (topo do bloco de texto + margem).
 * Devolve `null` se as posições ainda não foram medidas.
 */
export function estimateVerseFromScroll(scrollY: number, versePositions: ReadonlyMap<number, number>, listTop: number): number | null {
  if (!versePositions.size) return null;
  const targetY = Math.max(0, scrollY - listTop + 24);
  let bestVerse = 1;
  let bestY = -Infinity;
  for (const [verse, y] of versePositions) {
    if (y <= targetY && y > bestY) {
      bestY = y;
      bestVerse = verse;
    }
  }
  if (bestY === -Infinity) {
    let minVerse = Infinity;
    for (const verse of versePositions.keys()) if (verse < minVerse) minVerse = verse;
    return Number.isFinite(minVerse) ? minVerse : null;
  }
  return bestVerse;
}

/** Capítulos deste livro que já foram marcados como lidos em qualquer plano. */
export function readChaptersInBook(book: string, views: readonly Pick<PlanView, 'reads'>[]): Set<number> {
  const prefix = `${book}.`;
  const out = new Set<number>();
  for (const view of views) {
    for (const r of view.reads) {
      if (!r.ref.startsWith(prefix)) continue;
      const n = Number(r.ref.slice(prefix.length));
      if (Number.isInteger(n) && n >= 1) out.add(n);
    }
  }
  return out;
}

export interface ChapterPlanMatch {
  view: PlanView;
  day: PlanDay;
  isToday: boolean;
}

/** Encontra o plano que contém este capítulo (prioriza o `?plano=` explícito, depois um plano ativo que leia hoje). */
export function activePlanForChapter(
  book: string,
  chapter: number,
  planId: string | null,
  views: readonly PlanView[],
  today: IsoDate,
): ChapterPlanMatch | null {
  const ref = `${book}.${chapter}`;
  if (planId) {
    const view = views.find((v) => v.plan.id === planId);
    if (view) {
      const day = schedule(view.plan, today).find((d) => d.refs.includes(ref));
      if (day) return { view, day, isToday: view.status.current?.n === day.n };
    }
  }
  let fallback: ChapterPlanMatch | null = null;
  for (const view of views) {
    if (view.done || view.status.paused) continue;
    if (view.status.current?.refs.includes(ref)) {
      return { view, day: view.status.current, isToday: true };
    }
    if (!fallback) {
      const day = schedule(view.plan, today).find((d) => d.refs.includes(ref));
      if (day) fallback = { view, day, isToday: false };
    }
  }
  return fallback;
}

/** Formata o capítulo inteiro para copiar ou compartilhar. */
export function chapterCopyText(book: string, chapter: number, verses: readonly string[], abbr: string): string {
  const name = getBook(book)?.name ?? book;
  const body = verses
    .map((text, i) => (text.trim() ? `${i + 1} ${text.trim()}` : ''))
    .filter(Boolean)
    .join('\n');
  return `${name} ${chapter} (${abbr})\n\n${body}`;
}
