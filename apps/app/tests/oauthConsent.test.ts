import type { OAuthConsentService, OAuthDetails } from '@glife/domain/auth';
import { describe, expect, it, vi } from 'vitest';

import {
  CONSENT_ACCESS_TEXT,
  CONSENT_EXPIRED_TEXT,
  consentEntry,
  createPendingConsent,
  isConsentPath,
  decideConsent,
  loadConsent,
  resumeTarget,
} from '@/features/auth/data/consentFlow';
import { createSupabaseOAuthConsent } from '@/features/auth/data/supabaseOAuthConsent';

const ID = 'Ab3_-9xYz0Ab3_-9xYz0Ab3_-9xYz012';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

function fakeService(details: OAuthDetails | Error): OAuthConsentService {
  return {
    details: vi.fn(async () => {
      if (details instanceof Error) throw details;
      return details;
    }),
    approve: vi.fn(async () => 'https://claude.ai/api/mcp/auth_callback?code=c&state=s'),
    deny: vi.fn(async () => 'https://claude.ai/api/mcp/auth_callback?error=access_denied'),
    grants: vi.fn(async () => []),
    revoke: vi.fn(async () => undefined),
  };
}

describe('consentEntry', () => {
  it('sem id válido: inválido', () => {
    expect(consentEntry('ready', undefined)).toEqual({ kind: 'invalid' });
    expect(consentEntry('ready', 'x/../y')).toEqual({ kind: 'invalid' });
  });

  it('deslogado: vai para Entrar guardando o id', () => {
    expect(consentEntry('signed_out', ID)).toEqual({ kind: 'login', to: '/entrar', id: ID });
  });

  it('sessão indisponível: usa a recuperação em Entrar e só retoma o consentimento quando pronta', () => {
    const pending = createPendingConsent(memoryStorage());
    pending.save(ID);
    expect(consentEntry('unavailable', ID)).toEqual({ kind: 'login', to: '/entrar', id: ID });
    expect(resumeTarget('unavailable', pending)).toBeNull();
    expect(pending.has()).toBe(true);
    expect(resumeTarget('ready', pending)).toBe(`/oauth/consent?authorization_id=${ID}`);
  });

  it('falta o MFA: vai para a Verificação guardando o id', () => {
    expect(consentEntry('verify_mfa', ID)).toEqual({ kind: 'login', to: '/verificacao', id: ID });
    expect(consentEntry('enroll_mfa', ID)).toEqual({ kind: 'login', to: '/verificacao', id: ID });
  });

  it('sessão pronta: carrega o pedido', () => {
    expect(consentEntry('ready', ID)).toEqual({ kind: 'load', id: ID });
  });
});

describe('loadConsent', () => {
  it('já consentido: segue o retorno sem perguntar', async () => {
    const s = fakeService({ kind: 'done', redirectUrl: 'https://claude.ai/cb?code=1' });
    expect(await loadConsent(s, ID)).toEqual({ kind: 'redirect', url: 'https://claude.ai/cb?code=1' });
  });

  it('pedido novo: mostra o nome do app', async () => {
    const s = fakeService({ kind: 'ask', request: { authorizationId: ID, clientName: 'Claude', redirectUri: 'https://claude.ai/cb', scope: '' } });
    expect(await loadConsent(s, ID)).toEqual({ kind: 'ask', clientName: 'Claude' });
  });

  it('pedido expirado ou usado: erro com o motivo', async () => {
    const s = fakeService(new Error('expired'));
    expect(await loadConsent(s, ID)).toEqual({ kind: 'error', message: CONSENT_EXPIRED_TEXT });
  });

  it('texto fixo do que o app poderá fazer', () => {
    expect(CONSENT_ACCESS_TEXT).toBe('Ver, criar, editar e excluir seus eventos e lembretes');
  });
});

describe('decideConsent', () => {
  it('Permitir aprova e devolve o retorno', async () => {
    const s = fakeService({ kind: 'done', redirectUrl: '' });
    expect(await decideConsent(s, ID, true)).toEqual({ kind: 'redirect', url: 'https://claude.ai/api/mcp/auth_callback?code=c&state=s' });
    expect(s.approve).toHaveBeenCalledWith(ID);
  });

  it('Negar recusa e devolve o retorno com erro', async () => {
    const s = fakeService({ kind: 'done', redirectUrl: '' });
    expect(await decideConsent(s, ID, false)).toEqual({ kind: 'redirect', url: 'https://claude.ai/api/mcp/auth_callback?error=access_denied' });
    expect(s.deny).toHaveBeenCalledWith(ID);
  });

  it('falha ao aprovar: erro com o motivo', async () => {
    const s = fakeService({ kind: 'done', redirectUrl: '' });
    (s.approve as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('x'));
    expect(await decideConsent(s, ID, true)).toEqual({ kind: 'error', message: CONSENT_EXPIRED_TEXT });
  });
});

describe('pedido pendente (volta depois do login)', () => {
  it('guarda e devolve uma vez só', () => {
    const p = createPendingConsent(memoryStorage());
    p.save(ID);
    expect(p.take()).toBe(ID);
    expect(p.take()).toBeNull();
  });

  it('has() avisa que há autorização esperando, sem consumir', () => {
    const p = createPendingConsent(memoryStorage());
    expect(p.has()).toBe(false);
    p.save(ID);
    expect(p.has()).toBe(true);
    expect(p.take()).toBe(ID);
    expect(p.has()).toBe(false);
  });

  it('sem armazenamento (nativo): nada a guardar', () => {
    const p = createPendingConsent(null);
    p.save(ID);
    expect(p.take()).toBeNull();
  });

  it('valor adulterado no armazenamento: ignorado', () => {
    const storage = memoryStorage();
    storage.setItem('glife.oauth.pending', '../../x');
    expect(createPendingConsent(storage).take()).toBeNull();
  });

  it('sessão pronta com pendente: volta para a mesma autorização', () => {
    const p = createPendingConsent(memoryStorage());
    p.save(ID);
    expect(resumeTarget('ready', p)).toBe(`/oauth/consent?authorization_id=${ID}`);
    expect(resumeTarget('ready', p)).toBeNull();
  });

  it('ainda sem MFA: não consome o pendente', () => {
    const p = createPendingConsent(memoryStorage());
    p.save(ID);
    expect(resumeTarget('verify_mfa', p)).toBeNull();
    expect(p.take()).toBe(ID);
  });
});

describe('createSupabaseOAuthConsent', () => {
  function client(over: Record<string, unknown> = {}) {
    const oauth = {
      getAuthorizationDetails: vi.fn(async () => ({
        data: { authorization_id: ID, redirect_uri: 'https://claude.ai/cb', client: { id: 'c1', name: 'Claude', uri: '', logo_uri: '' }, user: { id: 'u', email: 'e' }, scope: 'openid' },
        error: null,
      })),
      approveAuthorization: vi.fn(async () => ({ data: { redirect_url: 'https://claude.ai/cb?code=1' }, error: null })),
      denyAuthorization: vi.fn(async () => ({ data: { redirect_url: 'https://claude.ai/cb?error=access_denied' }, error: null })),
      listGrants: vi.fn(async () => ({ data: [{ client: { id: 'c1', name: 'Claude', uri: '', logo_uri: '' }, scopes: [], granted_at: '2026-12-02T10:00:00Z' }], error: null })),
      revokeGrant: vi.fn(async () => ({ data: {}, error: null })),
      ...over,
    };
    return { oauth, supabase: { auth: { oauth } } as never };
  }

  it('pedido novo vira "ask" com o nome do cliente', async () => {
    const { supabase } = client();
    expect(await createSupabaseOAuthConsent(supabase).details(ID)).toEqual({
      kind: 'ask',
      request: { authorizationId: ID, clientName: 'Claude', redirectUri: 'https://claude.ai/cb', scope: 'openid' },
    });
  });

  it('resposta só com redirect_url vira "done"', async () => {
    const { supabase } = client({ getAuthorizationDetails: vi.fn(async () => ({ data: { redirect_url: 'https://claude.ai/cb?code=2' }, error: null })) });
    expect(await createSupabaseOAuthConsent(supabase).details(ID)).toEqual({ kind: 'done', redirectUrl: 'https://claude.ai/cb?code=2' });
  });

  it('aprovar não deixa o SDK redirecionar sozinho', async () => {
    const { supabase, oauth } = client();
    expect(await createSupabaseOAuthConsent(supabase).approve(ID)).toBe('https://claude.ai/cb?code=1');
    expect(oauth.approveAuthorization).toHaveBeenCalledWith(ID, { skipBrowserRedirect: true });
  });

  it('negar não deixa o SDK redirecionar sozinho', async () => {
    const { supabase, oauth } = client();
    await createSupabaseOAuthConsent(supabase).deny(ID);
    expect(oauth.denyAuthorization).toHaveBeenCalledWith(ID, { skipBrowserRedirect: true });
  });

  it('lista conexões e revoga pelo client id', async () => {
    const { supabase, oauth } = client();
    const svc = createSupabaseOAuthConsent(supabase);
    expect(await svc.grants()).toEqual([{ clientId: 'c1', clientName: 'Claude', createdAt: '2026-12-02T10:00:00Z' }]);
    await svc.revoke('c1');
    expect(oauth.revokeGrant).toHaveBeenCalledWith({ clientId: 'c1' });
  });

  it('erro do SDK vira exceção', async () => {
    const { supabase } = client({ getAuthorizationDetails: vi.fn(async () => ({ data: null, error: { message: 'not found' } })) });
    await expect(createSupabaseOAuthConsent(supabase).details(ID)).rejects.toThrow();
  });
});

describe('isConsentPath (a autorização não baixa dados nem espera o primeiro sync)', () => {
  it('reconhece só a rota de autorização', () => {
    expect(isConsentPath('/oauth/consent')).toBe(true);
    expect(isConsentPath('/oauth/consent/')).toBe(true);
    expect(isConsentPath('/')).toBe(false);
    expect(isConsentPath('/oauth/consentimento')).toBe(false);
    expect(isConsentPath(null)).toBe(false);
  });
});
