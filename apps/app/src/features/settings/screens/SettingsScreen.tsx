// Ajustes (protótipo do redesign Cobalto): seções curtas — Aparência, Segurança, Dados, Conta e Sobre.
// "Sair deste aparelho" é secundário, sem cor de alerta.
import { serverHealth, type ServiceState } from '@glife/domain/servers';
import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { CloudCheck, CloudOff, KeyRound, Server, SunMoon, Trash2 } from 'lucide-react-native';
import { cloneElement, isValidElement, type ReactNode } from 'react';
import { View } from 'react-native';

import { useOpenItem, useSplit } from '@/shared/navigation/Split';
import { syncScreenState, useSyncState } from '@/shared/lib/powersync';
import { BackHeader, ListGroup, Mascot, NavRow, Reveal, Screen, Section, SegmentedControl, Text, makeStyles, useTheme, useThemePreference, type ThemePreference, useFrame } from '@/shared/ui';

import { useServers } from '../hooks/ServersData';

// Ordem do protótipo (Ajustes › Aparência): Claro, Escuro, Sistema.
export const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'system', label: 'Sistema' },
];

export const VERSION = Constants.expoConfig?.version ?? '';

const SYNC_ROW = {
  emdia: { icon: CloudCheck, meta: 'Tudo em dia' },
  offline: { icon: CloudOff, meta: 'Sem internet · tudo salvo no aparelho' },
  sessao: { icon: KeyRound, meta: 'Entre de novo para sincronizar' },
} as const;

const SERVERS_META: Record<ServiceState, string> = {
  active: 'Ativos',
  waiting: 'Esperando o primeiro sinal',
  late: 'Sem sinal há mais de 48 horas',
  off: 'Vigia desligado',
};

/** Linha que abre o item ao lado em telas largas. */
function useSettingsRow(id: string, href: Href) {
  const selected = useSplit('settings')?.selected;
  const open = useOpenItem('settings', () => router.push(href));
  return { selected: selected === undefined ? undefined : selected === id, onPress: () => open(id) };
}

/** `account`, `security` e `openFinance`: compostas na rota (Ajustes não conhece as features de autenticação, bloqueio e finanças). */
export function SettingsScreen({ account, security, openFinance }: { account?: ReactNode; security?: ReactNode; openFinance?: ReactNode } = {}) {
  const s = useStyles();
  const { wide } = useFrame();
  const split = useSplit('settings');
  const look = useSettingsRow('aparencia', '/ajustes');
  const syncRow = useSettingsRow('sincronizacao', '/ajustes/sincronizacao');
  const serversRow = useSettingsRow('servidores', '/ajustes/servidores');
  const servers = useServers();
  const serversState = serverHealth(servers.signals, new Date()).overall;
  const t = useTheme();
  const { preference, setPreference } = useThemePreference();
  const sync = SYNC_ROW[syncScreenState(useSyncState())];

  return (
    <Screen header={wide ? <BackHeader title="Ajustes" subtitle={VERSION ? `Glife ${VERSION}` : 'Glife'} fallback="/" /> : <BackHeader fallback="/" />}>
      <Reveal>
        {!wide && (
        <View style={s.hero}>
          <View style={s.mascot}>
            <Mascot size={t.size.mascotHeader} color={t.colors.onAccent} eyes={t.colors.accent} mood="feliz" />
          </View>
          <View style={s.heroText}>
            <Text variant="title" accessibilityRole="header">
              Ajustes
            </Text>
            <Text variant="small" tone="tertiary">
              {VERSION ? `Glife ${VERSION}` : 'Glife'}
            </Text>
          </View>
        </View>
        )}

        <Section title="Aparência">
          <ListGroup>
            {split ? (
<NavRow icon={SunMoon} label="Aparência" meta={THEMES.find((x) => x.value === preference)?.label} {...look} />
) : (
            <View style={s.themeRow}>
              <Text variant="item" style={s.grow}>
                Tema
              </Text>
              <SegmentedControl label="Tema" options={THEMES} value={preference} onChange={setPreference} />
            </View>
)}
          </ListGroup>
        </Section>

        {security && (
          <Section title="Segurança">
            <ListGroup>{split && isValidElement<{ selected?: boolean }>(security) ? cloneElement(security, { selected: split.selected === 'seguranca' }) : security}</ListGroup>
          </Section>
        )}

        <Section title="Dados">
          <ListGroup>
            {openFinance}
            <NavRow icon={sync.icon} label="Sincronização" meta={sync.meta} {...syncRow} />
            <NavRow icon={Server} label="Servidores" meta={servers.outcome === null || (servers.outcome === 'offline' && serversState !== 'active') ? 'Ainda não conferidos' : SERVERS_META[serversState]} {...serversRow} />
            <NavRow icon={Trash2} label="Lixeira" meta="Notas apagadas, para restaurar" onPress={() => router.push('/lixeira')} />
          </ListGroup>
        </Section>

        {account && <Section title="Conta">{account}</Section>}

        {!split && <Section title="Sobre">
          <Text variant="small" tone="tertiary">
            {VERSION ? `Glife ${VERSION}` : 'Glife'} · feito para uma pessoa só. Texto bíblico: Bíblia Livre (BLIVRE), CC BY
            4.0, de seus autores e colaboradores.
          </Text>
        </Section>}
      </Reveal>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  hero: { flexDirection: 'row', alignItems: 'center', gap: t.space[3.5] },
  mascot: {
    width: t.size.moduleIconLarge,
    height: t.size.moduleIconLarge,
    borderRadius: t.radius.tile,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: { flex: 1 },
  themeRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.navRowTall, paddingVertical: t.space[3] },
  grow: { flex: 1 },
}));
