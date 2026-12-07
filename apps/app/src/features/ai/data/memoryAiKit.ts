// Executor da memória do Glife (`memory_save`, definição em `@glife/domain/ai`). O "Guardar na memória?" vem antes,
// pelo executor (risco confirm); aqui só grava o texto real (marcadores repostos) e desfazer esquece.
import { AiToolError, type AiMemoryRepository, type AiPreferencesRepository, type AiToolKit } from '@glife/domain/ai';

export function createMemoryAiKit(memory: AiMemoryRepository, prefs: AiPreferencesRepository): AiToolKit {
  // conferido antes da pergunta (no preview) e de novo ao gravar
  const ensureOn = async () => {
    if (!(await prefs.get()).memoryEnabled) throw new AiToolError('A memória está desligada nos Ajustes do Glife; não guardei nada.');
  };
  return {
    executors: {
      async memory_save(input, ctx) {
        await ensureOn();
        const text = ctx.aliases.unmask((input as { text: string }).text).trim();
        const saved = await memory.add(text, 'chat');
        return {
          output: { ok: true },
          touches: [{ entity: 'memory', id: saved.id, kind: 'create', before: null }],
          summary: `Guardado na memória: ${saved.text}`,
          display: { kind: 'action', module: 'chat', title: saved.text, meta: 'Memória · guardado', undone: 'Esquecido' },
        };
      },
    },
    preview: {
      memory_save: async (input, ctx) => {
        await ensureOn();
        return ctx.aliases.unmask((input as { text: string }).text).trim();
      },
    },
    undo: {
      async memory(t) {
        if (t.kind === 'create') await memory.forget(t.id);
      },
    },
  };
}
