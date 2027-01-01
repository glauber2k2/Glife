// O cofre não aparece em mais lugar nenhum: busca, IA, conector (MCP), widgets, vínculos e avisos não o conhecem.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../../..');
const files = (dir: string) =>
  readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(tsx?|mjs|kt)$/.test(f.name))
    .map((f) => relative(root, join(f.parentPath, f.name)).split(sep).join('/'));
const read = (file: string) => readFileSync(join(root, file), 'utf8');

const HOME = 'apps/app/src/features/vault/';
const RULES = 'packages/domain/src/vault/';
const everywhere = ['apps/app/src', 'packages/domain/src', 'supabase/functions', 'apps/vigia/src'].flatMap(files).map((file) => ({ file, text: read(file) }));

describe('o cofre fica dentro do cofre', () => {
  it('só a raiz, os Ajustes e as rotas de Senhas falam com ele', () => {
    const knows = /features\/vault|domain\/vault|vault_(items|versions|unsent)|['"`]vaults['"`]|vault-device|vault-autofill/;
    const others = everywhere.filter(({ file: f, text }) => !f.startsWith(HOME) && !f.startsWith(RULES) && knows.test(text)).map((e) => e.file);
    expect(others.filter((f) => !f.startsWith('apps/app/src/app/senhas/')).sort()).toEqual(['apps/app/src/app/_layout.tsx', 'apps/app/src/app/ajustes.tsx']);
  });

  it('não escreve em log, não chama a internet por conta própria e não cria endereço glife://', () => {
    const inside = [...files(HOME), ...files(RULES), ...files('apps/app/modules/vault-device'), ...files('apps/app/modules/vault-autofill')].filter((f) => !f.includes('__tests__'));
    expect(inside.length).toBeGreaterThan(30);
    for (const f of inside) expect(read(f), f).not.toMatch(/console\.|Log\.[a-z]\(|println|[^.\w]fetch\((?!\):)|glife:\/\//);
  });

  it('as rotas levam só o id do item', () => {
    const routes = files(HOME).flatMap((f) => [...read(f).matchAll(/params: \{([^}]*)\}/g)].map((m) => m[1]!.trim()));
    for (const r of routes) expect(r).toMatch(/^(id(: [\w.!]+)?|trocar: '1'|tipo: 'nota')$/);
  });
});
