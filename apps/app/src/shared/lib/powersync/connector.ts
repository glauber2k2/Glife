// Conector entre o PowerSync e o Supabase: entrega o token da sessão e envia a fila local de alterações.
// Sem importar o SDK: os tipos abaixo são o subconjunto que usamos (compatível com @powersync/common).

export type CrudOpType = 'PUT' | 'PATCH' | 'DELETE';

export interface CrudOp {
  op: CrudOpType;
  table: string;
  id: string;
  opData?: Record<string, unknown>;
}

export interface CrudTx {
  crud: CrudOp[];
  complete: () => Promise<void>;
}

type Result = PromiseLike<{ error: unknown }>;

/** Subconjunto do cliente Supabase usado no envio (a RLS do banco decide o que é aceito). */
export interface UploadClient {
  from: (table: string) => {
    upsert: (row: Record<string, unknown>) => Result;
    update: (data: Record<string, unknown>) => { eq: (column: string, value: string) => Result };
    delete: () => { eq: (column: string, value: string) => Result };
  };
}

export interface SessionSource {
  auth: { getSession: () => Promise<{ data: { session: { access_token: string } | null }; error?: unknown }> };
}

/** ok: token aal2 · offline: não deu para renovar por falta de rede · refused: o servidor não aceita mais a sessão. */
export type CredentialsOutcome = 'ok' | 'offline' | 'refused';

/** Falha de rede (ou servidor fora) ao renovar a sessão: não significa que ela expirou. */
function isNetworkError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  const { name, status, message } = e as { name?: unknown; status?: unknown; message?: unknown };
  if (name === 'AuthRetryableFetchError' || status === 0) return true;
  return e instanceof TypeError && typeof message === 'string' && /fetch|network/i.test(message);
}

export function credentialsOutcome({ token, error }: { token: string | null; error: unknown }): CredentialsOutcome {
  if (token && sessionAal(token) === 'aal2') return 'ok';
  return isNetworkError(error) ? 'offline' : 'refused';
}

export interface DiscardInfo {
  table: string;
  op: CrudOpType;
  code: string;
}

/** Quem guarda cópia do que envia (cofre de senhas) fica sabendo do resultado da transação inteira. */
export interface UploadOutcome {
  accepted(ops: CrudOp[]): void | Promise<void>;
  /** O servidor recusou de vez uma das linhas: nenhuma das outras desta transação é garantida. */
  refused(ops: CrudOp[], code: string): void | Promise<void>;
}

/**
 * Erros que nunca vão dar certo ao repetir: dados inválidos (22xxx), integridade (23xxx) e permissão/RLS (42501).
 * Repetir travaria a fila para sempre; a alteração é descartada e a próxima sincronização restaura o dado do servidor.
 */
const FATAL = [/^22...$/, /^23...$/, /^42501$/];

export function isFatalUploadError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === 'string' && FATAL.some((re) => re.test(code));
}

async function applyOp(client: UploadClient, op: CrudOp) {
  const table = client.from(op.table);
  const { error } =
    op.op === 'PUT'
      ? await table.upsert({ ...op.opData, id: op.id })
      : op.op === 'PATCH'
        ? await table.update(op.opData ?? {}).eq('id', op.id)
        : await table.delete().eq('id', op.id);
  if (error) throw error;
}

/** Aplica uma transação da fila. Erro temporário: relança (o SDK tenta de novo). Erro definitivo: descarta. */
export async function uploadTransaction(tx: CrudTx, client: UploadClient, onDiscard?: (info: DiscardInfo) => void, outcome?: UploadOutcome) {
  const tell = async (fn: () => void | Promise<void> | undefined) => {
    try {
      await fn();
    } catch {
      // Falhar aqui só mantém a cópia de quem avisamos; a fila segue.
      console.warn('Resultado do envio não registrado');
    }
  };
  let current: CrudOp | undefined;
  try {
    for (const op of tx.crud) {
      current = op;
      await applyOp(client, op);
    }
  } catch (e) {
    if (!isFatalUploadError(e) || !current) throw e;
    // Registra só metadados: nunca o conteúdo da linha.
    const { code } = e as { code: string };
    onDiscard?.({ table: current.table, op: current.op, code });
    // Antes de sair da fila: depois disso a sincronização já pode apagar a linha.
    await tell(() => outcome?.refused(tx.crud, code));
    await tx.complete();
    return;
  }
  await tell(() => outcome?.accepted(tx.crud));
  await tx.complete();
}

/** Nível de verificação da sessão, lido do token (sem rede). */
export function sessionAal(token: string): string | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '='));
    const aal = (JSON.parse(json) as { aal?: unknown }).aal;
    return typeof aal === 'string' ? aal : null;
  } catch {
    return null;
  }
}

export interface ConnectorOptions {
  supabase: SessionSource;
  /** URL da instância PowerSync (EXPO_PUBLIC_POWERSYNC_URL) */
  endpoint: string;
  client: UploadClient;
  onDiscard?: (info: DiscardInfo) => void;
  outcome?: UploadOutcome;
  /** avisa se a sessão deste aparelho foi aceita, recusada ou não deu para renovar por falta de rede */
  onCredentials?: (outcome: CredentialsOutcome) => void;
}

export function createSupabaseConnector({ supabase, endpoint, client, onDiscard, outcome, onCredentials }: ConnectorOptions) {
  return {
    /** Token só de sessão com MFA: o banco recusa aal1, e o PowerSync também não deve entregar dados a ela. */
    async fetchCredentials() {
      let token: string | null = null;
      let error: unknown = null;
      try {
        const res = await supabase.auth.getSession();
        token = res.data.session?.access_token ?? null;
        error = res.error ?? null;
      } catch (e) {
        error = e;
      }
      const outcome = credentialsOutcome({ token, error });
      onCredentials?.(outcome);
      return outcome === 'ok' && token ? { endpoint, token } : null;
    },
    async uploadData(db: { getNextCrudTransaction: () => Promise<CrudTx | null> }) {
      const tx = await db.getNextCrudTransaction();
      if (tx) await uploadTransaction(tx, client, onDiscard, outcome);
    },
  };
}

export type SupabaseConnector = ReturnType<typeof createSupabaseConnector>;
