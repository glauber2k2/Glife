// Entre o banco do cofre e o preenchimento do Android: publica as cópias que ele usa com o Glife fechado e recolhe as senhas
// que nasceram lá. Uma senha só sai da fila depois de estar no banco.
import type { LocalDb } from '@glife/domain/core';
import { VAULT_FORMAT, toBase64, type DeviceKey, type DeviceKeyOutcome, type ItemContent, type NewVersion, type SealedItem, type VaultRecord, type VaultRepository } from '@glife/domain/vault';

import { createLocalVault } from './localVault';

export interface FillStatus {
  supported: boolean;
  /** cofre ligado neste aparelho */
  vaultId: string | null;
  /** a digital ainda abre a chave? Uma digital nova a anula */
  valid: boolean;
  /** o Glife é o serviço escolhido no Android */
  service: boolean;
  /** o Chrome usa o serviço do Android? null: não dá para saber */
  chrome: boolean | null;
  /** o Android deixa o app oferecer o botão do painel rápido */
  tile: boolean;
}

export interface FillDevice {
  status(): Promise<FillStatus>;
  arm(vaultId: string, key: string): Promise<DeviceKeyOutcome>;
  forget(): Promise<void>;
  publishMirror(json: string): Promise<void>;
  publishIndex(json: string): Promise<void>;
  queued(): Promise<NewVersion[]>;
  ack(versions: string[]): Promise<void>;
  openSettings(): Promise<boolean>;
  openChrome(): Promise<boolean>;
  addTile(): Promise<boolean>;
}

/** O banco pode devolver a data com espaço e outro fuso; o lado nativo compara como texto. */
const iso = (text: string) => new Date(text.replace(' ', 'T')).toISOString();

export function mirrorOf(record: VaultRecord, items: readonly SealedItem[]): string {
  return JSON.stringify({
    vaultId: record.id,
    writable: record.format <= VAULT_FORMAT,
    items: items.flatMap(({ id, deletedAt, versions: [v] }) => (deletedAt || !v ? [] : [{ id, version: v.id, createdAt: iso(v.createdAt), sealed: v.sealed }])),
  });
}

/** Nunca leva senha nem anotação. */
export function indexOf(items: readonly { id: string; content: ItemContent | null }[]): string {
  return JSON.stringify(items.flatMap(({ id, content: c }) => (c?.kind === 'login' ? [{ id, name: c.name, username: c.username, sites: c.sites, apps: c.apps }] : [])));
}

/** Põe no banco o que ainda não está lá. Repetir não duplica. Devolve os ids que já estão garantidos. */
async function adopt(repo: VaultRepository, queued: readonly NewVersion[]): Promise<string[]> {
  const known = new Set((await repo.items()).flatMap((i) => i.versions.map((v) => v.id)));
  const fresh = queued.filter((v) => !known.has(v.id));
  if (fresh.length) await repo.addVersions(fresh.map(({ id, vaultId, itemId, sealed, createdAt }) => ({ id, vaultId, itemId, sealed, createdAt })));
  return queued.map((v) => v.id);
}

export interface FillSync {
  /** Recolhe a fila. O espelho é refeito antes de ela ser solta, para a conta não sumir das sugestões no meio. */
  collect(record: VaultRecord): Promise<number>;
  publish(record: VaultRecord, items: readonly SealedItem[], opened: readonly { id: string; content: ItemContent | null }[] | null): Promise<void>;
}

export function createFillSync(device: FillDevice, repo: VaultRepository): FillSync {
  // Uma coisa por vez: publicar no meio de recolher mostraria uma foto antiga.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(fn: () => Promise<T>): Promise<T> => {
    const mine = last.then(fn, fn);
    last = mine.catch(() => undefined);
    return mine;
  };
  return {
    collect: (record) =>
      inTurn(async () => {
        const mine = (await device.queued()).filter((v) => v.vaultId === record.id);
        if (!mine.length) return 0;
        const safe = await adopt(repo, mine);
        if ((await device.status()).vaultId === record.id) await device.publishMirror(mirrorOf(record, await repo.items()));
        await device.ack(safe);
        return safe.length;
      }),
    publish: (record, items, opened) =>
      inTurn(async () => {
        if ((await device.status()).vaultId !== record.id) return;
        await device.publishMirror(mirrorOf(record, items));
        if (opened) await device.publishIndex(indexOf(opened));
      }),
  };
}

/** Recebe a chave do cofre aberto e a prende à digital no lado nativo. */
export const fillKey = (device: FillDevice, prompt: <T>(fn: () => Promise<T>) => Promise<T>): Pick<DeviceKey, 'save'> => ({
  save: (vaultId, key) => prompt(() => device.arm(vaultId, toBase64(key))).catch(() => 'error' as const),
});

/**
 * Antes de sair da conta: o que está na fila entra no banco (e dali vai para as cópias guardadas), e o resto é apagado.
 * Senha de um cofre que não está neste banco fica no arquivo, cifrada, até ele voltar.
 */
export async function leaveFill(db: LocalDb, device: FillDevice | null): Promise<void> {
  if (!device) return;
  const queued = await device.queued();
  for (const vaultId of new Set(queued.map((v) => v.vaultId))) {
    const owner = await db.getOptional<{ user_id: string }>('SELECT user_id FROM vaults WHERE id = ?', [vaultId]);
    if (owner) await device.ack(await adopt(createLocalVault(db, owner.user_id), queued.filter((v) => v.vaultId === vaultId)));
  }
  await device.forget();
}
