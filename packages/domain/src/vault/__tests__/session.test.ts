import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  blankContent,
  createKit,
  createVaultSession,
  sealItem,
  type Attempts,
  type DeviceKeyOutcome,
  type Kdf,
  type NewVersion,
  type SealedItem,
  type VaultRecord,
  type VaultSession,
} from '../index.ts';

const random = (n: number) => new Uint8Array(randomBytes(n));
const MASTER = 'maçã verde azul trem';
/** scrypt barato, só para os testes; os parâmetros gravados continuam os de verdade. */
const kdf: Kdf = async (password, salt) => new Uint8Array(scryptSync(password, salt, 32, { N: 2, r: 1, p: 1 }));

const REFUSAL = { code: '23514' };

/** Servidor falso: um cofre, com a regra de só trocar o embrulho que se conhece. */
function fakeServer() {
  const s = {
    row: null as VaultRecord | null,
    offline: false,
    /** o servidor responde que não aceita gravar */
    refuses: false,
    /** o servidor grava, mas a resposta não chega */
    lostAnswer: false,
    /** ...e a internet cai junto */
    dropsAfter: false,
    writes: 0,
    net<T>(value: T): Promise<T> {
      return s.offline ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve(value);
    },
    remote: {
      refused: (e: unknown) => e === REFUSAL,
      fetch: () => s.net(s.row),
      create: async (r: VaultRecord) => {
        await s.net(null);
        if (s.refuses) throw REFUSAL;
        if (s.row) return null;
        s.writes++;
        return (s.row = { ...r, updated_at: '2026-12-31T12:00:00.000Z' });
      },
      rewrap: async (known: VaultRecord, patch: Partial<VaultRecord>) => {
        await s.net(null);
        if (s.refuses) throw REFUSAL;
        if (!s.row || s.row.updated_at !== known.updated_at) return null;
        s.writes++;
        s.row = { ...s.row, ...patch, updated_at: new Date(Date.parse(s.row.updated_at) + 1000).toISOString() };
        if (s.dropsAfter) s.offline = true;
        if (s.lostAnswer) throw new TypeError('Failed to fetch');
        return s.row;
      },
    },
  };
  return s;
}

function fakeDevice() {
  const d = {
    saved: null as { vaultId: string; key: Uint8Array } | null,
    outcome: 'ok' as DeviceKeyOutcome,
    available: async () => true,
    armed: async () => d.saved !== null,
    save: async (vaultId: string, key: Uint8Array) => {
      if (d.outcome === 'ok') d.saved = { vaultId, key: key.slice() };
      return d.outcome;
    },
    read: async (vaultId: string) => (d.outcome !== 'ok' ? { outcome: d.outcome } : d.saved?.vaultId === vaultId ? { outcome: 'ok' as const, key: d.saved.key.slice() } : { outcome: 'changed' as const }),
    forget: async () => void (d.saved = null),
  };
  return d;
}

let server: ReturnType<typeof fakeServer>;
let device: ReturnType<typeof fakeDevice>;
let attempts: Attempts;
let now: number;
const open = (): VaultSession =>
  createVaultSession({ kdf, random, newId: () => randomUUID(), now: () => now, remote: server.remote, device, attempts: { load: async () => attempts, save: async (a) => void (attempts = a) } });

beforeEach(() => {
  server = fakeServer();
  device = fakeDevice();
  attempts = { failures: 0, blockedUntil: null, masterAt: null };
  now = Date.parse('2026-12-31T12:00:00.000Z');
});

/** Cofre criado, e outra sessão (outro aparelho ou outra abertura) com o mesmo registro. */
async function created() {
  const session = open();
  session.setRecord(null);
  const kit = createKit(random);
  expect(await session.create(MASTER, kit)).toBe('ok');
  return { session, kit };
}
const reopen = () => {
  const s = open();
  s.setRecord(server.row);
  return s;
};
const asItem = (versions: NewVersion[], over: Partial<SealedItem> = {}): SealedItem => ({ id: versions[0]!.itemId, deletedAt: null, unsent: false, versions, ...over });
const login = { ...blankContent('login', '2026-01-01T00:00:00.000Z'), name: 'Banco', password: 'abc' };

describe('criar', () => {
  it('antes da primeira leitura não diz que não há cofre', () => {
    const s = open();
    expect(s.snapshot().state).toBe('loading');
    s.setRecord(null);
    expect(s.snapshot().state).toBe('none');
  });

  it('cria, abre, e a senha-mestra e o kit abrem em outra sessão', async () => {
    const { session, kit } = await created();
    expect(session.snapshot().state).toBe('open');
    expect(JSON.stringify(server.row)).not.toContain(kit.slice(0, 4) + kit.slice(5, 9));
    expect(await reopen().openWithMaster(` ${MASTER} `)).toEqual({ ok: true });
    expect(await reopen().openWithKit(kit.toLowerCase())).toEqual({ ok: true });
  });

  it('sem internet não cria nada; já existindo cofre, não cria outro', async () => {
    const s = open();
    s.setRecord(null);
    server.offline = true;
    expect(await s.create(MASTER, createKit(random))).toBe('offline');
    expect(s.snapshot().state).toBe('none');
    server.offline = false;
    await created();
    expect(await s.create(MASTER, createKit(random))).toBe('exists');
    // O que existe no servidor passa a ser o deste aparelho.
    expect(s.snapshot().state).toBe('locked');
    expect(server.writes).toBe(1);
  });

  it('servidor recusou: não diz que é falta de internet, e nada muda', async () => {
    const s = open();
    s.setRecord(null);
    server.refuses = true;
    expect(await s.create(MASTER, createKit(random))).toBe('refused');
    expect(s.snapshot().state).toBe('none');
    server.refuses = false;
    const { session, kit } = await created();
    server.refuses = true;
    expect(await session.changeMaster('nova senha comprida')).toBe('refused');
    expect(await session.replaceKit(createKit(random))).toBe('refused');
    server.refuses = false;
    expect(await reopen().openWithMaster(MASTER)).toEqual({ ok: true });
    expect(await reopen().openWithKit(kit)).toEqual({ ok: true });
  });

  it('dois aparelhos ao mesmo tempo: um cria, o outro recebe o que já existe', async () => {
    const [a, b] = [open(), open()];
    a.setRecord(null);
    b.setRecord(null);
    const results = await Promise.all([a.create(MASTER, createKit(random)), b.create('outra senha bem longa', createKit(random))]);
    expect(results.sort()).toEqual(['exists', 'ok']);
    expect(server.writes).toBe(1);
    expect([a.snapshot().state, b.snapshot().state].sort()).toEqual(['locked', 'open']);
  });

  it('recusa senha-mestra curta ou óbvia e kit inválido', async () => {
    const s = open();
    s.setRecord(null);
    await expect(s.create('curta', createKit(random))).rejects.toThrow(RangeError);
    await expect(s.create(MASTER, 'XXXX')).rejects.toThrow(RangeError);
    expect(server.writes).toBe(0);
  });
});

describe('abrir e trancar', () => {
  it('trancar solta a chave e o conteúdo', async () => {
    const { session } = await created();
    const v = session.sealVersion(null, login);
    expect(session.openItem(asItem([v]))?.password).toBe('abc');
    session.lock();
    expect(session.snapshot().state).toBe('locked');
    expect(session.openItem(asItem([v]))).toBeNull();
    expect(() => session.sealVersion(null, login)).toThrow();
  });

  it('trancou enquanto a senha era conferida: continua trancado', async () => {
    await created();
    const s = reopen();
    const opening = s.openWithMaster(MASTER);
    s.lock();
    expect(await opening).toEqual({ ok: false, reason: 'locked' });
    expect(s.snapshot().state).toBe('locked');
  });

  it('erros seguidos fazem esperar, sem nunca bloquear de vez; acertar zera', async () => {
    await created();
    const s = reopen();
    for (let i = 1; i <= 4; i++) expect(await s.openWithMaster('errada errada')).toEqual({ ok: false, reason: 'wrong' });
    expect(await s.openWithMaster('errada errada')).toEqual({ ok: false, reason: 'wait', ms: 30_000 });
    now += 10_000;
    expect(await s.openWithMaster(MASTER)).toEqual({ ok: false, reason: 'wait', ms: 20_000 });
    // Fechar e abrir o app não zera a espera.
    expect(await reopen().openWithMaster(MASTER)).toEqual({ ok: false, reason: 'wait', ms: 20_000 });
    for (const ms of [0, 300_000, 300_000, 300_000, 300_000, 300_000]) {
      now += 300_001;
      expect(await s.openWithMaster('errada errada')).toEqual(ms ? { ok: false, reason: 'wait', ms } : { ok: false, reason: 'wrong' });
    }
    now += 300_001;
    expect(await s.openWithMaster(MASTER)).toEqual({ ok: true });
    expect(attempts).toMatchObject({ failures: 0, blockedUntil: null });
  });

  it('o kit diz qual é o problema e não depende das esperas', async () => {
    const { kit } = await created();
    const s = reopen();
    attempts = { ...attempts, failures: 7, blockedUntil: now + 300_000 };
    expect(await s.openWithKit('ABCD')).toEqual({ ok: false, reason: 'length' });
    expect(await s.openWithKit(createKit(random))).toEqual({ ok: false, reason: 'wrong' });
    expect(await s.openWithKit(kit)).toEqual({ ok: true });
  });

  it('preenchimento: trancar com a digital na tela não entrega zeros, e a cópia some depois', async () => {
    const { session } = await created();
    let lent: Uint8Array | null = null;
    let during = false;
    const outcome = await session.lendKey({
      save: async (_, key) => {
        lent = key;
        session.lock();
        await Promise.resolve();
        during = key.some((b) => b !== 0);
        return 'ok';
      },
    });
    expect({ outcome, during }).toEqual({ outcome: 'ok', during: true });
    expect([...lent!].every((b) => b === 0)).toBe(true);
    await expect(session.lendKey({ save: async () => 'ok' })).rejects.toThrow();
  });

  it('digital: liga com o cofre aberto, abre depois; digital nova pede senha-mestra', async () => {
    const { session } = await created();
    expect(await session.enableBiometrics()).toBe('ok');
    const s = reopen();
    expect(await s.openWithBiometrics()).toEqual({ ok: true });
    s.lock();
    device.outcome = 'changed';
    expect(await s.openWithBiometrics()).toEqual({ ok: false, reason: 'changed' });
    expect(device.saved).toBeNull();
    device.outcome = 'cancel';
    expect(await s.openWithBiometrics()).toEqual({ ok: false, reason: 'cancel' });
  });

  it('cofre de formato mais novo abre só para leitura', async () => {
    const { session } = await created();
    const v = session.sealVersion(null, login);
    server.row = { ...server.row!, format: 2 };
    const s = reopen();
    await s.openWithMaster(MASTER);
    expect(s.snapshot()).toMatchObject({ state: 'open', readOnly: true });
    expect(s.openItem(asItem([v]))?.name).toBe('Banco');
    expect(() => s.sealVersion(null, login)).toThrow();
    expect(await s.changeMaster('nova senha comprida')).toBe('read_only');
  });
});

describe('trocar caminhos', () => {
  it('trocar a senha-mestra não mexe nas versões; a antiga deixa de abrir', async () => {
    const { session, kit } = await created();
    const v = session.sealVersion(null, login);
    expect(await session.changeMaster('nova senha comprida')).toBe('ok');
    expect(session.openItem(asItem([v]))?.password).toBe('abc');
    expect(await reopen().openWithMaster(MASTER)).toEqual({ ok: false, reason: 'wrong' });
    const s = reopen();
    expect(await s.openWithMaster('nova senha comprida')).toEqual({ ok: true });
    expect(s.openItem(asItem([v]))?.password).toBe('abc');
    expect(await reopen().openWithKit(kit)).toEqual({ ok: true });
  });

  it('kit novo: o antigo deixa de abrir', async () => {
    const { session, kit } = await created();
    const next = createKit(random);
    expect(await session.replaceKit(next)).toBe('ok');
    expect(await reopen().openWithKit(kit)).toEqual({ ok: false, reason: 'wrong' });
    expect(await reopen().openWithKit(next)).toEqual({ ok: true });
  });

  it('sem internet nada muda; se outro aparelho trocou antes, avisa e usa o registro novo', async () => {
    const { session } = await created();
    const other = reopen();
    await other.openWithMaster(MASTER);
    server.offline = true;
    expect(await session.changeMaster('nova senha comprida')).toBe('offline');
    server.offline = false;
    expect(await other.changeMaster('senha do outro aparelho')).toBe('ok');
    expect(await session.changeMaster('nova senha comprida')).toBe('changed_elsewhere');
    session.lock();
    expect(await session.openWithMaster('senha do outro aparelho')).toEqual({ ok: true });
  });

  it('resposta perdida: confere no servidor antes de dizer que nada mudou', async () => {
    const { session, kit } = await created();
    const next = createKit(random);
    server.lostAnswer = true;
    expect(await session.replaceKit(next)).toBe('ok');
    expect(await reopen().openWithKit(next)).toEqual({ ok: true });
    expect(await reopen().openWithKit(kit)).toEqual({ ok: false, reason: 'wrong' });
  });

  it('resposta perdida e sem internet para conferir: diz que não sabe; repetir resolve', async () => {
    const { session } = await created();
    const next = createKit(random);
    Object.assign(server, { lostAnswer: true, dropsAfter: true });
    expect(await session.replaceKit(next)).toBe('unsure');
    Object.assign(server, { lostAnswer: false, dropsAfter: false, offline: false });
    expect(await session.replaceKit(next)).toBe('ok');
    expect(await reopen().openWithKit(next)).toEqual({ ok: true });
  });

  it('a sincronização atrasada não traz de volta o registro antigo', async () => {
    const { session } = await created();
    const old = server.row;
    await session.changeMaster('nova senha comprida');
    session.setRecord(old);
    session.setRecord(null);
    session.lock();
    expect(await session.openWithMaster('nova senha comprida')).toEqual({ ok: true });
  });
});

describe('itens', () => {
  it('item adulterado aparece como ilegível e não derruba os outros', async () => {
    const { session } = await created();
    const good = session.sealVersion(null, login);
    const bad = { ...session.sealVersion(null, login), sealed: good.sealed };
    expect(session.openItem(asItem([bad]))).toBeNull();
    expect(session.openItem(asItem([good]))?.name).toBe('Banco');
  });

  it('editar cria versão do mesmo item, depois da atual; senha igual mantém a data da troca', async () => {
    const { session } = await created();
    const first = session.sealVersion(null, login);
    now -= 3_600_000;
    const second = session.sealVersion(asItem([first]), { ...login, name: 'Banco novo' });
    expect(second.itemId).toBe(first.itemId);
    expect(second.id).not.toBe(first.id);
    expect(second.createdAt > first.createdAt).toBe(true);
    expect(session.openItem(asItem([second, first]))).toEqual({ ...login, name: 'Banco novo' });
    expect(session.openVersion(asItem([second, first]), first)?.name).toBe('Banco');
  });

  it('versão de outro cofre não abre', async () => {
    const { session } = await created();
    const ids = { vaultId: randomUUID(), itemId: randomUUID(), versionId: randomUUID() };
    const sealed = sealItem(random(32), ids, login, random);
    expect(session.openItem(asItem([{ id: ids.versionId, itemId: ids.itemId, vaultId: ids.vaultId, sealed, createdAt: '2026-12-31T12:00:00.000Z' }]))).toBeNull();
  });
});

describe('lembrar a senha-mestra', () => {
  const DAY = 86_400_000;
  it('pede uma vez a cada 30 dias sem uso; "agora não" adia 7 dias', async () => {
    const { session } = await created();
    expect(await session.masterDue()).toBe(false);
    now += 31 * DAY;
    expect(await session.masterDue()).toBe(true);
    await session.snoozeMaster();
    expect(await session.masterDue()).toBe(false);
    now += 7 * DAY + 1;
    expect(await session.masterDue()).toBe(true);
    expect(await session.confirmMaster('errada errada')).toEqual({ ok: false, reason: 'wrong' });
    expect(session.snapshot().state).toBe('open');
    expect(await session.confirmMaster(MASTER)).toEqual({ ok: true });
    expect(await session.masterDue()).toBe(false);
  });
});
