// Tranca depois de um tempo sem toque. O Android congela os timers com o app fora da tela, então ao voltar vale o relógio.
export interface IdleLock {
  start(ms: number): void;
  stop(): void;
  touch(): void;
  /** ao voltar para o app */
  check(): void;
}

export function createIdleLock(lock: () => void): IdleLock {
  let limit: number | null = null;
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stop = () => {
    limit = null;
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const arm = () => {
    if (limit === null) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(check, Math.max(0, last + limit - Date.now()));
  };
  function check() {
    if (limit === null) return;
    if (Date.now() - last < limit) return arm();
    stop();
    lock();
  }
  const touch = () => {
    last = Date.now();
    arm();
  };
  return {
    start(ms) {
      limit = ms;
      touch();
    },
    stop,
    touch,
    check,
  };
}
