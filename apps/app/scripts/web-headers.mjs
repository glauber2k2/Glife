// Política de segurança do site, gravada em dist/_headers (Cloudflare) no fim do `pnpm build:web`. Os endereços do servidor
// vêm do ambiente: o repositório é público.
import { existsSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Chamados direto pelo navegador: fotos (links assinados), textos da Bíblia e CDI. */
const SOURCES = ['https://*.r2.cloudflarestorage.com', 'https://bkjfiel.com.br', 'https://abibliadigital.api.br', 'https://bolls.life', 'https://api.bcb.gov.br'];

export function webHeaders(env) {
  const servers = ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_POWERSYNC_URL'].flatMap((name) => {
    if (!env[name]?.startsWith('https://')) throw new Error(`Falta ${name}: sem ele o site não conversa com o servidor.`);
    const { host } = new URL(env[name]);
    return [`https://${host}`, `wss://${host}`];
  });
  const csp = [
    "default-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self' blob:",
    // O React Native Web escreve os estilos na página.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob: https://*.r2.cloudflarestorage.com",
    "media-src 'self' data: blob:",
    `connect-src 'self' blob: data: ${[...servers, ...SOURCES].join(' ')}`,
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  return ['/*', `  Content-Security-Policy: ${csp}`, '  X-Content-Type-Options: nosniff', '  Referrer-Policy: no-referrer', ''].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const local = new URL('../.env.local', import.meta.url);
  if (existsSync(local)) process.loadEnvFile(local);
  writeFileSync(new URL('../dist/_headers', import.meta.url), webHeaders(process.env));
}
