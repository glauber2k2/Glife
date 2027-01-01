// Preenchimento do Android ligado ao cofre: recolhe a fila ao abrir e ao voltar ao app, e mantém as cópias em dia.
import type { DeviceKeyOutcome, ItemContent, SealedItem, VaultRepository, VaultSession, VaultSnapshot } from '@glife/domain/vault';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { createFillSync, fillKey, type FillDevice, type FillStatus } from '../data/fillSync';
import type { SystemPrompt } from '../data/services';
import { vaultFill } from '../data/vaultFill';

export interface FillValue {
  /** null enquanto lê */
  status: FillStatus | null;
  /** ligado para este cofre, com a digital valendo */
  on: boolean;
  enable(): Promise<DeviceKeyOutcome>;
  disable(): Promise<void>;
  device: Pick<FillDevice, 'openSettings' | 'openChrome' | 'addTile'>;
}

interface Source {
  session: VaultSession;
  repo: VaultRepository;
  snapshot: VaultSnapshot;
  items: readonly SealedItem[] | null;
  /** null com o cofre trancado: só as linhas cifradas são atualizadas */
  opened: readonly { id: string; content: ItemContent | null }[] | null;
  prompt: SystemPrompt;
}

/** null no site e em Android que não tem o serviço. */
export function useFill({ session, repo, snapshot, items, opened, prompt }: Source): FillValue | null {
  const device = vaultFill;
  const sync = useMemo(() => device && createFillSync(device, repo), [device, repo]);
  const [status, setStatus] = useState<FillStatus | null>(null);
  const { record } = snapshot;
  const refresh = useCallback(async () => {
    if (device) setStatus(await device.status().catch(() => null));
  }, [device]);

  useEffect(() => {
    if (!sync || !record) return;
    // Se falhar, a fila continua no arquivo e a próxima volta ao app tenta de novo.
    const run = () => void sync.collect(record).catch(() => undefined).then(refresh);
    run();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && run());
    return () => sub.remove();
  }, [sync, record, refresh]);

  // Ligado para um cofre que não é mais o desta conta: as cópias dele não servem aqui.
  const stale = !!record && !!status?.vaultId && status.vaultId !== record.id;
  useEffect(() => {
    if (stale) void device?.forget().then(refresh, () => undefined);
  }, [stale, device, refresh]);

  const armed = !!record && status?.vaultId === record.id;
  useEffect(() => {
    if (sync && armed && record && items) void sync.publish(record, items, opened).catch(() => undefined);
  }, [sync, armed, record, items, opened]);

  const enable = useCallback(async () => {
    const outcome = await session.lendKey(fillKey(device!, prompt));
    await refresh();
    return outcome;
  }, [session, device, prompt, refresh]);
  const disable = useCallback(async () => {
    await device!.forget();
    await refresh();
  }, [device, refresh]);

  const on = armed && !!status?.valid;
  return useMemo(() => (device && status?.supported !== false ? { status, on, enable, disable, device } : null), [device, status, on, enable, disable]);
}
