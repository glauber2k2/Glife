import { createCipheriv, pbkdf2Sync } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { ImportError, appPackage, blankContent, fileKind, importPlan, openSpass, readCsv, toCsv, type ItemContent } from '../index.ts';

const NOW = new Date('2027-01-01T12:00:00.000Z');
const b = (s: string) => Buffer.from(s).toString('base64');
const login = (p: Partial<ItemContent>): ItemContent => ({ ...blankContent('login', NOW.toISOString()), ...p });
const problem = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof ImportError ? e.problem : e;
  }
  return 'nenhum';
};

const pbkdf2 = async (password: Uint8Array, salt: Uint8Array, iterations: number, size: number) => new Uint8Array(pbkdf2Sync(password, salt, iterations, size, 'sha256'));
const encrypt = (text: string, password: string) => {
  const salt = Buffer.alloc(20, 7);
  const iv = Buffer.alloc(16, 9);
  const cipher = createCipheriv('aes-256-cbc', pbkdf2Sync(password, salt, 70_000, 32, 'sha256'), iv);
  return Buffer.concat([salt, iv, cipher.update(text, 'utf8'), cipher.final()]).toString('base64');
};
const HEAD = '_id;origin_url;username_value;password_value;modified_time;title;app_name;package_name;credential_memo;otp';
const row = (...cells: string[]) => cells.map(b).join(';');
const NULL = '&&&NULL&&&';
const spass = (rows: string[], rest = '') => `34\ntrue;true;false;true\nfalse\nnext_table\n${HEAD}\n${rows.join('\n')}\nnext_table\n${rest}`;

describe('arquivo do Samsung Pass', () => {
  it('abre com a senha do arquivo e traz site, app, anotação e data da senha', async () => {
    const text = encrypt(
      spass([
        row('1', 'https://www.lojaipe.example/entrar', 'ana', 'açaí;1\n2', '1735732800000', 'Loja Ipê', NULL, NULL, 'pergunta: gato', NULL),
        row('2', 'android://abc==@com.banco.app/', 'ana', 's2', '0', '', 'Banco', 'com.banco.app', NULL, 'JBSWY3DP'),
      ]),
      'Senha çom acento',
    );
    expect(fileKind(text)).toBe('spass');
    const { items, left, noPassword, broken } = await openSpass(text, 'Senha çom acento', pbkdf2, NOW);
    expect({ left, noPassword, broken }).toEqual({ left: 0, noPassword: 0, broken: 0 });
    expect(items).toEqual([
      login({ name: 'Loja Ipê', username: 'ana', password: 'açaí;1\n2', sites: ['lojaipe.example'], notes: 'pergunta: gato', passwordChangedAt: '2025-01-01T12:00:00.000Z' }),
      login({ name: 'Banco', username: 'ana', password: 's2', apps: ['com.banco.app'], notes: 'Chave do código de verificação: JBSWY3DP' }),
    ]);
  });

  it('conta o que não vem: cartões, sites sem senha e linhas estragadas. Notas vêm', async () => {
    const text = encrypt(
      spass([row('1', 'https://a.example', NULL, NULL, '0', '', NULL, NULL, NULL, NULL), 'torta;demais'], `_id;card_number_encrypted\n${row('1', 'x')}\nnext_table\n_id;note_title;note_detail;date_modified\n${row('1', 'Portão', 'fecha às 22h', '0')}\n`),
      'x',
    );
    const found = await openSpass(text, 'x', pbkdf2, NOW);
    expect(found).toMatchObject({ left: 1, noPassword: 1, broken: 1 });
    expect(found.items).toEqual([{ ...blankContent('note', NOW.toISOString()), name: 'Portão', notes: 'fecha às 22h' }]);
  });

  it('diz se a senha está errada e se o arquivo está incompleto', async () => {
    const text = encrypt(spass([row('1', 'a.example', 'a', 'b', '0', 'A', '', '', '', '')]), 'certa');
    await expect(openSpass(text, 'errada', pbkdf2, NOW)).rejects.toMatchObject({ problem: 'password' });
    await expect(openSpass(text.slice(0, 90), 'certa', pbkdf2, NOW)).rejects.toMatchObject({ problem: 'damaged' });
  });
});

describe('planilha (CSV)', () => {
  it('lê a do Google, com aspas, vírgulas e quebras dentro da senha', () => {
    const text = '\uFEFFname,url,username,password,note\r\nwww.lojaipe.com.br,https://www.lojaipe.com.br/conta,ana,"a""b,\nc ",\r\nLuz,https://luz.example/,,segredo,conta 12\r\n';
    expect(fileKind(text)).toBe('csv');
    expect(readCsv(text, NOW).items).toEqual([
      login({ name: 'Lojaipe', username: 'ana', password: 'a"b,\nc ', sites: ['lojaipe.com.br'] }),
      login({ name: 'Luz', password: 'segredo', sites: ['luz.example'], notes: 'conta 12' }),
    ]);
  });

  it('lê a do Bitwarden: dois sites, favorita, código e nota; cartão fica de fora e é contado', () => {
    const text = [
      'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp',
      ',1,login,Correio,,cor: azul,0,"https://correio.example,androidapp://com.correio",ana,s1,otpauth://x',
      ',,note,Cofre de casa,12-34,,0,,,,',
      ',,card,Cartão,,,0,,,,',
    ].join('\n');
    const { items, left } = readCsv(text, NOW);
    expect(left).toBe(1);
    expect(items).toEqual([
      login({ name: 'Correio', username: 'ana', password: 's1', sites: ['correio.example'], apps: ['com.correio'], favorite: true, notes: 'cor: azul\nChave do código de verificação: otpauth://x' }),
      { ...blankContent('note', NOW.toISOString()), name: 'Cofre de casa', notes: '12-34' },
    ]);
  });

  it('aceita ponto e vírgula e cabeçalho em português', () => {
    expect(readCsv('Título;Site;Usuário;Senha\nLuz;luz.example;ana;s;extra', NOW)).toMatchObject({ items: [], broken: 1 });
    expect(readCsv('Título;Site;Usuário;Senha\nLuz;luz.example;ana;s', NOW).items).toEqual([login({ name: 'Luz', username: 'ana', password: 's', sites: ['luz.example'] })]);
  });

  it('junta a mesma conta repetida em sites diferentes', () => {
    const text = 'name,url,username,password\nG,https://a.example,ana,s\nG,https://b.example,ana,s\nG,https://a.example,ana,outra';
    expect(readCsv(text, NOW).items.map((i) => [i.password, i.sites])).toEqual([['s', ['a.example', 'b.example']], ['outra', ['a.example']]]);
  });

  it('recusa o que não dá para trazer inteiro', () => {
    expect(problem(() => readCsv('nome,valor\na,b', NOW))).toBe('unknown');
    expect(problem(() => readCsv('name,url,username,password\nA,a.example,a,sen\uFFFDa', NOW))).toBe('encoding');
    expect(problem(() => readCsv('name,url,username,password\n', NOW))).toBe('empty');
    expect(problem(() => readCsv('name,url,username,password\nA,a.example,a,"aberta', NOW))).toBe('damaged');
    expect(readCsv(`name,url,username,password\nA,a.example,a,${'x'.repeat(2001)}`, NOW)).toMatchObject({ items: [], broken: 1 });
    expect(fileKind('oi')).toBeNull();
    expect(fileKind('{"type":"glifecofre","format":1}')).toBe('backup');
  });
});

describe('conferir antes de importar', () => {
  const here = [
    { id: '1', content: login({ name: 'Loja', username: 'Ana@x.example', password: 's', sites: ['loja.example'] }) },
    { id: '2', content: null },
    { id: '3', content: { ...blankContent('note', ''), name: 'Portão', notes: '22h' } },
  ];
  const state = (p: Partial<ItemContent>) => importPlan([login(p)], here)[0]!.state;

  it('separa nova, diferente e igual', () => {
    expect(state({ name: 'Outro nome', username: 'ana@x.example', password: 's', sites: ['loja.example'] })).toBe('same');
    expect(state({ username: 'ana@x.example', password: 'z', sites: ['loja.example'] })).toBe('different');
    expect(state({ username: 'bia', password: 's', sites: ['loja.example'] })).toBe('new');
    expect(state({ name: 'loja', username: 'ana@x.example', password: 's', sites: ['loja2.example'] })).toBe('new');
  });

  it('igual com anotação que o cofre não tem não se perde: conta como diferente', () => {
    expect(state({ username: 'ana@x.example', password: 's', sites: ['loja.example'], notes: 'pin 12' })).toBe('different');
  });

  it('notas: igual só com o mesmo texto', () => {
    const note = { ...blankContent('note', ''), name: 'Portão', notes: '22h' };
    expect(importPlan([note, { ...note, notes: '23h' }], here).map((r) => r.state)).toEqual(['same', 'different']);
  });
});

describe('exportar planilha', () => {
  it('volta igual ao ser lida de novo', () => {
    const items = [
      login({ name: 'Loja, a "boa"', username: 'ana', password: '=1+1,"\n ', sites: ['a.example', 'b.example'], apps: ['com.loja'], notes: 'x\ny' }),
      login({ name: 'Sem site', password: 's' }),
      { ...blankContent('note', NOW.toISOString()), name: 'Nota', notes: 'texto' },
    ];
    const text = toCsv(items);
    expect(text.split('\r\n')[0]).toBe('name,url,username,password,note');
    expect(readCsv(text, NOW).items).toEqual(items);
  });
});

describe('app ligado pelo preenchimento (pacote#assinatura)', () => {
  const linked = login({ name: 'Banco', username: 'ana', password: 's1', apps: ['com.banco#ab12'] });
  it('é o mesmo app que o pacote sozinho, e o arquivo exportado leva só o pacote', () => {
    expect(appPackage('com.banco#ab12')).toBe('com.banco');
    expect(importPlan([login({ name: 'Outro nome', username: 'ana', password: 's1', apps: ['com.banco'] })], [{ id: 'a', content: linked, trashed: false } as never])[0]!.state).toBe('same');
    const csv = toCsv([linked]);
    expect(csv).toContain('android://com.banco/');
    expect(csv).not.toContain('ab12');
  });
});
