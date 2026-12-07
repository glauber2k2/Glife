// Ferramenta da memória do Glife: o modelo propõe guardar algo duradouro e importante sobre o usuário; nada é gravado
// sem o "Guardar" dele (risco `confirm`, com a pergunta própria). Quem executa é o app (`features/ai`).
import { z } from 'zod';

import { MEMORY_MAX } from './memory.ts';
import { defineAiTool } from './tool.ts';

export const MEMORY_AI_TOOLS = [
  defineAiTool({
    name: 'memory_save',
    description:
      'Propõe guardar na memória do Glife um fato duradouro e importante sobre o usuário (rotina, preferência, data fixa, objetivo), numa frase curta na 3ª pessoa. O usuário decide se guarda. Nunca senhas, documentos ou dados de outras pessoas.',
    risk: 'confirm',
    ask: { title: 'Guardar na memória?', yes: 'Guardar', no: 'Agora não' },
    input: z.object({ text: z.string().trim().min(3).max(MEMORY_MAX) }),
  }),
];
