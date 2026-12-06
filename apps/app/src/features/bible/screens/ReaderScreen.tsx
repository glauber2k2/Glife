// Leitor da Bíblia (protótipo Bíblia, 06/12/2026): cabeçalho fixo de detalhe (título abre os capítulos; Aa e "…"),
// abertura centrada do capítulo, um versículo por bloco com o número em DM Mono, e no fim "Fim de Livro N" (marcar
// lido no plano e o que está ligado ao capítulo). Rodapé fixo: ‹ · "Perguntar ao Glife" · ›. Tocar em versículos
// seleciona (tonal) e troca o rodapé pela barra do trecho. `?v=` rola até o versículo e o destaca.
import { dayLabel, formatRef, getBook, parseOsis, planStatus, schedule, type BibleHighlight, type HighlightMark } from '@glife/domain/bible';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, Copy, Ellipsis, Languages, Layers, Link2, NotebookPen, Share2, StickyNote, Type } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, ScrollView, Share, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { aiContext, type AiContext } from '@/shared/lib/aiPrompt';
import { errorText } from '@/shared/lib/errorText';
import { askGlifeAi } from '@/shared/navigation/askGlifeAi';
import { GlifeAsk } from '@/shared/navigation/GlifeAsk';
import { BackHeader, Button, EmptyState, IconButton, ListGroup, SectionHeader, Spinner, Text, makeStyles, moduleColors, moduleHue, useReduceMotion, useTheme, useToast } from '@/shared/ui';

import { passageActions, type PassageContext } from '../components/actions';
import { BibleHeader } from '../components/BibleScaffold';
import { BibleRow } from '../components/BibleRow';
import { bibleAiContext } from '../components/bibleAiContext';
import { registerBuiltinActions } from '../components/builtinActions';
import { ChapterHeader } from '../components/ChapterHeader';
import { ChaptersSheet } from '../components/ChaptersSheet';
import { LinkedItemsSheet } from '../components/LinkedItemsSheet';
import { neighborChapter } from '../components/navigation';
import { COLOR_NAMES, PassageBar } from '../components/PassageBar';
import { rangeLabel } from '../components/passageLabel';
import { PopMenu, type PopMenuItem } from '../components/PopMenu';
import { ReadingSheet } from '../components/ReadingSheet';
import { readMinutes } from '../components/readerChrome';
import { VerseRow } from '../components/VerseRow';
import { useBibleText, useHighlightsMaybe, usePlansMaybe } from '../hooks/BibleData';
import { useChapter } from '../hooks/useChapter';
import { useChapterLinks } from '../hooks/useChapterLinks';
import { usePlanViews, type PlanView } from '../hooks/usePlanStatuses';
import { useReadingPosition } from '../hooks/useReadingPosition';

registerBuiltinActions();

const FLASH_MS = 1600;
/** saudação do Glife: aparece uma vez por sessão, 0,9 s depois de abrir, e some aos 5,4 s */
const HELLO_IN = 900;
const HELLO_OUT = 5400;
let helloDone = false;

export function ReaderScreen() {
  const { livro, cap, v, plano } = useLocalSearchParams<{ livro: string; cap: string; v?: string; plano?: string }>();
  const book = getBook(String(livro ?? '').toUpperCase());
  const chapter = Number(cap);
  const s = useStyles();
  // Troca de capítulo fica nesta tela (só o texto anima); guarda de que lado o novo capítulo entra.
  const [step, setStep] = useState<ChapterStep>(0);
  const change = useCallback((to: { book: string; chapter: number }, dir: 1 | -1 | 0, plan?: string) => {
    setStep(dir);
    router.setParams({ livro: to.book, cap: String(to.chapter), v: undefined, plano: plan });
  }, []);
  if (!book || !Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters) {
    return (
      <View style={s.root}>
        <BackHeader title="Bíblia" fallback="/biblia" />
        <EmptyState title="Capítulo não encontrado" message="Esse livro ou capítulo não existe." mood="pensando" />
      </View>
    );
  }
  return <Reader key={`${book.code}.${chapter}`} book={book.code} chapter={chapter} target={Number(v) || null} planId={plano ?? null} enterFrom={step} onChange={change} />;
}

/** 1 = veio do próximo (entra pela direita), -1 = do anterior (pela esquerda), 0 = abriu agora (sem animar). */
type ChapterStep = 1 | -1 | 0;

interface ReaderProps {
  book: string;
  chapter: number;
  target: number | null;
  planId: string | null;
  enterFrom: ChapterStep;
  onChange(to: { book: string; chapter: number }, dir: 1 | -1 | 0, plan?: string): void;
}

/** O plano que tem este capítulo: o do link (?plano=) ou o primeiro em andamento com ele na agenda. */
function planFor(views: readonly PlanView[], planId: string | null, ref: string, today: string) {
  const pick = planId ? views.find((x) => x.plan.id === planId) : views.find((x) => !x.done && schedule(x.plan, today).some((d) => d.refs.includes(ref)));
  if (!pick) return null;
  const day = schedule(pick.plan, today).find((d) => d.refs.includes(ref));
  return day ? { view: pick, day } : null;
}

function Reader({ book, chapter, target, planId, enterFrom, onChange }: ReaderProps) {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const { width } = useWindowDimensions();
  const web = Platform.OS === 'web' && width >= t.layout.contentMaxWidth;
  const { translation, setLast, reading, setReading, resetReading } = useBibleText();
  const [retry, setRetry] = useState(0);
  const state = useChapter(translation.id, book, chapter, retry);
  const verses = useMemo(() => (state.status === 'ready' ? state.verses : []), [state]);
  const ready = state.status === 'ready';
  const highlightsRepo = useHighlightsMaybe();
  const plansRepo = usePlansMaybe()?.repo;
  const linked = useChapterLinks(book, chapter, verses.length);
  const name = getBook(book)!.name;
  const ref = `${book}.${chapter}`;
  const plans = usePlanViews();
  const plan = planFor(plans.views, planId, ref, plans.today);

  const [selected, setSelected] = useState<number[]>([]);
  const [underline, setUnderline] = useState(false);
  const [flash, setFlash] = useState<number | null>(target);
  const [sheet, setSheet] = useState<{ verse: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState<'reading' | 'chapters' | 'menu' | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const didScroll = useRef(false);
  const top = useRef(0);

  // saudação do Glife (uma vez por sessão)
  const [hello, setHello] = useState(false);
  useEffect(() => {
    if (helloDone || !ready) return;
    helloDone = true;
    const a = setTimeout(() => setHello(true), HELLO_IN);
    const b = setTimeout(() => setHello(false), HELLO_OUT);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [ready]);

  const rememberVerse = useReadingPosition(book, chapter, target, setLast);
  useEffect(() => {
    if (flash === null || !ready) return;
    const id = setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(id);
  }, [flash, ready]);

  const marks = useMemo(() => {
    const prefix = `${ref}.`;
    const m = new Map<number, BibleHighlight>();
    for (const h of highlightsRepo?.data ?? []) if (h.ref.startsWith(prefix)) m.set(Number(h.ref.slice(prefix.length)), h);
    return m;
  }, [highlightsRepo?.data, ref]);

  // setLast fora do atualizador do estado (atualizador roda durante o render e não pode mexer em outro componente)
  const toggle = useCallback(
    (verse: number) => {
      if (!selected.includes(verse)) rememberVerse(verse);
      // ao começar a seleção num versículo sublinhado, o botão de sublinhar já vem ligado
      const m = marks.get(verse);
      if (!selected.length && m) setUnderline(m.style === 'underline');
      setHello(false);
      setSelected((cur) => (cur.includes(verse) ? cur.filter((x) => x !== verse) : [...cur, verse].sort((a, b) => a - b)));
    },
    [rememberVerse, selected, marks],
  );
  const openLinked = useCallback((verse: number) => setSheet({ verse }), []);
  // Referência citada no texto abre o versículo em cima desta leitura (voltar retorna aqui).
  const openRef = useCallback((href: string) => router.push(href as Href), []);
  const onLayoutY = useCallback(
    (verse: number, y: number) => {
      if (verse !== target || didScroll.current) return;
      didScroll.current = true;
      scroll.current?.scrollTo({ y: Math.max(0, top.current + y - t.space[12] * 2), animated: true });
    },
    [target, t.space],
  );
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y > 0;
    if (y !== scrolled) setScrolled(y);
  };

  // ---- marcações (com "Desfazer") ----
  const osis = (vs: readonly number[]) => vs.map((x) => `${ref}.${x}`);
  const short = (vs: readonly number[]) => rangeLabel(book, chapter, vs);
  const restore = async (vs: readonly number[], before: Map<number, BibleHighlight>) => {
    if (!highlightsRepo) return;
    const empty = vs.filter((x) => !before.has(x));
    if (empty.length) await highlightsRepo.repo.clear(osis(empty));
    for (const x of vs) {
      const h = before.get(x);
      if (h) await highlightsRepo.repo.set(osis([x]), { color: h.color, style: h.style });
    }
  };
  const apply = async (change: () => Promise<void>, done: string) => {
    if (!highlightsRepo) return;
    const vs = selected;
    const before = new Map(vs.flatMap((x) => (marks.has(x) ? [[x, marks.get(x)!] as const] : [])));
    setBusy(true);
    try {
      await change();
      setSelected([]);
      toast({
        message: done,
        actionLabel: 'Desfazer',
        onAction: () => void restore(vs, before).catch((e: unknown) => toast({ message: `Não deu para desfazer: ${errorText(e)}` })),
      });
    } catch (e) {
      toast({ message: `Não deu para salvar a marcação: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  };
  const mark = (m: HighlightMark) =>
    apply(() => highlightsRepo!.repo.set(osis(selected), m), `${m.style === 'underline' ? 'Sublinhado' : 'Grifado'} em ${COLOR_NAMES[m.color]} · ${short(selected)}`);
  const clear = () => apply(() => highlightsRepo!.repo.clear(osis(selected)), `Marcação apagada · ${short(selected)}`);
  const current = useMemo((): HighlightMark | null => {
    const first = marks.get(selected[0] ?? -1);
    if (!first) return null;
    return selected.every((x) => marks.get(x)?.color === first.color && marks.get(x)?.style === first.style) ? { color: first.color, style: first.style } : null;
  }, [marks, selected]);

  // ---- ações do trecho e do capítulo ----
  const ctx = (vs: number[]): PassageContext => ({
    translation,
    book,
    chapter,
    verses: vs,
    texts: verses,
    close: () => {
      setSelected([]);
      setSheet(null);
    },
    notify: (message) => toast({ message }),
  });
  const runAction = (id: string, kind: 'verse' | 'chapter', vs: number[]) => {
    const a = passageActions(kind).find((x) => x.id === id) ?? passageActions('verse').find((x) => x.id === id);
    if (!a) return;
    void Promise.resolve(a.run(ctx(vs))).catch((e: unknown) => toast({ message: `Não deu para ${a.label.toLowerCase()}: ${errorText(e)}` }));
  };
  const all = () => verses.map((_, i) => i + 1).filter((n) => verses[n - 1]);
  const context = (vs: readonly number[]): AiContext | null => {
    if (!ready) return null;
    const c = bibleAiContext({ book, chapter, verses: vs, texts: verses, translation });
    return c ? { label: c.label, detail: translation.abbr, topic: 'bible', attachments: c.attachments } : null;
  };
  const chapterContext = useMemo(() => {
    if (!ready) return null;
    const c = bibleAiContext({ book, chapter, verses: [], texts: verses, translation });
    return c ? ({ label: c.label, detail: translation.abbr, topic: 'bible', attachments: c.attachments } satisfies AiContext) : null;
  }, [ready, book, chapter, verses, translation]);
  const askAboutPassage = () => {
    const c = context(selected);
    if (!c) return;
    setSelected([]);
    aiContext.set(c);
    askGlifeAi('Explique em palavras simples', c.attachments);
  };
  const share = async () => {
    const text = `${name} ${chapter} (${translation.abbr})\n\n${verses.map((x, i) => (x ? `${i + 1} ${x}` : '')).filter(Boolean).join('\n')}`;
    try {
      await Share.share({ message: text });
    } catch (e) {
      toast({ message: `Não deu para compartilhar: ${errorText(e)}` });
    }
  };
  const menu: PopMenuItem[] = [
    { label: 'Ir para capítulo', icon: Layers, onPress: () => setPicker('chapters') },
    { label: 'Trocar tradução', icon: Languages, onPress: () => router.push('/biblia/traducoes' as Href) },
    { label: 'Leitura', icon: Type, onPress: () => setPicker('reading') },
    { label: 'Copiar capítulo', icon: Copy, onPress: () => ready && runAction('copy', 'verse', all()) },
    { label: 'Compartilhar', icon: Share2, onPress: () => ready && void share() },
  ];

  // ---- navegação entre capítulos ----
  const prev = neighborChapter(book, chapter, -1);
  const next = neighborChapter(book, chapter, 1);
  // as setas saem do plano: o capítulo vizinho não é o do plano
  const go = (to: { book: string; chapter: number } | null, back = false) => {
    if (to) onChange(to, back ? -1 : 1);
  };
  // Só a coluna de texto anima: esmaece e desliza um pouco do lado de onde veio (reduzir movimento: só esmaece).
  const enter = useSharedValue(enterFrom === 0 ? 1 : 0);
  useEffect(() => {
    if (enterFrom === 0) return;
    const [x1, y1, x2, y2] = t.easing.enter;
    enter.set(withTiming(1, { duration: reduceMotion ? t.motion.reduced : t.motion.gentle, easing: Easing.bezier(x1, y1, x2, y2) }));
  }, [enter, enterFrom, reduceMotion, t]);
  const offset = reduceMotion ? 0 : enterFrom * t.motion.enterOffset;
  const columnStyle = useAnimatedStyle(() => ({ opacity: enter.get(), transform: [{ translateX: (1 - enter.get()) * offset }] }));

  const sheetItems = sheet ? (sheet.verse === null ? linked.chapter : (linked.byVerse.get(sheet.verse) ?? [])) : [];
  const sheetTitle = sheet ? formatRef(sheet.verse === null ? { book, chapter } : { book, chapter, verse: sheet.verse }, 'name') : '';
  const selLabel = selected.length > 1 ? `${short(selected)} · ${selected.length} versículos` : short(selected);

  return (
    <SafeAreaView style={s.root} edges={['top', 'left', 'right']}>
      <BibleHeader
        title={`${name} ${chapter}`}
        origin={translation.name}
        onTitlePress={() => setPicker('chapters')}
        titleLabel={`${name} ${chapter}. Escolher capítulo`}
        actions={
          <>
            <IconButton icon={Type} label="Leitura: tamanho e espaçamento" onPress={() => setPicker('reading')} />
            <IconButton icon={Ellipsis} label="Mais opções" onPress={() => setPicker('menu')} />
          </>
        }
        scrolled={scrolled}
      />
      <ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={[s.scroll, web && s.scrollWeb, { paddingBottom: t.layout.footerSpace + insets.bottom + (selected.length ? t.size.passageAction * 3 : 0) }]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={[s.column, columnStyle]}>
          <ChapterHeader
            book={name}
            chapter={chapter}
            verses={ready ? verses.length : null}
            minutes={ready ? readMinutes(verses) : null}
            plan={plan ? { label: `Plano ${plan.view.plan.name} · leitura do dia ${plan.day.n}`, onPress: () => router.push(`/biblia/planos/${plan.view.plan.id}` as Href) } : null}
          />
          {state.status === 'loading' && <Spinner />}
          {state.status === 'missing' && <EmptyState compact message={`A ${translation.name} não tem ${name} ${chapter}. Troque a tradução na Bíblia.`} />}
          {state.status === 'error' && (
            <EmptyState
              compact
              message={translation.source === 'online' ? 'Não deu para carregar este capítulo. Verifique sua conexão e tente novamente.' : 'Não deu para abrir o texto deste capítulo. Tente de novo.'}
              actionLabel="Tentar novamente"
              onAction={() => setRetry((n) => n + 1)}
            />
          )}
          {ready && (
            <View onLayout={(e) => (top.current = e.nativeEvent.layout.y)} accessibilityLabel={`${name} capítulo ${chapter}, texto`}>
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
            </View>
          )}
          {ready && (
            <View style={s.section}>
              <SectionHeader title={`Fim de ${name} ${chapter}`} meta={translation.name} />
              <ListGroup>
                {plan && <PlanDoneRow view={plan.view} day={plan.day} refKey={ref} today={plans.today} repo={plansRepo} />}
                {linked.all.map((i) => (
                  <BibleRow
                    key={i.id}
                    leading={{ icon: StickyNote, ...moduleTone(t, 'notes') }}
                    title={i.title}
                    meta={`Nota · ${[...new Set(i.links.map((l) => l.target_ref))].map(refLabel).join(', ')}`}
                    onPress={() => router.push(i.href as Href)}
                  />
                ))}
                <BibleRow leading={{ icon: NotebookPen, bg: t.colors.tonal, fg: t.colors.tonalInk }} title="Anotar este capítulo" meta="A nota fica ligada ao capítulo" onPress={() => runAction('annotate', 'chapter', [])} />
                {next && !plan && (
                  <BibleRow
                    leading={{ icon: ChevronRight, bg: t.colors.bg, fg: t.colors.textSecondary }}
                    title={`${getBook(next.book)!.name} ${next.chapter}`}
                    meta="A seguir"
                    onPress={() => go(next)}
                  />
                )}
              </ListGroup>
            </View>
          )}
          {translation.credit && (
            <Text variant="caption" tone="quaternary">
              {translation.credit}
            </Text>
          )}
        </Animated.View>
      </ScrollView>

      {selected.length > 0 ? (
        <PassageBar
          refLabel={selLabel}
          underline={underline}
          onUnderlineChange={setUnderline}
          current={current}
          busy={busy || !highlightsRepo}
          actions={[
            { id: 'annotate', label: 'Anotar', icon: NotebookPen, run: () => runAction('annotate', 'verse', selected) },
            { id: 'copy', label: 'Copiar', icon: Copy, run: () => runAction('copy', 'verse', selected) },
            {
              id: 'link',
              label: 'Ligar a…',
              icon: Link2,
              run: () => {
                const v = selected[0]!;
                setSelected([]);
                setSheet({ verse: v });
              },
            },
          ]}
          onMark={(m) => void mark(m)}
          onClear={() => void clear()}
          onGlife={askAboutPassage}
          onClose={() => setSelected([])}
        />
      ) : (
        <View pointerEvents="box-none" style={[s.footer, web && s.footerWeb, { paddingBottom: t.space[5] + insets.bottom }]}>
          {hello && (
            <Animated.View entering={FadeIn.duration(t.motion.standard)} exiting={FadeOut.duration(t.motion.tap)} pointerEvents="none" style={s.helloHost}>
              <View style={s.hello} accessibilityRole="text" accessibilityLiveRegion="polite">
                <Text variant="chip" align="center">
                  Oi! Toque para conversar ou segure para falar comigo.
                </Text>
                <View style={s.helloTail} />
              </View>
            </Animated.View>
          )}
          <View style={s.navRow}>
            <View style={s.navButton}>
              <IconButton icon={ChevronLeft} label={prev ? `Capítulo anterior, ${getBook(prev.book)!.name} ${prev.chapter}` : 'Início da Bíblia'} size={t.size.readerNav} disabled={!prev} onPress={() => go(prev, true)} />
            </View>
            <View style={s.pill}>
              <GlifeAsk subtitle="Sobre este capítulo" context={chapterContext} onEngage={() => setHello(false)} />
            </View>
            <View style={s.navButton}>
              <IconButton icon={ChevronRight} label={next ? `Próximo capítulo, ${getBook(next.book)!.name} ${next.chapter}` : 'Fim da Bíblia'} size={t.size.readerNav} disabled={!next} onPress={() => go(next)} />
            </View>
          </View>
        </View>
      )}

      <PopMenu visible={picker === 'menu'} items={menu} onClose={() => setPicker(null)} />
      <ChaptersSheet
        book={picker === 'chapters' ? book : null}
        visible={picker === 'chapters'}
        onClose={() => setPicker(null)}
        onPick={(n) => {
          setPicker(null);
          if (n !== chapter) onChange({ book, chapter: n }, n > chapter ? 1 : -1);
        }}
        onChangeBook={() => {
          setPicker(null);
          router.push({ pathname: '/biblia/livros', params: { selecionado: book } } as Href);
        }}
      />
      <ReadingSheet
        visible={picker === 'reading'}
        onClose={() => setPicker(null)}
        reading={reading}
        onChange={setReading}
        onReset={resetReading}
        translation={translation.name}
        onTranslation={() => {
          setPicker(null);
          router.push('/biblia/traducoes' as Href);
        }}
      />
      <LinkedItemsSheet
        visible={sheet !== null}
        title={sheetTitle}
        items={sheetItems}
        onClose={() => setSheet(null)}
        onAskAi={ready ? () => {
          const c = context(sheet?.verse ? [sheet.verse] : []);
          setSheet(null);
          if (c) {
            aiContext.set(c);
            router.navigate('/ia');
          }
        } : undefined}
        onAnnotate={() => runAction('annotate', sheet?.verse === null ? 'chapter' : 'verse', sheet?.verse ? [sheet.verse] : [])}
      />
    </SafeAreaView>
  );
}

function refLabel(osis: string): string {
  const r = parseOsis(osis);
  return r ? formatRef(r) : osis;
}

function moduleTone(t: ReturnType<typeof useTheme>, key: 'notes') {
  const c = moduleColors(moduleHue[key], t.scheme);
  return { bg: c.soft, fg: c.strong };
}

/** "Terminou o capítulo?" · Marcar lido / "Lido hoje" · Desfazer (protótipo: fim do capítulo, lendo por um plano). */
function PlanDoneRow({ view, day, refKey, today, repo }: { view: PlanView; day: { n: number; refs: string[] }; refKey: string; today: string; repo: NonNullable<ReturnType<typeof usePlansMaybe>>['repo'] | undefined }) {
  const t = useTheme();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { plan } = view;
  const read = view.reads.some((r) => r.ref === refKey);
  const days = schedule(plan, today).length;
  const toggle = async () => {
    if (!repo) return;
    setBusy(true);
    try {
      if (read) {
        await repo.unmarkRead(plan.id, refKey);
      } else {
        await repo.markRead(plan.id, [refKey], today);
        const reads = [...view.reads, { ref: refKey, read_on: today }];
        const after = planStatus(plan, reads, today);
        const dayDone = day.refs.every((r) => reads.some((x) => x.ref === r));
        if (after.completed) await repo.complete(plan.id);
        toast({
          message: after.completed
            ? `Plano “${plan.name}” concluído`
            : dayDone
              ? `Dia ${day.n} concluído · sequência de ${after.streak} ${after.streak === 1 ? 'dia' : 'dias'}`
              : `${dayLabel([refKey])} lido · ${day.refs.indexOf(refKey) + 1} de ${day.refs.length}`,
        });
      }
    } catch (e) {
      toast({ message: `Não deu para marcar a leitura: ${errorText(e)}` });
    } finally {
      setBusy(false);
    }
  };
  return (
    <BibleRow
      leading={{ icon: Check, bg: read ? t.colors.accent : t.colors.track, fg: read ? t.colors.onAccent : t.colors.textTertiary }}
      title={read ? 'Lido hoje' : 'Terminou o capítulo?'}
      meta={read ? `Dia ${day.n} de ${days} do plano ${plan.name}` : 'Marque para avançar o plano'}
      trailing={<Button label={read ? 'Desfazer' : 'Marcar lido'} variant={read ? 'neutral' : 'primary'} size="sm" selfAlign="center" loading={busy} disabled={busy || !repo} onPress={() => void toggle()} />}
    />
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.bg },
  column: { width: '100%', maxWidth: t.layout.contentMaxWidth, alignSelf: 'center', gap: t.layout.blockGap },
  scroll: { flexGrow: 1, paddingHorizontal: t.layout.gutter, paddingTop: t.space[2] },
  scrollWeb: { paddingHorizontal: t.layout.gutterWeb },
  section: { gap: t.space[3] },
  footer: {
    position: 'absolute',
    left: t.space[0],
    right: t.space[0],
    bottom: t.space[0],
    paddingHorizontal: t.layout.gutter,
    paddingTop: t.space[10],
    backgroundImage: `linear-gradient(to bottom, ${t.colors.bg}00, ${t.colors.bg} 50%)`,
  },
  footerWeb: { alignSelf: 'center', width: '100%', maxWidth: t.layout.contentMaxWidth + t.layout.gutterWeb * 2, paddingHorizontal: t.layout.gutterWeb },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5] },
  navButton: { borderRadius: t.radius.full, boxShadow: t.colors.shadow.level1 },
  pill: { flex: 1, minWidth: t.space[0], height: t.size.readerPill },
  helloHost: { position: 'absolute', left: t.layout.gutter, right: t.layout.gutter, bottom: t.layout.readerBubbleBottom, alignItems: 'center' },
  hello: { maxWidth: t.layout.helloMaxWidth, paddingHorizontal: t.space[4], paddingVertical: t.space[2.5], borderRadius: t.radius.fieldLarge, backgroundColor: t.colors.card, boxShadow: t.colors.shadow.level3 },
  helloTail: {
    position: 'absolute',
    left: '50%',
    bottom: -t.space[1.5],
    width: t.space[3.5],
    height: t.space[3.5],
    marginLeft: -t.space[1.5] - t.hairline,
    borderRadius: t.radius.checkbox - t.space[1],
    backgroundColor: t.colors.card,
    transform: [{ rotate: '45deg' }],
  },
}));
