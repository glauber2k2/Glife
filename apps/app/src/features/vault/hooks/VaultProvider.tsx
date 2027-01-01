// Cofre para as telas: acompanha o banco do aparelho, tranca junto com o app, ao apagar a tela e depois de um tempo parado,
// reenvia o que o servidor não confirmou e faz o backup sozinho. O que foi aberto só existe aqui com o cofre aberto.
import type { LocalDb } from '@glife/domain/core';
import { trashDue, type ItemContent, type Listed, type NewVersion, type SealedItem, type VaultSession, type VaultSnapshot } from '@glife/domain/vault';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useSyncOnline } from '@/shared/lib/powersync';

import type { BackupOutcome, BackupState } from '../data/backup';
import { createIdleLock } from '../data/idleLock';
import { createVaultServices, type SystemPrompt, type VaultClient, type VaultServices } from '../data/services';
import type { StashStorage } from '../data/unsent';
import { vaultDevice } from '../data/vaultDevice';
import type { FormMode } from '../data/vaultForm';
import { isOnlyHere } from '../data/vaultText';
import { useFill, type FillValue } from './useFill';

const IDLE_KEY = 'glife.vault.idle';
export const IDLE_MINUTES = [1, 5, 15] as const;
export type IdleMinutes = (typeof IDLE_MINUTES)[number];
const MINUTE = 60_000;
const RESEND_MS = 30_000;

/** Item da lista: linhas cifradas e, com o cofre aberto, o conteúdo (null: não deu para abrir). */
export interface VaultEntry extends Listed {
  item: SealedItem;
  /** faz mais de um minuto que a última mudança não chega ao servidor */
  onlyHere: boolean;
}

interface Draft {
  content: ItemContent;
  /** de onde vinha a senha */
  mode: FormMode;
}

export interface VaultValue extends Pick<VaultServices, 'repo' | 'generated' | 'canUseBiometrics' | 'biometricsOn' | 'forgetBiometrics' | 'resend'> {
  session: VaultSession;
  snapshot: VaultSnapshot;
  /** null enquanto lê; vazio com o cofre trancado */
  entries: readonly VaultEntry[] | null;
  /** Grava uma versão nova. `id` null cria o item; devolve o id. */
  save(id: string | null, content: ItemContent): Promise<string>;
  /** Vários itens novos de uma vez: entram todos ou nenhum. */
  saveAll(contents: readonly ItemContent[]): Promise<void>;
  /** Rascunho de formulário: fica selado, para voltar depois de uma tranca. */
  draft: { keep(key: string, content: ItemContent, mode: FormMode): void; take(key: string): Draft | null; drop(key: string): void };
  /** id do item recém-guardado: a lista o mostra e acende */
  fresh: string | null;
  setFresh(id: string | null): void;
  /** o dono mexeu: recomeça a contagem para trancar */
  touch(): void;
  appLocked: boolean;
  prompt: SystemPrompt;
  idle: IdleMinutes;
  setIdle(minutes: IdleMinutes): void;
  /** null no site e em Android sem o serviço */
  fill: FillValue | null;
  /** null no site */
  backup: null | { state: BackupState | null; choose(): Promise<number>; run(): Promise<BackupOutcome>; latest(): Promise<string | null>; tested(): Promise<void> };
}

const VaultContext = createContext<VaultValue | null>(null);

/** null sem sessão pronta. */
export const useVaultMaybe = () => useContext(VaultContext);

/** Só dentro de <VaultGate>. */
export function useVault(): VaultValue {
  const value = useContext(VaultContext);
  if (!value) throw new Error('useVault fora do VaultProvider');
  return value;
}

interface VaultProviderProps {
  db: LocalDb;
  userId: string | null;
  client: VaultClient;
  storage: StashStorage;
  /** o Glife está bloqueado? O cofre tranca junto. */
  appLocked: boolean;
  /** diálogo do sistema que não conta como sair do app */
  prompt: SystemPrompt;
  children: ReactNode;
}

export function VaultProvider({ userId, children, ...rest }: VaultProviderProps) {
  if (!userId) return <VaultContext.Provider value={null}>{children}</VaultContext.Provider>;
  return (
    <OwnerVault key={userId} userId={userId} {...rest}>
      {children}
    </OwnerVault>
  );
}

function OwnerVault({ db, userId, client, storage, appLocked, prompt, children }: VaultProviderProps & { userId: string }) {
  const services = useMemo(() => createVaultServices({ db, userId, client, storage, prompt }), [db, userId, client, storage, prompt]);
  const { session, repo, generated, backup: runner, resend, canUseBiometrics, biometricsOn, forgetBiometrics } = services;
  const snapshot = useSyncExternalStore(session.subscribe, session.snapshot);
  const open = snapshot.state === 'open';
  const online = useSyncOnline();
  const [items, setItems] = useState<SealedItem[] | null>(null);

  // Primeiro volta o que ficou guardado ao sair da conta; depois acompanha o banco.
  useEffect(() => {
    let active = true;
    let off: (() => void)[] = [];
    void services
      .restoreStash()
      // As cópias continuam guardadas: a próxima abertura tenta de novo.
      .catch(() => undefined)
      .then(() => {
        if (!active) return;
        off = [repo.watchVault(session.setRecord), repo.watchItems(setItems)];
      });
    return () => {
      active = false;
      off.forEach((f) => f());
      session.lock();
    };
  }, [services, repo, session]);

  // Trancar: com o app, ao apagar a tela e parado.
  const [idle, setIdleState] = useState<IdleMinutes>(5);
  const idleLock = useMemo(() => createIdleLock(session.lock), [session]);
  useEffect(() => {
    if (appLocked) session.lock();
  }, [appLocked, session]);
  useEffect(() => vaultDevice.onScreenOff(session.lock), [session]);
  useEffect(() => {
    void storage.getItem(IDLE_KEY).then((text) => {
      const saved = IDLE_MINUTES.find((m) => String(m) === text);
      if (saved) setIdleState(saved);
    });
  }, [storage]);
  useEffect(() => {
    if (!open) return;
    idleLock.start(idle * MINUTE);
    return idleLock.stop;
  }, [open, idle, idleLock]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && idleLock.check());
    return () => sub.remove();
  }, [idleLock]);
  const setIdle = useCallback(
    (minutes: IdleMinutes) => {
      setIdleState(minutes);
      void storage.setItem(IDLE_KEY, String(minutes));
    },
    [storage],
  );

  // O envio normal vai pela fila; isto cuida do que foi recusado ou voltou de uma saída da conta.
  const unsent = !!items?.some((i) => i.unsent);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!unsent) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (online) void resend().catch(() => undefined);
    }, RESEND_MS);
    return () => clearInterval(timer);
  }, [unsent, online, resend]);

  // Backup sozinho: após mudanças, no máximo uma vez por dia. Não precisa do cofre aberto (só linhas cifradas).
  const [backupState, setBackupState] = useState<BackupState | null>(null);
  const { record } = snapshot;
  const readBackupState = useCallback(async () => setBackupState((await runner?.state()) ?? null), [runner]);
  useEffect(() => {
    let active = true;
    void runner?.state().then((s) => active && setBackupState(s));
    return () => {
      active = false;
    };
  }, [runner]);
  useEffect(() => {
    if (!runner || !record || !items || appLocked) return;
    void runner.auto(record, repo.items).then((done) => (done ? readBackupState() : undefined));
  }, [runner, record, items, repo, appLocked, readBackupState]);
  const backup = useMemo(
    () =>
      runner && {
        state: backupState,
        choose: async () => {
          const count = await prompt(() => runner.choose());
          await readBackupState();
          return count;
        },
        run: async () => {
          const known = session.snapshot().record;
          if (!known) return 'failed' as const;
          const outcome = await runner.run(known, await repo.items());
          await readBackupState();
          return outcome;
        },
        latest: runner.latest,
        tested: async () => {
          await runner.tested();
          await readBackupState();
        },
      },
    [runner, backupState, prompt, readBackupState, session, repo],
  );

  // Lixeira: 30 dias, e só com o backup em dia.
  useEffect(() => {
    if (!open || !items || !backupState) return;
    const due = trashDue(items, backupState.lastAt, new Date());
    if (due.length) void repo.purge(due).catch(() => undefined);
  }, [open, items, backupState, repo]);

  const entries = useMemo<VaultEntry[] | null>(
    () => (snapshot.state !== 'open' ? [] : (items?.map((item) => ({ id: item.id, item, content: session.openItem(item), onlyHere: isOnlyHere(item, now) })) ?? null)),
    [items, snapshot, session, now],
  );

  const fill = useFill({ session, repo, snapshot, items, opened: open ? entries : null, prompt });

  const save = useCallback(
    async (id: string | null, content: ItemContent) => {
      // Lê de novo: outro aparelho pode ter criado uma versão mais nova enquanto o formulário estava aberto.
      // Se ele foi excluído de vez lá, vira um item novo: o que foi digitado não se perde.
      const item = id ? ((await repo.items()).find((i) => i.id === id) ?? null) : null;
      const version = session.sealVersion(item, content);
      await repo.addVersions([version]);
      return version.itemId;
    },
    [repo, session],
  );

  const saveAll = useCallback((contents: readonly ItemContent[]) => repo.addVersions(contents.map((c) => session.sealVersion(null, c))), [repo, session]);

  const drafts = useRef(new Map<string, { version: NewVersion; mode: FormMode }>());
  const draft = useMemo<VaultValue['draft']>(
    () => ({
      keep(key, content, mode) {
        const now = session.snapshot();
        if (now.state === 'open' && !now.readOnly) drafts.current.set(key, { version: session.sealVersion(null, content), mode });
      },
      take(key) {
        const kept = drafts.current.get(key);
        const content = kept && session.openVersion({ id: kept.version.itemId, deletedAt: null, unsent: false, versions: [] }, kept.version);
        return content ? { content, mode: kept.mode } : null;
      },
      drop: (key) => void drafts.current.delete(key),
    }),
    [session],
  );

  const [fresh, setFresh] = useState<string | null>(null);
  const value = useMemo<VaultValue>(
    () => ({ session, repo, generated, resend, canUseBiometrics, biometricsOn, forgetBiometrics, snapshot, entries, save, saveAll, draft, fresh, setFresh, touch: idleLock.touch, appLocked, prompt, idle, setIdle, fill, backup }),
    [session, repo, generated, resend, canUseBiometrics, biometricsOn, forgetBiometrics, snapshot, entries, save, saveAll, draft, fresh, idleLock, appLocked, prompt, idle, setIdle, fill, backup],
  );
  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}
