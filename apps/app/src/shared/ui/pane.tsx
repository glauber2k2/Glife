// Peças do layout "folha": do tablet em diante cada página é uma folha branca ao lado do menu, sem caixas dentro.
// A árvore é a mesma em qualquer largura (só estilos mudam): girar o aparelho nunca desmonta um rascunho.
import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { SurfaceProvider } from './surface';
import { makeStyles, useFrame, useTheme } from './theme';
import { frame as limits, pane as sizes } from './theme/tokens';

/* ---------------- moldura do app (menu lateral) ---------------- */

export interface Shell {
  /** o menu lateral está à vista (sessão pronta e janela larga) */
  active: boolean;
  folded: boolean;
  setFolded: (folded: boolean) => void;
  /** a janela de criação aberta diz como se fechar (com a pergunta de descarte) */
  registerWindow: (close: (() => void) | null) => void;
  closeWindow: () => void;
}

const ShellContext = createContext<Shell>({ active: false, folded: false, setFolded: () => {}, registerWindow: () => {}, closeWindow: () => {} });
export const ShellProvider = ShellContext.Provider;
export const useShell = () => useContext(ShellContext);

/** Largura do menu e o respiro em volta das folhas, na régua dos tokens originais. */
export function shellMetrics(frame: { kind: string; roomy: boolean }, folded: boolean) {
  const gap = frame.roomy ? sizes.gapRoomy : sizes.gap;
  const nav = frame.kind === 'sidebar' && !folded ? sizes.sidebar : sizes.rail;
  return { gap, nav, stage: gap + nav + gap };
}

/* ---------------- rota da cena ---------------- */

export interface Scene {
  /** nome da rota (`financas/conta/[id]`) */
  name: string;
  /** criação e edição: janela centrada do tablet em diante, tela cheia no celular */
  window: boolean;
  /** tela aberta direto pelo menu: sem botão de voltar quando o menu está à vista */
  root: boolean;
}

const SceneContext = createContext<Scene>({ name: '', window: false, root: false });
export const SceneProvider = SceneContext.Provider;
export const useScene = () => useContext(SceneContext);

/* ---------------- folha ---------------- */

/** page: página inteira · list e detail: lado a lado · window: janela de criação · sheet: folha, diálogo ou menu */
export type PaneKind = 'none' | 'page' | 'list' | 'detail' | 'window' | 'sheet';

export interface PaneInfo {
  kind: PaneKind;
  /** largura da folha na régua dos tokens originais (compare com `frame.columns`…) */
  width: number;
  /** a folha branca está desenhada: cartões, listas e avisos aparecem sem caixa */
  flat: boolean;
  /** janela de altura fixa: o conteúdo ocupa a sobra e o rodapé fica embaixo */
  fill?: boolean;
}

const PaneContext = createContext<PaneInfo | null>(null);

export function usePane(): PaneInfo {
  const info = useContext(PaneContext);
  const { width } = useFrame();
  return info ?? { kind: 'none', width, flat: false };
}

/** Dentro de folhas, diálogos e menus os componentes voltam ao desenho normal. */
export function PaneReset({ width, children }: { width?: number; children: ReactNode }) {
  const value = useMemo<PaneInfo>(() => ({ kind: 'sheet', width: width ?? limits.rail, flat: false }), [width]);
  return <PaneContext.Provider value={value}>{children}</PaneContext.Provider>;
}

/** Folha com medida conhecida (usada pela lista + detalhe e pela janela de criação). */
export function PaneFrame({ info, children }: { info: PaneInfo; children: ReactNode }) {
  const s = useStyles();
  return (
    <PaneContext.Provider value={info}>
      <SurfaceProvider value={info.flat ? 'card' : 'bg'}>
        <View style={info.flat && info.kind === 'window' && !info.fill ? s.shrink : [s.fill, info.flat && s.pane]}>{children}</View>
      </SurfaceProvider>
    </PaneContext.Provider>
  );
}

/** A janela de criação oferece isto às telas que usam duas partes lado a lado. */
export const WindowSplitContext = createContext<(on: boolean) => void>(() => {});

/** Pede a janela larga enquanto a tela está aberta. Verdadeiro quando as duas partes cabem. */
export function useWindowSplit(): boolean {
  const ask = useContext(WindowSplitContext);
  const pane = usePane();
  useLayoutEffect(() => {
    ask(true);
    return () => ask(false);
  }, [ask]);
  return pane.flat && pane.kind === 'window' && pane.width >= sizes.windowSplit;
}

/** Janela em duas partes: a lateral colorida e a tela de criação. Estreita, sobra só a tela; a árvore não muda. */
export function WindowSplit({ two, side, children, over }: { two: boolean; side: ReactNode; children: ReactNode; /** cobre a janela inteira (confirmação) */ over?: ReactNode }) {
  const s = useStyles();
  const pane = usePane();
  const info = useMemo<PaneInfo>(() => (two ? { ...pane, width: pane.width - sizes.windowSide, fill: true } : pane), [pane, two]);
  const hug = pane.flat && !two;
  return (
    <View style={[hug ? s.shrink : s.fill, two && s.split]}>
      {two && (
        <View key="side" style={s.splitSide}>
          {side}
        </View>
      )}
      <View key="main" style={hug ? s.shrink : s.splitMain}>
        <PaneFrame info={info}>{children}</PaneFrame>
      </View>
      {over}
    </View>
  );
}

/** Folha da página. Dentro de outra folha (lista + detalhe, janela) não desenha uma segunda. */
export function Pane({ children }: { children: ReactNode }) {
  const parent = useContext(PaneContext);
  const shell = useShell();
  const frame = useFrame();
  const flat = shell.active && frame.wide;
  const { stage, gap } = shellMetrics(frame, shell.folded);
  const width = flat ? frame.width - stage - gap : frame.width;
  const own = useMemo<PaneInfo>(() => ({ kind: flat ? 'page' : 'none', width, flat }), [flat, width]);
  if (parent) return children;
  return <PaneFrame info={own}>{children}</PaneFrame>;
}

/* ---------------- colunas ---------------- */

/** As duas colunas cabem nesta folha? */
export function useColumns(): boolean {
  const pane = usePane();
  return pane.flat && pane.width >= limits.columns;
}

/** Altura à vista para o conteúdo da página, medida pelo `Screen` (0 enquanto não mediu). */
const VisibleHeightContext = createContext(0);
export const VisibleHeightProvider = VisibleHeightContext.Provider;

const GrowContext = createContext(false);
/** A sobra de altura da coluna é dividida entre as linhas das listas. */
export const useGrow = () => useContext(GrowContext);

export interface ColumnsProps {
  children: ReactNode;
  side: ReactNode;
  /** main: principal à esquerda (padrão) · side: lateral à esquerda · equal: metades iguais */
  variant?: 'main' | 'side' | 'equal';
  /** no celular, a lateral vem antes */
  sideFirst?: boolean;
  /** só ocupa a própria altura (há mais conteúdo abaixo) */
  hug?: boolean;
  /** a lateral acompanha a rolagem (só no navegador) */
  follow?: boolean;
}

/** Principal + lateral separadas por uma linha; numa coluna só quando a folha é estreita. */
interface BlockPort {
  report: (id: string, rows: number) => void;
}
/** Quem está em volta (bloco, cascata) sabe quantas linhas há dentro e cresce na proporção. */
export const BlockContext = createContext<BlockPort | null>(null);
/** Peso de um bloco que ocupa toda a sobra (gráfico, calendário, campo de texto). */
export const FILL = 1000;

export function Columns({ children, side, variant = 'main', sideFirst, hug, follow }: ColumnsProps) {
  const s = useStyles();
  const t = useTheme();
  const pane = usePane();
  const two = useColumns() && !!side;
  const block = useContext(BlockContext);
  const id = useId();
  const fill = two && !hug;
  useEffect(() => {
    if (!fill || !block) return;
    block.report(id, FILL);
    return () => block.report(id, 0);
  }, [fill, block, id]);
  const large = pane.width >= limits.columnsWide;
  const pad = large ? t.pane.columnPadWide : t.pane.columnPad;
  const sideWidth = large ? t.pane.sideWide : t.pane.side;
  const left = variant === 'side';
  const gap = { gap: usePaneGap() };
  // Cada coluna preenche até a altura à vista. Se a vizinha for mais comprida, a sobra fica no fim da coluna:
  // esticar até ela abriria um vão no meio do conteúdo (o gráfico para no próprio máximo).
  const visible = useContext(VisibleHeightContext);
  const [rowHeight, setRowHeight] = useState(0);
  const target = Math.min(rowHeight, visible, t.pane.columnFillMax);
  const filled = fill && (target > 0 ? { minHeight: target } : s.fillColumn);
  const main = (
    <View key="main" style={[two && s.grow, two && (left ? { paddingLeft: pad } : { paddingRight: pad })]}>
      <View style={[gap, filled]}>{children}</View>
    </View>
  );
  const aside = (
    <View
      key="side"
      style={[
        two && (variant === 'equal' ? s.grow : { width: sideWidth }),
        two && (left ? [s.lineRight, { paddingRight: pad }] : [s.lineLeft, { paddingLeft: pad }]),
      ]}
    >
      <View style={[gap, follow && two && Platform.OS === 'web' ? s.follow : filled]}>{side}</View>
    </View>
  );
  return (
    <GrowContext.Provider value={fill}>
      <View onLayout={fill ? (e) => setRowHeight(Math.floor(e.nativeEvent.layout.height)) : undefined} style={[two ? s.columns : gap, fill && s.columnsFill]}>
        {(two ? left : sideFirst) ? [aside, main] : [main, aside]}
      </View>
    </GrowContext.Provider>
  );
}

/** Conteúdo que só existe quando a folha tem (ou não tem) duas colunas. */
export function InColumns({ children, not = false }: { children: ReactNode; not?: boolean }) {
  return useColumns() === not ? null : children;
}

/** Espaço entre blocos: 24 no celular, 28 na folha (24 em janelas baixas). */
export function usePaneGap(): number {
  const t = useTheme();
  const { short } = useFrame();
  const { flat, kind } = usePane();
  if (kind === 'window') return t.space[4.5];
  if (!flat) return t.layout.blockGap;
  if (kind === 'list') return t.space[5];
  return short ? t.pane.blockGapShort : t.pane.blockGap;
}

/** Blocos lado a lado quando a folha tem pelo menos 620 (ex.: dois gráficos, campos de um formulário largo). */
export function Pair({ children, from = limits.twoLists }: { children: [ReactNode, ReactNode]; from?: number }) {
  const s = useStyles();
  const pane = usePane();
  const two = pane.flat && pane.width >= from;
  const gap = usePaneGap();
  return (
    <View style={two ? s.pair : { gap }}>
      <View style={two && s.half}>{children[0]}</View>
      <View style={two && s.half}>{children[1]}</View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1 },
  shrink: { flexGrow: 0, flexShrink: 1, flexBasis: 'auto', minHeight: t.space[0] },
  pane: { borderRadius: t.pane.radius, backgroundColor: t.colors.card, overflow: 'hidden' },
  grow: { flex: 1, minWidth: t.space[0] },
  split: { flexDirection: 'row' },
  splitSide: { width: t.pane.windowSide },
  splitMain: { flex: 1, minWidth: t.space[0] },
  columns: { flexDirection: 'row', alignItems: 'stretch' },
  // No navegador a lateral fica à vista enquanto a coluna principal rola.
  follow: { position: 'sticky' as 'relative', top: t.space[2] },
  columnsFill: { flexGrow: 1 },
  fillColumn: { flexGrow: 1 },
  lineLeft: { borderLeftWidth: t.hairline, borderLeftColor: t.colors.hairline },
  lineRight: { borderRightWidth: t.hairline, borderRightColor: t.colors.hairline },
  pair: { flexDirection: 'row', gap: t.pane.columnPadWide },
  half: { flex: 1, minWidth: t.space[0] },
}));
