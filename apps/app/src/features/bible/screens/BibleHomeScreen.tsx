// Raiz da aba Bíblia fiel ao protótipo Main.dc.html: cabeçalho fixo com tradução, buscar e livros; Continuar lendo
// em arte; cartão Glife vivo; Plano de hoje; Versículo do dia; Marcações recentes; Mais na Bíblia (3 atalhos).
import { formatRef, getBook, verseOfDay } from '@glife/domain/bible';
import { localNow } from '@glife/domain/time';
import { router, type Href } from 'expo-router';
import { BookOpen, Highlighter, Languages, Search, Target, type LucideIcon } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  Card,
  EmptyState,
  IconButton,
  ListGroup,
  Reveal,
  Screen,
  SectionHeader,
  Text,
  makeStyles,
  moduleColors,
  moduleHue,
  usePress,
  useTheme,
} from '@/shared/ui';

import { BibleAiSheet } from '../components/BibleAiSheet';
import { BibleGlifeCard } from '../components/BibleGlifeCard';
import { ContinueTile } from '../components/ContinueTile';
import { buildHomeTips } from '../components/homeTips';
import { chapterHref } from '../components/navigation';
import { openRecord } from '../components/openRecord';
import { readMinutes } from '../components/readerChrome';
import { RecordRow } from '../components/RecordRow';
import { TodayPlans } from '../components/TodayPlans';
import { useBibleText } from '../hooks/BibleData';
import { useBibleRecords } from '../hooks/useBibleRecords';
import { useChapter } from '../hooks/useChapter';
import { usePlanViews } from '../hooks/usePlanStatuses';

const RECENT = 3;
const SHORTCUT_HUE = { plans: moduleHue.bible, records: 95, translations: moduleHue.investments } as const;

export function BibleHomeScreen() {
  const s = useStyles();
  const t = useTheme();
  const { translation, translations, last } = useBibleText();
  const { records, counts, loading } = useBibleRecords('all', RECENT);
  const { views } = usePlanViews();
  const [glifeOpen, setGlifeOpen] = useState(false);

  const resume = last ?? { book: 'GEN', chapter: 1, verse: 1 };
  const resumeBook = getBook(resume.book)!;
  const chapter = useChapter(translation.id, resume.book, resume.chapter);
  const today = localNow().date;
  const daily = verseOfDay(today);
  const dailyChapter = useChapter(translation.id, daily.book, daily.chapter);
  const dailyText = dailyChapter.status === 'ready' ? (dailyChapter.verses[daily.verse - 1] ?? '') : '';

  const activePlans = useMemo(() => views.filter((v) => !v.done && !v.status.paused), [views]);
  const primaryPlan = activePlans[0] ?? null;
  const tips = useMemo(
    () =>
      buildHomeTips({
        last,
        activePlan: primaryPlan
          ? {
              name: primaryPlan.plan.name,
              remainingDays: Math.max(0, primaryPlan.plan.days - primaryPlan.status.doneDays.length),
              streak: primaryPlan.status.streak,
            }
          : null,
      }),
    [last, primaryPlan],
  );

  const openChapter = (book: string, ch: number, verse?: number | null) =>
    router.push(`${chapterHref(book, ch)}${verse ? `?v=${verse}` : ''}` as Href);

  const activePlanCount = views.filter((v) => !v.done).length;
  const shortcuts: { title: string; meta: string; icon: LucideIcon; hue: number; href: Href }[] = [
    {
      title: 'Planos',
      meta: activePlanCount ? `${activePlanCount} em andamento` : 'Começar',
      icon: Target,
      hue: SHORTCUT_HUE.plans,
      href: '/biblia/planos' as Href,
    },
    {
      title: 'Marcações',
      meta: `${counts.all} ${counts.all === 1 ? 'registro' : 'registros'}`,
      icon: Highlighter,
      hue: SHORTCUT_HUE.records,
      href: '/biblia/registros' as Href,
    },
    {
      title: 'Traduções',
      meta: `${translations.length} no aparelho`,
      icon: Languages,
      hue: SHORTCUT_HUE.translations,
      href: '/biblia/traducoes' as Href,
    },
  ];

  return (
    <Screen
      eyebrow={`${translation.abbr} · ${translation.name}`}
      title="Bíblia"
      tabBar
      action={
        <View style={s.right}>
          <IconButton icon={Search} label="Buscar na Bíblia" onPress={() => router.push('/biblia/busca' as Href)} />
          <IconButton icon={BookOpen} label="Livros e capítulos" onPress={() => router.push('/biblia/livros' as Href)} />
        </View>
      }
    >
      <Reveal duration={t.motion.expand}>
        <ContinueTile
          key="continue"
          caption={last ? 'Continuar lendo' : 'Começar a leitura'}
          title={`${resumeBook.name} ${resume.chapter}`}
          verse={resume.verse ?? 1}
          started={!!last}
          total={chapter.status === 'ready' ? chapter.verses.length : null}
          minutes={chapter.status === 'ready' ? readMinutes(chapter.verses) : null}
          onPress={() => openChapter(resume.book, resume.chapter, resume.verse)}
        />

        <BibleGlifeCard key="glife" tips={tips} onAsk={() => setGlifeOpen(true)} />

        <TodayPlans key="plans" />

        <View key="daily" style={s.block}>
          <SectionHeader title="Versículo do dia" meta={shortDay(today)} />
          <Card>
            <View style={s.daily}>
              <Text variant="verse">{dailyText ? `“${dailyText.trim()}”` : ' '}</Text>
              <View style={s.dailyFoot}>
                <Text variant="small" tone="tertiary" numberOfLines={1} style={s.grow}>
                  {formatRef(daily, 'name')} · {translation.abbr}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={t.touch.hitSlop + t.space[1]}
                  onPress={() => openChapter(daily.book, daily.chapter, daily.verse)}
                >
                  <Text variant="small" tone="accent" style={s.link}>
                    Ler capítulo
                  </Text>
                </Pressable>
              </View>
            </View>
          </Card>
        </View>

        <View key="records" style={s.block}>
          <SectionHeader title="Marcações recentes" actionLabel="Ver todas" onAction={() => router.push('/biblia/registros' as Href)} />
          {records.length ? (
            <ListGroup>
              {records.map((r) => (
                <RecordRow key={`${r.kind}.${r.id}`} record={r} onPress={() => openRecord(r)} />
              ))}
            </ListGroup>
          ) : (
            !loading && <EmptyState compact message="Nada aqui ainda. No leitor, toque num versículo para grifar, sublinhar ou anotar." />
          )}
        </View>

        <View key="more" style={s.block}>
          <SectionHeader title="Mais na Bíblia" />
          <View style={s.shortcutGrid}>
            {shortcuts.map((item) => (
              <ShortcutCard
                key={item.title}
                title={item.title}
                meta={item.meta}
                icon={item.icon}
                hue={item.hue}
                onPress={() => router.push(item.href)}
              />
            ))}
          </View>
        </View>
      </Reveal>

      {glifeOpen && <BibleAiSheet onClose={() => setGlifeOpen(false)} />}
    </Screen>
  );
}

function ShortcutCard({
  title,
  meta,
  icon: IconComp,
  hue,
  onPress,
}: {
  title: string;
  meta: string;
  icon: LucideIcon;
  hue: number;
  onPress(): void;
}) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const c = moduleColors(hue, t.scheme);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${meta}`}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={s.shortcutSlot}
    >
      <Animated.View style={[s.shortcut, press.style]}>
        <View style={[s.shortcutIcon, { backgroundColor: c.soft }]}>
          <IconComp size={t.icon.blockSmall} color={c.strong} strokeWidth={t.icon.strokeWidth} />
        </View>
        <View style={s.shortcutTexts}>
          <Text variant="chip" style={s.shortcutTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text variant="headerCaption" tone="tertiary" numberOfLines={1}>
            {meta}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/** "Sex, 4/12" */
const shortDay = (iso: string) => `${WEEKDAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()]}, ${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

const useStyles = makeStyles((t) => ({
  right: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  block: { gap: t.space[3] },
  daily: { gap: t.space[3] },
  dailyFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  grow: { flex: 1, minWidth: t.space[0] },
  link: { fontFamily: t.type.tag.font },
  shortcutGrid: { flexDirection: 'row', gap: t.space[2] },
  shortcutSlot: { flex: 1, minWidth: t.space[0] },
  shortcut: {
    borderRadius: t.radius.tile,
    backgroundColor: t.colors.card,
    paddingVertical: t.space[3.5],
    paddingHorizontal: t.space[3],
    gap: t.space[2.5],
    alignItems: 'flex-start',
  },
  shortcutIcon: {
    width: t.size.shortcutIcon,
    height: t.size.shortcutIcon,
    borderRadius: t.radius.heroIcon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutTexts: { gap: t.hairline, maxWidth: '100%' },
  shortcutTitle: { fontFamily: t.type.emphasis.font },
}));
