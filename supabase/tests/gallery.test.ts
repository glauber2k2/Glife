import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { USER_A, USER_B, asUser, createDatabase } from './harness';

const id = (n: number, owner = 'a') => `40000000-0000-4000-8000-${owner.repeat(4)}${String(n).padStart(8, '0')}`;
const LIMIT = 950_000_000;
let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
}, 60_000);
beforeEach(async () => {
  await db.exec('delete from public.media; delete from public.albums; delete from private.media_objects;');
  await db.query('insert into auth.users (id) values ($1), ($2) on conflict do nothing', [USER_A, USER_B]);
});

type Row = Record<string, unknown>;
const rows = async (sql: string, params: unknown[] = []) => (await db.query<Row>(sql, params)).rows;
const addMedia = (mediaId: string, user = USER_A) =>
  db.query(
    `insert into public.media (id, user_id, taken_at, mime, width, height, bytes, thumb_bytes) values ($1, $2, now(), 'image/webp', 2000, 1500, 300000, 45000)`,
    [mediaId, user],
  );
const reserve = async (mediaId: string, bytes = 300_000, thumb = 45_000, user = USER_A, limit = LIMIT, mime = 'image/webp') =>
  (await rows('select * from public.media_reserve($1, $2, $3, $4, $5, $6)', [user, mediaId, mime, bytes, thumb, limit]))[0]!;
const confirm = async (mediaId: string, bytes = 310_000, thumb = 46_000, user = USER_A) =>
  (await rows('select public.media_confirm($1, $2, $3, $4) as ok', [user, mediaId, bytes, thumb]))[0]!.ok;
const usage = async (user = USER_A) => Number((await rows('select public.media_usage($1) as n', [user]))[0]!.n);
const state = async (mediaId: string) => (await rows('select state from private.media_objects where media_id = $1', [mediaId]))[0]?.state;
const sweep = async () => (await rows('select * from public.media_sweep_list($1)', [USER_A])).map((r) => [r.media_id, r.state]);
const sweepDone = (ids: string[]) => db.query('select public.media_sweep_done($1, $2)', [USER_A, ids]);
const age = (column: 'reserved_at' | 'discarded_at', hours: number) =>
  db.query(`update private.media_objects set ${column} = now() - make_interval(hours => $1)`, [hours]);

describe('quem acessa a galeria', () => {
  it('o dono com segundo fator vê as próprias fotos; outro usuário ou sessão só com senha, não', async () => {
    await addMedia(id(1));
    const seen = (user: string, aal: 'aal1' | 'aal2') => asUser(db, user, async (tx) => (await tx.query('select id from public.media')).rows.length, aal);
    expect(await seen(USER_A, 'aal2')).toBe(1);
    expect(await seen(USER_A, 'aal1')).toBe(0);
    expect(await seen(USER_B, 'aal2')).toBe(0);
  });

  it('A não põe foto de B em álbum nem usa álbum de B', async () => {
    await addMedia(id(1));
    await addMedia(id(1, 'b'), USER_B);
    await db.query(`insert into public.albums (id, user_id, name) values ($1, $2, 'Casa'), ($3, $4, 'De B')`, [id(5), USER_A, id(5, 'b'), USER_B]);
    const put = (album: string, media: string) =>
      asUser(db, USER_A, (tx) => tx.query('insert into public.album_items (user_id, album_id, media_id) values ($1, $2, $3)', [USER_A, album, media]));
    await expect(put(id(5), id(1, 'b'))).rejects.toThrow(/foreign key/);
    await expect(put(id(5, 'b'), id(1))).rejects.toThrow(/foreign key/);
    await expect(put(id(5), id(1))).resolves.toBeDefined();
  });

  it('a mesma foto entra uma vez só no álbum, mas pode voltar depois de tirada', async () => {
    await addMedia(id(1));
    await db.query(`insert into public.albums (id, user_id, name) values ($1, $2, 'Casa')`, [id(5), USER_A]);
    const put = () => db.query('insert into public.album_items (user_id, album_id, media_id) values ($1, $2, $3)', [USER_A, id(5), id(1)]);
    await put();
    await expect(put()).rejects.toThrow(/unique/);
    await db.query('update public.album_items set deleted_at = now()');
    await expect(put()).resolves.toBeDefined();
  });

  it('ninguém no app chega ao controle dos arquivos', async () => {
    await reserve(id(1));
    const attempts = [
      'select * from private.media_objects',
      `update private.media_objects set state = 'stored'`,
      'delete from private.media_objects',
      `select * from public.media_reserve('${USER_A}', '${id(2)}', 'image/webp', 1, 1, 10)`,
      `select public.media_confirm('${USER_A}', '${id(1)}', 1, 1)`,
      `select * from public.media_keys('${USER_A}', array['${id(1)}']::uuid[])`,
      `select public.media_usage('${USER_A}')`,
      `select * from public.media_sweep_list('${USER_A}')`,
      `select public.media_sweep_done('${USER_A}', array['${id(1)}']::uuid[])`,
    ];
    for (const sql of attempts) await expect(asUser(db, USER_A, (tx) => tx.query(sql)), sql).rejects.toThrow(/permission denied/);
  });

  it('o servidor (service_role) consegue chamar as funções', async () => {
    await db.transaction(async (tx) => {
      await tx.exec('set local role service_role');
      await tx.query('select * from public.media_reserve($1, $2, $3, 1, 1, 10)', [USER_A, id(1), 'image/webp']);
      expect((await tx.query<Row>('select public.media_usage($1) as n', [USER_A])).rows[0]!.n).toBe(2);
    });
  });

  it('o balde é privado, limitado e sem políticas', async () => {
    expect(await rows('select public, file_size_limit, allowed_mime_types from storage.buckets')).toEqual([
      { public: false, file_size_limit: 5_000_000, allowed_mime_types: ['image/webp', 'image/jpeg'] },
    ]);
    expect(await rows(`select * from pg_policies where schemaname = 'storage'`)).toEqual([]);
  });
});

describe('espaço usado', () => {
  it('a chave é montada no servidor, na pasta do dono', async () => {
    const r = await reserve(id(1));
    expect(r.status).toBe('ok');
    expect(r.provider).toBe('supabase');
    expect(r.object_key).toMatch(new RegExp(`^${USER_A}/\\d{4}/\\d{2}/${id(1)}\\.webp$`));
    expect(r.thumb_key).toBe(String(r.object_key).replace('.webp', '_thumb.webp'));
    expect((await reserve(id(2), 1, 1, USER_A, LIMIT, 'image/jpeg')).object_key).toMatch(/\.jpg$/);
  });

  it('cabe até o limite exato e recusa um byte a mais', async () => {
    expect((await reserve(id(1), 600, 100, USER_A, 1000)).status).toBe('ok');
    expect(await reserve(id(2), 300, 1, USER_A, 1000)).toEqual({ status: 'no_space', provider: null, object_key: null, thumb_key: null });
    expect((await reserve(id(2), 299, 1, USER_A, 1000)).status).toBe('ok');
    expect(await usage()).toBe(1000);
  });

  it('o espaço de um usuário não conta para o outro', async () => {
    await reserve(id(1), 900, 100, USER_A, 1000);
    expect((await reserve(id(1, 'b'), 900, 100, USER_B, 1000)).status).toBe('ok');
  });

  it('repetir a reserva não soma e mantém a mesma chave', async () => {
    const first = await reserve(id(1), 600, 100, USER_A, 1000);
    await age('reserved_at', 30);
    expect(await reserve(id(1), 600, 100, USER_A, 1000)).toEqual(first);
    expect(await usage()).toBe(700);
    expect(await sweep()).toEqual([]);
  });

  it('confirmar grava o tamanho medido, e repetir dá o mesmo total', async () => {
    await reserve(id(1));
    expect(await confirm(id(1))).toBe(true);
    expect(await confirm(id(1))).toBe(true);
    expect(await usage()).toBe(356_000);
    expect((await reserve(id(1))).status).toBe('stored');
    expect(await usage()).toBe(356_000);
  });

  it('não confirma foto de outro dono nem foto que ninguém reservou', async () => {
    await reserve(id(1));
    expect(await confirm(id(1), 1, 1, USER_B)).toBe(false);
    expect(await confirm(id(9))).toBe(false);
    expect(await rows('select * from public.media_keys($1, $2)', [USER_B, [id(1)]])).toEqual([]);
  });
});

describe('exclusão definitiva', () => {
  it('descarta o arquivo, e um envio atrasado não o traz de volta', async () => {
    await addMedia(id(1));
    await reserve(id(1));
    await confirm(id(1));
    await asUserDelete(id(1));
    expect(await state(id(1))).toBe('discarded');
    expect((await reserve(id(1))).status).toBe('gone');
    expect(await confirm(id(1))).toBe(false);
  });

  it('excluída antes de subir também recusa o envio', async () => {
    await addMedia(id(1));
    await asUserDelete(id(1));
    expect((await reserve(id(1))).status).toBe('gone');
    expect(await usage()).toBe(0);
  });

  it('ir para a lixeira não descarta nada', async () => {
    await addMedia(id(1));
    await reserve(id(1));
    await db.query('update public.media set deleted_at = now()');
    expect(await state(id(1))).toBe('reserved');
  });

  it('apagar a conta não é impedido pelas fotos', async () => {
    await addMedia(id(1));
    await reserve(id(1));
    await db.query('delete from auth.users where id = $1', [USER_A]);
    expect(await state(id(1))).toBe('discarded');
  });
});

describe('faxina', () => {
  it('lista os descartados e só as reservas com mais de 24 horas', async () => {
    await reserve(id(1));
    await age('reserved_at', 23);
    expect(await sweep()).toEqual([]);
    await age('reserved_at', 25);
    expect(await sweep()).toEqual([[id(1), 'reserved']]);
  });

  it('libera o espaço na hora, mas só esquece o descartado 3 horas depois', async () => {
    await addMedia(id(1));
    await reserve(id(1));
    await db.query('delete from public.media');
    await sweepDone([id(1)]);
    expect(await usage()).toBe(0);
    expect(await sweep()).toEqual([[id(1), 'discarded']]);
    await age('discarded_at', 4);
    await sweepDone([id(1)]);
    expect(await state(id(1))).toBe('removed');
    expect(await sweep()).toEqual([]);
    expect((await reserve(id(1))).status).toBe('gone');
  });

  it('solta a reserva vencida, mas não a que acabou de ser renovada nem a guardada', async () => {
    await reserve(id(1));
    await reserve(id(2));
    await reserve(id(3));
    await age('reserved_at', 25);
    await confirm(id(3));
    await reserve(id(2));
    await sweepDone([id(1), id(2), id(3)]);
    expect(await state(id(1))).toBeUndefined();
    expect(await state(id(2))).toBe('reserved');
    expect(await state(id(3))).toBe('stored');
  });
});

/** Exclui como o app exclui: usuário autenticado, com RLS. */
async function asUserDelete(mediaId: string) {
  await db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: USER_A, role: 'authenticated', aal: 'aal2' })]);
    await tx.exec('set local role authenticated');
    await tx.query('delete from public.media where id = $1', [mediaId]);
  });
}
