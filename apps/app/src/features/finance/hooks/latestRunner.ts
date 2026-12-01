// Uma execução por vez; o que for pedido durante ela roda logo depois, só com a chave mais nova (nenhum lote se perde).
export interface LatestRunner {
  request(key: string): void;
}

export function createLatestRunner(run: (key: string) => Promise<void>): LatestRunner {
  let running = false;
  let next: string | null = null;
  const loop = async (key: string) => {
    running = true;
    try {
      await run(key);
    } catch (e) {
      console.warn('Falha numa execução em fila', e);
    } finally {
      running = false;
      const pending = next;
      next = null;
      if (pending !== null) void loop(pending);
    }
  };
  return {
    request(key) {
      if (running) next = key;
      else void loop(key);
    },
  };
}
