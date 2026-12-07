// Ajustes do Glife (sincronizados): memória ligada, jeito de responder e contexto da vida atual.
import { DEFAULT_PREFERENCES, type AiPreferences } from '@glife/domain/ai';

import { useAiData } from '../AiDataProvider';

export function useAiSettings() {
  const { preferences, settings } = useAiData();
  return {
    settings: settings ?? DEFAULT_PREFERENCES,
    loaded: settings !== null,
    update: (patch: Partial<AiPreferences>) => preferences.update(patch),
  };
}
