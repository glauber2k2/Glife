import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, useColorScheme, useWindowDimensions, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import {
  easing,
  field,
  hairlineWidth,
  motion,
  opacity,
  layer,
  palettes,
  pressScale,
  reading,
  spring,
  type ColorScheme,
  type Palette,
} from './tokens';
import { frameOf, scaleTokens, type Frame } from './frame';
import type { ThemePreference, ThemePreferenceStore } from './preferenceStore';

export type { ThemePreference };

type Scaled = ReturnType<typeof scaleTokens>;

export interface Theme extends Scaled {
  scheme: ColorScheme;
  /** quanto as medidas cresceram (telas acima de 1500 px) */
  scale: number;
  colors: Palette;
  motion: typeof motion;
  easing: typeof easing;
  spring: typeof spring;
  pressScale: typeof pressScale;
  opacity: typeof opacity;
  layer: typeof layer;
  field: typeof field;
  reading: typeof reading;
  hairline: number;
}

interface ThemeContextValue {
  theme: Theme;
  frame: Frame;
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
  reduceMotion: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const themes = new Map<string, Theme>();

/** Um objeto por tema e escala: a identidade é estável enquanto nada muda. */
function buildTheme(scheme: ColorScheme, scale: number): Theme {
  const key = `${scheme}/${scale}`;
  let theme = themes.get(key);
  if (!theme) {
    theme = { ...scaleTokens(scale), scheme, scale, colors: palettes[scheme], motion, easing, spring, pressScale, opacity, layer, field, reading, hairline: hairlineWidth };
    themes.set(key, theme);
  }
  return theme;
}

interface ThemeProviderProps {
  children: ReactNode;
  /** Onde lembrar a escolha do usuário. Sem store, a escolha vale só nesta sessão. */
  store?: ThemePreferenceStore;
}

export function ThemeProvider({ children, store }: ThemeProviderProps) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const chosenThisSession = useRef(false);
  // Até conhecer a preferência de acessibilidade, não inicia animações.
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      changed = true;
      if (active) setReduceMotion(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active && !changed) setReduceMotion(enabled);
    }).catch(() => {
      // Se a plataforma não informar a preferência, mantém movimento reduzido.
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    let active = true;
    void store?.load().then((saved) => {
      // Não sobrescreve uma escolha feita antes de a leitura terminar.
      if (active && saved && !chosenThisSession.current) setPreferenceState(saved);
    });
    return () => {
      active = false;
    };
  }, [store]);

  const setPreference = useCallback(
    (p: ThemePreference) => {
      chosenThisSession.current = true;
      setPreferenceState(p);
      void store?.save(p);
    },
    [store],
  );

  const scheme: ColorScheme = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;

  const { width, height } = useWindowDimensions();
  const frame = useMemo(() => frameOf(width, height), [width, height]);

  const value = useMemo(
    () => ({ theme: buildTheme(scheme, frame.scale), frame, preference, setPreference, reduceMotion }),
    [scheme, frame, preference, setPreference, reduceMotion],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme precisa estar dentro de <ThemeProvider>');
  return ctx;
}

export function useTheme(): Theme {
  return useThemeContext().theme;
}

/** Tamanho da janela na régua dos tokens e a faixa de layout em que ela está. */
export function useFrame(): Frame {
  return useThemeContext().frame;
}

/** Acompanha alterações de acessibilidade também durante a sessão. */
export function useReduceMotion(): boolean {
  return useThemeContext().reduceMotion;
}

export function useThemePreference() {
  const { preference, setPreference } = useThemeContext();
  return { preference, setPreference };
}

/**
 * Cria um hook de estilos a partir do tema, garantindo que valores venham dos tokens:
 *   const useStyles = makeStyles((t) => ({ root: { padding: t.space[4] } }));
 */
type NamedStyles = Record<string, ViewStyle | TextStyle | ImageStyle>;

export function makeStyles<S extends NamedStyles>(factory: (t: Theme) => S & NamedStyles) {
  const cache = new Map<Theme, Readonly<S>>();
  return function useStyles(): Readonly<S> {
    const theme = useTheme();
    let styles = cache.get(theme);
    if (!styles) {
      styles = StyleSheet.create(factory(theme));
      cache.set(theme, styles);
    }
    return styles;
  };
}
