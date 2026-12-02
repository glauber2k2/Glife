// Consentimento OAuth sobre o servidor OAuth 2.1 do Supabase Auth (conector MCP do Claude). O SDK nunca redireciona
// sozinho: quem segue o retorno é a tela, depois da decisão do dono.
import { AuthError, type OAuthConsentService } from '@glife/domain/auth';
import type { SupabaseClient } from '@supabase/supabase-js';

function unwrap<T>(res: { data: T | null; error: unknown }): T {
  if (res.error || res.data === null) throw new AuthError('unknown', { cause: res.error });
  return res.data;
}

export function createSupabaseOAuthConsent(supabase: SupabaseClient): OAuthConsentService {
  const oauth = supabase.auth.oauth;
  return {
    async details(authorizationId) {
      const data = unwrap(await oauth.getAuthorizationDetails(authorizationId));
      if (!('authorization_id' in data)) return { kind: 'done', redirectUrl: data.redirect_url };
      return {
        kind: 'ask',
        request: { authorizationId: data.authorization_id, clientName: data.client.name, redirectUri: data.redirect_uri, scope: data.scope },
      };
    },
    async approve(authorizationId) {
      return unwrap(await oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })).redirect_url;
    },
    async deny(authorizationId) {
      return unwrap(await oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true })).redirect_url;
    },
    async grants() {
      return unwrap(await oauth.listGrants()).map((g) => ({ clientId: g.client.id, clientName: g.client.name, createdAt: g.granted_at }));
    },
    async revoke(clientId) {
      unwrap(await oauth.revokeGrant({ clientId }));
    },
  };
}
