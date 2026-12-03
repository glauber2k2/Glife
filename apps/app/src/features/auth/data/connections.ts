// Regras da seção "Conexões" (Ajustes → Segurança): apps com acesso OAuth à conta (ex.: o conector do Claude).
import type { OAuthConsentService, OAuthGrant } from '@glife/domain/auth';

export const CONNECTIONS_EMPTY_TEXT = 'Nenhum app conectado.';
const REVOKE_FAILED = 'Não foi possível desconectar agora. Confira a internet e tente de novo.';

const dateBr = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' });

export const connectedLabel = (g: OAuthGrant) => `Conectado em ${dateBr.format(new Date(g.createdAt))}`;

export const revokeQuestion = (g: OAuthGrant) =>
  `Desconectar ${g.clientName}? O ${g.clientName} perde o acesso à sua agenda até você conectar de novo.`;

export type RevokeResult = { ok: true; grants: OAuthGrant[] } | { ok: false; grants: OAuthGrant[]; message: string };

export async function revokeConnection(service: OAuthConsentService, grants: OAuthGrant[], clientId: string): Promise<RevokeResult> {
  try {
    await service.revoke(clientId);
    return { ok: true, grants: grants.filter((g) => g.clientId !== clientId) };
  } catch {
    return { ok: false, grants, message: REVOKE_FAILED };
  }
}
