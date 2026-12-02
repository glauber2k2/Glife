// Ferramentas da agenda para o servidor MCP (conector do Claude). Mesmos nomes e regras da Glife IA (`ai-tools.ts`),
// mas sem estado entre chamadas: ids são os UUIDs reais e o texto vai sem máscara (decisão do dono, 02/12/2026).
import { z } from 'zod';

import { isoDateSchema, localTimeSchema } from '../time/index.ts';
import { agendaListInput, eventFields, reminderFields, someChange } from './ai-tools.ts';

export interface McpToolDefinition {
  name: string;
  description: string;
  input: z.ZodType;
  /** só lê (dica para o cliente não pedir confirmação) */
  readOnly: boolean;
  /** manda para a lixeira (o cliente deve confirmar) */
  destructive: boolean;
}

const id = z.uuid();
const optional = <T extends Record<string, z.ZodType>>(fields: T) =>
  Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.optional()])) as { [K in keyof T]: z.ZodOptional<T[K]> };

const tool = (name: string, description: string, input: z.ZodType, flags: Partial<Pick<McpToolDefinition, 'readOnly' | 'destructive'>> = {}): McpToolDefinition => ({
  name,
  description,
  input,
  readOnly: flags.readOnly ?? false,
  destructive: flags.destructive ?? false,
});

export const AGENDA_MCP_TOOLS: readonly McpToolDefinition[] = [
  tool('agenda_list', 'Lista eventos e lembretes entre duas datas (AAAA-MM-DD, até 62 dias), com o id de cada um.', agendaListInput, { readOnly: true }),
  tool('event_get', 'Mostra um evento completo (com notas e repetição) pelo id.', z.object({ event: id }), { readOnly: true }),
  tool('event_create', 'Cria um evento. Datas AAAA-MM-DD e horas HH:MM; sem start_time é de dia inteiro.', z.object(eventFields)),
  tool(
    'event_update',
    'Altera um evento pelo id. Mande só o que muda.',
    z.object({ event: id, ...optional(eventFields) }).refine((p) => someChange(p, 'event'), 'Diga o que muda.'),
  ),
  tool('event_trash', 'Manda um evento para a lixeira do Glife (dá para restaurar no app).', z.object({ event: id }), { destructive: true }),
  tool('reminder_get', 'Mostra um lembrete completo (com notas, horários e repetição) pelo id.', z.object({ reminder: id }), { readOnly: true }),
  tool('reminder_create', 'Cria um lembrete avulso. Data AAAA-MM-DD e hora HH:MM.', z.object(reminderFields)),
  tool(
    'reminder_update',
    'Altera um lembrete pelo id. Mande só o que muda.',
    z.object({ reminder: id, ...optional(reminderFields) }).refine((p) => someChange(p, 'reminder'), 'Diga o que muda.'),
  ),
  tool(
    'reminder_complete',
    'Marca um lembrete como feito na data (e no horário, se ele tiver vários).',
    z.object({ reminder: id, date: isoDateSchema, time: localTimeSchema.optional() }),
  ),
  tool(
    'reminder_uncomplete',
    'Desfaz o feito de um lembrete na data (e no horário, se ele tiver vários).',
    z.object({ reminder: id, date: isoDateSchema, time: localTimeSchema.optional() }),
  ),
  tool('reminder_trash', 'Manda um lembrete para a lixeira do Glife (dá para restaurar no app).', z.object({ reminder: id }), { destructive: true }),
];
