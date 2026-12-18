// Ferramentas de notas e pastas para o servidor MCP (conector do Claude). Mesmas regras da agenda (`agenda/mcp-tools.ts`):
// ids são os UUIDs reais, texto sem máscara e objetos estritos. "Excluir" manda para a lixeira; apagar de vez não existe aqui.
import { z } from 'zod';

import type { McpToolDefinition } from '../agenda/mcp-tools.ts';
import { FOLDER_NAME_MAX, NOTE_BODY_MAX, NOTE_TITLE_MAX, type Note, type NoteFolder } from './model.ts';

export const NOTES_TABLES = ['notes', 'note_folders'] as const;
export type NotesRows = { notes: Note; note_folders: NoteFolder };

const id = z.uuid();
const singleLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !/[\r\n]/.test(s), 'Uma linha só.');
const title = singleLine(NOTE_TITLE_MAX);
const body = z.string().max(NOTE_BODY_MAX);
const folderName = singleLine(FOLDER_NAME_MAX).min(1);

const tool = (name: string, description: string, input: z.ZodType, flags: Partial<Pick<McpToolDefinition, 'readOnly' | 'destructive'>> = {}): McpToolDefinition => ({
  name,
  description,
  input,
  readOnly: flags.readOnly ?? false,
  destructive: flags.destructive ?? false,
});

const changes = (p: Record<string, unknown>, keys: string[]) => keys.some((k) => p[k] !== undefined);

export const NOTES_MCP_TOOLS: readonly McpToolDefinition[] = [
  tool(
    'notes_search',
    'Procura notas pelo título ou texto (sem diferenciar acento e maiúscula). Sem "query", traz as mais recentes. "folder": id da pasta, ou null para as da raiz. Devolve id, título e um trecho.',
    z.strictObject({ query: z.string().trim().max(200).optional(), folder: id.nullable().optional(), pinned: z.boolean().optional(), limit: z.number().int().min(1).max(50).default(20) }),
    { readOnly: true },
  ),
  tool('notes_get', 'Lê uma nota completa (texto em markdown) pelo id.', z.strictObject({ note: id }), { readOnly: true }),
  tool('notes_create', 'Cria uma nota (texto em markdown). "folder" é o id de uma pasta (veja note_folders_list).', z.strictObject({ title, body_md: body.optional(), folder: id.nullable().optional(), pinned: z.boolean().optional() })),
  tool(
    'notes_update',
    'Altera título, texto, pasta ou fixação de uma nota pelo id. Mande só o que muda; folder null tira da pasta. body_md substitui o texto inteiro.',
    z
      .strictObject({ note: id, title: title.optional(), body_md: body.optional(), folder: id.nullable().optional(), pinned: z.boolean().optional() })
      .refine((p) => changes(p, ['title', 'body_md', 'folder', 'pinned']), 'Diga o que muda.'),
  ),
  tool('notes_trash', 'Manda uma nota para a lixeira do Glife (dá para restaurar).', z.strictObject({ note: id }), { destructive: true }),
  tool('notes_restore', 'Tira uma nota da lixeira.', z.strictObject({ note: id })),
  tool('note_folders_list', 'Lista as pastas de notas com id, nome, pasta de cima (parent_id) e quantas notas há em cada.', z.strictObject({}), { readOnly: true }),
  tool('note_folder_create', 'Cria uma pasta de notas. "parent" é o id da pasta de cima (sem ele, fica na raiz).', z.strictObject({ name: folderName, parent: id.nullable().optional() })),
  tool(
    'note_folder_update',
    'Renomeia ou move uma pasta pelo id. parent null leva para a raiz. Não pode ir para dentro dela mesma.',
    z.strictObject({ folder: id, name: folderName.optional(), parent: id.nullable().optional() }).refine((p) => changes(p, ['name', 'parent']), 'Diga o que muda.'),
  ),
  tool(
    'note_folder_trash',
    'Exclui uma pasta. As notas e subpastas dela não são apagadas: sobem para a pasta de cima.',
    z.strictObject({ folder: id }),
    { destructive: true },
  ),
];
