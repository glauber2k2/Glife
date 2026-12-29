// Lista + item aberto lado a lado (a partir de 760). A mesma peça serve à rota da lista e à rota do item: no celular
// cada uma mostra só a sua parte; em telas largas a lista fica parada e só o item troca (`?id=` no endereço).
import { router, useLocalSearchParams } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { EmptyState, PaneFrame, Screen, listPaneWidth, makeStyles, riseIn, shellMetrics, useFrame, useReduceMotion, useShell, useTheme, type PaneInfo } from '@/shared/ui';

import { goBackOr } from './backNavigation';
import { neighbour } from './navigationMotion';

export interface SplitState {
  /** o que a lista mostra (`note`, `folder`…): uma lista dentro de outra não confunde as duas */
  name: string;
  /** item aberto ao lado */
  selected: string | null;
  /** `extra`: outros parâmetros do endereço (ex.: nota recém-criada) */
  select: (id: string, extra?: Record<string, string>) => void;
  /** o item aberto saiu (excluído, movido): abre o vizinho */
  leave: () => void;
  /** a lista informa os itens na ordem em que aparecem */
  offer: (ids: readonly string[]) => void;
  /** muda quando o item aberto altera algo que a lista mostra (`changed`) */
  version: number;
  changed: () => void;
}

const SplitContext = createContext<SplitState | null>(null);
/** null fora do modo lado a lado (celular, tela sem lista) ou quando a lista ao lado é de outra coisa. */
export function useSplit(name?: string): SplitState | null {
  const split = useContext(SplitContext);
  return split && (!name || split.name === name) ? split : null;
}

/** Na lista: informa os itens, para o primeiro já vir aberto e a exclusão abrir o vizinho. */
export function useSplitItems(ids: readonly string[]) {
  const offer = useSplit()?.offer;
  const key = ids.join('\n');
  useEffect(() => {
    offer?.(key ? key.split('\n') : []);
  }, [offer, key]);
}

/** Na lista: abre o item ao lado ou, no celular, a tela dele. */
export function useOpenItem(name: string, push: (id: string) => void): (id: string) => void {
  const split = useSplit(name);
  return split ? split.select : push;
}

/** No item: o id aberto, venha da lista ao lado ou do endereço. */
export function useDetailId(param = 'id'): string {
  const split = useSplit();
  const params = useLocalSearchParams<Record<string, string>>();
  return split?.selected ?? params[param] ?? '';
}

/** No item: depois de excluir ou não achar, abre o vizinho ou volta. */
export function useDetailBack(fallback: Parameters<typeof goBackOr>[0]) {
  const leave = useSplit()?.leave;
  return useCallback(() => (leave ? leave() : goBackOr(fallback)), [leave, fallback]);
}

export interface SplitProps {
  name: string;
  /** qual das partes a rota é no celular */
  route: 'list' | 'detail';
  list: ReactNode;
  detail: (id: string) => ReactNode;
  param?: string;
  /** aberto quando a lista não informa itens (ex.: seções de Ajustes) */
  initial?: string;
  /** dica no lugar do item quando a lista está vazia */
  hint?: string;
}

export function Split({ name, route, list, detail, param = 'id', initial, hint = 'O que você abrir na lista aparece aqui.' }: SplitProps) {
  const s = useStyles();
  const t = useTheme();
  const frame = useFrame();
  const shell = useShell();
  const reduceMotion = useReduceMotion();
  const params = useLocalSearchParams<Record<string, string>>();
  const [items, setItems] = useState<readonly string[]>([]);
  const on = frame.split && shell.active;
  const asked = params[param];
  const selected = (asked || undefined) ?? initial ?? items[0] ?? null;

  const [version, setVersion] = useState(0);
  const changed = useCallback(() => setVersion((v) => v + 1), []);
  const select = useCallback((id: string, extra?: Record<string, string>) => router.setParams({ ...extra, [param]: id }), [param]);
  const leave = useCallback(() => {
    changed();
    const next = selected === null ? null : neighbour(items, selected);
    if (next) select(next);
    else if (route === 'list') select('');
    else goBackOr('/');
  }, [items, selected, select, route, changed]);
  const state = useMemo<SplitState>(() => ({ name, selected, select, leave, offer: setItems, version, changed }), [name, selected, select, leave, version, changed]);

  const { gap, stage } = shellMetrics(frame, shell.folded);
  const listWidth = listPaneWidth(frame.width);
  const detailWidth = frame.width - stage - listWidth - 2 * gap;
  const listInfo = useMemo<PaneInfo>(() => ({ kind: 'list', width: listWidth, flat: true }), [listWidth]);
  const detailInfo = useMemo<PaneInfo>(() => ({ kind: 'detail', width: detailWidth, flat: true }), [detailWidth]);

  // Celular: só a parte da rota, com a árvore de sempre.
  if (!on) return route === 'list' ? list : detail(asked ?? '');
  return (
    <SplitContext.Provider value={state}>
      <View style={[s.row, { gap: gap * t.scale }]}>
        <View style={{ width: listWidth * t.scale }}>
          <PaneFrame info={listInfo}>{list}</PaneFrame>
        </View>
        <View style={s.detail}>
          <PaneFrame info={detailInfo}>
            {selected ? (
              <Animated.View key={selected} entering={riseIn(reduceMotion ? 0 : t.motion.enterOffset, reduceMotion ? t.motion.reduced : t.motion.pane)} style={s.fill}>
                {detail(selected)}
              </Animated.View>
            ) : (
              // Espera um pouco: enquanto a lista carrega, a folha fica só em branco.
              <Animated.View entering={riseIn(0, t.motion.standard, t.motion.emphasis * 2)} style={s.fill}>
                <Screen scroll={false}>
                  <EmptyState title="Nada aberto" message={hint} />
                </Screen>
              </Animated.View>
            )}
          </PaneFrame>
        </View>
      </View>
    </SplitContext.Provider>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flex: 1, flexDirection: 'row' },
  detail: { flex: 1, minWidth: t.space[0] },
  fill: { flex: 1 },
}));
