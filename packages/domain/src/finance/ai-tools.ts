// Ferramenta de leitura de Finanças para o Glife IA: quanto foi gasto num mês (no total ou numa categoria), comparado
// com o mês anterior e com o orçamento. Só lê; quem executa é o app (`features/finance`).
import { z } from 'zod';

import { defineAiTool } from '../ai/tool.ts';
import { monthSchema } from './calendar.ts';

export const FINANCE_AI_TOOLS = [
  defineAiTool({
    name: 'finance_spending',
    description:
      'Quanto o usuário gastou num mês: no total ou numa categoria de despesa (ex.: "mercado"), comparado com o mês anterior e com o orçamento. Sem "month", o mês atual.',
    risk: 'read',
    input: z.object({ month: monthSchema.optional(), category: z.string().trim().min(1).max(60).optional() }),
  }),
];
