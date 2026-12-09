// Sem React Native de propósito: as cenas de navegação (e os testes delas) usam isto sem carregar o aviso.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/** Registro das barras do rodapé; quem fornece é o `ToastProvider`. */
export const ClearanceContext = createContext<(id: symbol, top: number | null) => void>(() => {});
/** A rota está à vista? Fora de navegação (testes, raiz) vale true. */
const SceneFocusContext = createContext(true);

/** Cada cena de navegação diz se está à vista: só as barras da rota ativa empurram o aviso. */
export function SceneFocusProvider({ focused, children }: { focused: boolean; children: ReactNode }) {
  const parent = useContext(SceneFocusContext);
  return <SceneFocusContext.Provider value={parent && focused}>{children}</SceneFocusContext.Provider>;
}

/**
 * Barra presa ao rodapé (abas, seleção, CTA): informa a distância do topo dela até a borda de baixo da janela, e o
 * aviso flutua acima dela enquanto estiver à vista. Quem chama o aviso não precisa saber que barra há na tela.
 */
export function useToastClearance(top: number, active = true) {
  const register = useContext(ClearanceContext);
  const focused = useContext(SceneFocusContext);
  const [id] = useState(() => Symbol('barra'));
  const value = active && focused && top > 0 ? top : null;
  useEffect(() => register(id, value), [register, id, value]);
  useEffect(() => () => register(id, null), [register, id]);
}
