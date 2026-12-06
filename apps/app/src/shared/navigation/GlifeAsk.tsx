// "Perguntar ao Glife" largo (leitor da Bíblia, protótipo de 06/12/2026): a tela só diz o contexto e o subtítulo;
// o botão de verdade (toque abre a conversa, segurar fala, arrastar trava, balão com a resposta) vem da feature da
// IA, entregue pela raiz. Sem ele (testes), um botão simples abre a conversa com o contexto.
import { router } from 'expo-router';
import { createContext, useContext, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { aiContext, type AiContext } from '@/shared/lib/aiPrompt';
import { Mascot, Text, makeStyles, useTheme } from '@/shared/ui';

export interface GlifeAskProps {
  /** "Sobre este capítulo" */
  subtitle: string;
  /** o que vai junto na conversa (null enquanto o texto carrega) */
  context: AiContext | null;
  /** chamado quando o botão começa a ouvir ou abre o balão (a tela esconde a saudação) */
  onEngage?: () => void;
}

type RenderGlifeAsk = (props: GlifeAskProps) => ReactNode;

const Ctx = createContext<RenderGlifeAsk>((props) => <SimpleGlifeAsk {...props} />);

export function GlifeAskProvider({ render, children }: { render: RenderGlifeAsk; children: ReactNode }) {
  return <Ctx.Provider value={render}>{children}</Ctx.Provider>;
}

export function GlifeAsk(props: GlifeAskProps) {
  return useContext(Ctx)(props);
}

function SimpleGlifeAsk({ subtitle, context }: GlifeAskProps) {
  const s = useStyles();
  const t = useTheme();
  return (
    <Pressable
      style={s.pill}
      accessibilityRole="button"
      accessibilityLabel={`Perguntar ao Glife. ${subtitle}`}
      onPress={() => {
        aiContext.set(context);
        router.navigate('/ia');
      }}
    >
      <View style={s.face}>
        <Mascot size={t.size.readerPillMascot - t.space[2.5]} color={t.colors.onAccent} eyes={t.colors.accent} />
      </View>
      <GlifeAskText subtitle={subtitle} />
    </Pressable>
  );
}

/** Título e subtítulo do botão (também usado pelo botão da IA). */
export function GlifeAskText({ subtitle }: { subtitle: string }) {
  const s = useStyles();
  return (
    <View style={s.texts} pointerEvents="none">
      <Text variant="amount" tone="onAccent" numberOfLines={1}>
        Perguntar ao Glife
      </Text>
      <Text variant="note" tone="onAccent" numberOfLines={1} style={s.sub}>
        {subtitle}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  pill: {
    flex: 1,
    height: t.size.readerPill,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    boxShadow: t.colors.shadow.fab,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2.5],
    paddingLeft: t.space[2],
    paddingRight: t.space[5],
  },
  face: { width: t.size.readerPillMascot, height: t.size.readerPillMascot, borderRadius: t.radius.full, backgroundColor: t.colors.onAccentSoft, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, minWidth: t.space[0] },
  sub: { opacity: t.opacity.soft },
}));
