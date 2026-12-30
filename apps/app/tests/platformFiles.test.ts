// O Metro procura extensão por extensão: `x.ts` ganha de `x.native.tsx`, e o Android fica com a versão da web sem aviso.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('arquivo de plataforma tem a mesma extensão do arquivo comum', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).map((f) => join('src', f));
  const wrong = files.filter((f) => {
    const m = /^(.*)\.(native|android|ios|web)\.(tsx?)$/.exec(f);
    return m && existsSync(`${m[1]}.${m[3] === 'ts' ? 'tsx' : 'ts'}`);
  });
  expect(wrong).toEqual([]);
});
