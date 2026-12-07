// Memória do Glife: o que ele guardou (ao vivo), adicionar à mão, esquecer e esquecer tudo (com "Desfazer").
import { useAiData } from '../AiDataProvider';

export function useAiMemory() {
  const { memory, memories, settings } = useAiData();
  return {
    memories,
    enabled: settings?.memoryEnabled ?? true,
    add: (text: string) => memory.add(text, 'manual'),
    forget: memory.forget,
    forgetAll: memory.forgetAll,
    restore: memory.restore,
  };
}
