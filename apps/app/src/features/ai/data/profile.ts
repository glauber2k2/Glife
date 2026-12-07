// Perfil que vai em cada pedido: jeito de responder, contexto fixo e as memórias mais novas (até o limite do servidor).
import { PROFILE_MEMORIES_MAX, type AiMemory, type AiPreferences, type AiProfile } from '@glife/domain/ai';

export function buildProfile(prefs: AiPreferences, memories: readonly AiMemory[]): AiProfile {
  return {
    style: prefs.style,
    customStyle: prefs.customStyle,
    context: prefs.context,
    memoryEnabled: prefs.memoryEnabled,
    memories: prefs.memoryEnabled ? memories.slice(0, PROFILE_MEMORIES_MAX).map((m) => m.text) : [],
  };
}
