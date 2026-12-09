// Um versículo no leitor (protótipo Bíblia, 06/12/2026): número em DM Mono 11/500 elevado no começo da linha (cobalto
// quando selecionado; some se desligado), 6 px antes do texto em Outfit 18 com os ajustes de leitura. Cada versículo é
// um bloco com 4 px de respiro em cima e embaixo, mais 2 · 4 · 8 px conforme o espaço entre as linhas. Grifo e seleção são faixas por linha
// com respiro entre elas; a seleção é tonal por cima (também sobre o grifo), sem borda. Notas ligadas: marcador no fim.
import type { BibleHighlight } from '@glife/domain/bible';
import { NotebookPen } from 'lucide-react-native';
import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, View, type TextLayoutEvent, type TextStyle } from 'react-native';

import { Icon, Text, makeStyles, useTheme } from '@/shared/ui';

import type { ReadingAdjust } from '../data/readingPrefs';
import { highlightBands, underlineStrokes, webBandBox, type Rect } from './highlightBands';
import { verseTypography } from './readerChrome';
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

export const VerseRow = memo(function VerseRow({ verse, text, highlight, selected, flash, linked, reading, onPress, onLinkedPress, onRefPress, onLayoutY }: VerseRowProps) {
  const s = useStyles();
  const t = useTheme();
  const [lines, setLines] = useState<Rect[]>([]);
  const typo = verseTypography(reading, t.type.scripture.letterSpacing);
  const { fontSize, lineHeight } = typo;
  const preset = t.reading.lineHeightPresets.reduce((a, p) => (Math.abs(p.value - reading.lineHeight) < Math.abs(a.value - reading.lineHeight) ? p : a));
  const textStyle: TextStyle = { fontSize, lineHeight, letterSpacing: typo.letterSpacing, fontFamily: typo.fontFamily, color: t.colors.ink };

  const fill = highlight?.style === 'highlight' ? t.colors.highlight[highlight.color] : null;
  const tone = selected ? t.colors.tonal : flash ? t.colors.accentSoft : null;
  const lineColor = highlight?.style === 'underline' ? t.colors.highlightLine[highlight.color] : null;
  // Web: sublinhado do CSS com espessura; Android: traços desenhados por baixo de cada linha.
  const underline: TextStyle | null =
    WEB && highlight?.style === 'underline'
      ? ({
          textDecorationLine: 'underline',
          textDecorationColor: t.colors.highlightLine[highlight.color],
          textUnderlineOffset: fontSize * t.reading.underlineOffsetEm,
          textDecorationThickness: t.size.underline,
        } as TextStyle)
      : null;

  // Referências no texto viram links (cor de ação); o resto do versículo continua selecionando ao toque.
  const content: ReactNode = useMemo(() => {
    const parts = verseSegments(text);
    if (parts.length === 1 && !parts[0]!.href) return text;
    return parts.map((p, i) =>
      p.href ? (
        <Text key={i} variant="scripture" style={[typo.nested, s.ref]} accessibilityRole="link" accessibilityLabel={`Abrir ${p.label}`} onPress={() => onRefPress(p.href!)}>
          {p.text}
        </Text>
      ) : (
        p.text
      ),
    );
  }, [text, typo.nested, s.ref, onRefPress]);

  const onTextLayout = useCallback((e: TextLayoutEvent) => setLines(e.nativeEvent.lines.map(({ x, y, width, height }) => ({ x, y, width, height }))), []);
  const bands = !WEB && (fill || tone) ? highlightBands(lines, fontSize, lineHeight) : [];
  const strokes = !WEB && lineColor ? underlineStrokes(lines, fontSize, t.size.underline) : [];

  // Web: fundo de cor sólida com a altura da linha menos o respiro, centrado (webBandBox); o padding só estende.
  const band = webBandBox(fontSize, lineHeight);
  const webBand = (color: string): TextStyle =>
    ({
      backgroundImage: `linear-gradient(${color}, ${color})`,
      backgroundSize: `100% ${band.height}px`,
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
      paddingTop: band.padding,
      paddingBottom: band.padding,
      borderRadius: t.radius.bandWeb,
      boxDecorationBreak: 'clone',
      WebkitBoxDecorationBreak: 'clone',
    }) as TextStyle;

  const number = reading.verseNumbers ? (
    <Text
      variant="verseNumber"
      style={[s.number, WEB && s.numberWeb, { lineHeight: typo.numberLineHeight, color: selected ? t.colors.accentInk : t.colors.textTertiary }]}
    >
      {`${verse} `}
    </Text>
  ) : null;
  // web: o fundo vai em spans aninhados (o Text externo é bloco dentro da View e cresceria com o padding)
  const body = WEB ? (
    <Text variant="scripture" style={textStyle}>
      {number}
      <Text variant="scripture" style={[typo.nested, underline, fill ? webBand(fill) : null]}>
        {tone ? (
          <Text variant="scripture" style={[typo.nested, webBand(tone)]}>
            {content}
          </Text>
        ) : (
          content
        )}
      </Text>
    </Text>
  ) : (
    <Text variant="scripture" style={[textStyle, underline]} onTextLayout={onTextLayout}>
      {number}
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
      style={[s.row, { marginBottom: preset.verseGap }]}
    >
      <View style={s.text}>
        {bands.map((b, i) => (
          <View key={i} pointerEvents="none" style={[s.band, { left: b.x, top: b.y, width: b.width, height: b.height }]}>
            {fill && <View style={[s.layer, { backgroundColor: fill }]} />}
            {tone && <View style={[s.layer, { backgroundColor: tone }]} />}
          </View>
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
            accessibilityLabel={`Ver ${linked === 1 ? 'a nota ligada' : `as ${linked} notas ligadas`} ao versículo ${verse}`}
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
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: t.reading.versePad },
  number: { textDecorationLine: 'none' },
  // web: sobe 5 px como no protótipo (vertical-align: 5px); no Android o texto aninhado não se desloca
  numberWeb: { position: 'relative', top: -t.space[1] - t.hairline } as object,
  ref: { color: t.colors.accentInk, fontFamily: t.type.chip.font },
  text: { flex: 1, minWidth: t.space[0] },
  band: { position: 'absolute', borderRadius: t.radius.bandWeb, overflow: 'hidden' },
  stroke: { position: 'absolute', borderRadius: t.radius.full },
  layer: { position: 'absolute', top: t.space[0], left: t.space[0], right: t.space[0], bottom: t.space[0] },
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
