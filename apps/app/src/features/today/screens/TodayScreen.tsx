import { router, type Href } from 'expo-router';
import { AlarmClock, Bell, CalendarCheck, Salad, Search, SlidersHorizontal, Trash2, type LucideIcon } from 'lucide-react-native';
import { View, useWindowDimensions } from 'react-native';

import { TodayAgendaSummary, type TodayAgenda } from '@/features/agenda';
import { TodayDietSummary, type TodayMeal } from '@/features/diet';
import { TodayBankReviewBlock, TodayFinanceSummary, type TodayFinance } from '@/features/finance';
import { photoCountText, usePhotoCount } from '@/features/gallery';
import { useInboxMaybe } from '@/features/inbox';
import { openSearch } from '@/features/search';
import { Button, IconButton, ListGroup, ListItem, ProgressBar, Reveal, Screen, SectionHeader, Text, makeStyles, moduleHue, useTheme, type ModuleKey, Block, Card, Columns, useFrame, useColumns } from '@/shared/ui';

import { useNotifications } from '../notifications/NotificationsData';
import { ArtTile } from '../components/ArtTile';
import { doneLabel, greeting, homeDate } from './greeting';

/**
 * Início (layout padrão): um resumo calmo do dia — Seu dia, Próximos e os atalhos em arte dos módulos que não são
 * abas. A única tela que compõe várias features; cada número vem do banco local da feature dona (nada espera a
 * rede), e o que ainda está sendo lido mostra "—" no mesmo lugar, sem mexer no layout.
 */
export function TodayScreen() {
  return (
    <TodayAgendaSummary>
      {(agenda) => (
        <TodayFinanceSummary>
          {(finance) => <TodayDietSummary>{(meal) => <Home agenda={agenda} finance={finance} meal={meal} />}</TodayDietSummary>}
        </TodayFinanceSummary>
      )}
    </TodayAgendaSummary>
  );
}

function Home({ agenda, finance, meal }: { agenda: TodayAgenda | null; finance: TodayFinance | null; meal: TodayMeal | null }) {
  const t = useTheme();
  const { wide } = useFrame();
  return (
    <Screen eyebrow={homeDate()} title={greeting(new Date().getHours())} action={<HeaderActions />} tabBar>
      <Columns
        side={
          <Reveal duration={t.motion.expand} delay={2 * t.motion.stagger}>
            <Spaces key="spaces" finance={finance} />
            {/* Com o menu lateral à vista, Ajustes já está nele e a Lixeira fica nas Notas. */}
            {!wide && <System key="system" />}
          </Reveal>
        }
      >
        <Reveal duration={t.motion.expand}>
          <DayCard key="day" agenda={agenda} finance={finance} />
          <Upcoming key="next" agenda={agenda} meal={meal} />
        </Reveal>
        {/* Só existe com movimentações do banco para revisar: fica fora da cascata para não deixar espaço vazio. */}
        <TodayBankReviewBlock />
      </Columns>
    </Screen>
  );
}

/** Busca sempre primeiro; avisos com o ponto cobalto quando há novidade. */
function HeaderActions() {
  const s = useStyles();
  const { wide } = useFrame();
  const { hasUnread } = useNotifications();
  return (
    <View style={s.actions}>
      {!wide && <IconButton icon={Search} label="Buscar" onPress={openSearch} />}
      <IconButton icon={Bell} label={hasUnread ? 'Avisos, há novidades' : 'Avisos'} badge={hasUnread} onPress={() => router.push('/notificacoes')} />
    </View>
  );
}

const DASH = '—';

/** Seu dia: progresso do dia e três números (compromissos, lembretes, gasto de hoje). */
function DayCard({ agenda, finance }: { agenda: TodayAgenda | null; finance: TodayFinance | null }) {
  const s = useStyles();
  const t = useTheme();
  // Telas estreitas (360) não cabem "Compromissos" na terça parte do cartão.
  const narrow = useWindowDimensions().width < t.layout.narrowScreen;
  const progress = agenda && agenda.total > 0 ? agenda.done / agenda.total : 0;
  const stats = [
    { label: narrow ? 'Eventos' : 'Compromissos', value: agenda ? String(agenda.events) : DASH },
    { label: 'Lembretes', value: agenda ? String(agenda.reminders) : DASH },
    { label: 'Gasto hoje', value: finance?.hasAccounts ? finance.spentToday : DASH },
  ];
  return (
    <Card gap={t.space[3.5]}>
      <View style={s.cardTop}>
        <Text variant="paneSection">Seu dia</Text>
        <Text variant="caption" tone="tertiary" numeric>
          {agenda ? doneLabel(agenda.done, agenda.total) : ' '}
        </Text>
      </View>
      <ProgressBar value={progress} tone="accent" label={agenda ? doneLabel(agenda.done, agenda.total) : 'Carregando'} />
      <View style={s.stats}>
        {stats.map((st, i) => (
          <View key={st.label} style={[s.stat, i > 0 && s.statDivided, i === 2 && s.statMoney]}>
            <Text variant="headerCaption" tone="tertiary" numberOfLines={1}>
              {st.label}
            </Text>
            <Text variant="dayStat" numeric numberOfLines={1} adjustsFontSizeToFit>
              {st.value}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

interface NextRow {
  key: string;
  title: string;
  meta: string;
  time: string;
  sortKey: string;
  icon: LucideIcon;
  module: ModuleKey;
  href: Href;
}

/** Próximos: o que ainda vem hoje (agenda, lembretes e a próxima refeição), até 4. */
function Upcoming({ agenda, meal }: { agenda: TodayAgenda | null; meal: TodayMeal | null }) {
  const s = useStyles();
  const rows: NextRow[] = [
    ...(agenda?.upcoming ?? []).map((i) => ({
      key: i.key,
      title: i.title,
      meta: i.meta,
      time: i.time,
      sortKey: i.sortKey,
      icon: i.kind === 'event' ? CalendarCheck : AlarmClock,
      module: (i.kind === 'event' ? 'agenda' : 'reminders') as ModuleKey,
      href: { pathname: i.kind === 'event' ? '/agenda/evento/[id]' : '/agenda/lembrete/[id]', params: { id: i.id, data: i.date } } as Href,
    })),
    ...(meal ? [{ key: `meal:${meal.id}`, title: meal.title, meta: meal.meta, time: meal.time, sortKey: meal.time, icon: Salad, module: 'diet' as ModuleKey, href: '/dieta' as Href }] : []),
  ]
    .sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0))
    .slice(0, 4);
  return (
    <Block>
      <SectionHeader title="Próximos" actionLabel="Ver agenda" onAction={() => router.navigate('/agenda')} />
      <ListGroup>
        {rows.length === 0 ? (
          <View style={s.empty}>
            <Text variant="small" tone="tertiary" style={s.grow}>
              {agenda ? 'Nada pela frente hoje.' : ' '}
            </Text>
            <Button label="Adicionar" variant="secondary" size="sm" selfAlign="center" onPress={() => router.push('/agenda/evento/novo')} />
          </View>
        ) : (
          rows.map((r) => (
            <ListItem
              key={r.key}
              title={r.title}
              subtitle={r.meta}
              icon={r.icon}
              module={r.module}
              onPress={() => router.push(r.href)}
              trailing={
                <Text variant="amount" numeric tone={r.time === 'Atrasado' ? 'danger' : 'primary'}>
                  {r.time}
                </Text>
              }
            />
          ))
        )}
      </ListGroup>
    </Block>
  );
}

/** Seus espaços: atalhos em arte dos módulos que não são abas (grade de 4 colunas, linhas de 84). */
function Spaces({ finance }: { finance: TodayFinance | null }) {
  const s = useStyles();
  const t = useTheme();
  const inbox = useInboxMaybe();
  const pending = inbox?.entries?.length;
  const photos = usePhotoCount();
  const frame = useFrame();
  // Na lateral, as cinco fileiras dividem a altura da folha (até um limite, para a arte não se perder).
  const row = useColumns() ? Math.min(t.size.artTileRowMax, Math.max(t.size.artTileRow, Math.floor((frame.height * t.scale - t.size.homeChrome) / 5))) : t.size.artTileRow;
  const tall = row * 2 + t.space[1.5];
  return (
    <Block>
      <SectionHeader title="Seus espaços" />
      <View style={s.grid}>
        <View style={s.gridRow}>
          <ArtTile
            large
            art="finance"
            hue={moduleHue.finance}
            title="Finanças"
            caption={finance?.hasAccounts === false ? 'Comece por uma conta' : 'Saldo do mês'}
            value={finance?.hasAccounts ? finance.monthBalance : finance ? undefined : DASH}
            height={tall}
            onPress={() => router.push('/financas')}
          />
          <View style={s.gridColumn}>
            <ArtTile art="investments" hue={moduleHue.investments} title="Investimentos" caption={finance ? (finance.investments ?? 'Monte sua carteira') : DASH} height={row} onPress={() => router.push('/financas/investimentos')} />
            <ArtTile
              art="inbox"
              hue={moduleHue.inbox}
              title="Entrada"
              caption={pending ? `${pending} ${pending === 1 ? 'captura' : 'capturas'}` : 'Em dia'}
              height={row}
              accessibilityLabel={pending ? `Caixa de entrada, ${pending} ${pending === 1 ? 'captura' : 'capturas'} para organizar` : 'Caixa de entrada'}
              onPress={() => router.push('/caixa-de-entrada')}
            />
          </View>
        </View>
        <View style={s.gridRow}>
          <ArtTile art="shopping" hue={moduleHue.shopping} title="Compras" caption="Listas de compras" height={row} onPress={() => router.push('/financas/compras')} />
          <ArtTile art="diet" hue={moduleHue.diet} title="Dieta" caption="Plano e registros" height={row} onPress={() => router.push('/dieta')} />
        </View>
        <View style={s.gridRow}>
          <ArtTile art="gallery" hue={moduleHue.gallery} title="Galeria" caption={photos === null ? DASH : photoCountText(photos)} height={row} onPress={() => router.push('/galeria')} />
          <ArtTile art="vault" hue={moduleHue.vault} title="Senhas" caption="Seu cofre" height={row} onPress={() => router.push('/senhas')} />
        </View>
        <View style={s.gridRow}>
          <ArtTile art="ai" hue={moduleHue.ai} title="Glife IA" caption="Pergunte ou peça" height={row} onPress={() => router.push('/ia')} />
        </View>
      </View>
    </Block>
  );
}

/** Lixeira e Ajustes: o que é do app, não de um módulo. */
function System() {
  return (
    <Block>
      <SectionHeader title="Sistema" />
      <ListGroup>
        <ListItem title="Lixeira" subtitle="Notas excluídas, para restaurar" icon={Trash2} onPress={() => router.push('/lixeira')} />
        <ListItem title="Ajustes" subtitle="Aparência, segurança e conta" icon={SlidersHorizontal} onPress={() => router.push('/ajustes')} />
      </ListGroup>
    </Block>
  );
}

const useStyles = makeStyles((t) => ({
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  cardTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space[3] },
  stats: { flexDirection: 'row' },
  stat: { flex: 1, minWidth: 0, gap: t.space[0.5], paddingRight: t.space[3] },
  /** o valor em dinheiro é o mais largo dos três */
  statMoney: { flexGrow: 1.5, paddingRight: t.space[0] },
  statDivided: { paddingLeft: t.space[3], borderLeftWidth: t.hairline, borderLeftColor: t.colors.hairline },
  empty: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.listRow, paddingVertical: t.space[2] },
  grow: { flex: 1 },
  grid: { gap: t.space[1.5] },
  gridRow: { flexDirection: 'row', gap: t.space[1.5] },
  gridColumn: { flex: 1, minWidth: 0, gap: t.space[1.5] },
}));
