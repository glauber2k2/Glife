// Entrada do Worker na Cloudflare: só a agenda, sem `fetch` (nenhum endereço responde).
import { watch, type WatchEnv } from './watch.ts';

export default {
  async scheduled(_event: unknown, env: WatchEnv): Promise<void> {
    const { problems } = await watch(env);
    // Marca a execução como falha no painel. As mensagens trazem só a etapa e o código HTTP.
    if (problems.length) throw new Error(problems.join('; '));
  },
};
