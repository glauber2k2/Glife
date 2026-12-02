import { describe, expect, it } from 'vitest';

import { authenticateMcp, checkMcpClaims, resourceMetadata, unauthorized, type McpAuthConfig } from '../functions/mcp/auth.ts';

const PUBLIC = 'https://projeto.supabase.co';
const CLIENT = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';
const USER = '00000000-0000-4000-8000-00000000000a';
const cfg: McpAuthConfig = { publicUrl: PUBLIC, clientId: CLIENT, requireAal2: true };

const valid = () => ({
  sub: USER,
  role: 'authenticated',
  aud: 'authenticated',
  iss: `${PUBLIC}/auth/v1`,
  client_id: CLIENT,
  aal: 'aal2',
  exp: Math.floor(Date.now() / 1000) + 3600,
});

describe('checkMcpClaims', () => {
  it('token do cliente MCP com aal2: libera o dono', () => {
    expect(checkMcpClaims(valid(), cfg)).toEqual({ userId: USER });
  });

  it('aud em lista com "authenticated": aceita', () => {
    expect(checkMcpClaims({ ...valid(), aud: ['authenticated', 'outro'] }, cfg)).toEqual({ userId: USER });
  });

  it.each([
    ['sem client_id (sessão normal do app)', { client_id: undefined }],
    ['outro client_id', { client_id: '11111111-1111-4111-8111-111111111111' }],
    ['iss de outro projeto', { iss: 'https://outro.supabase.co/auth/v1' }],
    ['aud errado', { aud: 'anon' }],
    ['papel errado', { role: 'anon' }],
    ['expirado', { exp: Math.floor(Date.now() / 1000) - 1 }],
    ['sem exp', { exp: undefined }],
    ['sub não UUID', { sub: 'admin' }],
    ['aal1 exigindo aal2', { aal: 'aal1' }],
  ])('%s: recusa', (_name, over) => {
    expect(checkMcpClaims({ ...valid(), ...over }, cfg)).toBeNull();
  });

  it('aal1 quando o cliente MCP é confiável (Plano B): libera', () => {
    expect(checkMcpClaims({ ...valid(), aal: 'aal1' }, { ...cfg, requireAal2: false })).toEqual({ userId: USER });
  });

  it('sem claims: recusa', () => {
    expect(checkMcpClaims(null, cfg)).toBeNull();
  });
});

describe('authenticateMcp', () => {
  const req = (auth?: string) => new Request('https://x/mcp', { method: 'POST', headers: auth ? { Authorization: auth } : {} });

  it('Bearer válido: devolve dono e token', async () => {
    expect(await authenticateMcp(req('Bearer tok.en.x'), async () => valid(), cfg)).toEqual({ userId: USER, jwt: 'tok.en.x' });
  });

  it('sem cabeçalho, Basic ou verificação que lança: 401', async () => {
    expect(await authenticateMcp(req(), async () => valid(), cfg)).toEqual({ status: 401 });
    expect(await authenticateMcp(req('Basic abc'), async () => valid(), cfg)).toEqual({ status: 401 });
    expect(
      await authenticateMcp(req('Bearer x'), async () => {
        throw new Error('jwks');
      }, cfg),
    ).toEqual({ status: 401 });
  });
});

describe('desafio e metadados (RFC 9728)', () => {
  it('401 aponta os metadados do recurso', async () => {
    const r = unauthorized(cfg);
    expect(r.status).toBe(401);
    expect(r.headers.get('WWW-Authenticate')).toBe(
      `Bearer resource_metadata="${PUBLIC}/functions/v1/mcp/.well-known/oauth-protected-resource"`,
    );
    expect(await r.json()).toEqual({ error: 'unauthorized' });
  });

  it('metadados apontam o servidor de autorização do Supabase', async () => {
    const r = resourceMetadata(cfg);
    expect(r.headers.get('Content-Type')).toContain('application/json');
    expect(await r.json()).toEqual({
      resource: `${PUBLIC}/functions/v1/mcp`,
      authorization_servers: [`${PUBLIC}/auth/v1`],
      bearer_methods_supported: ['header'],
      scopes_supported: [],
    });
  });
});
