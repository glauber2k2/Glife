import { formatRef, getBook, verseOfDay } from '@glife/domain/bible';
import { localNow } from '@glife/domain/time';
import { router, type Href } from 'expo-router';
import { BookOpen, Languages, Search } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Card, EmptyState, IconButton, ListGroup, NavRow, Reveal, Screen, SectionHeader, Text, makeStyles, moduleHue, useTheme } from '@/shared/ui';

import { ContinueTile } from '../components/ContinueTile';

import { chapterHref } from '../components/navigation';
import { RecordRow } from '../components/RecordRow';
import { openRecord } from '../components/openRecord';
import { TodayPlans } from '../components/TodayPlans';
import { TranslationSheet } from '../components/TranslationSheet';
import { useBibleText } from '../hooks/BibleData';
import { useBibleRecords } from '../hooks/useBibleRecords';
import { useChapter } from '../hooks/useChapter';

const RECENT = 3;

/**
 * Raiz da aba Bíblia (layout padrão): Continuar lendo em arte, Versículo do dia, a leitura dos planos e as marcações
 * recentes. Busca e Livros e capítulos ficam no cabeçalho; a tradução, no fim.
 */
export function BibleHomeScreen() {
  const s = useStyles();
  const t = useTheme();
  const { translation, last } = useBibleText();
  const [sheet, setSheet] = useState<'translation' | null>(null);
  const { records, loading } = useBibleRecords('all', RECENT);
  const resume = last ?? { book: 'GEN', chapter: 1, verse: 1 };
  const resumeBook = getBook(resume.book)!;
  const chapter = useChapter(translation.id, resume.book, resume.chapter);
  const today = localNow().date;
  const daily = verseOfDay(today);
  const dailyChapter = useChapter(translation.id, daily.book, daily.chapter);
  const dailyText = dailyChapter.status === 'ready' ? (dailyChapter.verses[daily.verse - 1] ?? '') : '';
  const openChapter = (book: string, ch: number, verse?: number | null) => router.push(`${chapterHref(book, ch)}${verse ? `?v=${verse}` : ''}` as Href);

  return (
    <Screen
      eyebrow={translation.name}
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
          onPress={() => openChapter(resume.book, resume.chapter, resume.verse)}
        />

        <View key="daily" style={s.block}>
          <SectionHeader title="Versículo do dia" meta={shortDay(today)} />
          <Card>
            <View style={s.daily}>
              <Text variant="verse">{dailyText ? `“${dailyText.trim()}”` : ' '}</Text>
              <View style={s.dailyFoot}>
                <Text variant="small" tone="tertiary">
                  {formatRef(daily, 'name')}
                </Text>
                <Pressable accessibilityRole="button" hitSlop={t.touch.hitSlop + t.space[1]} onPress={() => openChapter(daily.book, daily.chapter, daily.verse)}>
                  <Text variant="small" tone="accent" style={s.link}>
                    Ler capítulo
                  </Text>
                </Pressable>
              </View>
            </View>
          </Card>
        </View>

        <TodayPlans key="plans" />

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

        <View key="translation" style={s.block}>
          <ListGroup>
            <NavRow icon={Languages} hue={moduleHue.bible} iconSize="sm" label="Tradução" meta={translation.abbr} onPress={() => setSheet('translation')} />
          </ListGroup>
          {translation.credit && (
            <Text variant="caption" tone="quaternary">
              {translation.credit}
            </Text>
          )}
        </View>
      </Reveal>

      <TranslationSheet visible={sheet === 'translation'} onClose={() => setSheet(null)} />
    </Screen>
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
  link: { fontFamily: t.type.tag.font },
}));
