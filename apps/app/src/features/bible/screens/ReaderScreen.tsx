// Leitor da Bíblia fiel ao protótipo Main.dc.html: moldura fixa do Screen (voltar, "Livro Cap ⌄" + tradução, Aa, …),
// chip do plano, cartão branco r24 com os versículos, seção "Fim de …" com marcar lido e itens ligados, e rodapé
// flutuante (anterior · Pergunte ao Glife · próximo) ou barra invertida do trecho ao tocar em versículos.
import {
  annotationDraft,
  copyText,
  formatRef,
  getBook,
  groupVerses,
  parseOsis,
  planStatus,
  toOsis,
  type BibleHighlight,
  type HighlightMark,
  type HighlightStyle,
} from '@glife/domain/bible';
import * as Clipboard from 'expo-clipboard';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import {
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Languages,
  Layers,
  Share2,
  StickyNote,
  Target,
  Type,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Share, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { errorText } from '@/shared/lib/errorText';
import {
  BackHeader,
  Button,
  Card,
  EmptyState,
  Icon,
  IconButton,
  ListGroup,
  Mascot,
  NavRow,
  OverflowMenu,
  Screen,
  SectionHeader,
  Spinner,
  Text,
  makeStyles,
  moduleColors,
  moduleHue,
  usePress,
  useReduceMotion,
  useTheme,
  useToast,
  type OverflowMenuItem,
} from '@/shared/ui';

import { BibleAiSheet } from '../components/BibleAiSheet';
import { bibleAiContext, type BibleAiContext } from '../components/bibleAiContext';
import { ChaptersSheet } from '../components/ChaptersSheet';
import { LinkedItemsSheet } from '../components/LinkedItemsSheet';
import { LinkPassageSheet } from '../components/LinkPassageSheet';
import { neighborChapter } from '../components/navigation';
import { PassageBar } from '../components/PassageBar';
import { passageBlocks } from '../components/builtinActions';
import { rangeLabel } from '../components/passageLabel';
import { ReadingSheet } from '../components/ReadingSheet';
import {
  activePlanForChapter,
  chapterCopyText,
  estimateVerseFromScroll,
  readChaptersInBook,
} from '../components/readerLogic';
import { VerseRow } from '../components/VerseRow';
import { useBibleText, useHighlightsMaybe, usePlansMaybe } from '../hooks/BibleData';
import { useChapter } from '../hooks/useChapter';
import { useChapterLinks } from '../hooks/useChapterLinks';
import { usePlanViews } from '../hooks/usePlanStatuses';
import { useReadingPosition } from '../hooks/useReadingPosition';

const FLASH_MS = 1600;
const SCROLL_TRACK_MS = 450;

export function ReaderScreen() {
  const { livro, cap, v, plano } = useLocalSearchParams<{ livro: string; cap: string; v?: string; plano?: string }>();
  const book = getBook(String(livro ?? '').toUpperCase());
  const chapter = Number(cap);
  // Troca de capítulo fica nesta tela (só o conteúdo desliza; cabeçalho e rodapé ficam parados).
  const [step, setStep] = useState<ChapterStep>(0);
  const change = useCallback((to: { book: string; chapter: number }, dir: 1 | -1) => {
    setStep(dir);
    router.setParams({ livro: to.book, cap: String(to.chapter), v: undefined, plano: undefined });
  }, []);
  if (!book || !Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters) {
    return (
      <Screen header={<BackHeader title="Bíblia" fallback="/biblia" />}>
        <EmptyState title="Capítulo não encontrado" message="Esse livro ou capítulo não existe." mood="pensando" />
      </Screen>
    );
  }
  return (
    <Reader
      key={`${book.code}.${chapter}`}
      book={book.code}
      chapter={chapter}
      target={Number(v) || null}
      planId={plano ?? null}
      enterFrom={step}
      onChange={change}
    />
  );
}

/** 1 = próximo (entra pela direita), -1 = anterior (pela esquerda), 0 = abriu agora (sem deslize interno). */
type ChapterStep = 1 | -1 | 0;

interface ReaderProps {
  book: string;
  chapter: number;
  target: number | null;
  planId: string | null;
  enterFrom: ChapterStep;
  onChange(to: { book: string; chapter: number }, dir: 1 | -1): void;
}

function Reader({ book, chapter, target, planId, enterFrom, onChange }: ReaderProps) {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const reduceMotion = useReduceMotion();
  const { translation, setLast, reading, setReading, resetReading } = useBibleText();
  const [retry, setRetry] = useState(0);
  const state = useChapter(translation.id, book, chapter, retry);
  const verses = useMemo(() => (state.status === 'ready' ? state.verses : []), [state]);

  // Se algo ainda demorar, esqueleto/spinner só aparece depois de 300 ms (nunca pisca).
  const loadingKey = `${translation.id}/${book}/${chapter}/${retry}`;
  const [delayedKey, setDelayedKey] = useState<string | null>(null);
  useEffect(() => {
    if (state.status !== 'loading') return;
    const id = setTimeout(() => setDelayedKey(loadingKey), t.motion.skeletonDelay);
    return () => clearTimeout(id);
  }, [state.status, loadingKey, t.motion.skeletonDelay]);
  const showLoading = state.status === 'loading' && delayedKey === loadingKey;

  const highlightsRepo = useHighlightsMaybe();
  const plansRepo = usePlansMaybe()?.repo ?? null;
  const linked = useChapterLinks(book, chapter, verses.length);
  const bookInfo = getBook(book)!;
  const name = bookInfo.name;
  const plans = usePlanViews();
  const planMatch = useMemo(() => activePlanForChapter(book, chapter, planId, plans.views, plans.today), [book, chapter, planId, plans.views, plans.today]);
  const readChapters = useMemo(() => readChaptersInBook(book, plans.views), [book, plans.views]);

  const [selected, setSelected] = useState<number[]>([]);
  const [chosenMode, setMode] = useState<HighlightStyle | null>(null);
  const [flash, setFlash] = useState<number | null>(target);
  const [sheet, setSheet] = useState<{ verse: number | null } | null>(null);
  const [picker, setPicker] = useState<'chapters' | 'reading' | 'link' | null>(null);
  const [aiContext, setAiContext] = useState<BibleAiContext | null>(null);
  const [busy, setBusy] = useState(false);

  const dbMarks = useMemo(() => {
    const prefix = `${book}.${chapter}.`;
    const m = new Map<number, BibleHighlight>();
    for (const h of highlightsRepo?.data ?? []) if (h.ref.startsWith(prefix)) m.set(Number(h.ref.slice(prefix.length)), h);
    return m;
  }, [highlightsRepo?.data, book, chapter]);

  // Estado otimista local vinculado ao snapshot atual: descarta sozinho assim que o banco confirmar.
  const [optimisticMarks, setOptimisticMarks] = useState<{ base: Map<number, BibleHighlight>; overrides: Map<number, HighlightMark | null> } | null>(null);
  const [optimisticRead, setOptimisticRead] = useState<{ base: boolean; value: boolean } | null>(null);

  useFocusEffect(useCallback(() => () => setAiContext(null), []));

  const openAi = (vs: readonly number[]) => {
    if (state.status !== 'ready') return;
    const context = bibleAiContext({ book, chapter, verses: vs, texts: verses, translation });
    if (context) {
      setSheet(null);
      setAiContext(context);
    }
  };

  const scrollRef = useRef<KeyboardAwareScrollViewRef | null>(null);
  const scrolledToTarget = useRef(false);
  const listTop = useRef(0);
  const verseYs = useRef(new Map<number, number>());
  const lastTrack = useRef(0);

  const rememberVerse = useReadingPosition(book, chapter, target, setLast);
  useEffect(() => {
    if (flash === null || state.status !== 'ready') return;
    const id = setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(id);
  }, [flash, state.status]);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const now = Date.now();
      if (now - lastTrack.current < SCROLL_TRACK_MS) return;
      lastTrack.current = now;
      const estimated = estimateVerseFromScroll(e.nativeEvent.contentOffset.y, verseYs.current, listTop.current);
      if (estimated !== null) rememberVerse(estimated);
    },
    [rememberVerse],
  );

  const marks = useMemo(() => {
    if (!optimisticMarks || optimisticMarks.base !== dbMarks || !optimisticMarks.overrides.size) return dbMarks;
    const next = new Map(dbMarks);
    for (const [v, ov] of optimisticMarks.overrides) {
      if (ov === null) next.delete(v);
      else {
        const existing = next.get(v);
        next.set(v, {
          id: existing?.id ?? `opt-${v}`,
          user_id: existing?.user_id ?? '',
          ref: `${book}.${chapter}.${v}`,
          color: ov.color,
          style: ov.style,
          char_start: null,
          char_end: null,
          created_at: existing?.created_at ?? '',
          updated_at: existing?.updated_at ?? '',
          deleted_at: null,
        });
      }
    }
    return next;
  }, [dbMarks, optimisticMarks, book, chapter]);

  const toggle = useCallback(
    (verse: number) => {
      if (!selected.includes(verse)) rememberVerse(verse);
      setSelected((cur) => (cur.includes(verse) ? cur.filter((x) => x !== verse) : [...cur, verse].sort((a, b) => a - b)));
    },
    [rememberVerse, selected],
  );
  const openLinked = useCallback((verse: number) => setSheet({ verse }), []);
  const openRef = useCallback((href: string) => router.push(href as Href), []);
  const onLayoutY = useCallback(
    (verse: number, y: number) => {
      verseYs.current.set(verse, y);
      if (verse !== target || scrolledToTarget.current) return;
      scrolledToTarget.current = true;
      scrollRef.current?.scrollTo({ y: Math.max(0, listTop.current + y - t.space[12]), animated: true });
    },
    [target, t.space],
  );

  const refs = (vs: readonly number[]) => vs.map((x) => `${book}.${chapter}.${x}`);

  const restoreMarks = async (prev: readonly { verse: number; mark: HighlightMark | null }[]) => {
    if (!highlightsRepo) return;
    try {
      const toClear = prev.filter((p) => p.mark === null).map((p) => `${book}.${chapter}.${p.verse}`);
      if (toClear.length) await highlightsRepo.repo.clear(toClear);
      const byKey = new Map<string, { mark: HighlightMark; refs: string[] }>();
      for (const p of prev) {
        if (!p.mark) continue;
        const k = `${p.mark.style}:${p.mark.color}`;
        const cur = byKey.get(k);
        if (cur) cur.refs.push(`${book}.${chapter}.${p.verse}`);
        else byKey.set(k, { mark: p.mark, refs: [`${book}.${chapter}.${p.verse}`] });
      }
      for (const g of byKey.values()) await highlightsRepo.repo.set(g.refs, g.mark);
    } catch (e) {
      toast({ message: `Não deu para desfazer: ${errorText(e)}` });
    }
  };

  const applyMark = async (m: HighlightMark) => {
    if (!highlightsRepo || !selected.length) return;
    const vs = [...selected];
    const snapshot = vs.map((v) => {
      const ex = marks.get(v);
      return { verse: v, mark: ex ? { color: ex.color, style: ex.style } : null };
    });
    const label = rangeLabel(book, chapter, vs);
    // Otimista: pinta na hora e fecha a barra.
    setOptimisticMarks((cur) => {
      const overrides = new Map(cur?.base === dbMarks ? cur.overrides : undefined);
      for (const v of vs) overrides.set(v, m);
      return { base: dbMarks, overrides };
    });
    setSelected([]);
    setBusy(true);
    try {
      await highlightsRepo.repo.set(refs(vs), m);
      const COLOR_LABEL = { yellow: 'amarelo', green: 'verde', blue: 'azul', pink: 'rosa' } as const;
      toast({
        message: `${m.style === 'underline' ? 'Sublinhado' : 'Grifado'} em ${COLOR_LABEL[m.color]} · ${label}`,
        actionLabel: 'Desfazer',
        onAction: () => void restoreMarks(snapshot),
      });
    } catch (e) {
      setOptimisticMarks(null);
      toast({ message: `Não deu para salvar a marcação: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  };

  const clearMark = async () => {
    if (!highlightsRepo || !selected.length) return;
    const vs = [...selected];
    const snapshot = vs.map((v) => {
      const ex = marks.get(v);
      return { verse: v, mark: ex ? { color: ex.color, style: ex.style } : null };
    });
    setOptimisticMarks((cur) => {
      const overrides = new Map(cur?.base === dbMarks ? cur.overrides : undefined);
      for (const v of vs) overrides.set(v, null);
      return { base: dbMarks, overrides };
    });
    setSelected([]);
    setBusy(true);
    try {
      await highlightsRepo.repo.clear(refs(vs));
      toast({
        message: `Marcação apagada · ${rangeLabel(book, chapter, vs)}`,
        actionLabel: 'Desfazer',
        onAction: () => void restoreMarks(snapshot),
      });
    } catch (e) {
      setOptimisticMarks(null);
      toast({ message: `Não deu para apagar a marcação: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  };

  const annotate = (vs: readonly number[]) => {
    const blocks = passageBlocks({ book, chapter, verses: [...vs], texts: verses });
    const { title, body } = annotationDraft(blocks);
    setSelected([]);
    setSheet(null);
    router.push({ pathname: '/nota/nova', params: { titulo: title, corpo: body } });
  };

  const copySelected = async (vs: readonly number[]) => {
    const blocks = passageBlocks({ book, chapter, verses: [...vs], texts: verses });
    await Clipboard.setStringAsync(copyText(blocks, translation.abbr));
    setSelected([]);
    toast({ message: `Copiado · ${rangeLabel(book, chapter, vs)}` });
  };

  const copyWholeChapter = async () => {
    if (state.status !== 'ready') return;
    await Clipboard.setStringAsync(chapterCopyText(book, chapter, verses, translation.abbr));
    toast({ message: `${name} ${chapter} copiado` });
  };

  const shareWholeChapter = async () => {
    if (state.status !== 'ready') return;
    const text = chapterCopyText(book, chapter, verses, translation.abbr);
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(text);
      toast({ message: `${name} ${chapter} copiado para compartilhar` });
      return;
    }
    try {
      await Share.share({ message: text, title: `${name} ${chapter}` });
    } catch {
      // usuário cancelou o menu do aparelho
    }
  };

  const current = useMemo((): HighlightMark | null => {
    const first = marks.get(selected[0] ?? -1);
    if (!first) return null;
    return selected.every((x) => marks.get(x)?.color === first.color && marks.get(x)?.style === first.style)
      ? { color: first.color, style: first.style }
      : null;
  }, [marks, selected]);
  const mode: HighlightStyle = chosenMode ?? current?.style ?? 'highlight';

  // Marcar / desfazer capítulo lido no plano (otimista, volta atrás com aviso se falhar).
  const chapterOsis = `${book}.${chapter}`;
  const dbIsRead = planMatch ? planMatch.view.reads.some((r) => r.ref === chapterOsis) : false;
  const isChapterRead = optimisticRead && optimisticRead.base === dbIsRead ? optimisticRead.value : dbIsRead;

  const togglePlanRead = async () => {
    if (!planMatch || !plansRepo) return;
    const next = !isChapterRead;
    const { plan, reads } = planMatch.view;
    setOptimisticRead({ base: dbIsRead, value: next });
    try {
      if (next) {
        await plansRepo.markRead(plan.id, [chapterOsis], plans.today);
        const after = planStatus(plan, [...reads, { ref: chapterOsis, read_on: plans.today }], plans.today);
        if (after.completed) await plansRepo.complete(plan.id);
        toast({
          message: after.completed
            ? `Plano “${plan.name}” concluído`
            : `Dia ${planMatch.day.n} concluído · sequência de ${after.streak} ${after.streak === 1 ? 'dia' : 'dias'}`,
        });
      } else {
        await plansRepo.unmarkRead(plan.id, chapterOsis);
        toast({ message: 'Leitura desmarcada' });
      }
    } catch (e) {
      setOptimisticRead(null);
      toast({ message: `Não deu para atualizar o plano: ${errorText(e)}` });
    }
  };

  const prev = neighborChapter(book, chapter, -1);
  const next = neighborChapter(book, chapter, 1);
  const go = (to: { book: string; chapter: number } | null, back = false) => {
    if (to) onChange(to, back ? -1 : 1);
  };

  // Só o conteúdo desliza na troca de capítulo; cabeçalho e rodapé ficam parados.
  const enter = useSharedValue(enterFrom === 0 ? 1 : 0);
  useEffect(() => {
    if (enterFrom === 0) return;
    const [x1, y1, x2, y2] = t.easing.enter;
    enter.set(withTiming(1, { duration: reduceMotion ? t.motion.reduced : t.motion.gentle, easing: Easing.bezier(x1, y1, x2, y2) }));
  }, [enter, enterFrom, reduceMotion, t]);
  const offset = reduceMotion ? 0 : enterFrom * t.motion.enterOffset;
  const contentStyle = useAnimatedStyle(() => ({ opacity: enter.get(), transform: [{ translateX: (1 - enter.get()) * offset }] }));

  const menuItems: OverflowMenuItem[] = [
    { label: 'Ir para capítulo', icon: Layers, onPress: () => { setSelected([]); setPicker('chapters'); } },
    { label: 'Trocar tradução', icon: Languages, onPress: () => router.push('/biblia/traducoes' as Href) },
    { label: 'Leitura', icon: Type, onPress: () => { setSelected([]); setPicker('reading'); } },
    { label: 'Copiar capítulo', icon: Copy, onPress: () => void copyWholeChapter() },
    { label: 'Compartilhar', icon: Share2, onPress: () => void shareWholeChapter() },
  ];

  const selBase = selected.length ? rangeLabel(book, chapter, selected) : '';
  const selLabel = selected.length > 1 ? `${selBase} · ${selected.length} versículos` : selBase;
  const linkOsis = useMemo(() => {
    if (!selected.length) return chapterOsis;
    const grouped = groupVerses(book, chapter, selected);
    return grouped[0] ? toOsis(grouped[0]) : chapterOsis;
  }, [book, chapter, chapterOsis, selected]);

  const bibleColors = moduleColors(moduleHue.bible, t.scheme);
  const sheetItems = sheet ? (sheet.verse === null ? linked.chapter : (linked.byVerse.get(sheet.verse) ?? [])) : [];
  const sheetTitle = sheet ? formatRef(sheet.verse === null ? { book, chapter } : { book, chapter, verse: sheet.verse }, 'name') : '';

  const readerFooter =
    selected.length === 0 ? (
      <View style={s.navRow}>
        <ReaderNavButton
          icon={ChevronLeft}
          label={prev ? `Capítulo anterior, ${getBook(prev.book)?.name} ${prev.chapter}` : 'Início da Bíblia'}
          disabled={!prev}
          onPress={() => go(prev, true)}
        />
        <GlifeFooterButton
          chapterLabel={`${name} ${chapter}`}
          disabled={state.status !== 'ready'}
          onPress={() => openAi([])}
        />
        <ReaderNavButton
          icon={ChevronRight}
          label={next ? `Próximo capítulo, ${getBook(next.book)?.name} ${next.chapter}` : 'Fim da Bíblia'}
          disabled={!next}
          onPress={() => go(next)}
        />
      </View>
    ) : undefined;

  return (
    <View style={s.host}>
      <Screen
        scrollRef={scrollRef}
        onScroll={onScroll}
        header={
          <BackHeader
            title={`${name} ${chapter}`}
            subtitle={translation.name}
            backLabel="Bíblia"
            fallback="/biblia"
            titleChevron
            titleAccessibilityLabel={`Escolher capítulo de ${name}`}
            onTitlePress={() => {
              setSelected([]);
              setPicker('chapters');
            }}
            right={
              <>
                <IconButton
                  icon={Type}
                  label="Leitura: tamanho e espaçamento"
                  onPress={() => {
                    setSelected([]);
                    setPicker('reading');
                  }}
                />
                <OverflowMenu items={menuItems} />
              </>
            }
          />
        }
        footer={readerFooter}
      >
        <Animated.View style={[s.body, contentStyle]}>
          {planMatch && (
            <PlanChip
              label={`${planMatch.view.plan.name} · leitura do dia ${planMatch.day.n}`}
              bg={bibleColors.soft}
              fg={bibleColors.strong}
              onPress={() => router.push(`/biblia/planos/${planMatch.view.plan.id}` as Href)}
            />
          )}

          {state.status === 'loading' && showLoading && (
            <Card>
              <View style={s.loadingBox}>
                <Spinner />
              </View>
            </Card>
          )}
          {state.status === 'missing' && (
            <EmptyState compact message={`A ${translation.name} não tem ${name} ${chapter}. Troque a tradução em Traduções.`} />
          )}
          {state.status === 'error' && (
            <EmptyState
              compact
              message="Não deu para abrir o texto deste capítulo. Tente de novo."
              actionLabel="Tentar novamente"
              onAction={() => setRetry((n) => n + 1)}
            />
          )}

          {state.status === 'ready' && (
            <View onLayout={(e) => (listTop.current = e.nativeEvent.layout.y)}>
              <Card>
                {verses.map((text, i) =>
                  text ? (
                    <VerseRow
                      key={i}
                      verse={i + 1}
                      text={text}
                      highlight={marks.get(i + 1)}
                      selected={selected.includes(i + 1)}
                      flash={flash === i + 1}
                      linked={linked.byVerse.get(i + 1)?.length ?? 0}
                      reading={reading}
                      onPress={toggle}
                      onLinkedPress={openLinked}
                      onRefPress={openRef}
                      onLayoutY={onLayoutY}
                    />
                  ) : null,
                )}
              </Card>
            </View>
          )}

          {state.status === 'ready' && (planMatch || linked.all.length > 0) && (
            <View style={s.endBlock}>
              <SectionHeader title={`Fim de ${name} ${chapter}`} meta={translation.name} />
              <ListGroup>
                {planMatch && (
                  <View style={s.planDoneRow}>
                    <View style={[s.planDoneIcon, isChapterRead ? s.planDoneIconOn : s.planDoneIconOff]}>
                      <Icon icon={Check} size={t.icon.blockSmall} color={isChapterRead ? 'onAccent' : 'textTertiary'} />
                    </View>
                    <View style={s.grow}>
                      <Text variant="item" numberOfLines={1}>
                        {isChapterRead ? 'Lido hoje' : 'Terminou o capítulo?'}
                      </Text>
                      <Text variant="caption" tone="tertiary" numberOfLines={1}>
                        {isChapterRead
                          ? `Dia ${planMatch.day.n} de ${planMatch.view.plan.days} · ${planMatch.view.plan.name}`
                          : 'Marque para avançar o plano'}
                      </Text>
                    </View>
                    <Button
                      label={isChapterRead ? 'Desfazer' : 'Marcar lido'}
                      variant={isChapterRead ? 'neutral' : 'primary'}
                      size="sm"
                      selfAlign="center"
                      haptic
                      onPress={() => void togglePlanRead()}
                    />
                  </View>
                )}
                {linked.all.map((item) => {
                  const isEvent = item.href.startsWith('/agenda/');
                  return (
                    <NavRow
                      key={item.id}
                      icon={isEvent ? CalendarCheck : StickyNote}
                      iconSize="md"
                      module={isEvent ? 'agenda' : 'notes'}
                      label={item.title}
                      meta={item.meta ?? [...new Set(item.links.map((l) => l.target_ref))].map(refLabel).join(' · ')}
                      onPress={() => router.push(item.href as Href)}
                    />
                  );
                })}
              </ListGroup>
            </View>
          )}

          {translation.credit && (
            <Text variant="caption" tone="quaternary" style={s.credit}>
              {translation.credit}
            </Text>
          )}
        </Animated.View>
      </Screen>

      {selected.length > 0 && (
        <PassageBar
          refLabel={selLabel}
          mode={mode}
          onModeChange={setMode}
          current={current}
          busy={busy || !highlightsRepo}
          onMark={(m) => void applyMark(m)}
          onClear={() => void clearMark()}
          onAnnotate={() => annotate(selected)}
          onCopy={() => void copySelected(selected)}
          onLink={() => setPicker('link')}
          onAskGlife={() => openAi(selected)}
          onClose={() => setSelected([])}
        />
      )}

      {aiContext && <BibleAiSheet context={aiContext} onClose={() => setAiContext(null)} />}

      <ChaptersSheet
        visible={picker === 'chapters'}
        bookCode={book}
        currentChapter={chapter}
        readChapters={readChapters}
        onSelect={(ch) => {
          setPicker(null);
          if (ch !== chapter) onChange({ book, chapter: ch }, ch > chapter ? 1 : -1);
        }}
        onChangeBook={() => {
          setPicker(null);
          router.push('/biblia/livros' as Href);
        }}
        onClose={() => setPicker(null)}
      />

      <ReadingSheet
        visible={picker === 'reading'}
        onClose={() => setPicker(null)}
        reading={reading}
        translationName={translation.name}
        onChange={setReading}
        onReset={resetReading}
        onOpenTranslations={() => {
          setPicker(null);
          router.push('/biblia/traducoes' as Href);
        }}
      />

      <LinkPassageSheet
        visible={picker === 'link'}
        label={selBase || `${name} ${chapter}`}
        osis={linkOsis}
        onClose={() => setPicker(null)}
        onLinked={() => {
          setPicker(null);
          setSelected([]);
        }}
      />

      <LinkedItemsSheet
        visible={sheet !== null}
        title={sheetTitle}
        items={sheetItems}
        onClose={() => setSheet(null)}
        onAskAi={state.status === 'ready' ? () => openAi(sheet?.verse ? [sheet.verse] : []) : undefined}
        onAnnotate={() => annotate(sheet?.verse ? [sheet.verse] : [])}
      />
    </View>
  );
}

function PlanChip({ label, bg, fg, onPress }: { label: string; bg: string; fg: string; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={s.chipWrap}>
      <Animated.View style={[s.planChip, { backgroundColor: bg }, press.style]}>
        <Target size={t.icon.small} color={fg} strokeWidth={t.icon.strokeWidth} />
        <Text variant="tag" numberOfLines={1} style={[s.planChipText, { color: fg }]}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function ReaderNavButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: typeof ChevronLeft;
  label: string;
  disabled: boolean;
  onPress(): void;
}) {
  const s = useStyles();
  const press = usePress(disabled);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[s.navBtn, disabled && s.disabled, press.style]}>
        <Icon icon={icon} color="text" />
      </Animated.View>
    </Pressable>
  );
}

function GlifeFooterButton({ chapterLabel, disabled, onPress }: { chapterLabel: string; disabled: boolean; onPress(): void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress(disabled);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Pergunte ao Glife sobre ${chapterLabel}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={s.glifePillSlot}
    >
      <Animated.View style={[s.glifePill, disabled && s.disabled, press.style]}>
        <View style={s.glifeBadge}>
          <Mascot size={t.size.glifeMascotMini} activity="peek" eyes={t.colors.tonal} />
        </View>
        <View style={s.grow}>
          <Text variant="chip" style={s.glifeTitle} numberOfLines={1}>
            Pergunte ao Glife
          </Text>
          <Text variant="headerCaption" tone="tertiary" numberOfLines={1}>
            Sobre {chapterLabel} ou um versículo
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

function refLabel(osis: string): string {
  const ref = parseOsis(osis);
  return ref ? formatRef(ref) : osis;
}

const useStyles = makeStyles((t) => ({
  host: { flex: 1, backgroundColor: t.colors.bg },
  body: { gap: t.layout.blockGap },
  loadingBox: { paddingVertical: t.space[8], alignItems: 'center', justifyContent: 'center' },
  chipWrap: { alignSelf: 'flex-start', maxWidth: '100%' },
  planChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1.5],
    height: t.size.planChip,
    paddingLeft: t.space[2.5],
    paddingRight: t.space[3],
    borderRadius: t.radius.full,
    maxWidth: '100%',
  },
  planChipText: { flexShrink: 1 },
  endBlock: { gap: t.space[3] },
  planDoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.listRow,
    paddingVertical: t.space[3],
  },
  planDoneIcon: {
    width: t.size.moduleIcon,
    height: t.size.moduleIcon,
    borderRadius: t.radius.icon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planDoneIconOn: { backgroundColor: t.colors.accent },
  planDoneIconOff: { backgroundColor: t.colors.track },
  grow: { flex: 1, minWidth: t.space[0], gap: t.space[0.5] },
  credit: { paddingHorizontal: t.space[1] },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  navBtn: {
    width: t.size.readerNavBtn,
    height: t.size.readerNavBtn,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.card,
    boxShadow: t.colors.shadow.level2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glifePillSlot: { flex: 1, minWidth: t.space[0] },
  glifePill: {
    height: t.size.readerNavBtn,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.card,
    boxShadow: t.colors.shadow.level2,
    paddingLeft: t.space[2],
    paddingRight: t.space[4],
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
  },
  glifeBadge: {
    width: t.size.glifeAvatarSm,
    height: t.size.glifeAvatarSm,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.tonal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glifeTitle: { fontFamily: t.type.emphasis.font },
  disabled: { opacity: t.opacity.disabled },
}));
