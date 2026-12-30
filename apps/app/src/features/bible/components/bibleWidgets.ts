// A fatia da Bíblia nos widgets: o versículo de cada dia do mês que vem, onde a leitura parou e o plano. Pura; o texto
// chega por `verses`, que lê a tradução escolhida.
import { getBook, planStatus, schedule, type PlanWithReads } from '@glife/domain/bible';
import { addDays, type IsoDate } from '@glife/domain/time';

import type { BibleSlice, WidgetPlanDay } from '@/shared/widgets';

import { dailyVerse } from './home/DailyVerse';
import { chapterHref, planChapterHref } from './navigation';

const VERSE_DAYS = 31;
const PLAN_DAYS = 14;

export type ReadChapter = (book: string, chapter: number) => Promise<readonly string[] | null>;

export async function verseSlice(today: IsoDate, abbr: string, read: ReadChapter): Promise<BibleSlice['verses']> {
  const days = Array.from({ length: VERSE_DAYS }, (_, i) => addDays(today, i));
  const found = await Promise.all(
    days.map(async (date) => {
      const [book, chapter, verse] = dailyVerse(date);
      const text = (await read(book, chapter).catch(() => null))?.[verse - 1]?.trim();
      return text ? { date, ref: `${getBook(book)!.name} ${chapter}:${verse} · ${abbr}`, text, href: `${chapterHref(book, chapter)}?v=${verse}` } : null;
    }),
  );
  return found.filter((v) => v !== null);
}

export function lastSlice(last: { book: string; chapter: number; verse: number | null } | null, verses: number | null): BibleSlice['last'] {
  const book = last && getBook(last.book);
  if (!last || !book) return null;
  return {
    title: `${book.name} ${last.chapter}`,
    verse: last.verse,
    progress: last.verse && verses ? Math.min(1, last.verse / verses) : 0,
    href: `${chapterHref(last.book, last.chapter)}${last.verse ? `?v=${last.verse}` : ''}`,
  };
}

/** O plano em andamento mais antigo, dia a dia. Em dia sem leitura vale a próxima, que já pode ser adiantada. */
export function planSlice(plans: readonly PlanWithReads[], today: IsoDate): WidgetPlanDay[] {
  const active = plans.find(({ plan, reads }) => {
    const s = planStatus(plan, reads, today);
    return plan.completed_at === null && !s.completed && !s.paused;
  });
  if (!active) return [];
  const { plan, reads } = active;
  const read = new Set(reads.map((r) => r.ref));
  const days = schedule(plan, today);
  const total = days.reduce((n, d) => n + d.refs.length, 0);
  const progress = days.reduce((n, d) => n + d.refs.filter((r) => read.has(r)).length, 0) / total;
  return Array.from({ length: PLAN_DAYS }, (_, i) => addDays(today, i)).flatMap((date) => {
    const d = days.find((x) => x.date >= date) ?? days.at(-1);
    if (!d) return [];
    const unread = d.refs.filter((r) => !read.has(r));
    const open = unread[0] ?? d.refs[0]!;
    return [{ date, planId: plan.id, n: d.n, total: days.length, label: d.label, unread, done: unread.length === 0, progress, gain: unread.length / total, href: planChapterHref(plan.id, open) }];
  });
}
