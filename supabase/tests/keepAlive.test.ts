import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { USER_A, USER_B, asUser, createDatabase } from './harness.ts';

const ROBOT = USER_B;
let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
});
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec('delete from private.keep_alive_signals; delete from private.keep_alive_robots;');
  await db.query('insert into private.keep_alive_robots (user_id) values ($1)', [ROBOT]);
});

/** Chama como o robô e lê a tabela na mesma transação (o `asUser` desfaz tudo no fim). */
const signalAsRobot = (calls: boolean[]) =>
  asUser(
    db,
    ROBOT,
    async (tx) => {
      for (const ok of calls) await tx.query('select public.keep_alive($1)', [ok]);
      await tx.exec('reset role');
      return (await tx.query<{ powersync_ok: boolean; age: number }>(
        'select powersync_ok, extract(epoch from now() - at)::int as age from private.keep_alive_signals order by at desc',
      )).rows;
    },
    'aal1',
  );

const denied = { code: '42501' };

describe('keep_alive', () => {
  it('a conta-robô grava o sinal, com sessão aal1', async () => {
    expect(await signalAsRobot([true])).toEqual([{ powersync_ok: true, age: 0 }]);
    expect(await signalAsRobot([false])).toEqual([{ powersync_ok: false, age: 0 }]);
  });

  it('repetir em seguida não cria linhas nem apaga um PowerSync que respondeu', async () => {
    expect(await signalAsRobot([true, false, false])).toEqual([{ powersync_ok: true, age: 0 }]);
  });

  it('depois de 10 minutos é um sinal novo, e o que tem mais de 60 dias some', async () => {
    await db.exec(`insert into private.keep_alive_signals (at, powersync_ok)
      values (now() - interval '6 hours', true), (now() - interval '61 days', true)`);
    expect((await signalAsRobot([true])).map((r) => r.age)).toEqual([0, 21600]);
  });

  it('outra conta, mesmo com segundo fator, é recusada', async () => {
    await expect(asUser(db, USER_A, (tx) => tx.query('select public.keep_alive(true)'))).rejects.toMatchObject(denied);
  });

  it('sem o cadastro à mão, nem o robô grava', async () => {
    await db.exec('delete from private.keep_alive_robots');
    await expect(signalAsRobot([true])).rejects.toMatchObject(denied);
  });

  it('valor nulo é recusado', async () => {
    await expect(asUser(db, ROBOT, (tx) => tx.query('select public.keep_alive(null)'), 'aal1')).rejects.toMatchObject({ code: '22023' });
  });
});

describe('server_signals', () => {
  beforeEach(async () => {
    await db.exec(`insert into private.keep_alive_signals (at, powersync_ok) values (now() - interval '6 hours', false), (now(), true)`);
  });

  it('o dono lê com segundo fator, do mais novo ao mais antigo', async () => {
    const { rows } = await asUser(db, USER_A, (tx) => tx.query<{ powersync_ok: boolean }>('select * from public.server_signals()'));
    expect(rows.map((r) => r.powersync_ok)).toEqual([true, false]);
  });

  it('sessão só com senha (a do robô) não lê', async () => {
    await expect(asUser(db, ROBOT, (tx) => tx.query('select * from public.server_signals()'), 'aal1')).rejects.toMatchObject(denied);
  });
});

describe('acesso direto', () => {
  it.each(['keep_alive_robots', 'keep_alive_signals'])('ninguém lê private.%s', async (table) => {
    await expect(asUser(db, USER_A, (tx) => tx.query(`select * from private.${table}`))).rejects.toMatchObject(denied);
  });

  it('anon não executa as funções', async () => {
    const { rows } = await db.query<{ a: boolean; b: boolean }>(
      `select has_function_privilege('anon', 'public.keep_alive(boolean)', 'execute') as a,
              has_function_privilege('anon', 'public.server_signals()', 'execute') as b`,
    );
    expect(rows[0]).toEqual({ a: false, b: false });
  });
});
