// Ferramentas da dieta para o servidor MCP (conector do Claude): plano alimentar, refeições registradas e metas diárias.
import { z } from 'zod';

import { mcpLine as line, mcpPatch, mcpTool as tool, type McpToolDefinition } from '../ai/mcp.ts';
import { daysBetween, isoDateSchema, localTimeSchema } from '../time/index.ts';
import { KCAL_MAX, MACRO_MAX, MEAL_NAME_MAX, MEAL_TEXT_MAX } from './model.ts';

export const DIET_LIST_MAX_DAYS = 62;

const id = z.uuid();
const kcal = z.number().int().min(0).max(KCAL_MAX).nullable();
const macro = z.number().min(0).max(MACRO_MAX).nullable();
const nutrition = { kcal, protein_g: macro, carbs_g: macro, fat_g: macro };
const optionalNutrition = { kcal: kcal.optional(), protein_g: macro.optional(), carbs_g: macro.optional(), fat_g: macro.optional() };
const text = z.string().trim().max(MEAL_TEXT_MAX);
/** dias da semana: 0 = domingo … 6 = sábado */
const weekdays = z.array(z.number().int().min(0).max(6)).min(1).max(7);
const goals = { kcal_target: kcal.optional(), protein_g_target: macro.optional(), carbs_g_target: macro.optional(), fat_g_target: macro.optional() };
const TRASH = { destructive: true };

export const DIET_MCP_TOOLS: readonly McpToolDefinition[] = [
  tool(
    'diet_list',
    `Mostra o plano alimentar, as metas diárias e as refeições registradas entre duas datas (até ${DIET_LIST_MAX_DAYS} dias).`,
    z
      .strictObject({ from: isoDateSchema, to: isoDateSchema })
      .refine((r) => daysBetween(r.from, r.to) >= 0, 'O início é depois do fim.')
      .refine((r) => daysBetween(r.from, r.to) <= DIET_LIST_MAX_DAYS, `No máximo ${DIET_LIST_MAX_DAYS} dias.`),
    { readOnly: true },
  ),
  tool(
    'meal_plan_create',
    'Cria uma refeição do plano (ex.: Almoço às 12:00). weekdays: lista de 0 (domingo) a 6 (sábado); sem ela, todos os dias. remind: aviso no horário (padrão: sim).',
    z.strictObject({ name: line(MEAL_NAME_MAX).min(1), time: localTimeSchema, description: text.optional(), weekdays: weekdays.optional(), remind: z.boolean().optional(), ...optionalNutrition }),
  ),
  tool('meal_plan_update', 'Altera uma refeição do plano pelo id. Mande só o que muda.', mcpPatch('plan', { name: line(MEAL_NAME_MAX).min(1), time: localTimeSchema, description: text, weekdays, remind: z.boolean(), ...nutrition })),
  tool('meal_plan_trash', 'Manda uma refeição do plano para a lixeira.', z.strictObject({ plan: id }), TRASH),
  tool(
    'meal_log_create',
    'Registra o que foi comido. "plan" liga à refeição do plano (descrição e nutrientes que faltarem vêm dela); sem "plan", description é obrigatória.',
    z.strictObject({ date: isoDateSchema, time: localTimeSchema, description: text.optional(), plan: id.nullable().optional(), ...optionalNutrition }).refine((m) => !!m.description || !!m.plan, 'Diga o que comeu.'),
  ),
  tool('meal_log_update', 'Altera uma refeição registrada pelo id. Mande só o que muda.', mcpPatch('meal', { date: isoDateSchema, time: localTimeSchema, description: text, plan: id.nullable(), ...nutrition })),
  tool('meal_log_trash', 'Manda uma refeição registrada para a lixeira.', z.strictObject({ meal: id }), TRASH),
  tool('diet_goals_set', 'Define metas diárias. Mande só o que muda; null apaga a meta.', z.strictObject(goals).refine((g) => Object.values(g).some((v) => v !== undefined), 'Diga o que muda.')),
];
