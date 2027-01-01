// Nova senha: o que é gravado a partir do que foi digitado, e em que campo o erro aparece.
import { blankContent, type ItemContent } from '@glife/domain/vault';
import { describe, expect, it } from 'vitest';

import { hasChanges, readForm } from '../src/features/vault/data/vaultForm';

const form = (over: Partial<ItemContent> = {}): ItemContent => ({ ...blankContent('login', '2027-01-01T00:00:00.000Z'), password: 'x', ...over });
const ok = (f: ItemContent, needs = true) => {
  const r = readForm(f, needs);
  if (!r.ok) throw new Error(r.message);
  return r.content;
};

describe('ler o formulário', () => {
  it('limpa o endereço, tira repetidos e usa o nome do site quando falta', () => {
    expect(ok(form({ sites: ['https://www.Loja.example/a', 'loja.example', ''] }))).toMatchObject({ name: 'Loja', sites: ['loja.example'] });
    expect(ok(form({ name: ' Minha ', username: ' ana ', sites: ['loja.example'] }))).toMatchObject({ name: 'Minha', username: 'ana' });
  });

  it('nome de app no lugar do site vira o nome, sem erro', () => {
    expect(ok(form({ sites: ['Banco Aurora'] }))).toMatchObject({ name: 'Banco Aurora', sites: [] });
    expect(ok(form({ name: 'Banco Aurora', sites: ['Banco Aurora'] }))).toMatchObject({ name: 'Banco Aurora', sites: [] });
  });

  it('diz em que campo está o problema', () => {
    expect(readForm(form(), true)).toMatchObject({ ok: false, field: 'site' });
    expect(readForm(form({ name: 'Loja', sites: ['duas palavras'] }), true)).toMatchObject({ ok: false, field: 'site' });
    expect(readForm(form({ name: 'Loja', sites: ['loja.example', 'duas palavras'] }), true)).toMatchObject({ ok: false, field: 'sites' });
    expect(readForm(form({ name: 'Loja', password: '' }), true)).toMatchObject({ ok: false, field: 'password' });
  });

  it('item antigo sem senha ainda pode ser editado; nota só precisa de nome', () => {
    expect(ok(form({ name: 'Loja', password: '' }), false).password).toBe('');
    expect(readForm({ ...form({ password: '' }), kind: 'note' }, false)).toMatchObject({ ok: false, field: 'name' });
  });

  it('a senha é gravada como foi digitada, com espaços', () => {
    expect(ok(form({ name: 'A', password: ' a b ' })).password).toBe(' a b ');
  });
});

describe('há algo a perder?', () => {
  it('a senha sorteada sozinha não conta; qualquer coisa digitada conta', () => {
    const start = form({ password: '' });
    expect(hasChanges(start, { ...start, password: 'sorteada', sites: [''] }, true)).toBe(false);
    expect(hasChanges(start, { ...start, password: 'minha' }, false)).toBe(true);
    expect(hasChanges(start, { ...start, username: 'ana', password: 'sorteada' }, true)).toBe(true);
    expect(hasChanges(start, { ...start, favorite: true, password: 'sorteada' }, true)).toBe(true);
  });
});
