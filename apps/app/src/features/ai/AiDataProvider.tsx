// Dados da Glife IA ao vivo (conversas antigas, memória e ajustes), compostos na raiz com o banco local e o dono da
// sessão. Sem sessão, não há repositórios (`useAiDataMaybe` = null).
import type { AiConversation, AiMemory, AiPreferences } from '@glife/domain/ai';
import type { LocalDb } from '@glife/domain/core';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { createLocalAi, type AiRepositories } from './data/localAi';

export interface AiData extends AiRepositories {
  /** null enquanto a primeira leitura não termina */
  list: AiConversation[] | null;
  memories: AiMemory[] | null;
  settings: AiPreferences | null;
}

const Ctx = createContext<AiData | null>(null);

/** Assina um `watch` e guarda o último valor preso ao repositório que o leu (trocou a sessão, some até a nova leitura). */
function useWatched<R, T>(repo: R | null, watch: (repo: R, set: (v: T) => void) => () => void): T | null {
  const [loaded, setLoaded] = useState<{ repo: R; value: T } | null>(null);
  useEffect(() => {
    if (!repo) return;
    return watch(repo, (value) => setLoaded({ repo, value }));
  }, [repo, watch]);
  return loaded && loaded.repo === repo ? loaded.value : null;
}

const warn = (what: string) => (e: unknown) => console.warn(`Falha ao ler ${what}`, e);
const watchList = (r: AiRepositories, set: (v: AiConversation[]) => void) => r.conversations.watch(set, warn('as conversas'));
const watchMemories = (r: AiRepositories, set: (v: AiMemory[]) => void) => r.memory.watch(set, warn('a memória'));
const watchSettings = (r: AiRepositories, set: (v: AiPreferences) => void) => r.preferences.watch(set, warn('os ajustes'));

export function AiDataProvider({ db, userId, children }: { db: LocalDb | null; userId: string | null; children: ReactNode }) {
  const repos = useMemo(() => (db && userId ? createLocalAi(db, userId) : null), [db, userId]);
  const list = useWatched(repos, watchList);
  const memories = useWatched(repos, watchMemories);
  const settings = useWatched(repos, watchSettings);
  const value = useMemo(() => (repos ? { ...repos, list, memories, settings } : null), [repos, list, memories, settings]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** null sem sessão. */
export const useAiDataMaybe = (): AiData | null => useContext(Ctx);

export function useAiData(): AiData {
  const v = useContext(Ctx);
  if (!v) throw new Error('A Glife IA precisa de uma sessão ativa');
  return v;
}
