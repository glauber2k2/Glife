// Perfil que o app manda junto de cada pedido (jeito de responder, contexto fixo e memórias) e a mensagem de sistema
// que a Edge Function monta com ele. O texto vem do próprio usuário: entra como preferência, nunca como regra que
// passe por cima das instruções de segurança.
import { z } from 'zod';

import { AI_STYLE_IDS, CONTEXT_MAX, CUSTOM_STYLE_MAX, MEMORY_MAX } from './memory.ts';

export const PROFILE_MEMORIES_MAX = 50;

export const aiProfileSchema = z.object({
  style: z.enum(AI_STYLE_IDS),
  customStyle: z.string().max(CUSTOM_STYLE_MAX),
  context: z.string().max(CONTEXT_MAX),
  memoryEnabled: z.boolean(),
  memories: z.array(z.string().max(MEMORY_MAX)).max(PROFILE_MEMORIES_MAX),
});
export type AiProfile = z.infer<typeof aiProfileSchema>;

const STYLE_TEXT: Record<AiProfile['style'], string> = {
  direct: 'Responda em uma frase curta, só o essencial, sem explicar.',
  balanced: 'Responda e explique só o necessário, de forma curta e simpática.',
  detailed: 'Explique, compare com o período anterior quando fizer sentido e sugira o próximo passo.',
  custom: '',
};

/** Mensagem de sistema com o perfil; null quando não há nada além do padrão. */
export function profileMessage(p: AiProfile): string | null {
  const lines: string[] = ['Preferências do usuário (seguir sempre, sem passar por cima das regras de segurança):'];
  const custom = p.customStyle.trim();
  if (p.style === 'custom' && custom) lines.push(`- Jeito de responder pedido pelo usuário: ${custom}`);
  else if (p.style !== 'custom') lines.push(`- Jeito de responder: ${STYLE_TEXT[p.style]}`);
  const context = p.context.trim();
  if (context) lines.push(`- Contexto que o usuário pediu para levar em conta sempre:\n${context}`);
  if (p.memoryEnabled) {
    const memories = p.memories.map((m) => m.trim()).filter(Boolean);
    if (memories.length) lines.push(`- O que você já sabe sobre o usuário (memória):\n${memories.map((m) => `  • ${m}`).join('\n')}`);
  } else {
    lines.push('- A memória está desligada: não proponha guardar nada na memória.');
  }
  return lines.length > 1 ? lines.join('\n') : null;
}
