// Aparência: fica ao lado da lista de Ajustes em telas largas (no celular, o tema é a primeira linha de Ajustes).
import { Pressable, View } from 'react-native';

import { BackHeader, Reveal, Screen, Section, Text, makeStyles, palettes, useThemePreference, type ThemePreference } from '@/shared/ui';

import { THEMES, VERSION } from './SettingsScreen';

export function AppearanceScreen() {
  const s = useStyles();
  const { preference, setPreference } = useThemePreference();
  return (
    <Screen header={<BackHeader title="Aparência" subtitle="Ajustes" fallback="/ajustes" />}>
      <Reveal>
        <Section title="Tema">
          <View style={s.row} accessibilityRole="radiogroup" accessibilityLabel="Tema">
            {THEMES.map((x) => {
              const on = x.value === preference;
              return (
                <Pressable key={x.value} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={x.label} onPress={() => setPreference(x.value)} style={s.option}>
                  <View style={[s.preview, on && s.previewOn]}>
                    <Preview theme={x.value} />
                  </View>
                  <Text variant="chip" tone={on ? 'accent' : 'secondary'}>
                    {x.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Section>
        <Section title="Sobre">
          <Text variant="small" tone="tertiary">
            {VERSION ? `Glife ${VERSION}` : 'Glife'} · feito para uma pessoa só. Texto bíblico: Bíblia Livre (BLIVRE), CC BY 4.0, de seus autores e colaboradores.
          </Text>
        </Section>
      </Reveal>
    </Screen>
  );
}

/** Miniatura do app no tema; "Sistema" mostra metade de cada um. */
function Preview({ theme }: { theme: ThemePreference }) {
  const s = useStyles();
  const sides = theme === 'system' ? (['light', 'dark'] as const) : [theme];
  return sides.map((scheme) => {
    const c = palettes[scheme];
    return (
      <View key={scheme} style={[s.half, { backgroundColor: c.bg }]}>
        <View style={[s.title, { backgroundColor: c.accent }]} />
        <View style={[s.line, { backgroundColor: c.card }]} />
        <View style={[s.line, { backgroundColor: c.card }]} />
      </View>
    );
  });
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', gap: t.space[3] },
  option: { flex: 1, maxWidth: t.pane.themePreviewMax, alignItems: 'center', gap: t.space[2.5] },
  preview: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: t.pane.themePreviewMax,
    height: t.pane.themePreview,
    borderRadius: t.radius.tile,
    borderWidth: t.size.selectedRing,
    borderColor: t.colors.hairline,
    overflow: 'hidden',
  },
  previewOn: { borderColor: t.colors.accent },
  half: { flex: 1, paddingVertical: t.space[3], paddingHorizontal: t.space[2.5], gap: t.space[1.5] },
  title: { width: '55%', height: t.pane.themePreviewLine / 2, borderRadius: t.radius.full },
  line: { height: t.pane.themePreviewLine, borderRadius: t.radius.bar },
}));
