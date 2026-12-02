// Autenticação da função `mcp`: só aceita o token OAuth emitido pelo Supabase Auth deste projeto para o cliente do
// conector (Claude). A sessão normal do app (sem `client_id`) não entra aqui. `verify` checa assinatura e validade
// (getClaims); o resto é conferido abaixo. `requireAal2` de `_shared/auth.ts` continua valendo para as outras funções.
import type { VerifyJwt } from '../_shared/auth.ts';

export interface McpAuthConfig {
  /** URL pública do projeto, sem barra no fim (ex.: https://<ref>.supabase.co). */
  publicUrl: string;
  /** client id do conector cadastrado em Authentication → OAuth Apps. */
  clientId: string;
  /** true: exige aal2 no token; false só se a política "MFA ou cliente MCP confiável" estiver publicada. */
  requireAal2: boolean;
}

export type McpAuth = { userId: string; jwt: string } | { status: 401 };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function checkMcpClaims(claims: Record<string, unknown> | null, cfg: McpAuthConfig): { userId: string } | null {
  if (!claims) return null;
  const { sub, role, aud, iss, client_id, exp, aal } = claims;
  if (typeof sub !== 'string' || !UUID.test(sub)) return null;
  if (role !== 'authenticated') return null;
  if (!(aud === 'authenticated' || (Array.isArray(aud) && aud.includes('authenticated')))) return null;
  if (iss !== `${cfg.publicUrl}/auth/v1`) return null;
  if (client_id !== cfg.clientId) return null;
  if (typeof exp !== 'number' || exp * 1000 <= Date.now()) return null;
  if (cfg.requireAal2 && aal !== 'aal2') return null;
  return { userId: sub };
}

export async function authenticateMcp(req: Request, verify: VerifyJwt, cfg: McpAuthConfig): Promise<McpAuth> {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get('Authorization') ?? '');
  if (!match) return { status: 401 };
  let claims: Record<string, unknown> | null = null;
  try {
    claims = await verify(match[1]!);
  } catch {
    claims = null;
  }
  const ok = checkMcpClaims(claims, cfg);
  return ok ? { userId: ok.userId, jwt: match[1]! } : { status: 401 };
}

const metadataUrl = (cfg: McpAuthConfig) => `${cfg.publicUrl}/functions/v1/mcp/.well-known/oauth-protected-resource`;

export function unauthorized(cfg: McpAuthConfig): Response {
  return new Response(JSON.stringify({ error: 'unauthorized' }), {
    status: 401,
    headers: {
      'Content-Type': 'application/json',
      'WWW-Authenticate': `Bearer resource_metadata="${metadataUrl(cfg)}"`,
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Expose-Headers': 'WWW-Authenticate',
    },
  });
}

export function resourceMetadata(cfg: McpAuthConfig): Response {
  const body = {
    resource: `${cfg.publicUrl}/functions/v1/mcp`,
    authorization_servers: [`${cfg.publicUrl}/auth/v1`],
    bearer_methods_supported: ['header'],
    scopes_supported: [],
  };
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}
