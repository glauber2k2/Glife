// Cartões que a conversa mostra junto da resposta (protótipo de 04/12/2026): ação feita (com Desfazer), um número
// (gasto do mês) ou uma lista (agenda). Vêm do resultado das ferramentas e ficam salvos com a mensagem.
import { z } from 'zod';

export const AI_ICONS = ['chat', 'wallet', 'alarm', 'calendar', 'note', 'book'] as const;
export type AiIcon = (typeof AI_ICONS)[number];

const short = z.string().max(160);

export const aiDisplaySchema = z.discriminatedUnion('kind', [
  // `action`: id da ação no registro local (só o aparelho que fez sabe desfazer/refazer)
  z.object({ kind: z.literal('action'), module: z.enum(AI_ICONS), title: short, meta: short, undone: short, action: z.string().max(100).optional() }),
  z.object({ kind: z.literal('stat'), module: z.enum(AI_ICONS), label: short, value: short, ratio: z.number().min(0).max(1).nullable(), caption: short }),
  z.object({ kind: z.literal('list'), rows: z.array(z.object({ time: short, title: short, module: z.enum(AI_ICONS) })).max(20) }),
]);
export type AiDisplay = z.infer<typeof aiDisplaySchema>;

/** Cartões salvos de uma mensagem: os inválidos são ignorados (vieram de outra versão ou foram alterados). */
export function parseDisplays(raw: string): AiDisplay[] {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const r = aiDisplaySchema.safeParse(v);
    return r.success ? [r.data] : [];
  });
}
