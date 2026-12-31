'use no memo';
// Peças dos widgets. O widget é uma imagem: as medidas são as do protótipo (células de 178 × 178) vezes `k`, a escala
// do espaço que a tela inicial deu. O texto não segue o tamanho de fonte do aparelho, porque não teria para onde crescer.
import { createElement, type ReactElement } from 'react';
import { FlexWidget, OverlapWidget, SvgWidget, TextWidget, type FlexWidgetStyle } from 'react-native-android-widget';

import { moduleColors, type ModuleColors } from '@/shared/ui/theme/moduleColors';
import { moduleHue, palettes, radius, type ColorScheme, type ModuleKey, type Palette } from '@/shared/ui/theme/tokens';

import type { WidgetAction } from '../actions';
import { ACT, QUICK_SCHEME, TOGGLE_MONEY, type QuickKind } from '../clicks';
import type { Now } from '../views';
import type { WidgetState } from '../store';
import { WIDGET_ICONS, type WidgetIcon } from './icons';

export type El = ReactElement | null | false;
/** O que o toque faz: abre uma tela, abre a janela de escrita, grava sem abrir ou troca o olho. */
export type Tap = { href: string } | { quick: QuickKind } | { act: WidgetAction } | { money: true };

export interface Frame extends Omit<WidgetState, 'opacity'> {
  /** opacidade do fundo do cartão, de 0 a 1 (sem ela, cheio) */
  opacity?: number;
  scheme: ColorScheme;
  now: Now;
  /** espaço do widget, em dp */
  w: number;
  h: number;
}

interface TextOptions {
  w?: 400 | 500 | 600;
  c?: string;
  lh?: number;
  lines?: number;
  /** ocupa a sobra da linha */
  grow?: boolean;
  /** ocupa a largura toda */
  full?: boolean;
  align?: 'left' | 'center' | 'right';
  serif?: boolean;
}

interface BoxOptions {
  gap?: number;
  /** topo, direita, baixo, esquerda */
  pad?: [number, number, number, number];
  bg?: string;
  r?: number;
  w?: number | 'full';
  h?: number | 'full';
  grow?: boolean;
  justify?: FlexWidgetStyle['justifyContent'];
  align?: FlexWidgetStyle['alignItems'];
  tap?: Tap;
  label?: string;
  /** linha divisória em cima */
  line?: boolean;
  border?: string;
}

const FONT = { 400: 'Outfit_400Regular', 500: 'Outfit_500Medium', 600: 'Outfit_600SemiBold' } as const;

const click = (tap?: Tap, label?: string) => {
  if (!tap) return {};
  const accessibilityLabel = label ? { accessibilityLabel: label } : {};
  if ('href' in tap) return { clickAction: 'OPEN_URI', clickActionData: { uri: `glife:/${tap.href}` }, ...accessibilityLabel };
  if ('quick' in tap) return { clickAction: 'OPEN_URI', clickActionData: { uri: `${QUICK_SCHEME}://${tap.quick}` }, ...accessibilityLabel };
  if ('act' in tap) return { clickAction: ACT, clickActionData: { action: tap.act }, ...accessibilityLabel };
  return { clickAction: TOGGLE_MONEY, clickActionData: {}, ...accessibilityLabel };
};

/** Abaixo desta opacidade o fundo já não garante o contraste do cinza. */
const LEGIBLE = 0.85;

/** Só o fundo clareia; texto, ícones e botões continuam nítidos. */
const fade = (hex: string, opacity: number) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
};

/** `grow`: quanto o conteúdo pode crescer além da largura quando a célula é mais alta que a do protótipo. */
export function kit(f: Frame, base: { w: number; h: number }, grow = 1) {
  const k = Math.max(0.6, Math.min(1.35, (f.w / base.w) * grow, f.h / base.h));
  const opacity = f.opacity ?? 1;
  const palette = palettes[f.scheme];
  // Cinza sobre papel de parede some: com o fundo vazado, os textos de apoio usam a cor do texto principal.
  const c: Palette = opacity < LEGIBLE ? { ...palette, textSecondary: palette.text, textTertiary: palette.text } : palette;
  const px = (n: number) => Math.round(n * k * 10) / 10;
  const mod = (m: ModuleKey): ModuleColors => moduleColors(moduleHue[m], f.scheme);

  const text = (s: string, size: number, o: TextOptions = {}) => (
    <TextWidget
      text={s}
      allowFontScaling={false}
      maxLines={o.lines ?? 1}
      truncate="END"
      style={{
        fontSize: px(size),
        lineHeight: px(o.lh ?? size * 1.3),
        letterSpacing: o.serif ? 0 : size >= 20 ? -0.5 : -0.1,
        fontFamily: o.serif ? 'Literata_400Regular' : FONT[o.w ?? 400],
        color: (o.c ?? c.text) as `#${string}`,
        ...(o.align ? { textAlign: o.align } : {}),
        ...(o.full ? { width: 'match_parent' as const } : {}),
      }}
    />
  );

  const box = (dir: 'row' | 'column', kids: El[], o: BoxOptions = {}) => {
    const [t, r, b, l] = o.pad ?? [0, 0, 0, 0];
    const size = (v: number | 'full') => (v === 'full' ? ('match_parent' as const) : px(v));
    const style: FlexWidgetStyle = {
      flexDirection: dir,
      alignItems: o.align ?? (dir === 'row' ? 'center' : 'flex-start'),
      ...(o.justify ? { justifyContent: o.justify } : {}),
      ...(o.gap ? { flexGap: px(o.gap) } : {}),
      ...(o.pad ? { paddingTop: px(t), paddingRight: px(r), paddingBottom: px(b), paddingLeft: px(l) } : {}),
      ...(o.bg ? { backgroundColor: o.bg as `#${string}` } : {}),
      ...(o.r ? { borderRadius: px(o.r) } : {}),
      ...(o.w !== undefined ? { width: size(o.w) } : {}),
      ...(o.h !== undefined ? { height: size(o.h) } : {}),
      ...(o.grow ? { flex: 1 } : {}),
      ...(o.line ? { borderTopWidth: 1, borderTopColor: c.hairline as `#${string}` } : {}),
      ...(o.border ? { borderWidth: px(1.5), borderColor: o.border as `#${string}` } : {}),
    };
    return createElement(FlexWidget, { style, ...click(o.tap, o.label) }, ...kids.filter(Boolean));
  };
  const row = (kids: El[], o?: BoxOptions) => box('row', kids, o);
  const col = (kids: El[], o?: BoxOptions) => box('column', kids, o);
  /** Coluna que ocupa a sobra da linha. */
  const side = (kids: El[], o?: BoxOptions) => box('column', kids, { w: 0, grow: true, ...o });
  /** Linha da largura toda, com as pontas afastadas. */
  const ends = (left: El, right: El, o?: BoxOptions) => box('row', [left, box('row', [], { w: 0, grow: true }), right], { w: 'full', ...o });

  // Com `width` e `height`: sem eles a biblioteca desenha num quadrado e encolhe o que não for quadrado.
  const svg = (body: string, w: number, h: number, view: [number, number] = [w, h]) => (
    <SvgWidget style={{ width: px(w), height: px(h) }} svg={`<svg xmlns="http://www.w3.org/2000/svg" width="${view[0]}" height="${view[1]}" viewBox="0 0 ${view[0]} ${view[1]}">${body}</svg>`} />
  );
  const icon = (n: WidgetIcon, size: number, color: string, stroke = 1.5) =>
    svg(`<g fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${WIDGET_ICONS[n]}</g>`, size, size, [24, 24]);

  const mascot = (size: number, body: string, eyes: string, happy = false) =>
    svg(
      `<path d="M24 24 V8 A16 16 0 1 0 40 24 Z" fill="${body}" stroke="${body}" stroke-width="3" stroke-linejoin="round"/><rect x="24" y="18" width="13" height="7" rx="2.5" fill="${body}"/>` +
        [16.5, 26.5]
          .map((x) =>
            happy
              ? `<path d="M${x - 3.2} 29.2 Q${x} 22.8 ${x + 3.2} 29.2" fill="none" stroke="${eyes}" stroke-width="2.2" stroke-linecap="round"/>`
              : `<ellipse cx="${x}" cy="28" rx="2.6" ry="3.6" fill="${eyes}"/>`,
          )
          .join(''),
      size,
      size,
      [48, 48],
    );

  const block = (i: WidgetIcon, m: ModuleKey, s: number) =>
    row([icon(i, s >= 40 ? 21 : 18, mod(m).strong)], { w: s, h: s, r: s >= 40 ? 13 : 10, bg: c.bg, justify: 'center' });

  const round = (i: WidgetIcon, s: number, o: { bg: string; c: string; tap: Tap; label: string; stroke?: number; size?: number }) =>
    row([icon(i, o.size ?? Math.round(s * 0.46), o.c, o.stroke ?? 2)], { w: s, h: s, r: s / 2, bg: o.bg, justify: 'center', tap: o.tap, label: o.label });

  const button = (label: string, o: { bg: string; c: string; tap: Tap; icon?: WidgetIcon; h?: number; full?: boolean; pad?: number }) => {
    const h = o.h ?? 38;
    return row([o.icon ? icon(o.icon, 17, o.c, 2) : null, text(label, 13.5, { w: 600, c: o.c })], {
      h,
      r: h / 2,
      bg: o.bg,
      gap: 6,
      justify: 'center',
      tap: o.tap,
      label,
      ...(o.full === false ? { pad: [0, o.pad ?? 14, 0, o.pad ?? 14] as [number, number, number, number] } : { w: 'full' as const }),
    });
  };

  const bar = (p: number, color: string, h = 6, track: string = c.track) => {
    const on = Math.round(Math.max(0, Math.min(1, p)) * 100);
    const part = (flex: number, bg?: string) => (flex > 0 ? <FlexWidget style={{ width: 0, height: px(h), flex, ...(bg ? { backgroundColor: bg as `#${string}`, borderRadius: px(h / 2) } : {}) }} /> : null);
    return row([part(on, color), part(100 - on)], { w: 'full', h, r: h / 2, bg: track });
  };

  const check = (on: boolean, s = 22) =>
    on
      ? row([icon('check', 14, c.onAccent, 2.5)], { w: s, h: s, r: 7, bg: c.accent, justify: 'center' })
      : row([], { w: s, h: s, r: 7, border: c.textTertiary });

  const overlap = (kids: El[], w: number | 'full', h: number | 'full') =>
    createElement(OverlapWidget, { style: { width: w === 'full' ? 'match_parent' : px(w), height: h === 'full' ? 'match_parent' : px(h) } }, ...kids.filter(Boolean));

  /** O quadrado de concluir, no lugar do ícone: resolve sem abrir o app. */
  const tick = (act: WidgetAction, title: string, w: number, h: number, s = 24) =>
    row([check(false, s)], { w, h, justify: 'center', tap: { act }, label: `Marcar como feito: ${title}` });

  const ring = (p: number, size: number, sw: number, color: string, track: string, inner: El) => {
    const r = (size - sw) / 2;
    const on = Math.max(0, Math.min(1, p));
    const circle = (stroke: string, extra: string) => `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
    // Arco em caminho, do alto e no sentido do relógio: o Android e o navegador começam o traço do círculo em lugares diferentes.
    const mid = size / 2;
    const end = `${(mid + r * Math.sin(2 * Math.PI * on)).toFixed(2)} ${(mid - r * Math.cos(2 * Math.PI * on)).toFixed(2)}`;
    const arc =
      on === 0 ? '' : on > 0.995 ? circle(color, '') : `<path d="M${mid} ${mid - r} A${r} ${r} 0 ${on > 0.5 ? 1 : 0} 1 ${end}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"/>`;
    return overlap([svg(circle(track, '') + arc, size, size), col([inner], { w: size, h: size, align: 'center', justify: 'center' })], size, size);
  };

  /** A caixa do widget, com o mesmo canto em todos, sem escala: o fundo inteiro abre `href`; o que tem toque próprio fica por cima. */
  const card = (kids: El[], o: { href: string; label: string; pad: [number, number, number, number]; bg?: string; justify?: FlexWidgetStyle['justifyContent']; behind?: El }) => {
    // O `space-between` da biblioteca é um espaçador que disputaria a altura com quem já ocupa a sobra.
    const fills = kids.some((e) => e && (e.props as { style?: FlexWidgetStyle }).style?.flex);
    const inside = col(kids, { w: 'full', h: 'full', pad: o.pad, justify: o.justify ?? (fills ? 'flex-start' : 'space-between') });
    return (
      <FlexWidget
        {...click({ href: o.href }, o.label)}
        style={{ width: 'match_parent', height: 'match_parent', backgroundColor: (opacity < 1 ? fade(o.bg ?? c.card, opacity) : (o.bg ?? c.card)) as `#${string}`, borderRadius: radius.tile, overflow: 'hidden' }}
      >
        {o.behind ? overlap([o.behind, inside], 'full', 'full') : inside}
      </FlexWidget>
    );
  };

  /** Maior letra (de `max` até `min`) em que o texto cabe na caixa; medidas do protótipo. */
  const fit = (s: string, box: { w: number; h: number }, max: number, min: number, leading = 1.42) => {
    for (let size = max; ; size -= 0.5) {
      const lines = Math.max(1, Math.floor(box.h / (size * leading)));
      if (size <= min || s.length <= lines * Math.floor(box.w / (size * 0.5)) * 0.94) return { size, lines, lh: size * leading };
    }
  };

  return { f, k, c, opacity, w: f.w / k, h: f.h / k, mod, text, row, col, side, ends, svg, icon, mascot, block, round, button, bar, check, tick, ring, overlap, card, fit };
}

export type Kit = ReturnType<typeof kit>;
