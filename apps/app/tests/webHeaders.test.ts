import { describe, expect, it } from 'vitest';

import { webHeaders } from '../scripts/web-headers.mjs';

const env = { EXPO_PUBLIC_SUPABASE_URL: 'https://projeto.supabase.co', EXPO_PUBLIC_POWERSYNC_URL: 'https://inst.powersync.journeyapps.com/' };
const rule = (name: string) => new RegExp(`${name} ([^;\\n]*)`).exec(webHeaders(env))![1]!.split(' ');

describe('política de segurança do site', () => {
  it('só conversa com os servidores do Glife e as fontes da Bíblia e do CDI', () => {
    expect(rule('connect-src')).toEqual([
      "'self'", 'blob:', 'data:',
      'https://projeto.supabase.co', 'wss://projeto.supabase.co', 'https://inst.powersync.journeyapps.com', 'wss://inst.powersync.journeyapps.com',
      'https://*.r2.cloudflarestorage.com', 'https://bkjfiel.com.br', 'https://abibliadigital.api.br', 'https://bolls.life', 'https://api.bcb.gov.br',
    ]);
  });

  it('só roda código do próprio site, sem eval, e ninguém o põe numa moldura', () => {
    expect(rule('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
    expect(rule('default-src')).toEqual(["'none'"]);
    expect(rule('frame-ancestors')).toEqual(["'none'"]);
  });

  it('sem os endereços do servidor a publicação para, em vez de sair quebrada', () => {
    expect(() => webHeaders({})).toThrow('EXPO_PUBLIC_SUPABASE_URL');
  });
});
