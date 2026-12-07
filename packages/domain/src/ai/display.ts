// Cartões que a conversa mostra junto da resposta (protótipo de 04/12/2026): ação feita (com Desfazer), um número
// (gasto do mês) ou uma lista (agenda). Vêm do resultado das ferramentas e ficam salvos com a mensagem.
import { z } from 'zod';

export const AI_ICONS = ['chat', 'wallet', 'alarm', 'calendar', 'note', 'book'] as const;
export type AiIcon = (typeof AI_ICONS)[number];

/** Textos curtos dos cartões (título, hora, legenda). */
export const AI_DISPLAY_TEXT_MAX = 160;
const short = z.string().max(AI_DISPLAY_TEXT_MAX);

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

const cut = (text: string) => (text.length <= AI_DISPLAY_TEXT_MAX ? text : `${text.slice(0, AI_DISPLAY_TEXT_MAX - 1)}…`);

/** Corta os textos do cartão no limite (um título longo não pode sumir com o cartão ao reabrir a conversa). */
export function clampDisplay(display: AiDisplay): AiDisplay {
  switch (display.kind) {
    case 'action':
      return { ...display, title: cut(display.title), meta: cut(display.meta), undone: cut(display.undone) };
    case 'stat':
      return { ...display, label: cut(display.label), value: cut(display.value), caption: cut(display.caption) };
    case 'list':
      return { ...display, rows: display.rows.slice(0, 20).map((r) => ({ ...r, time: cut(r.time), title: cut(r.title) })) };
  }
}
