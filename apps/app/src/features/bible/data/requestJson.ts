import { UserFacingError } from '@/shared/lib/errorText';

const TIMEOUT_MS = 12000;
const MAX_RETRIES = 2;

class HttpFailure extends UserFacingError {
  constructor(readonly status: number, readonly retryAfter: string | null) {
    super(`A fonte da tradução não respondeu agora (HTTP ${status}). Tente novamente.`);
  }
}

const cancelled = () => new Error('Consulta cancelada.');

function backoff(attempt: number, after: string | null): number {
  if (after) {
    const delay = /^\d+$/.test(after.trim()) ? Number(after) * 1000 : Date.parse(after) - Date.now();
    if (Number.isFinite(delay) && delay >= 0) return Math.min(delay, 2147483647);
  }
  return 500 * 2 ** attempt;
}

function wait(ms: number, signal?: AbortSignal | null): Promise<void> {
  if (signal?.aborted) return Promise.reject(cancelled());
  return new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); };
    const abort = () => { cleanup(); reject(cancelled()); };
    const timer = setTimeout(() => { cleanup(); resolve(); }, ms);
    signal?.addEventListener('abort', abort, { once: true });
  });
}

/** Uma camada de retry: no máximo 3 tentativas, cada uma com timeout e backoff canceláveis. */
export async function requestJson(fetcher: typeof fetch, url: string, init?: RequestInit): Promise<{ data: unknown; headers: Headers }> {
  for (let attempt = 0; ; attempt++) {
    if (init?.signal?.aborted) throw cancelled();
    const controller = new AbortController();
    const abort = () => controller.abort();
    init?.signal?.addEventListener('abort', abort, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, TIMEOUT_MS);
    let failure: unknown;
    try {
      const response = await fetcher(url, { ...init, signal: controller.signal });
      if (init?.signal?.aborted) throw cancelled();
      if (!response.ok) {
        const error = new HttpFailure(response.status, response.headers.get('Retry-After'));
        try { await response.body?.cancel(); } catch { /* Já consumida ou indisponível no adaptador nativo. */ }
        throw error;
      }
      const data: unknown = await response.json();
      if (init?.signal?.aborted || timedOut) throw cancelled();
      return { data, headers: response.headers };
    } catch (error) {
      failure = error;
    } finally {
      clearTimeout(timer);
      init?.signal?.removeEventListener('abort', abort);
    }
    if (init?.signal?.aborted) throw cancelled();
    const retryable = timedOut || failure instanceof TypeError || (failure instanceof HttpFailure && (failure.status === 429 || failure.status >= 500));
    if (!retryable || attempt >= MAX_RETRIES) throw failure;
    await wait(backoff(attempt, failure instanceof HttpFailure ? failure.retryAfter : null), init?.signal);
  }
}
