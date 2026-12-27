// Definição de ferramenta do servidor MCP (conector do Claude), comum a todos os módulos.
import { z } from 'zod';

export interface McpToolDefinition {
  name: string;
  description: string;
  input: z.ZodType;
  /** só lê (dica para o cliente não pedir confirmação) */
  readOnly: boolean;
  /** manda para a lixeira (o cliente deve confirmar) */
  destructive: boolean;
}

export const mcpTool = (
  name: string,
  description: string,
  input: z.ZodType,
  flags: Partial<Pick<McpToolDefinition, 'readOnly' | 'destructive'>> = {},
): McpToolDefinition => ({ name, description, input, readOnly: flags.readOnly ?? false, destructive: flags.destructive ?? false });

/** Texto de uma linha só, com limite. */
export const mcpLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !/[\r\n]/.test(s), 'Uma linha só.');

/** Alteração parcial: o id do item (`key`), os campos opcionais e pelo menos um deles. */
export const mcpPatch = <T extends Record<string, z.ZodType>>(key: string, fields: T) =>
  z
    .strictObject({ [key]: z.uuid(), ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.optional()])) })
    .refine((p) => Object.entries(p).some(([k, v]) => k !== key && v !== undefined), 'Diga o que muda.');
