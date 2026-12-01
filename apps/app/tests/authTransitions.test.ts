import type { AuthState } from '@glife/domain/auth';
import { describe, expect, it, vi } from 'vitest';

import { createAuthStateBridge, type AuthSnapshot } from '../src/features/auth/data/authTransitions';
import { createSyncController } from '../src/shared/lib/powersync/lifecycle';

const ready = (userId = 'fixture-a'): AuthState => ({ stage: 'ready', userId, email: null });
const out: AuthState = { stage: 'signed_out', userId: null, email: null };

describe('barreira de saída antes da próxima conta', () => {
  it('limpa banco, senha e biometria antes de publicar nova entrada, mesmo se React só renderizar o último estado', async () => {
    const snapshots: AuthSnapshot[] = [];
    const calls: string[] = [];
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => { release = resolve; });
    const bridge = createAuthStateBridge((s) => snapshots.push(s), async () => {
      calls.push('db'); await barrier; calls.push('senha', 'biometria');
    });
    bridge.push(ready()); await bridge.drain();
    const originalKey = snapshots.at(-1)!.sessionKey;
    bridge.push(out); bridge.push(ready());
    await Promise.resolve();
    expect(snapshots.at(-1)?.state?.stage).toBe('signed_out');
    release(); await bridge.drain();
    expect(calls).toEqual(['db', 'senha', 'biometria']);
    expect(snapshots.at(-1)?.state?.stage).toBe('ready');
    expect(snapshots.at(-1)?.sessionKey).not.toBe(originalKey);
  });

  it('troca de identidade sem um evento separado de saída também limpa a sessão anterior', async () => {
    const cleanup = vi.fn(async () => {});
    const snapshots: AuthSnapshot[] = [];
    const bridge = createAuthStateBridge((s) => snapshots.push(s), cleanup);
    bridge.push(ready('fixture-a')); await bridge.drain();
    bridge.push(ready('fixture-b')); await bridge.drain();
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(snapshots.at(-1)?.state?.userId).toBe('fixture-b');
  });

  it('resultado antigo de atualização manual não reabre a conta depois de outro evento', async () => {
    const snapshots: AuthSnapshot[] = [];
    const bridge = createAuthStateBridge((s) => snapshots.push(s), async () => {});
    let release!: (s: AuthState) => void;
    const pending = bridge.refresh(() => new Promise((resolve) => { release = resolve; }));
    bridge.push(out); await bridge.drain();
    release(ready()); await pending;
    expect(snapshots.at(-1)?.state?.stage).toBe('signed_out');
  });

  it('falha da limpeza impede a entrada e uma nova tentativa pode concluir a barreira', async () => {
    const cleanup = vi.fn().mockRejectedValueOnce(new Error('falha de disco')).mockResolvedValue(undefined);
    const snapshots: AuthSnapshot[] = [];
    const bridge = createAuthStateBridge((s) => snapshots.push(s), cleanup);
    bridge.push(out); await bridge.drain();
    expect(snapshots.at(-1)?.state?.stage).toBe('unavailable');
    bridge.push(ready()); await bridge.drain();
    expect(cleanup).toHaveBeenCalledTimes(2);
    expect(snapshots.at(-1)?.state?.stage).toBe('ready');
  });

  it('estado indisponível preserva armazenamento e invalida uma entrada antiga na fila', async () => {
    const cleanup = vi.fn(async () => {});
    const snapshots: AuthSnapshot[] = [];
    const bridge = createAuthStateBridge((s) => snapshots.push(s), cleanup);
    bridge.push(ready());
    bridge.push({ stage: 'unavailable', userId: null, email: null });
    await bridge.drain();
    expect(snapshots.at(-1)?.state?.stage).toBe('unavailable');
    expect(cleanup).not.toHaveBeenCalled();
  });

  it('limpeza estrita informa a falha ao chamador e mantém a fila recuperável', async () => {
    const db = { connect: vi.fn(async () => {}), disconnect: vi.fn(async () => {}), disconnectAndClear: vi.fn().mockRejectedValueOnce(new Error('disco')).mockResolvedValue(undefined) };
    const controller = createSyncController(db, {});
    await expect(controller.clearForSignOut()).rejects.toThrow('disco');
    await expect(controller.clearForSignOut()).resolves.toBeUndefined();
    expect(db.disconnectAndClear).toHaveBeenCalledTimes(2);
  });
});
