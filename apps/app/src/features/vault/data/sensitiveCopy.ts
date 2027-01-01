// Copiar que se limpa (site). No Android quem faz isso é o módulo nativo, que limpa mesmo fora do app.
export interface Board {
  write(text: string): Promise<void>;
  /** null: não dá para saber o que está lá */
  read(): Promise<string | null>;
}

export function createSensitiveCopy(board: Board) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return async (text: string, clearAfterMs: number): Promise<void> => {
    await board.write(text);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void (async () => {
        const now = await board.read().catch(() => null);
        if (now === null || now === text) await board.write('');
      })().catch(() => undefined);
    }, clearAfterMs);
  };
}
