// Telas de acesso e bloqueio em telas largas: cartão no centro (tablet) ou painel com a frase + formulário (notebook em diante).
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Mascot } from './Mascot';
import { SurfaceProvider } from './surface';
import { Text } from './Text';
import { frame as frameTokens, makeStyles, useFrame, useTheme } from './theme';

export interface FocusPhrase {
  title: string;
  text: string;
}

/** Fundo sob o conteúdo (olhos do mascote): cartão só no tamanho em que ele aparece. */
export function useFocusEyes(): string {
  const t = useTheme();
  const { wide, width } = useFrame();
  return wide && width < frameTokens.focusArt ? t.colors.card : t.colors.bg;
}

export function FocusLayout({ phrase, children }: { phrase: FocusPhrase; children: ReactNode }) {
  const s = useStyles();
  const t = useTheme();
  const { width } = useFrame();
  const art = width >= frameTokens.focusArt;
  return (
    <SafeAreaView style={s.root} edges={['top', 'bottom', 'left', 'right']}>
      {art && (
        <View style={s.art}>
          <View style={s.giant} pointerEvents="none" importantForAccessibility="no-hide-descendants" aria-hidden>
            <Mascot size={t.pane.focusMascot} color={t.colors.onAccentSoft} eyes={t.colors.accent} />
          </View>
          <View style={s.brand}>
            <Mascot size={t.space[7]} color={t.colors.onAccent} eyes={t.colors.accent} />
            <Text variant="wordmarkSmall" tone="onAccent">
              Glife
            </Text>
          </View>
          <View style={s.phrase}>
            <Text variant="title" tone="onAccent">
              {phrase.title}
            </Text>
            <Text variant="body" tone="onAccent" style={s.soft}>
              {phrase.text}
            </Text>
          </View>
        </View>
      )}
      <View style={s.side}>
        <KeyboardAwareScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" bottomOffset={t.space[6]}>
          <SurfaceProvider value={art ? 'bg' : 'card'}>
            <View style={[s.box, !art && s.card]}>{children}</View>
          </SurfaceProvider>
        </KeyboardAwareScrollView>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, flexDirection: 'row', backgroundColor: t.colors.bg },
  art: { flex: 1, margin: t.pane.gap, marginRight: t.space[0], padding: t.space[10], borderRadius: t.radius.sheet, backgroundColor: t.colors.accent, justifyContent: 'space-between', overflow: 'hidden' },
  giant: { position: 'absolute', right: -t.pane.focusMascot / 4, bottom: -t.pane.focusMascot / 5 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5] },
  phrase: { maxWidth: t.pane.focusPhrase, gap: t.space[2.5] },
  soft: { opacity: t.opacity.soft },
  side: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: t.pane.windowMargin },
  box: { width: '100%', maxWidth: t.pane.focusWidth, paddingHorizontal: t.space[2] },
  card: { backgroundColor: t.colors.card, borderRadius: t.radius.sheet, paddingVertical: t.space[10], paddingHorizontal: t.pane.focusPad },
}));
