// Servidores (protótipo "Glife Senhas" › Servidores ativos): mostra se o vigia do antipausa está dando sinal. Quadro dos
// últimos 7 dias em 4 períodos, os dois serviços mantidos, o aviso de 48 h e o que fazer se algo parar.
import { serverHealth, signalGrid, signalText, type GridCell, type GridDay, type ServiceHealth, type ServiceState } from '@glife/domain/servers';
import { Bell, CircleAlert, CircleCheck, CircleDashed, HardDrive, RefreshCw, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';

import {
  BackHeader,
  Card,
  Columns,
  ListGroup,
  ModuleIcon,
  NavRow,
  Reveal,
  Screen,
  Section,
  Switch,
  Tag,
  Text,
  makeStyles,
  statusHue,
  useFrame,
  type TagProps,
} from '@/shared/ui';

import { useServers } from '../hooks/ServersData';

const HERO: Record<ServiceState, { icon: LucideIcon; hue?: number; title: string }> = {
  active: { icon: CircleCheck, hue: statusHue.ok, title: 'Tudo ativo' },
  waiting: { icon: CircleDashed, title: 'Esperando o primeiro sinal' },
  late: { icon: CircleAlert, hue: statusHue.attention, title: 'Sem sinal' },
  off: { icon: CircleDashed, title: 'Vigia desligado' },
};

const TAG: Record<ServiceState, TagProps> = {
  active: { label: 'Ativo', tone: 'success' },
  waiting: { label: 'Esperando', tone: 'neutral' },
  late: { label: 'Sem sinal', tone: 'warning' },
  off: { label: 'Sem vigia', tone: 'neutral' },
};

export function ServersScreen() {
  const s = useStyles();
  const { wide } = useFrame();
  const { signals, outcome, notify, setNotify, refresh } = useServers();
  useEffect(() => void refresh(), [refresh]);

  const now = new Date();
  const health = serverHealth(signals, now);
  // Sem resposta agora, o que está guardado não prova que parou: diz só o que se sabe.
  const unsure = outcome === 'offline' && health.overall !== 'active';
  const hero = unsure ? { icon: CircleDashed, title: 'Não deu para conferir' } : HERO[health.overall];
  const last = health.supabase.lastAt;
  const detail = last
    ? `Último sinal ${signalText(last, now)}${outcome === 'offline' ? '. Sem conexão para conferir agora' : outcome === 'down' ? '. O Supabase não respondeu agora' : ''}`
    : outcome === null
      ? 'Conferindo…'
      : unsure
        ? 'Tente de novo com internet.'
        : 'Nenhum sinal foi recebido até agora.';
  const service = (label: string, icon: LucideIcon, meta: string, h: ServiceHealth) => (
    <NavRow icon={icon} label={label} meta={meta} wrapMeta tall trailing={<View style={s.tag}>{!unsure && <Tag small {...TAG[h.state]} />}</View>} />
  );

  return (
    <Screen header={<BackHeader title="Servidores" subtitle={wide ? 'Ajustes' : undefined} fallback="/ajustes" />}>
      <Columns
        side={
          <Reveal>
            <Section title="Avisos">
              <ListGroup still>
                <NavRow
                  icon={Bell}
                  label="Avisar se faltar sinal"
                  meta="Nas Notificações, depois de 48 horas"
                  tall
                  wrapMeta
                  trailing={<Switch label="Avisar se faltar sinal" value={notify} onChange={setNotify} />}
                />
              </ListGroup>
            </Section>
            <Section title="E se parar mesmo assim?">
              <Card>
                <Text variant="small" tone="secondary">
                  O Glife continua abrindo com o que está no aparelho. Só a sincronização espera. Dá para religar pelos
                  painéis do Supabase e do PowerSync.
                </Text>
              </Card>
            </Section>
          </Reveal>
        }
      >
        <Reveal>
          <Card style={s.hero}>
            <View style={s.heroRow}>
              <ModuleIcon icon={hero.icon} size="lg" hue={'hue' in hero ? hero.hue : undefined} />
              <View style={s.heroTexts}>
                <Text variant="heading" accessibilityRole="header">
                  {hero.title}
                </Text>
                <Text variant="caption" tone="tertiary">
                  {detail}
                </Text>
              </View>
            </View>
            {signals.length > 0 && <SignalGrid days={signalGrid(signals, now)} />}
          </Card>
          <Section title="O que está sendo mantido">
            <ListGroup still>
              {service('Supabase', HardDrive, 'Guarda os dados. Pausa depois de 7 dias parado', health.supabase)}
              {service('PowerSync', RefreshCw, 'Sincroniza os aparelhos. Desliga depois de 7 dias parado', health.powersync)}
            </ListGroup>
          </Section>
        </Reveal>
      </Columns>
    </Screen>
  );
}

const CELL_STYLE = { ok: 'cellOk', partial: 'cellPartial', missing: 'cellMissing', none: 'cellNone' } as const satisfies Record<GridCell, string>;

function SignalGrid({ days }: { days: readonly GridDay[] }) {
  const s = useStyles();
  const cells = days.flatMap((d) => d.cells);
  const count = (c: GridCell) => cells.filter((x) => x === c).length;
  return (
    <View
      style={s.grid}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Últimos 7 dias: ${count('ok')} sinais completos, ${count('partial')} só do Supabase, ${count('missing')} faltando`}
    >
      {days.map((d) => (
        <View key={d.key} style={s.day}>
          {d.cells.map((c, i) => (
            <View key={i} style={[s.cell, s[CELL_STYLE[c]]]} />
          ))}
          <Text variant="micro" tone="tertiary" align="center">
            {d.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  hero: { gap: t.space[4] },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  heroTexts: { flex: 1, gap: t.space[0.5] },
  tag: { alignSelf: 'center' },
  grid: { flexDirection: 'row', gap: t.space[1.5] },
  day: { flex: 1, gap: t.space[1] },
  cell: { height: t.space[2.5], borderRadius: t.radius.checkbox },
  cellOk: { backgroundColor: t.colors.success },
  cellPartial: { backgroundColor: t.colors.warning },
  cellMissing: { backgroundColor: t.colors.danger },
  cellNone: { backgroundColor: t.colors.border },
}));
