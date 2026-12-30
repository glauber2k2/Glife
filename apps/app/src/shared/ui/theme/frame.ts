// Faixas de largura do layout responsivo e a escala das telas grandes. TS puro (testado): quem mede a janela é o
// ThemeProvider. As medidas de `Frame` já vêm divididas pela escala, na mesma régua dos tokens originais.
import { field, frame, glife, icon, layout, pane, radius, size, space, touch, typeScale } from './tokens';

/** phone: barra de abas embaixo · rail: trilho à esquerda · sidebar: menu com nomes, recolhível */
export type FrameKind = 'phone' | 'rail' | 'sidebar';

export interface Frame {
  kind: FrameKind;
  /** tablet em diante: páginas em folha branca ao lado do menu */
  wide: boolean;
  /** cabe a lista ao lado do item aberto */
  split: boolean;
  /** notebook em diante: ferramentas dentro do cabeçalho */
  roomy: boolean;
  /** janela baixa (notebook de 768): linhas e respiros um pouco menores */
  short: boolean;
  width: number;
  height: number;
  /** quanto a interface cresce por igual (1 até 1500 px de largura) */
  scale: number;
}

/** A partir de 1500 px tudo cresce junto: o desktop é o notebook ampliado, não esticado. */
export function frameScale(width: number, height: number): number {
  if (width <= frame.scaleFrom) return 1;
  const raw = Math.min(width / frame.scaleFrom, height / frame.scaleHeight);
  const stepped = Math.floor(raw / frame.scaleStep + 1e-6) * frame.scaleStep;
  return Math.max(1, Math.round(stepped * 100) / 100);
}

export function frameOf(windowWidth: number, windowHeight: number): Frame {
  const scale = frameScale(windowWidth, windowHeight);
  const width = windowWidth / scale;
  const height = windowHeight / scale;
  return {
    kind: width < frame.rail ? 'phone' : width < frame.sidebar ? 'rail' : 'sidebar',
    wide: width >= frame.rail,
    split: width >= frame.split,
    roomy: width >= frame.roomy,
    short: height <= frame.shortHeight,
    width,
    height,
    scale,
  };
}

/** Largura da coluna da lista ao lado do item aberto. */
export function listPaneWidth(width: number): number {
  const [tablet, medium, roomy, large] = frame.listPane;
  if (width >= frame.scaleFrom) return large;
  if (width >= frame.sidebar) return medium;
  if (width >= frame.roomy) return roomy;
  if (width >= frame.listMedium) return medium;
  return tablet;
}

/** Números que não são medidas em px (colunas, proporções, limites comparados com a janela). */
const NOT_PIXELS = new Set([
  'full', 'strokeWidth', 'narrowScreen', 'chapterGridColumns', 'planGridColumns', 'artTileColumns', 'fadeSolidAt', 'previewRatio', 'previewRatioLarge', 'labelScale',
]);
/** De `glife` só crescem as medidas; tempos, escalas e contagens ficam. */
const GLIFE_PIXELS = [
  'button', 'buttonRadius', 'lift', 'mascot', 'badge', 'badgeOffset', 'track', 'trackKnob', 'bubbleGap', 'bubbleMaxWidth', 'bubbleAvatar', 'bubbleMascot',
  'chatAvatar', 'chatMascot', 'chatAvatarRadius', 'bubbleAvatarRadius', 'heardMin', 'helloMaxWidth', 'helloRadius', 'headerAvatar', 'headerMascot',
  'presence', 'presenceRing', 'star', 'emptyBox', 'emptyRadius', 'emptyMascot', 'emptyTextMax', 'bubbleRadius', 'bubbleCorner', 'dateTag', 'composer',
  'composerPad', 'composerButton', 'composerTop', 'styleCard', 'settingsArea',
] as const;

const half = (n: number) => Math.round(n * 2) / 2;

function grow<T extends object>(values: T, scale: number): T {
  return Object.fromEntries(
    Object.entries(values).map(([key, v]) => [key, typeof v === 'number' && !NOT_PIXELS.has(key) ? half(v * scale) : v]),
  ) as T;
}

function growType(scale: number): typeof typeScale {
  return Object.fromEntries(
    Object.entries(typeScale).map(([key, v]) => [
      key,
      { ...v, fontSize: half(v.fontSize * scale), lineHeight: Math.round(v.lineHeight * scale), letterSpacing: Math.round(v.letterSpacing * scale * 100) / 100 },
    ]),
  ) as unknown as typeof typeScale;
}

/** Tokens de medida na escala da janela; em 1 devolve os originais. */
export function scaleTokens(scale: number) {
  if (scale === 1) return { space, radius, icon, touch, layout, size, pane, field, glife, type: typeScale };
  const glifeGrown = Object.fromEntries(GLIFE_PIXELS.map((k) => [k, half(glife[k] * scale)]));
  return {
    space: grow(space, scale),
    radius: grow(radius, scale),
    icon: grow(icon, scale),
    touch: grow(touch, scale),
    layout: grow(layout, scale),
    size: grow(size, scale),
    pane: grow(pane, scale),
    field: grow(field, scale),
    glife: { ...glife, ...glifeGrown } as typeof glife,
    type: growType(scale),
  };
}
