import type { LocalDb, LocalQueries } from '@glife/domain/core';
import { describe, expect, it, vi } from 'vitest';

import { createLocalInboxRepository } from '@/features/inbox/data/localInboxRepository';
import { inboxLocalTables } from '@/features/inbox/data/schema';
import { createInboxSession } from '@/features/inbox/hooks/inboxSession';

import { createSqliteLocalDb } from './support/sqliteLocalDb';

const alice = 'b0620000-0000-4000-8000-000000000001';
const bob = 'b0620000-0000-4000-8000-000000000002';
const raw = '  Comprar pão\r\nBuscar o livro\n  ';

async function setup() {
  const db = await createSqliteLocalDb(inboxLocalTables);
  let day = 1;
  const repo = createLocalInboxRepository(db, alice, () => new Date(Date.UTC(2026, 11, day++)));
  const session = createInboxSession(repo);
  await session.load();
  return { db, repo, session };
}

describe('captura local', () => {
  it('grava o rascunho literal ao sair antes do debounce e o relê ao reabrir', async () => {
    const { db, session } = await setup();
    session.edit(raw);
    await session.flush();

    const reopened = createInboxSession(createLocalInboxRepository(db, alice));
    await reopened.load();
    expect(reopened.getSnapshot().text).toBe(raw);
  });

  it('serializa o debounce e o flush sem deixar uma versão antiga prevalecer', async () => {
    vi.useFakeTimers();
    try {
      const { repo, session } = await setup();
      session.edit('primeiro texto');
      await vi.runOnlyPendingTimersAsync();
      expect((await repo.getDraft())?.text).toBe('primeiro texto');
      session.edit('versão mais recente');
      await session.flush();
      await vi.runOnlyPendingTimersAsync();
      expect((await repo.getDraft())?.text).toBe('versão mais recente');
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(['leitura bem-sucedida', 'falha de leitura'])('preserva texto digitado durante a reabertura com %s', async (result) => {
    const { repo, session: another } = await setup();
    let pause = false;
    let started!: () => void;
    let release!: () => void;
    const reading = new Promise<void>((resolve) => { started = resolve; });
    const finish = new Promise<void>((resolve) => { release = resolve; });
    const session = createInboxSession({
      ...repo,
      async getDraft() {
        const existing = await repo.getDraft();
        if (pause) {
          started();
          await finish;
          if (result === 'falha de leitura') throw new Error('SQLite indisponível durante a leitura');
        }
        return existing;
      },
    });
    await session.load();
    expect(session.getSnapshot().text).toBe('');

    another.edit('Rascunho de outra aba');
    await another.flush();

    pause = true;
    const reopening = session.load();
    await reading;
    session.edit(raw);
    const leaving = session.flush();
    release();

    await Promise.all([reopening, leaving]);
    expect(session.getSnapshot()).toMatchObject({ text: raw, error: null });
    expect((await repo.getDraft())?.text).toBe(raw);
  });

  it('guarda somente uma entrada por rascunho mesmo com dois toques imediatos', async () => {
    const { db, repo, session } = await setup();
    session.edit(raw);
    await session.flush();
    const before = await repo.getDraft();
    expect(before?.text).toBe(raw);

    await expect(Promise.all([session.keep(), session.keep()])).resolves.toEqual([true, true]);
    expect(session.getSnapshot().text).toBe('');
    const reopened = createLocalInboxRepository(db, alice);
    expect(await reopened.getDraft()).toBeNull();
    expect((await reopened.list()).map((entry) => entry.text)).toEqual([raw]);

    await expect(repo.keep(before!, before!.id)).resolves.toBeUndefined();
    expect(await reopened.list()).toHaveLength(1);
  });

  it('guardar em outra sessão conserva a versão mais recente que já virou rascunho', async () => {
    const { db, repo, session: a } = await setup();
    a.edit('versão de A');
    await a.flush();
    const b = createInboxSession(createLocalInboxRepository(db, alice));
    await b.load();
    b.edit('  versão de B\r\nsegunda linha  ');
    await b.flush();

    await expect(a.keep()).resolves.toBe(true);
    expect((await repo.list()).map((entry) => entry.text)).toEqual(['versão de A']);
    const reopened = createInboxSession(createLocalInboxRepository(db, alice));
    await reopened.load();
    expect(reopened.getSnapshot().text).toBe('  versão de B\r\nsegunda linha  ');
    await expect(Promise.all([reopened.keep(), reopened.keep()])).resolves.toEqual([true, true]);
    expect((await repo.list()).map((entry) => entry.text).sort()).toEqual(['  versão de B\r\nsegunda linha  ', 'versão de A']);
  });

  it('persiste um flush pendente mesmo se outra sessão acabou de guardar a versão de origem', async () => {
    const { db, repo, session: a } = await setup();
    a.edit('original');
    await a.flush();
    const b = createInboxSession(createLocalInboxRepository(db, alice));
    await b.load();
    b.edit('versão paralela');

    await expect(a.keep()).resolves.toBe(true);
    await expect(b.flush()).resolves.toBe(true);
    const reopened = createInboxSession(createLocalInboxRepository(db, alice));
    await reopened.load();
    expect(reopened.getSnapshot().text).toBe('versão paralela');
    await expect(reopened.keep()).resolves.toBe(true);
    expect((await repo.list()).map((entry) => entry.text).sort()).toEqual(['original', 'versão paralela']);
  });

  it('reabre as duas versões duráveis após gravações divergentes da mesma base', async () => {
    const { repo, session: a } = await setup();
    a.edit('base compartilhada');
    await a.flush();
    const b = createInboxSession(repo);
    await b.load();
    b.edit('rascunho anterior');
    await b.flush();
    a.edit('rascunho mais recente');
    await a.flush();

    const reopened = createInboxSession(repo);
    await reopened.load();
    expect(reopened.getSnapshot().text).toBe('rascunho mais recente');
    await expect(reopened.keep()).resolves.toBe(true);
    expect(reopened.getSnapshot().text).toBe('');
    await reopened.load();
    expect(reopened.getSnapshot().text).toBe('rascunho anterior');
  });

  it('permite repetir o flush após perder a confirmação e outra aba editar a versão gravada', async () => {
    const db = await createSqliteLocalDb(inboxLocalTables);
    let day = 1;
    const clock = () => new Date(Date.UTC(2026, 11, day++));
    let loseAcknowledgment = true;
    const unstableDb: LocalDb = {
      ...db,
      async writeTransaction<T>(work: (tx: LocalQueries) => Promise<T>) {
        const result = await db.writeTransaction(work);
        if (loseAcknowledgment) {
          loseAcknowledgment = false;
          throw new Error('resposta da gravação perdida');
        }
        return result;
      },
    };
    const a = createInboxSession(createLocalInboxRepository(unstableDb, alice, clock));
    await a.load();
    a.edit('versão de A');
    await expect(a.flush()).resolves.toBe(false);

    const repo = createLocalInboxRepository(db, alice, clock);
    const b = createInboxSession(repo);
    await b.load();
    expect(b.getSnapshot().text).toBe('versão de A');
    b.edit('versão de B');
    await expect(b.flush()).resolves.toBe(true);

    await expect(a.flush()).resolves.toBe(true);
    const reopened = createInboxSession(repo);
    await reopened.load();
    expect(reopened.getSnapshot().text).toBe('versão de A');
    await expect(reopened.keep()).resolves.toBe(true);
    await reopened.load();
    expect(reopened.getSnapshot().text).toBe('versão de B');
  });

  it('mantém o compositor e o rascunho gravado se a confirmação falhar', async () => {
    const { db, repo, session } = await setup();
    session.edit(raw);
    await session.flush();
    let fail = true;
    const failingDb: LocalDb = {
      ...db,
      writeTransaction: <T>(work: (tx: LocalQueries) => Promise<T>) =>
        db.writeTransaction(async (tx) => {
          const result = await work(tx);
          if (fail) throw new Error('falha ao confirmar a transação');
          return result;
        }),
    };
    const failingSession = createInboxSession(createLocalInboxRepository(failingDb, alice));
    await failingSession.load();
    expect(await failingSession.keep()).toBe(false);
    expect(failingSession.getSnapshot()).toMatchObject({ text: raw, error: 'keep' });
    expect(await repo.getDraft()).toMatchObject({ text: raw });
    expect(await repo.list()).toEqual([]);

    fail = false;
    expect(await failingSession.keep()).toBe(true);
    expect(failingSession.getSnapshot().text).toBe('');
    expect((await repo.list()).map((entry) => entry.text)).toEqual([raw]);
  });

  it('ordena da mais recente, emite alterações e impede remoção por outra conta', async () => {
    const { db, repo, session } = await setup();
    const seen: string[][] = [];
    const unwatch = repo.watch((items) => seen.push(items.map((item) => item.text)));
    session.edit('primeira');
    await session.keep();
    session.edit('segunda');
    await session.keep();

    const another = createLocalInboxRepository(db, bob);
    expect(await another.list()).toEqual([]);
    const [newer, older] = await repo.list();
    expect([newer?.text, older?.text]).toEqual(['segunda', 'primeira']);
    await another.remove(newer!.id);
    expect((await repo.list()).map((item) => item.text)).toEqual(['segunda', 'primeira']);

    await repo.remove(newer!.id);
    expect(seen.at(-1)).toEqual(['primeira']);
    expect(await db.getOptional('SELECT deleted_at FROM inbox_entries WHERE id = ?', [newer!.id]))
      .toMatchObject({ deleted_at: expect.any(String) });
    unwatch();
  });

  it('isola rascunhos por conta e mantém as duas tabelas fora do sync', async () => {
    const { db, repo, session } = await setup();
    session.edit(raw);
    await session.flush();

    const another = createInboxSession(createLocalInboxRepository(db, bob));
    await another.load();
    expect(another.getSnapshot().text).toBe('');
    another.edit('Outro texto');
    await another.flush();
    expect((await repo.getDraft())?.text).toBe(raw);
    expect(Object.values(inboxLocalTables)).toHaveLength(2);
    expect(Object.values(inboxLocalTables).every((table) => table.localOnly)).toBe(true);
  });

  it('aguarda escritas em andamento e bloqueia eventos de uma sessão encerrada', async () => {
    const { db, repo, session } = await setup();
    let started!: () => void;
    let finish!: () => void;
    const writing = new Promise<void>((resolve) => { started = resolve; });
    const release = new Promise<void>((resolve) => { finish = resolve; });
    const slowDb: LocalDb = {
      ...db,
      writeTransaction: <T>(work: (tx: LocalQueries) => Promise<T>) =>
        db.writeTransaction(async (tx) => {
          const result = await work(tx);
          started();
          await release;
          return result;
        }),
    };
    const closing = createInboxSession(createLocalInboxRepository(slowDb, alice));
    await closing.load();
    closing.edit(raw);
    const flush = closing.flush();
    await writing;

    let drained = false;
    const stop = closing.stop().then(() => { drained = true; });
    closing.edit('evento atrasado');
    expect(drained).toBe(false);
    finish();
    await Promise.all([flush, stop]);
    expect(drained).toBe(true);
    expect((await repo.getDraft())?.text).toBe(raw);

    await session.stop();
    expect(await closing.keep()).toBe(false);
    expect(await repo.list()).toEqual([]);
  });
});
