// Livro de contas dos arquivos: as funções SQL `media_*` (só service_role executa), uma a uma.
import { MEDIA } from '@glife/domain/gallery';

export interface MediaObject {
  media_id: string;
  state: 'reserved' | 'stored' | 'discarded' | 'removed';
  provider: string;
  object_key: string;
  thumb_key: string;
}
type Place = Pick<MediaObject, 'provider' | 'object_key' | 'thumb_key'>;
export type Reservation = ({ status: 'ok' } & Place) | ({ status: 'stored' } & Place) | { status: 'no_space' } | { status: 'gone' };

export interface MediaLedger {
  reserve(userId: string, photo: { id: string; mime: string; bytes: number; thumb_bytes: number }): Promise<Reservation>;
  /** false = não existe ou foi excluída */
  confirm(userId: string, id: string, bytes: number, thumbBytes: number): Promise<boolean>;
  /** só as do dono; removidas podem vir sem chave */
  keys(userId: string, ids: string[]): Promise<MediaObject[]>;
  usage(userId: string): Promise<number>;
  sweepList(userId: string): Promise<MediaObject[]>;
  sweepDone(userId: string, ids: string[]): Promise<void>;
}

/** O pedaço do cliente Supabase usado aqui. */
export interface RpcClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}

export function createLedger(client: RpcClient): MediaLedger {
  const call = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await client.rpc(fn, args);
    if (error) throw new Error(`ledger: ${fn}`);
    return data as T;
  };
  return {
    async reserve(userId, p) {
      const args = { p_user: userId, p_media: p.id, p_mime: p.mime, p_bytes: p.bytes, p_thumb_bytes: p.thumb_bytes, p_limit: MEDIA.limitBytes };
      const [row] = await call<Reservation[]>('media_reserve', args);
      if (!row) throw new Error('ledger: media_reserve');
      return row;
    },
    confirm: (userId, id, bytes, thumbBytes) => call('media_confirm', { p_user: userId, p_media: id, p_bytes: bytes, p_thumb_bytes: thumbBytes }),
    keys: (userId, ids) => call('media_keys', { p_user: userId, p_ids: ids }),
    usage: async (userId) => Number(await call('media_usage', { p_user: userId })),
    sweepList: (userId) => call('media_sweep_list', { p_user: userId }),
    sweepDone: async (userId, ids) => void (await call('media_sweep_done', { p_user: userId, p_ids: ids })),
  };
}
