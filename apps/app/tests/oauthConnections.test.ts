import type { OAuthConsentService, OAuthGrant } from '@glife/domain/auth';
import { describe, expect, it, vi } from 'vitest';

import { CONNECTIONS_EMPTY_TEXT, connectedLabel, revokeConnection, revokeQuestion } from '@/features/auth/data/connections';

const grant: OAuthGrant = { clientId: 'c1', clientName: 'Claude', createdAt: '2026-12-02T10:00:00Z' };

function service(fail = false): OAuthConsentService {
  return {
    details: vi.fn(),
    approve: vi.fn(),
    deny: vi.fn(),
    grants: vi.fn(async () => [grant]),
    revoke: vi.fn(async () => {
      if (fail) throw new Error('offline');
    }),
  } as unknown as OAuthConsentService;
}

describe('conexões OAuth em Segurança', () => {
  it('texto da lista vazia', () => {
    expect(CONNECTIONS_EMPTY_TEXT).toBe('Nenhum app conectado.');
  });

  it('data de conexão em dd/mm/aaaa (fuso de São Paulo)', () => {
    expect(connectedLabel(grant)).toBe('Conectado em 02/12/2026');
    expect(connectedLabel({ ...grant, createdAt: '2026-12-03T01:00:00Z' })).toBe('Conectado em 02/12/2026');
  });

  it('pergunta antes de desconectar', () => {
    expect(revokeQuestion(grant)).toBe('Desconectar Claude? O Claude perde o acesso à sua agenda até você conectar de novo.');
  });

  it('revogar tira da lista', async () => {
    const s = service();
    expect(await revokeConnection(s, [grant], 'c1')).toEqual({ ok: true, grants: [] });
    expect(s.revoke).toHaveBeenCalledWith('c1');
  });

  it('falha ao revogar: mantém a lista e diz o motivo', async () => {
    expect(await revokeConnection(service(true), [grant], 'c1')).toEqual({
      ok: false,
      grants: [grant],
      message: 'Não foi possível desconectar agora. Confira a internet e tente de novo.',
    });
  });
});
