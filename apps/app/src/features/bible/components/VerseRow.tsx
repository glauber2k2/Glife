// Um versículo no cartão do leitor (protótipo Main.dc.html): número em DM Mono 11 discreto (accent se selecionado),
// texto em Outfit no tamanho/entrelinhas escolhidos, grifo/seleção com transição suave de 200 ms e sublinhado 2 px.
// Mantém referências clicáveis no texto e o marcador de notas ligadas.
import type { BibleHighlight } from '@glife/domain/bible';
import { NotebookPen } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, View, type TextLayoutEvent, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Icon, Text, makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

import type { ReadingAdjust } from '../data/readingPrefs';
import { highlightBands, underlineStrokes, type Rect } from './highlightBands';
import { verseGapForLineHeight } from './readerLogic';
import { verseSegments } from './verseSegments';

const WEB = Platform.OS === 'web';

export interface VerseRowProps {
  verse: number;
  text: string;
  highlight: BibleHighlight | undefined;
  selected: boolean;
  /** brilho rápido ao chegar por um link (?v=) */
  flash: boolean;
  /** quantas notas/itens citam este versículo */
  linked: number;
  reading: ReadingAdjust;
  onPress(verse: number): void;
  onLinkedPress(verse: number): void;
  /** toque numa referência citada no texto ("Salmo 118:22") */
  onRefPress(href: string): void;
  onLayoutY(verse: number, y: number): void;
}

export const VerseRow = memo(function VerseRow({
  verse,
  text,
  highlight,
  selected,
  flash,
  linked,
  reading,
  onPress,
  onLinkedPress,
  onRefPress,
  onLayoutY,
}: VerseRowProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const [lines, setLines] = useState<Rect[]>([]);
  const fontSize = reading.fontSize;
  const lineHeight = Math.round(fontSize * reading.lineHeight);
  const vGap = verseGapForLineHeight(reading.lineHeight);
  const textStyle: TextStyle = { fontSize, lineHeight, letterSpacing: -0.1, color: t.colors.text };

  const fill = selected
    ? t.colors.tonal
    : flash
      ? t.colors.accentSoft
      : highlight?.style === 'highlight'
        ? t.colors.highlight[highlight.color]
        : null;
  const lineColor = highlight?.style === 'underline' ? t.colors.highlightLine[highlight.color] : null;

  // Transição suave de 200 ms ao marcar/selecionar o versículo.
  const markAlpha = useSharedValue(fill ? 1 : 0);
  useEffect(() => {
    const to = fill ? 1 : 0;
    markAlpha.set(reduceMotion ? to : withTiming(to, { duration: t.motion.verseMark }));
  }, [fill, markAlpha, reduceMotion, t.motion.verseMark]);
  const bandStyle = useAnimatedStyle(() => ({ opacity: markAlpha.get() }));

  const underline: TextStyle | null =
    WEB && highlight?.style === 'underline'
      ? ({
          textDecorationLine: 'underline',
          textDecorationColor: t.colors.highlightLine[highlight.color],
          textUnderlineOffset: fontSize * t.reading.underlineOffsetEm,
          textDecorationThickness: t.size.underline,
        } as TextStyle)
      : null;

  const content: ReactNode = useMemo(() => {
    const parts = verseSegments(text);
    if (parts.length === 1 && !parts[0]!.href) return text;
    return parts.map((p, i) =>
      p.href ? (
        <Text key={i} style={s.ref} accessibilityRole="link" accessibilityLabel={`Abrir ${p.label}`} onPress={() => onRefPress(p.href!)}>
          {p.text}
        </Text>
      ) : (
        p.text
      ),
    );
  }, [text, s.ref, onRefPress]);

  const onTextLayout = useCallback((e: TextLayoutEvent) => setLines(e.nativeEvent.lines.map(({ x, y, width, height }) => ({ x, y, width, height }))), []);
  const bands = !WEB && fill ? highlightBands(lines, fontSize, lineHeight) : [];
  const strokes = !WEB && lineColor ? underlineStrokes(lines, fontSize, t.size.underline) : [];

  const webSpanStyle: TextStyle | null =
    WEB && fill
      ? ({
          backgroundColor: fill,
          paddingVertical: t.hairline,
          paddingHorizontal: t.space[1] - t.hairline,
          borderRadius: t.radius.bandWeb,
          boxDecorationBreak: 'clone',
          WebkitBoxDecorationBreak: 'clone',
          transition: reduceMotion ? undefined : `background-color ${t.motion.verseMark}ms linear`,
        } as TextStyle)
      : WEB
        ? ({
            transition: reduceMotion ? undefined : `background-color ${t.motion.verseMark}ms linear`,
          } as TextStyle)
        : null;

  const body = WEB ? (
    <Text variant="scripture" style={[textStyle, underline]}>
      <Text style={webSpanStyle}>{content}</Text>
    </Text>
  ) : (
    <Text variant="scripture" style={[textStyle, underline]} onTextLayout={onTextLayout}>
      {content}
    </Text>
  );

  return (
    <Pressable
      onPress={() => onPress(verse)}
      onLayout={(e) => onLayoutY(verse, e.nativeEvent.layout.y)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`Versículo ${verse}${highlight ? (highlight.style === 'underline' ? ', sublinhado' : ', grifado') : ''}${linked ? `, ${linked} ${linked === 1 ? 'nota' : 'notas'}` : ''}`}
      style={[s.row, { paddingVertical: t.space[1], marginBottom: vGap }]}
    >
      {reading.verseNumbers && (
        <Text
          variant="micro"
          tone={selected ? 'accent' : 'tertiary'}
          style={[s.number, { minWidth: fontSize * t.reading.numberColumnEm, lineHeight }]}
        >
          {verse}
        </Text>
      )}
      <View style={s.text}>
        {bands.map((b, i) => (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={[s.band, { left: b.x, top: b.y, width: b.width, height: b.height, backgroundColor: fill ?? undefined }, bandStyle]}
          />
        ))}
        {strokes.map((b, i) => (
          <View
            key={`u${i}`}
            pointerEvents="none"
            style={[s.stroke, { left: b.x, top: b.y, width: b.width, height: b.height, backgroundColor: lineColor ?? undefined }]}
          />
        ))}
        {body}
        {linked > 0 && (
          <Pressable
            onPress={() => onLinkedPress(verse)}
            accessibilityRole="button"
            accessibilityLabel={`Ver ${linked === 1 ? 'o item ligado' : `os ${linked} itens ligados`} ao versículo ${verse}`}
            hitSlop={t.space[2]}
            style={s.marker}
          >
            <View style={s.markerInner}>
              <Icon icon={NotebookPen} size={t.icon.tiny} color="tonalInk" />
              <Text variant="tag" tone="tonal">
                {linked}
              </Text>
            </View>
          </Pressable>
        )}
      </View>
    </Pressable>
  );
});

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  number: { textAlign: 'right', paddingRight: t.space[2] },
  ref: { color: t.colors.accentInk, fontFamily: t.type.chip.font },
  text: { flex: 1, minWidth: t.space[0] },
  band: { position: 'absolute', borderRadius: t.radius.bandWeb },
  stroke: { position: 'absolute', borderRadius: t.radius.full },
  marker: { alignSelf: 'flex-start', marginTop: t.space[1] },
  markerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1],
    paddingHorizontal: t.space[2],
    minHeight: t.size.tag,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.tonal,
  },
}));
