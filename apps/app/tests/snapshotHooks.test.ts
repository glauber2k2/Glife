import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { expect, it } from 'vitest';

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

// O React Compiler não reconhece `x.use()` como hook: guarda o resultado, pula a chamada seguinte e a tela congela.
it('retrato de feature é lido por um hook com nome (const useX = x.use), nunca por x.use()', () => {
  const src = join(import.meta.dirname, '../src');
  expect(files(src).filter((f) => /\w\.use\(\)/.test(readFileSync(f, 'utf8')))).toEqual([]);
});
