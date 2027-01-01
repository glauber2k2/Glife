// Painel do gerador: a senha sorteada, a força, o tamanho e o que entra nela.
import { strength, type GeneratorOptions } from '@glife/domain/vault';
import { RefreshCw } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Chip, IconButton, Slider, SurfaceProvider, Text, makeStyles, usePane, useReduceMotion, useSurface, useTheme } from '@/shared/ui';

import type { Generator } from '../hooks/useGenerator';
import { SecretText } from './Secret';
import { StrengthMeter } from './Strength';

const LENGTH = { min: 8, max: 40 };
const WORDS = { min: 4, max: 8 };
const OPTIONS = [
  ['upper', 'Maiúsculas'],
  ['digits', 'Números'],
  ['symbols', 'Símbolos'],
  ['avoidSimilar', 'Fácil de ler'],
] as const satisfies readonly (readonly [keyof GeneratorOptions, string])[];

export function GeneratorPanel({ generator: g }: { generator: Generator }) {
  const s = useStyles();
  const onCard = useSurface() === 'card';
  const { fill } = usePane();
  const random = g.kind === 'random';
  return (
    <>
      <View style={[s.box, onCard && s.boxOnCard, fill && s.boxFill]}>
        <View style={s.result}>
          <View style={[s.value, fill && s.valueFill]}>
            <Shuffle value={g.value} turns={g.turns} />
          </View>
          <SurfaceProvider value={onCard ? 'bg' : 'card'}>
            <Turning turns={g.turns}>
              <IconButton icon={RefreshCw} label="Sortear outra senha" haptic onPress={() => g.change({})} />
            </Turning>
          </SurfaceProvider>
        </View>
        <StrengthMeter level={strength(g.value)} />
      </View>
      <View style={s.ruler}>
        <Text variant="small" tone="secondary">
          {random ? 'Tamanho' : 'Palavras'}
        </Text>
        <View style={s.grow}>
          {random ? (
            <Slider label="Tamanho da senha" value={g.options.length} {...LENGTH} step={1} onChange={(length) => g.change({ options: { ...g.options, length } }, false)} />
          ) : (
            <Slider label="Quantas palavras" value={g.words} {...WORDS} step={1} onChange={(words) => g.change({ words }, false)} />
          )}
        </View>
        <Text variant="statValue" numeric align="right" style={s.number}>
          {random ? g.options.length : g.words}
        </Text>
      </View>
      <View style={s.chips} accessibilityLabel="O que entra na senha">
        {random ? (
          OPTIONS.map(([key, label]) => <Chip key={key} size="sm" label={label} selected={g.options[key]} onPress={() => g.change({ options: { ...g.options, [key]: !g.options[key] } })} />)
        ) : (
          <Chip size="sm" label="Número no fim" selected={g.number} onPress={() => g.change({ number: !g.number })} />
        )}
      </View>
    </>
  );
}

/** O botão dá uma volta a cada sorteio. */
function Turning({ turns, children }: { turns: number; children: ReactNode }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const angle = useSharedValue(0);
  useEffect(() => {
    if (!reduceMotion) angle.set(withTiming(turns * 360, { duration: t.motion.emphasis, easing: Easing.bezier(...t.easing.enter) }));
  }, [angle, turns, reduceMotion, t]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const LETTERS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*';
/** Só enfeite: a senha de verdade já foi sorteada pelo gerador criptográfico. */
const noise = (text: string) => text.replace(/[^-]/g, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]!);

/** As letras giram e param da esquerda para a direita. */
function Shuffle({ value, turns }: { value: string; turns: number }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const [rolling, setRolling] = useState<{ value: string; done: number } | null>(null);
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  useEffect(() => {
    if (reduceMotion) return;
    let frame = 0;
    const began = Date.now();
    const step = () => {
      const k = Math.min(1, (Date.now() - began) / t.motion.shuffle);
      setRolling(k < 1 ? { value: latest.current, done: Math.floor(k * k * (3 - 2 * k) * latest.current.length) } : null);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      setRolling(null);
    };
  }, [turns, reduceMotion, t.motion.shuffle]);
  // A régua troca a senha no meio do giro: vale a nova, parada.
  if (!rolling || rolling.value !== value) return <SecretText value={value} />;
  return <SecretText value={value.slice(0, rolling.done)} rest={noise(value.slice(rolling.done))} />;
}

const useStyles = makeStyles((t) => ({
  box: { backgroundColor: t.colors.card, borderRadius: t.radius.tile, paddingVertical: t.space[4], paddingLeft: t.space[4.5], paddingRight: t.space[3], gap: t.space[3] },
  boxOnCard: { backgroundColor: t.colors.bg },
  boxFill: { paddingVertical: t.space[2.5], gap: t.space[2] },
  result: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  // Duas linhas sempre: trocar a senha não empurra os controles. Na janela larga ela cabe numa só.
  value: { flex: 1, minHeight: t.type.secret.lineHeight * 2, justifyContent: 'center' },
  valueFill: { minHeight: t.size.iconButton },
  ruler: { flexDirection: 'row', alignItems: 'center', gap: t.space[3.5] },
  grow: { flex: 1 },
  number: { minWidth: t.size.generatorValue },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
