// Cliente da Edge Function `media-sign`. Falha vira o resultado que a fila entende; nunca aparece texto técnico.
import {
  confirmResultSchema,
  uploadGrantSchema,
  usageResultSchema,
  viewResultSchema,
  type ConfirmResult,
  type MediaItem,
  type MediaRequest,
  type QueueOutcome,
  type UploadGrant,
  type UsageResult,
} from '@glife/domain/gallery';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Variant } from './mediaFilesCore';

export interface MediaApi {
  reserve(media: MediaItem): Promise<UploadGrant | QueueOutcome>;
  confirm(id: string): Promise<ConfirmResult | QueueOutcome>;
  /** id → endereço; foto que a nuvem não tem fica de fora */
  view(ids: string[], variant: Variant): Promise<Record<string, string>>;
  usage(): Promise<UsageResult>;
  /** apaga os arquivos das fotos excluídas de vez */
  sweep(): Promise<void>;
}

/** Erro da função: sem código HTTP = sem rede. */
function outcomeOf(error: unknown): QueueOutcome {
  const status = (error as { context?: { status?: unknown } } | null)?.context?.status;
  if (status === 401 || status === 403) return 'auth';
  if (status === 409) return 'no_space';
  if (status === 410) return 'gone';
  if (status === 400) return 'rejected';
  return 'retry';
}
const isMissing = (error: unknown) => (error as { context?: { status?: unknown } } | null)?.context?.status === 404;

interface Parser<T> {
  safeParse(data: unknown): { success: true; data: T } | { success: false };
}

export function createMediaApi(supabase: SupabaseClient): MediaApi {
  const invoke = (body: MediaRequest) => supabase.functions.invoke('media-sign', { body });
  const read = async <T>(body: MediaRequest, schema: Parser<T>): Promise<T> => {
    const { data, error } = await invoke(body);
    if (error) throw error;
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new Error('Resposta inesperada da galeria');
    return parsed.data;
  };
  return {
    reserve: (m) => read({ action: 'upload', id: m.id, mime: m.mime, bytes: m.bytes, thumb_bytes: m.thumb_bytes }, uploadGrantSchema).catch(outcomeOf),
    // Os arquivos não chegaram: pede outro endereço e manda de novo.
    confirm: (id) => read({ action: 'confirm', id }, confirmResultSchema).catch((e: unknown) => (isMissing(e) ? 'expired' : outcomeOf(e))),
    view: async (ids, variant) => (await read({ action: 'view', ids, variant: variant === 'thumb' ? 'thumb' : 'full' }, viewResultSchema)).urls,
    usage: () => read({ action: 'usage' }, usageResultSchema),
    sweep: async () => {
      const { error } = await invoke({ action: 'sweep' });
      if (error) throw error;
    },
  };
}
