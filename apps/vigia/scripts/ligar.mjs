// `pnpm vigia:ligar`: liga o antipausa. Quem roda é o dono, no próprio computador (cria conta e guarda segredos).
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parseEnvFile } from '../../../supabase/scripts/env-file.mjs';
import { setup } from '../src/setup.ts';
import { watch } from '../src/watch.ts';

const root = join(import.meta.dirname, '..', '..', '..');
const read = (...path) => {
  const file = join(root, ...path);
  return existsSync(file) ? parseEnvFile(readFileSync(file, 'utf8')) : {};
};
const app = read('apps', 'app', '.env.local');
const cli = read('.env.supabase.local');

/** Pela entrada padrão: os valores não passam pela linha de comando nem por arquivo. */
const putSecrets = (secrets) =>
  new Promise((resolve, reject) => {
    const child = spawn('npx --yes wrangler@4 secret bulk --name glife-vigia', { shell: true, stdio: ['pipe', 'ignore', 'ignore'] });
    child.on('error', () => reject(new Error('segredos do vigia: o wrangler não abriu')));
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('segredos do vigia: o wrangler recusou (rode "npx wrangler login")'))));
    child.stdin.end(JSON.stringify(secrets));
  });

try {
  const result = await setup(
    {
      supabaseUrl: app.EXPO_PUBLIC_SUPABASE_URL ?? '',
      supabaseKey: app.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
      powersyncUrl: app.EXPO_PUBLIC_POWERSYNC_URL ?? '',
      accessToken: cli.SUPABASE_ACCESS_TOKEN ?? '',
    },
    { fetch, putSecrets, watch, log: (line) => console.log(line), password: () => `${randomBytes(32).toString('base64url')}aA1!` },
  );
  console.log(`Teste: Supabase ${result.supabase ? 'ok' : 'falhou'}, PowerSync ${result.powersync ? 'ok' : 'falhou'}.`);
  for (const p of result.problems) console.log(`- ${p}`);
  process.exitCode = result.problems.length ? 1 : 0;
} catch (e) {
  console.error(e instanceof Error ? e.message : 'Erro inesperado.');
  process.exitCode = 1;
}
