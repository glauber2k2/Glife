// Dados da Bíblia compostos na raiz: texto (traduções embutidas e importadas), marcações ao vivo e preferências de
// leitura do aparelho (tradução escolhida e último capítulo).
import { combineSources, verseOfDay, type BibleHighlight, type BibleHighlightsRepository, type BiblePlansRepository, type BibleTextSource, type PlanWithReads, type Translation } from '@glife/domain/bible';
import type { LocalDb } from '@glife/domain/core';
import { localNow } from '@glife/domain/time';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { createSnapshotProvider } from '@/shared/lib/snapshotProvider';
import { useToast } from '@/shared/ui';
import type { KeyValueStorage } from '@/shared/ui/theme/preferenceStore';

import { BLIVRE } from '../data/bundled/blivre';
import { BPM } from '../data/bundled/bpm';
import { createBundledText } from '../data/bundledText';
import { createChapterCache, type ChapterCache } from '../data/chapterCache';
import { createImportedText, type ImportedTextSource } from '../data/importedText';
import type { BibleDownloadController } from '../data/downloadController';
import { createLocalHighlights } from '../data/localHighlights';
import { createLocalPlans } from '../data/localPlans';
import { createRecentSearches, type RecentSearches } from '../data/recentSearches';
import { createTextIndex, type TextIndex } from '../data/textIndex';
import { DEFAULT_TRANSLATION, READING_DEFAULTS, createReadingPrefsStore, mergeLoadedPrefs, type ReadingAdjust, type ReadingPrefs } from '../data/readingPrefs';

const highlights = createSnapshotProvider<BibleHighlightsRepository, BibleHighlight[]>('as marcações da Bíblia', createLocalHighlights);
export const useHighlights = highlights.use;
export const useHighlightsMaybe = highlights.useMaybe;

const plans = createSnapshotProvider<BiblePlansRepository, PlanWithReads[]>('os planos de leitura', createLocalPlans);
export const usePlans = plans.use;
export const usePlansMaybe = plans.useMaybe;

const bundled = createBundledText([BLIVRE, BPM]);
const BUNDLED_ABBRS = [BLIVRE.abbr, BPM.abbr];

interface BibleText {
  text: BibleTextSource;
  /** cache síncrono de capítulos em memória com preparo antecipado */
  chapterCache: ChapterCache;
  translations: Translation[];
  /** tradução escolhida (se sumiu da lista, a primeira) */
  translation: Translation;
  setTranslation(id: string): void;
  last: ReadingPrefs['last'];
  setLast(book: string, chapter: number, verse?: number | null): void;
  /** ajustes de leitura (tamanho, entrelinhas, letras, números) */
  reading: ReadingAdjust;
  setReading(patch: Partial<ReadingAdjust>): void;
  resetReading(): void;
  /** recarrega a lista de traduções (depois de importar ou remover) */
  refreshTranslations(): void;
  /** traduções importadas pelo usuário, só neste aparelho */
  imported: ImportedTextSource;
  downloadController: BibleDownloadController;
  /** siglas das traduções que vêm no app (não podem repetir na importação) */
  bundledAbbrs: readonly string[];
  /** texto da tradução em memória para a busca (carrega na primeira busca) */
  textIndex: TextIndex;
  recentSearches: RecentSearches;
}

const TextContext = createContext<BibleText | null>(null);
const FALLBACK: Translation = { id: BLIVRE.id, abbr: BLIVRE.abbr, name: BLIVRE.name, credit: BLIVRE.credit, source: 'bundled' };

export function BibleProvider({
  db,
  userId,
  storage,
  downloadController,
  children,
}: {
  db: LocalDb;
  userId: string | null;
  storage: KeyValueStorage;
  downloadController: BibleDownloadController;
  children: ReactNode;
}) {
  const prefsStore = useMemo(() => createReadingPrefsStore(storage), [storage]);
  const imported = useMemo(() => createImportedText(db), [db]);
  const text = useMemo(() => combineSources(bundled, imported), [imported]);
  const chapterCache = useMemo(() => createChapterCache(text), [text]);
  const textIndex = useMemo(() => createTextIndex(text), [text]);
  const recentSearches = useMemo(() => createRecentSearches(storage), [storage]);
  const [prefs, setPrefs] = useState<ReadingPrefs>({ translationId: DEFAULT_TRANSLATION, last: null, ...READING_DEFAULTS });
  // campos mudados antes de a leitura do arranque terminar: ela não pode desfazê-los
  const touched = useRef(new Set<keyof ReadingPrefs>());
  const [translations, setTranslations] = useState<Translation[]>([FALLBACK]);
  const [version, setVersion] = useState(0);

  useEffect(() => { void downloadController.setSession(userId); }, [downloadController, userId]);
  // Progresso não entra neste contexto amplo: só a publicação atualiza o catálogo do leitor.
  useEffect(() => {
    let previous: Translation | null = null;
    const updateCatalog = () => {
      const completed = downloadController.getSnapshot().completed;
      if (!completed || completed === previous) return;
      previous = completed;
      textIndex.drop(completed.id);
      chapterCache.drop(completed.id);
      setVersion((v) => v + 1);
    };
    updateCatalog();
    return downloadController.subscribe(updateCatalog);
  }, [downloadController, textIndex, chapterCache]);

  useEffect(() => void prefsStore.load().then((loaded) => setPrefs((cur) => mergeLoadedPrefs(cur, loaded, touched.current))), [prefsStore]);
  useEffect(() => {
    let active = true;
    void text.translations().then((l) => active && setTranslations(l.length ? l : [FALLBACK]));
    return () => {
      active = false;
    };
  }, [text, version]);

  const update = useCallback(
    (fn: (p: ReadingPrefs) => ReadingPrefs) =>
      setPrefs((p) => {
        const next = fn(p);
        if (next !== p) {
          for (const k of Object.keys(next) as (keyof ReadingPrefs)[]) if (next[k] !== p[k]) touched.current.add(k);
          void prefsStore.save(next);
        }
        return next;
      }),
    [prefsStore],
  );
  const setLast = useCallback((book: string, chapter: number, verse: number | null = null) =>
    update((p) => (p.last?.book === book && p.last.chapter === chapter && p.last.verse === verse ? p : { ...p, last: { book, chapter, verse } })), [update]);

  const activeTranslation = translations.find((t) => t.id === prefs.translationId.replace(/^online-/, 'offline-')) ?? translations[0] ?? FALLBACK;

  // Prepara sem espera o capítulo de "Continuar lendo" e o do versículo do dia; com o app ocioso, aquece o índice.
  useEffect(() => {
    const resume = prefs.last ?? { book: 'GEN', chapter: 1 };
    const daily = verseOfDay(localNow().date);
    chapterCache.prefetch(activeTranslation.id, resume.book, resume.chapter);
    chapterCache.prefetch(activeTranslation.id, daily.book, daily.chapter);
  }, [chapterCache, activeTranslation.id, prefs.last]);

  useEffect(() => {
    let cancelled = false;
    let idleId: number | null = null;
    const idle = (globalThis as { requestIdleCallback?: (cb: () => void) => number; cancelIdleCallback?: (id: number) => void });
    const timer = setTimeout(() => {
      if (cancelled) return;
      const run = () => {
        if (!cancelled) void textIndex.load(activeTranslation.id).catch(() => {});
      };
      if (typeof idle.requestIdleCallback === 'function') idleId = idle.requestIdleCallback(run);
      else run();
    }, 1200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (idleId !== null && typeof idle.cancelIdleCallback === 'function') idle.cancelIdleCallback(idleId);
    };
  }, [textIndex, activeTranslation.id]);

  const value = useMemo<BibleText>(
    () => ({
      text,
      chapterCache,
      translations,
      translation: activeTranslation,
      setTranslation: (id) => update((p) => (p.translationId === id ? p : { ...p, translationId: id })),
      last: prefs.last,
      setLast,
      reading: { fontSize: prefs.fontSize, lineHeight: prefs.lineHeight, letterSpacing: prefs.letterSpacing, fontWeight: prefs.fontWeight, verseNumbers: prefs.verseNumbers },
      setReading: (patch) => update((p) => ((Object.keys(patch) as (keyof ReadingAdjust)[]).every((k) => p[k] === patch[k]) ? p : { ...p, ...patch })),
      resetReading: () => update((p) => ({ ...p, ...READING_DEFAULTS })),
      refreshTranslations: () => {
        chapterCache.drop();
        setVersion((v) => v + 1);
      },
      imported,
      downloadController,
      bundledAbbrs: BUNDLED_ABBRS,
      textIndex,
      recentSearches,
    }),
    [text, chapterCache, translations, activeTranslation, prefs, update, setLast, imported, downloadController, textIndex, recentSearches],
  );

  return (
    <TextContext.Provider value={value}>
      <highlights.Provider db={db} userId={userId}>
        <plans.Provider db={db} userId={userId}>
          {children}
        </plans.Provider>
      </highlights.Provider>
    </TextContext.Provider>
  );
}

export function useBibleText(): BibleText {
  const ctx = useContext(TextContext);
  if (!ctx) throw new Error('useBibleText precisa de <BibleProvider>');
  return ctx;
}

/** Avisa em qualquer tela quando um download de tradução termina por trás. */
export function BibleDownloadNotice() {
  const { downloadController } = useBibleText();
  const toast = useToast();
  const seen = useRef<string | null>(downloadController.getSnapshot().completed?.id ?? null);
  useEffect(() => {
    return downloadController.subscribe(() => {
      const done = downloadController.getSnapshot().completed;
      if (!done || done.id === seen.current) return;
      seen.current = done.id;
      toast({ message: `${done.name} pronta para ler sem internet` });
    });
  }, [downloadController, toast]);
  return null;
}
