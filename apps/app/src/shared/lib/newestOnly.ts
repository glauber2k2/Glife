/** Um trabalho por vez, sempre com o pedido mais novo: os que chegam no meio são pulados e o último nunca se perde. */
export function newestOnly<T>(run: (value: T) => Promise<void>): (value: T) => void {
  let next: { value: T } | null = null;
  let busy = false;
  async function work() {
    busy = true;
    while (next) {
      const { value } = next;
      next = null;
      // Quem trata a falha é o `run`; aqui ela só não pode travar a fila.
      await run(value).catch(() => undefined);
    }
    busy = false;
  }
  return (value) => {
    next = { value };
    if (!busy) void work();
  };
}
