// Sessão do cofre: quem tem a chave aberta é este objeto, só em memória. Ao trancar, solta a chave e tudo o que foi aberto.
import { VaultOpenError, type RandomBytes, type VaultKey } from './bytes.ts';
import { nextContent, nextVersionTime } from './history.ts';
import { parseKit } from './kit.ts';
import { checkMaster } from './master.ts';
import type { ItemContent } from './model.ts';
import type { NewVersion, SealedItem, SealedVersion, VaultRecord } from './repository.ts';
import { openItem as openSealed, sealItem } from './seal.ts';
import { VAULT_KEY_BYTES, unwrapWithKit, unwrapWithMaster, wrapWithKit, wrapWithMaster, type Kdf } from './wrap.ts';

/** Formato que este app sabe gravar. Um cofre mais novo abre só para leitura. */
export const VAULT_FORMAT = 1;

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const MASTER_EVERY = 30 * DAY;
const SNOOZE = 7 * DAY;
const MAX_WAIT = 5 * MIN;

/** Espera depois de errar a senha-mestra: 30 s no 5º erro, 5 min do 7º em diante. Nunca bloqueia de vez. */
const waitAfter = (failures: number) => (failures >= 7 ? MAX_WAIT : failures === 5 ? MIN / 2 : 0);

export interface RemoteVault {
  /** o erro é uma recusa do servidor (dado ou permissão), e não falta de rede? */
  refused(e: unknown): boolean;
  fetch(): Promise<VaultRecord | null>;
  /** null: já existe um cofre */
  create(record: VaultRecord): Promise<VaultRecord | null>;
  /** Só troca se o registro ainda for o conhecido; null: mudou antes. */
  rewrap(known: VaultRecord, patch: Partial<Pick<VaultRecord, 'kdf' | 'wrapped_master' | 'wrapped_recovery' | 'recovery_created_at'>>): Promise<VaultRecord | null>;
}

export type DeviceKeyOutcome = 'ok' | 'cancel' | 'changed' | 'unavailable' | 'error';

/** A chave do cofre guardada no aparelho, presa à digital. No site não existe. */
export interface DeviceKey {
  available(): Promise<boolean>;
  armed(): Promise<boolean>;
  save(vaultId: string, key: VaultKey): Promise<DeviceKeyOutcome>;
  read(vaultId: string): Promise<{ outcome: 'ok'; key: VaultKey } | { outcome: Exclude<DeviceKeyOutcome, 'ok'> }>;
  forget(): Promise<void>;
}

export interface Attempts {
  failures: number;
  /** epoch ms até quando a senha-mestra é recusada sem conferir */
  blockedUntil: number | null;
  /** epoch ms do último uso da senha-mestra neste aparelho */
  masterAt: number | null;
}

export interface VaultSessionDeps {
  kdf: Kdf;
  random: RandomBytes;
  newId(): string;
  now(): number;
  remote: RemoteVault;
  device: DeviceKey;
  attempts: { load(): Promise<Attempts>; save(a: Attempts): Promise<void> };
}

export type VaultState = 'loading' | 'none' | 'locked' | 'open';
export interface VaultSnapshot {
  state: VaultState;
  record: VaultRecord | null;
  /** cofre de formato mais novo que este app */
  readOnly: boolean;
}

export type OpenResult =
  | { ok: true }
  | { ok: false; reason: 'wrong' | 'locked' | 'length' | 'char' | 'check' | Exclude<DeviceKeyOutcome, 'ok'> }
  | { ok: false; reason: 'wait'; ms: number };
/** `refused`: o servidor respondeu que não aceita; repetir não resolve. */
export type CreateResult = 'ok' | 'exists' | 'offline' | 'refused';
/** `offline` e `refused`: nada mudou. `unsure`: a resposta se perdeu e não deu para conferir se a troca valeu. */
export type RewrapResult = 'ok' | 'offline' | 'refused' | 'unsure' | 'changed_elsewhere' | 'read_only';

export interface VaultSession {
  snapshot(): VaultSnapshot;
  subscribe(listener: () => void): () => void;
  /** O registro que a sincronização trouxe (null: não há). */
  setRecord(record: VaultRecord | null): void;
  /** Só depois de o dono conferir o kit: antes disso não existe cofre. */
  create(master: string, kit: string): Promise<CreateResult>;
  openWithMaster(master: string): Promise<OpenResult>;
  openWithKit(kit: string): Promise<OpenResult>;
  openWithBiometrics(): Promise<OpenResult>;
  enableBiometrics(): Promise<DeviceKeyOutcome>;
  /** Entrega a chave a outro guardião deste aparelho, também preso à digital (o preenchimento). */
  lendKey(to: Pick<DeviceKey, 'save'>): Promise<DeviceKeyOutcome>;
  changeMaster(master: string): Promise<RewrapResult>;
  replaceKit(kit: string): Promise<RewrapResult>;
  lock(): void;
  /** Confere a senha-mestra com o cofre aberto, sem trancar. */
  confirmMaster(master: string): Promise<OpenResult>;
  masterDue(): Promise<boolean>;
  snoozeMaster(): Promise<void>;
  /** Conteúdo atual; null: trancado ou ilegível. */
  openItem(item: SealedItem): ItemContent | null;
  openVersion(item: SealedItem, version: SealedVersion): ItemContent | null;
  /** Sela um item novo (null) ou a próxima versão de um que existe. */
  sealVersion(item: SealedItem | null, content: ItemContent): NewVersion;
}

const time = (iso: string) => Date.parse(iso.replace(' ', 'T'));
const sameWraps = (a: VaultRecord, b: VaultRecord) => a.id === b.id && a.wrapped_master === b.wrapped_master && a.wrapped_recovery === b.wrapped_recovery;

export function createVaultSession(deps: VaultSessionDeps): VaultSession {
  const { kdf, random, remote, device, now } = deps;
  let key: VaultKey | null = null;
  let record: VaultRecord | null = null;
  let loaded = false;
  /** troca enviada sem saber se valeu */
  let doubt: Parameters<RemoteVault['rewrap']>[1] | null = null;
  /** muda ao trancar: o que estava sendo aberto antes disso não vale mais */
  let round = 0;
  const opened = new Map<string, { sealed: string; content: ItemContent | null }>();
  const listeners = new Set<() => void>();
  let view: VaultSnapshot = { state: 'loading', record: null, readOnly: false };

  const emit = () => {
    view = { state: !loaded ? 'loading' : !record ? 'none' : key ? 'open' : 'locked', record, readOnly: !!record && record.format > VAULT_FORMAT };
    for (const l of [...listeners]) l();
  };

  const lock = () => {
    round++;
    key?.fill(0);
    key = null;
    opened.clear();
    emit();
  };

  const adopt = (next: VaultRecord) => {
    if (record && record.id !== next.id) lock();
    record = next;
    loaded = true;
    emit();
  };

  const unlock = (found: VaultKey, started: number): OpenResult => {
    if (started !== round) {
      found.fill(0);
      return { ok: false, reason: 'locked' };
    }
    key = found;
    emit();
    return { ok: true };
  };

  const waiting = (a: Attempts): number => (a.blockedUntil === null ? 0 : Math.min(MAX_WAIT, Math.max(0, a.blockedUntil - now())));

  /** Confere a senha-mestra contando os erros. */
  const tryMaster = async (master: string): Promise<{ key: VaultKey } | Extract<OpenResult, { ok: false }>> => {
    const r = record;
    if (!r) return { ok: false, reason: 'locked' };
    const before = await deps.attempts.load();
    const ms = waiting(before);
    if (ms > 0) return { ok: false, reason: 'wait', ms };
    try {
      const found = await unwrapWithMaster(r.wrapped_master, master, r.id, r.kdf, kdf);
      await deps.attempts.save({ failures: 0, blockedUntil: null, masterAt: now() });
      return { key: found };
    } catch (e) {
      if (!(e instanceof VaultOpenError)) throw e;
      const failures = before.failures + 1;
      const wait = waitAfter(failures);
      await deps.attempts.save({ ...before, failures, blockedUntil: wait ? now() + wait : null });
      return wait ? { ok: false, reason: 'wait', ms: wait } : { ok: false, reason: 'wrong' };
    }
  };

  const checkedMaster = (master: string) => {
    if (checkMaster(master) !== 'ok') throw new RangeError('senha-mestra fraca');
  };
  const checkedKit = (kit: string) => {
    const parsed = parseKit(kit);
    if (!parsed.ok) throw new RangeError('kit inválido');
    return parsed.code;
  };

  /** Embrulha e confere que abre, antes de qualquer coisa ir ao servidor. */
  const masterWrap = async (vk: VaultKey, master: string, vaultId: string) => {
    const made = await wrapWithMaster(vk, master, vaultId, { kdf, random });
    await unwrapWithMaster(made.wrapped, master, vaultId, made.kdf, kdf);
    return { kdf: made.kdf, wrapped_master: made.wrapped };
  };
  const kitWrap = (vk: VaultKey, code: Uint8Array, vaultId: string) => {
    const wrapped_recovery = wrapWithKit(vk, code, vaultId, random);
    unwrapWithKit(wrapped_recovery, code, vaultId);
    return { wrapped_recovery, recovery_created_at: new Date(now()).toISOString() };
  };

  /** Falha não lança: diz se o servidor recusou ou se não deu para falar com ele. */
  const online = async <T>(fn: () => Promise<T>): Promise<{ value: T } | { failed: 'offline' | 'refused' }> => {
    try {
      return { value: await fn() };
    } catch (e) {
      return { failed: remote.refused(e) ? 'refused' : 'offline' };
    }
  };

  const rewrap = async (make: (vk: VaultKey, vaultId: string) => Promise<Parameters<RemoteVault['rewrap']>[1]>): Promise<RewrapResult> => {
    if (!key || !record) throw new VaultOpenError();
    if (view.readOnly) return 'read_only';
    // Cópia: trancar no meio do caminho zera a chave da sessão, e embrulhar zeros destruiria o cofre.
    const vk = key.slice();
    try {
      const known = record;
      const fresh = await online(() => remote.fetch());
      if ('failed' in fresh) return fresh.failed;
      if (!fresh.value || !sameWraps(fresh.value, known)) {
        if (fresh.value) adopt(fresh.value);
        // Repetindo depois de uma resposta perdida, a diferença pode ser a própria troca, que valeu.
        const mine = !!fresh.value && !!doubt && sameWraps(fresh.value, { ...known, ...doubt });
        if (!mine) return 'changed_elsewhere';
      }
      const patch = await make(vk, known.id);
      const done = await online(() => remote.rewrap(fresh.value!, patch));
      if ('failed' in done) {
        if (done.failed === 'refused') return 'refused';
        // A falha pode ter sido só na volta: quem diz se valeu é o servidor.
        const after = await online(() => remote.fetch());
        if ('failed' in after) {
          doubt = patch;
          return 'unsure';
        }
        if (!after.value || !sameWraps(after.value, { ...fresh.value!, ...patch })) return 'offline';
        adopt(after.value);
        return 'ok';
      }
      if (!done.value) return 'changed_elsewhere';
      adopt(done.value);
      return 'ok';
    } finally {
      vk.fill(0);
    }
  };

  const lendKey = async (to: Pick<DeviceKey, 'save'>) => {
    if (!key || !record) throw new VaultOpenError();
    // Cópia: trancar com a digital na tela zera a chave da sessão, e guardar zeros desligaria o preenchimento.
    const vk = key.slice();
    try {
      return await to.save(record.id, vk);
    } finally {
      vk.fill(0);
    }
  };

  const openVersion = (item: SealedItem, version: SealedVersion): ItemContent | null => {
    if (!key || !record) return null;
    const cached = opened.get(version.id);
    if (cached && cached.sealed === version.sealed) return cached.content;
    let content: ItemContent | null = null;
    try {
      content = openSealed(key, { vaultId: record.id, itemId: item.id, versionId: version.id }, version.sealed);
    } catch {
      // Uma linha ilegível não derruba as outras.
    }
    opened.set(version.id, { sealed: version.sealed, content });
    return content;
  };
  const openItem = (item: SealedItem) => (item.versions[0] ? openVersion(item, item.versions[0]) : null);

  return {
    snapshot: () => view,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    setRecord(next) {
      // Logo depois de criar ou trocar um embrulho, a sincronização ainda traz o estado anterior.
      if (!next) {
        loaded = true;
        emit();
      } else if (!record || time(next.updated_at) >= time(record.updated_at)) adopt(next);
    },
    async create(master, kit) {
      checkedMaster(master);
      const code = checkedKit(kit);
      const existing = await online(() => remote.fetch());
      if ('failed' in existing) return existing.failed;
      if (existing.value) {
        adopt(existing.value);
        return 'exists';
      }
      const started = round;
      const vk = random(VAULT_KEY_BYTES);
      const id = deps.newId();
      const draft: VaultRecord = { id, format: VAULT_FORMAT, ...(await masterWrap(vk, master, id)), ...kitWrap(vk, code, id), updated_at: new Date(now()).toISOString() };
      const made = await online(() => remote.create(draft));
      if ('failed' in made) return made.failed;
      if (!made.value) {
        const winner = await online(() => remote.fetch());
        if ('value' in winner && winner.value) adopt(winner.value);
        return 'exists';
      }
      adopt(made.value);
      await deps.attempts.save({ failures: 0, blockedUntil: null, masterAt: now() });
      unlock(vk, started);
      return 'ok';
    },
    async openWithMaster(master) {
      const started = round;
      const r = await tryMaster(master);
      return 'key' in r ? unlock(r.key, started) : r;
    },
    async openWithKit(kit) {
      if (!record) return { ok: false, reason: 'locked' };
      const parsed = parseKit(kit);
      if (!parsed.ok) return parsed;
      try {
        return unlock(unwrapWithKit(record.wrapped_recovery, parsed.code, record.id), round);
      } catch {
        return { ok: false, reason: 'wrong' };
      }
    },
    async openWithBiometrics() {
      if (!record) return { ok: false, reason: 'locked' };
      const started = round;
      const r = await device.read(record.id);
      if (r.outcome === 'ok') return unlock(r.key, started);
      if (r.outcome === 'changed') await device.forget();
      return { ok: false, reason: r.outcome };
    },
    enableBiometrics: () => lendKey(device),
    lendKey,
    async changeMaster(master) {
      checkedMaster(master);
      const result = await rewrap((vk, id) => masterWrap(vk, master, id));
      if (result === 'ok') await deps.attempts.save({ failures: 0, blockedUntil: null, masterAt: now() });
      return result;
    },
    async replaceKit(kit) {
      const code = checkedKit(kit);
      return rewrap(async (vk, id) => kitWrap(vk, code, id));
    },
    lock,
    async confirmMaster(master) {
      const r = await tryMaster(master);
      if (!('key' in r)) return r;
      r.key.fill(0);
      return { ok: true };
    },
    async masterDue() {
      const { masterAt } = await deps.attempts.load();
      return masterAt !== null && now() - masterAt > MASTER_EVERY;
    },
    async snoozeMaster() {
      await deps.attempts.save({ ...(await deps.attempts.load()), masterAt: now() - MASTER_EVERY + SNOOZE });
    },
    openItem,
    openVersion,
    sealVersion(item, content) {
      if (!key || !record || view.readOnly) throw new VaultOpenError();
      const at = new Date(now());
      const old = item && openItem(item);
      const next = old ? nextContent(old, content, at) : content;
      const ids = { vaultId: record.id, itemId: item?.id ?? deps.newId(), versionId: deps.newId() };
      const sealed = sealItem(key, ids, next, random);
      return { id: ids.versionId, vaultId: ids.vaultId, itemId: ids.itemId, sealed, createdAt: nextVersionTime(item?.versions[0] ?? null, at) };
    },
  };
}
