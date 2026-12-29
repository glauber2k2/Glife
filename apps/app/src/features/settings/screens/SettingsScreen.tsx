// Ajustes (protótipo do redesign Cobalto): seções curtas — Aparência, Segurança, Dados, Conta e Sobre.
// "Sair deste aparelho" é secundário, sem cor de alerta.
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { CloudCheck, CloudOff, KeyRound, Trash2 } from 'lucide-react-native';
import { type ReactNode } from 'react';
import { View } from 'react-native';

import { syncScreenState, useSyncState } from '@/shared/lib/powersync';
import {
  BackHeader,
  ListGroup,
  Mascot,
  NavRow,
  Reveal,
  Screen,
  Section,
  SegmentedControl,
  Text,
  makeStyles,
  useTheme,
  useThemePreference,
  type ThemePreference,
} from '@/shared/ui';

// Ordem do protótipo (Ajustes › Aparência): Claro, Escuro, Sistema.
const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
  { value: 'system', label: 'Sistema' },
];

const VERSION = Constants.expoConfig?.version ?? '';

const SYNC_ROW = {
  emdia: { icon: CloudCheck, meta: 'Tudo em dia' },
  offline: { icon: CloudOff, meta: 'Sem internet · tudo salvo no aparelho' },
  sessao: { icon: KeyRound, meta: 'Entre de novo para sincronizar' },
} as const;

/** `account`, `security` e `openFinance`: compostas na rota (Ajustes não conhece as features de autenticação, bloqueio e finanças). */
export function SettingsScreen({ account, security, openFinance }: { account?: ReactNode; security?: ReactNode; openFinance?: ReactNode } = {}) {
  const s = useStyles();
  const t = useTheme();
  const { preference, setPreference } = useThemePreference();
  const sync = SYNC_ROW[syncScreenState(useSyncState())];

  return (
    <Screen header={<BackHeader fallback="/" />}>
      <Reveal>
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

        <Section title="Aparência">
          <ListGroup>
            <View style={s.themeRow}>
              <Text variant="item" style={s.grow}>
                Tema
              </Text>
              <SegmentedControl label="Tema" options={THEMES} value={preference} onChange={setPreference} />
            </View>
          </ListGroup>
        </Section>

        {security && (
          <Section title="Segurança">
            <ListGroup>{security}</ListGroup>
          </Section>
        )}

        <Section title="Dados">
          <ListGroup>
            {openFinance}
            <NavRow icon={sync.icon} label="Sincronização" meta={sync.meta} onPress={() => router.push('/ajustes/sincronizacao')} />
            <NavRow icon={Trash2} label="Lixeira" meta="Notas apagadas, para restaurar" onPress={() => router.push('/lixeira')} />
          </ListGroup>
        </Section>

        {account && <Section title="Conta">{account}</Section>}

        <Section title="Sobre">
          <Text variant="small" tone="tertiary">
            {VERSION ? `Glife ${VERSION}` : 'Glife'} · feito para uma pessoa só. Texto bíblico: Bíblia Livre (BLIVRE), CC BY
            4.0, de seus autores e colaboradores.
          </Text>
        </Section>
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
