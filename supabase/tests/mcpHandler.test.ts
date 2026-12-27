import { afterEach, describe, expect, it, vi } from 'vitest';

import { AGENDA_TABLES, createAgendaRepository, type AgendaRows } from '../../packages/domain/src/agenda/index.ts';
import { RepositoryError } from '../../packages/domain/src/core/index.ts';
import { createMemoryRowStore } from '../../packages/domain/src/testing/rowStoreMemory.ts';
import type { McpAuthConfig } from '../functions/mcp/auth.ts';
import { createMcpHandler, MAX_BODY } from '../functions/mcp/handler.ts';
import { createMemoryNotesStore } from './notesMcpMemory.ts';

vi.mock('@glife/domain/agenda', () => import('../../packages/domain/src/agenda/index.ts'));
vi.mock('@glife/domain/core', () => import('../../packages/domain/src/core/index.ts'));
vi.mock('@glife/domain/diet', () => import('../../packages/domain/src/diet/index.ts'));
vi.mock('@glife/domain/finance', () => import('../../packages/domain/src/finance/index.ts'));
vi.mock('@glife/domain/notes', () => import('../../packages/domain/src/notes/index.ts'));

const PUBLIC = 'https://projeto.supabase.co';
const CLIENT = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';
const USER = '00000000-0000-4000-8000-00000000000a';
const cfg: McpAuthConfig = { publicUrl: PUBLIC, clientId: CLIENT, requireAal2: true };
const claims = () => ({ sub: USER, role: 'authenticated', aud: 'authenticated', iss: `${PUBLIC}/auth/v1`, client_id: CLIENT, aal: 'aal2', exp: Math.floor(Date.now() / 1000) + 3600 });

function setup(agendaOverride?: ReturnType<typeof createAgendaRepository>) {
  const agenda = agendaOverride ?? createAgendaRepository(createMemoryRowStore<AgendaRows>(AGENDA_TABLES, USER), USER);
  const agendaFor = vi.fn(() => agenda);
  const notes = createMemoryNotesStore(USER);
  const notesFor = vi.fn(() => notes);
  const handler = createMcpHandler({ verify: async () => claims(), cfg, agendaFor, notesFor, financeFor: () => { throw new Error('sem finanças'); }, dietFor: () => { throw new Error('sem dieta'); }, now: () => new Date('2026-12-02T15:00:00Z') });
  const post = (body: unknown, headers: Record<string, string> = { Authorization: 'Bearer tok' }) =>
    handler(new Request(`${PUBLIC}/functions/v1/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
  const rpc = async (method: string, params?: unknown) => (await post({ jsonrpc: '2.0', id: 1, method, params })).json();
  const call = async (name: string, args: unknown) => (await rpc('tools/call', { name, arguments: args })).result;
  return { agenda, agendaFor, notes, notesFor, handler, post, rpc, call };
}

afterEach(() => vi.restoreAllMocks());

describe('HTTP', () => {
  it('OPTIONS: 204 com CORS', async () => {
    const r = await setup().handler(new Request(`${PUBLIC}/functions/v1/mcp`, { method: 'OPTIONS' }));
    expect(r.status).toBe(204);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(r.headers.get('Access-Control-Allow-Headers')).toBe('authorization, content-type, mcp-protocol-version, mcp-session-id');
  });

  it('metadados do recurso sem token', async () => {
    const r = await setup().handler(new Request(`${PUBLIC}/functions/v1/mcp/.well-known/oauth-protected-resource`));
    expect(r.status).toBe(200);
    expect((await r.json()).authorization_servers).toEqual([`${PUBLIC}/auth/v1`]);
  });

  it('outro GET: 405', async () => {
    expect((await setup().handler(new Request(`${PUBLIC}/functions/v1/mcp`))).status).toBe(405);
  });

  it('POST sem token: 401 com desafio, sem tocar na agenda', async () => {
    const s = setup();
    const r = await s.post({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, {});
    expect(r.status).toBe(401);
    expect(r.headers.get('WWW-Authenticate')).toContain('resource_metadata=');
    expect(s.agendaFor).not.toHaveBeenCalled();
  });

  it('corpo grande demais: 413', async () => {
    expect((await setup().post('x'.repeat(MAX_BODY + 1))).status).toBe(413);
  });

  it('JSON inválido: -32700', async () => {
    expect((await (await setup().post('{nope')).json()).error.code).toBe(-32700);
  });

  it('lote (array): -32600', async () => {
    expect((await (await setup().post([{ jsonrpc: '2.0', id: 1, method: 'ping' }])).json()).error.code).toBe(-32600);
  });

  it('notificação: 202 sem corpo', async () => {
    const r = await setup().post({ jsonrpc: '2.0', method: 'notifications/initialized' });
    expect(r.status).toBe(202);
    expect(await r.text()).toBe('');
  });
});

describe('JSON-RPC', () => {
  it('initialize: versão pedida suportada, ferramentas e "hoje" em São Paulo', async () => {
    const { result } = await setup().rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'c', version: '1' } });
    expect(result.protocolVersion).toBe('2025-03-26');
    expect(result.capabilities).toEqual({ tools: {} });
    expect(result.serverInfo).toEqual({ name: 'glife', version: '0.2.0' });
    expect(result.instructions).toContain('Hoje é 2026-12-02 (America/Sao_Paulo)');
  });

  it('initialize: versão desconhecida cai na 2025-06-18', async () => {
    expect((await setup().rpc('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion).toBe('2025-06-18');
  });

  it('"hoje" usa o fuso de São Paulo (02h UTC ainda é o dia anterior)', async () => {
    const agenda = createAgendaRepository(createMemoryRowStore<AgendaRows>(AGENDA_TABLES, USER), USER);
    const handler = createMcpHandler({ verify: async () => claims(), cfg, agendaFor: () => agenda, notesFor: () => createMemoryNotesStore(USER), now: () => new Date('2026-12-03T02:00:00Z') });
    const r = await handler(new Request(`${PUBLIC}/functions/v1/mcp`, { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) }));
    expect((await r.json()).result.instructions).toContain('Hoje é 2026-12-02');
  });

  it('ping: {}', async () => {
    expect((await setup().rpc('ping')).result).toEqual({});
  });

  it('método desconhecido: -32601', async () => {
    expect((await setup().rpc('resources/list')).error.code).toBe(-32601);
  });

  it('tools/list: 54 ferramentas de todos os módulos com esquema e anotações', async () => {
    const { tools } = (await setup().rpc('tools/list')).result;
    expect(tools).toHaveLength(54);
    expect(tools.find((t: { name: string }) => t.name === 'note_folder_trash').annotations).toEqual({ readOnlyHint: false, destructiveHint: true });
    const trash = tools.find((t: { name: string }) => t.name === 'event_trash');
    expect(trash.annotations).toEqual({ readOnlyHint: false, destructiveHint: true });
    expect(trash.inputSchema.type).toBe('object');
    const list = tools.find((t: { name: string }) => t.name === 'agenda_list');
    expect(list.annotations).toEqual({ readOnlyHint: true, destructiveHint: false });
  });

  it('tools/call: cria e lista (texto e conteúdo estruturado)', async () => {
    const s = setup();
    const created = await s.call('event_create', { title: 'Dentista', start_date: '2026-12-03', start_time: '14:00' });
    expect(created.isError).toBeUndefined();
    expect(created.structuredContent.title).toBe('Dentista');
    expect(JSON.parse(created.content[0].text)).toEqual(created.structuredContent);
    const listed = await s.call('agenda_list', { from: '2026-12-01', to: '2026-12-05' });
    expect(listed.structuredContent.items[0].id).toBe(created.structuredContent.id);
  });

  it('tools/call: notas e pastas pelo armazenamento de notas', async () => {
    const s = setup();
    const folder = await s.call('note_folder_create', { name: 'Trabalho' });
    const note = await s.call('notes_create', { title: 'Ata', body_md: 'texto', folder: folder.structuredContent.id });
    expect(note.isError).toBeUndefined();
    expect(note.structuredContent.folder_id).toBe(folder.structuredContent.id);
    expect(s.notesFor).toHaveBeenCalledWith('tok', USER);
    expect(s.agendaFor).not.toHaveBeenCalled();
    const cycle = await s.call('note_folder_update', { folder: folder.structuredContent.id, parent: folder.structuredContent.id });
    expect(cycle).toMatchObject({ isError: true, content: [{ text: 'A pasta não pode ir para dentro dela mesma.' }] });
  });

  it.each([
    ['data impossível', { title: 'X', start_date: '2026-13-40' }],
    ['hora impossível', { title: 'X', start_date: '2026-12-03', start_time: '25:00' }],
    ['título vazio', { title: '', start_date: '2026-12-03' }],
    ['campo desconhecido', { title: 'X', start_date: '2026-12-03', color: 'red' }],
  ])('entrada inválida (%s): isError e nada gravado', async (_n, args) => {
    const s = setup();
    const r = await s.call('event_create', args);
    expect(r.isError).toBe(true);
    expect((await s.agenda.snapshot()).events).toEqual([]);
  });

  it('motivos de entrada inválida em português', async () => {
    const r = await setup().call('event_update', { event: 'e1', title: 5 });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).not.toMatch(/Invalid|expected|received/);
    expect(r.content[0].text).toMatch(/inválid|esperado/i);
  });

  it('não encontrado: isError com motivo, sem ecoar o pedido', async () => {
    const r = await setup().call('event_update', { event: '3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f', title: 'Segredo do dono' });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toBe('Item não encontrado (talvez esteja na lixeira).');
  });

  it('falha de acesso: mensagem genérica e log só com o código', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const base = createAgendaRepository(createMemoryRowStore<AgendaRows>(AGENDA_TABLES, USER), USER);
    const broken = { ...base, createEvent: async () => Promise.reject(new RepositoryError('unavailable')) };
    const r = await setup(broken).call('event_create', { title: 'Segredo do dono', start_date: '2026-12-03' });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toBe('Não foi possível acessar o Glife agora.');
    expect(JSON.stringify(err.mock.calls)).not.toContain('Segredo');
  });

  it('ferramenta desconhecida: -32602', async () => {
    expect((await setup().rpc('tools/call', { name: 'finance_get', arguments: {} })).error.code).toBe(-32602);
  });
});
