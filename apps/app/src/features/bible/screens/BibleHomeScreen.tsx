// Início da Bíblia (protótipo Bíblia, 06/12/2026): cabeçalho raiz (tradução em cima, "Bíblia", buscar e livros),
// Continuar lendo, o Glife lendo com você, Plano de hoje, Versículo do dia, Marcações recentes e Mais na Bíblia.
// A barra de abas do app fica embaixo (Início · Agenda · Glife · Notas · Bíblia): passa `tabBar` para deixar o espaço e o esmaecido.
import { getBook } from '@glife/domain/bible';
import { localNow } from '@glife/domain/time';
import { router, type Href } from 'expo-router';
import { BookOpen, Highlighter, Languages, Search, Target } from 'lucide-react-native';

import { IconButton, ListGroup, Reveal, Screen, SectionHeader, bibleHue, Block, Columns, moduleColors, moduleHue, useFrame, useTheme } from '@/shared/ui';

import { BibleRow } from '../components/BibleRow';
import { ContinueTile } from '../components/home/ContinueTile';
import { DailyVerse } from '../components/home/DailyVerse';
import { GlifeHomeCard } from '../components/home/GlifeHomeCard';
import { TodayPlanCard } from '../components/home/TodayPlanCard';
import { chapterHref } from '../components/navigation';
import { openRecord } from '../components/openRecord';
import { readMinutes } from '../components/readerChrome';
import { RecordRow } from '../components/RecordRow';
import { useBibleText } from '../hooks/BibleData';
import { useBibleRecords } from '../hooks/useBibleRecords';
import { useChapter } from '../hooks/useChapter';
import { usePlanViews } from '../hooks/usePlanStatuses';

const RECENT = 3;
const LAST_TIP = 'Grife um versículo e toque em mim: eu explico em palavras simples.';

export function BibleHomeScreen() {
  const t = useTheme();
  const flat = useFrame().wide;
  const { translation, translations, last } = useBibleText();
  const { records, counts } = useBibleRecords('all', RECENT);
  const { views, today, loading } = usePlanViews();
  const resume = last ?? { book: 'GEN', chapter: 1, verse: null };
  const resumeBook = getBook(resume.book)!;
  const chapter = useChapter(translation.id, resume.book, resume.chapter);
  const verses = chapter.status === 'ready' ? chapter.verses : null;
  const active = views.filter((v) => !v.done && !v.status.paused);
  const plan = active[0];
  const offline = translations.filter((x) => x.source !== 'online').length;

  const tips = [
    last ? `Você parou em ${resumeBook.name} ${resume.chapter}${resume.verse ? `:${resume.verse}` : ''}. Quer um resumo do que vem a seguir?` : null,
    plan && plan.status.current
      ? `Faltam ${plan.plan.days - plan.status.current.n + (plan.status.todayDone ? 0 : 1)} dias para terminar ${plan.plan.name}.${plan.status.streak > 1 ? ` Você está em ${plan.status.streak} dias seguidos!` : ''}`
      : null,
    LAST_TIP,
  ].filter((x): x is string => !!x);

  const openResume = () => router.push(`${chapterHref(resume.book, resume.chapter)}${resume.verse ? `?v=${resume.verse}` : ''}` as Href);

  const stopped = verses?.[(resume.verse ?? 1) - 1] ?? '';
  const more = [
    { title: 'Planos', meta: active.length ? `${active.length} em andamento` : 'Comece um plano', icon: Target, hue: bibleHue.plans, href: '/biblia/planos' },
    { title: 'Livros', meta: '66 livros', icon: BookOpen, hue: moduleHue.bible, href: '/biblia/livros' },
    { title: 'Marcações', meta: `${counts.all} ${counts.all === 1 ? 'registro' : 'registros'}`, icon: Highlighter, hue: bibleHue.marks, href: '/biblia/registros' },
    { title: 'Traduções', meta: `${offline} no aparelho`, icon: Languages, hue: bibleHue.translations, href: '/biblia/traducoes' },
  ];

  return (
    <Screen
      tabBar
      title="Bíblia"
      eyebrow={translation.name}
      action={
        <>
          <IconButton icon={Search} label="Buscar na Bíblia" onPress={() => router.push('/biblia/busca' as Href)} />
          <IconButton icon={BookOpen} label="Livros e capítulos" onPress={() => router.push('/biblia/livros' as Href)} />
        </>
      }
    >
      <Columns
        side={
          <Reveal>
            {records.length > 0 && (
              <Block>
                <SectionHeader title="Marcações recentes" actionLabel="Ver todas" onAction={() => router.push('/biblia/registros' as Href)} />
                <ListGroup>
                  {records.map((r) => (
                    <RecordRow key={`${r.kind}.${r.id}`} record={r} onPress={() => openRecord(r)} />
                  ))}
                </ListGroup>
              </Block>
            )}
            <Block>
              <SectionHeader title="Mais" />
              <ListGroup>
                {more.map((m) => (
                  <BibleRow key={m.title} leading={{ icon: m.icon, fg: moduleColors(m.hue, t.scheme).strong }} title={m.title} meta={m.meta} onPress={() => router.push(m.href as Href)} />
                ))}
              </ListGroup>
            </Block>
          </Reveal>
        }
      >
        <Reveal>
          <ContinueTile
            eyebrow={last ? 'Continuar lendo' : 'Começar a leitura'}
            title={`${resumeBook.name} ${resume.chapter}`}
            verse={resume.verse ?? null}
            text={stopped}
            minutes={verses ? readMinutes(verses) : null}
            onPress={openResume}
          />
          {!flat && <GlifeHomeCard tips={tips} onAsk={() => router.navigate('/ia' as Href)} />}
          {!loading && plan && (
            <Block>
              <SectionHeader title="Plano de hoje" actionLabel="Ver planos" onAction={() => router.push('/biblia/planos' as Href)} />
              <TodayPlanCard view={plan} today={today} />
            </Block>
          )}
          <DailyVerse today={localNow().date} />
        </Reveal>
      </Columns>
    </Screen>
  );
}
