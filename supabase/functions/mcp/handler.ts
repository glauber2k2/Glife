// Servidor MCP (Streamable HTTP só com respostas JSON, sem sessão nem SSE): uma requisição JSON-RPC por chamada.
// Ordem: CORS → metadados (sem token) → método HTTP → token OAuth → tamanho → JSON-RPC.
// Logs só com código; nunca títulos, notas ou datas da agenda.
import { AGENDA_MCP_TOOLS, type AgendaRepository } from '@glife/domain/agenda';
import { isRepositoryError, type RowStore } from '@glife/domain/core';
import { NOTES_MCP_TOOLS, type NotesRows } from '@glife/domain/notes';
import { z } from 'zod';

import type { VerifyJwt } from '../_shared/auth.ts';
import { authenticateMcp, resourceMetadata, unauthorized, type McpAuthConfig } from './auth.ts';
import { createNotesMcpTools } from './notesTools.ts';
import { createMcpTools } from './tools.ts';

// Motivos de entrada inválida em português para o Claude repassar (só nesta função).
z.config(z.locales.pt());

export const MAX_BODY = 64 * 1024;
const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const DEFAULT_PROTOCOL = '2025-06-18';
const SERVER_INFO = { name: 'glife', version: '0.1.0' };

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

export interface McpDeps {
  verify: VerifyJwt;
  cfg: McpAuthConfig;
  agendaFor(jwt: string, userId: string): AgendaRepository;
  notesFor(jwt: string, userId: string): RowStore<NotesRows>;
  now(): Date;
}

type JsonRpcId = string | number | null;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const rpcError = (id: JsonRpcId, code: number, message: string) => json({ jsonrpc: '2.0', id, error: { code, message } });
const rpcResult = (id: JsonRpcId, result: unknown) => json({ jsonrpc: '2.0', id, result });
const toolText = (text: string, isError?: true) => ({ content: [{ type: 'text', text }], ...(isError ? { isError } : {}) });

const todayInSaoPaulo = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);

const ALL_TOOLS = [...AGENDA_MCP_TOOLS, ...NOTES_MCP_TOOLS];
const NOTES_TOOL_NAMES = new Set(NOTES_MCP_TOOLS.map((t) => t.name));
const TOOL_LIST = ALL_TOOLS.map((t) => ({
  name: t.name,
  description: t.description,
  inputSchema: z.toJSONSchema(t.input, { io: 'input' }),
  annotations: { readOnlyHint: t.readOnly, destructiveHint: t.destructive },
}));
const TOOL_BY_NAME = new Map(ALL_TOOLS.map((t) => [t.name, t]));

/** Motivo de regra que pode ir ao cliente (ex.: ciclo de pastas); nunca dados do usuário. */
const ruleMessage = (e: unknown) => {
  const cause = e instanceof Error ? e.cause : undefined;
  return cause instanceof RangeError ? cause.message : null;
};

function toolError(e: unknown) {
  if (isRepositoryError(e) && e.code === 'not_found') return toolText('Item não encontrado (talvez esteja na lixeira).', true);
  if (isRepositoryError(e) && e.code === 'validation') return toolText(ruleMessage(e) ?? 'Dados inválidos.', true);
  console.error('mcp', isRepositoryError(e) ? e.code : 'erro_inesperado');
  return toolText('Não foi possível acessar o Glife agora.', true);
}

export function createMcpHandler(deps: McpDeps): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const path = new URL(req.url).pathname;
    if (req.method === 'GET' && path.endsWith('/.well-known/oauth-protected-resource')) return resourceMetadata(deps.cfg);
    if (req.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST, OPTIONS', ...CORS } });

    const auth = await authenticateMcp(req, deps.verify, deps.cfg);
    if ('status' in auth) return unauthorized(deps.cfg);

    if (Number(req.headers.get('Content-Length') ?? 0) > MAX_BODY) return json({ error: 'too_large' }, 413);
    const raw = await req.text();
    if (new TextEncoder().encode(raw).length > MAX_BODY) return json({ error: 'too_large' }, 413);

    let msg: unknown;
    try {
      msg = JSON.parse(raw);
    } catch {
      return rpcError(null, -32700, 'Parse error');
    }
    if (Array.isArray(msg) || !msg || typeof msg !== 'object') return rpcError(null, -32600, 'Invalid Request');
    const { id, method, params } = msg as { id?: JsonRpcId; method?: unknown; params?: Record<string, unknown> };
    if (typeof method !== 'string') return rpcError(id ?? null, -32600, 'Invalid Request');
    // Notificação (sem id): só confirma o recebimento.
    if (id === undefined) return new Response(null, { status: 202, headers: CORS });

    switch (method) {
      case 'initialize': {
        const asked = params?.protocolVersion;
        return rpcResult(id, {
          protocolVersion: typeof asked === 'string' && PROTOCOL_VERSIONS.includes(asked) ? asked : DEFAULT_PROTOCOL,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
          instructions: `Agenda, lembretes, notas e pastas de notas do Glife. Hoje é ${todayInSaoPaulo(deps.now())} (America/Sao_Paulo). Datas AAAA-MM-DD, horas HH:MM.`,
        });
      }
      case 'ping':
        return rpcResult(id, {});
      case 'tools/list':
        return rpcResult(id, { tools: TOOL_LIST });
      case 'tools/call': {
        const def = typeof params?.name === 'string' ? TOOL_BY_NAME.get(params.name) : undefined;
        if (!def) return rpcError(id, -32602, 'Ferramenta desconhecida.');
        const parsed = def.input.safeParse(params?.arguments ?? {});
        if (!parsed.success) {
          const reasons = parsed.error.issues.map((i) => `${i.path.join('.') || 'entrada'}: ${i.message}`).join('; ');
          return rpcResult(id, toolText(`Entrada inválida — ${reasons}`, true));
        }
        try {
          const tools = NOTES_TOOL_NAMES.has(def.name)
            ? createNotesMcpTools(deps.notesFor(auth.jwt, auth.userId), auth.userId)
            : createMcpTools(deps.agendaFor(auth.jwt, auth.userId));
          const out = await tools[def.name]!(parsed.data);
          return rpcResult(id, { ...toolText(JSON.stringify(out)), structuredContent: out });
        } catch (e) {
          return rpcResult(id, toolError(e));
        }
      }
      default:
        return rpcError(id, -32601, 'Method not found');
    }
  };
}
