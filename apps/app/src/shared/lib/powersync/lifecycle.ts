// Liga a sincronização ao estado de acesso: conecta só com MFA concluído; ao sair, apaga o banco local.

export type SyncStage = 'signed_out' | 'unavailable' | 'enroll_mfa' | 'verify_mfa' | 'ready';

export interface SyncDatabase<C = unknown> {
  connect: (connector: C) => Promise<void>;
  disconnect: () => Promise<void>;
  disconnectAndClear: () => Promise<void>;
}

type Action = 'connect' | 'disconnect' | 'clear';
export type ReconnectResult = 'started' | 'failed' | 'disabled';

const ACTION: Record<SyncStage, Action> = {
  ready: 'connect',
  unavailable: 'disconnect',
  // Sessão só com senha: pausa a sincronização, mas mantém os dados (é o mesmo usuário verificando o código).
  enroll_mfa: 'disconnect',
  verify_mfa: 'disconnect',
  // Saiu: nenhum dado pessoal fica no aparelho.
  signed_out: 'clear',
};

export function createSyncController<C>(
  db: SyncDatabase<C>,
  connector: C,
  onError: (e: unknown) => void = () => {},
) {
  let last: Action | null = null;
  // O que o estado de acesso pede agora (mesmo que a última tentativa tenha falhado).
  let wanted: Action | null = null;
  let queue: Promise<void> = Promise.resolve();

  const enqueue = (action: Action, strict: boolean): Promise<void> => {
    wanted = action;
    const result = queue.then(async () => {
      if (action === last) return;
      try {
        if (action === 'connect') await db.connect(connector);
        else if (action === 'disconnect') await db.disconnect();
        else await db.disconnectAndClear();
        last = action;
      } catch (e) {
        last = null;
        onError(e);
        if (strict) throw e;
      }
    });
    queue = result.catch(() => {});
    return result;
  };

  return {
    /** Aplica o estado em ordem; repetir o mesmo estado não faz nada. */
    apply(stage: SyncStage): Promise<void> {
      return enqueue(ACTION[stage], false);
    },
    /** Uma saída real só termina quando a limpeza foi confirmada, ou falha para manter o acesso fechado. */
    clearForSignOut: () => enqueue('clear', true),
    /** "Sincronizar agora": reconecta (envia a fila e baixa) só se a sincronização estiver ligada. */
    reconnect(): Promise<ReconnectResult> {
      const attempt = queue.then(async (): Promise<ReconnectResult> => {
        if (wanted !== 'connect') return 'disabled';
        try {
          await db.connect(connector);
          last = 'connect';
          return 'started';
        } catch (e) {
          onError(e);
          return 'failed';
        }
      });
      queue = attempt.then(() => {});
      return attempt;
    },
  };
}
