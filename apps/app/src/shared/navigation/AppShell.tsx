// Moldura do app: do tablet em diante, o menu lateral à esquerda da pilha de telas. No celular, só a pilha.
import { useSegments } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { ShellProvider, makeStyles, useFrame, type Shell } from '@/shared/ui';

import { goBackOr } from './backNavigation';
import { isFocusRoute, isWindowRoute } from './routeMotion';
import { SideNav } from './SideNav';
import { navKeyOf } from './sideNavItems';
import type { SideNavStore } from './sideNavStore';

export function AppShell({ enabled, store, children }: { enabled: boolean; store: SideNavStore; children: ReactNode }) {
  const s = useStyles();
  const frame = useFrame();
  const segments = useSegments() as string[];
  const name = segments.join('/');
  const active = enabled && !isFocusRoute(name);
  const window = isWindowRoute(name);
  // Com uma janela aberta, o item aceso continua sendo o da tela de baixo.
  const now = navKeyOf(segments);
  const [base, setBase] = useState(now);
  if (!window && base !== now) setBase(now);

  const [folded, setFoldedState] = useState(false);
  useEffect(() => {
    void store.load().then(setFoldedState);
  }, [store]);
  const setFolded = useCallback(
    (next: boolean) => {
      setFoldedState(next);
      void store.save(next);
    },
    [store],
  );
  const closer = useRef<(() => void) | null>(null);
  const shell = useMemo<Shell>(
    () => ({
      active,
      folded,
      setFolded,
      registerWindow: (close) => {
        closer.current = close;
      },
      closeWindow: () => (closer.current ?? (() => goBackOr('/')))(),
    }),
    [active, folded, setFolded],
  );

  return (
    <ShellProvider value={shell}>
      <View style={s.row}>
        {active && frame.wide && <SideNav key="nav" active={base} onTabs={segments[0] === '(tabs)'} veiled={window} />}
        <View key="stage" style={s.stage}>
          {children}
        </View>
      </View>
    </ShellProvider>
  );
}

const useStyles = makeStyles((t) => ({
  // A tela que entra de lado não pode alargar a página: no navegador do celular isso afastaria o zoom.
  // `clip` e não `hidden`: focar um campo fora da vista não pode empurrar o menu para o lado.
  row: { flex: 1, flexDirection: 'row', overflow: Platform.OS === 'web' ? ('clip' as 'hidden') : 'hidden', backgroundColor: t.colors.bg },
  stage: { flex: 1, minWidth: t.space[0] },
}));
