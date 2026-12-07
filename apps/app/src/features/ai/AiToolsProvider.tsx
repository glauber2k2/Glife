// Kit de ferramentas do agente, montado na raiz com os kits de cada feature (features não se conhecem), e o
// registro local de ações e os dados da IA (conversas, memória, ajustes). Sem banco (sessão sem aal2), não há
// registro nem dados.
import type { AiToolKit } from '@glife/domain/ai';
import type { LocalDb } from '@glife/domain/core';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { AiChatProvider } from './AiChatProvider';
import { AiDataProvider, useAiDataMaybe } from './AiDataProvider';
import { createActionLog, type AiActionLog } from './data/actionLog';
import { createMemoryAiKit } from './data/memoryAiKit';
import { mergeKits } from './kits';

export { mergeKits };

interface AiTools {
  kit: AiToolKit;
  log: AiActionLog | null;
}

const Ctx = createContext<AiTools | null>(null);

const NO_KIT: AiToolKit = { executors: {}, undo: {} };

/** `userId` = dono da sessão: troca de conta recomeça a conversa e os dados. */
export function AiToolsProvider({ db, kits, userId = null, children }: { db: LocalDb | null; kits: readonly AiToolKit[]; userId?: string | null; children: ReactNode }) {
  return (
    <AiDataProvider db={db} userId={userId}>
      <Tools db={db} kits={kits} sessionKey={userId}>
        {children}
      </Tools>
    </AiDataProvider>
  );
}

function Tools({ db, kits, sessionKey, children }: { db: LocalDb | null; kits: readonly AiToolKit[]; sessionKey: string | null; children: ReactNode }) {
  const data = useAiDataMaybe();
  const memory = data?.memory ?? null;
  const preferences = data?.preferences ?? null;
  const memoryKit = useMemo(() => (memory && preferences ? createMemoryAiKit(memory, preferences) : NO_KIT), [memory, preferences]);
  const kit = useMemo(() => mergeKits([...kits, memoryKit]), [kits, memoryKit]);
  const log = useMemo(() => (db ? createActionLog(db) : null), [db]);
  const value = useMemo(() => ({ kit, log }), [kit, log]);
  return (
    <Ctx.Provider value={value}>
      <AiChatProvider sessionKey={sessionKey}>{children}</AiChatProvider>
    </Ctx.Provider>
  );
}

export function useAiTools(): AiTools {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAiTools fora do AiToolsProvider');
  return v;
}
