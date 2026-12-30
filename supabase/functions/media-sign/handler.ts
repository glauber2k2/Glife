// Edge Function `media-sign`: autoriza enviar e ver fotos do próprio usuário, com endereços de curta duração, e garante o
// limite de espaço. Exige sessão aal2. O app pede pelo id da foto; a chave do arquivo nunca sai daqui. Registros levam só a
// ação e o código: nunca legenda, chave, endereço ou usuário.
import { MEDIA, mediaRequestSchema, type MediaErrorCode, type MediaRequest } from '@glife/domain/gallery';

import { requireAal2, type VerifyJwt } from '../_shared/auth.ts';
import type { MediaLedger, MediaObject } from './ledger.ts';
import type { MediaStore } from './store.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

const ERRORS: Record<MediaErrorCode, [number, string]> = {
  no_space: [409, 'Sem espaço para mais fotos.'],
  gone: [410, 'Esta foto foi excluída.'],
  missing: [404, 'O arquivo da foto não chegou.'],
  invalid: [400, 'Pedido inválido.'],
  unavailable: [503, 'Não deu para falar com o armazenamento. Tente de novo.'],
};
const fail = (code: MediaErrorCode) => json({ error: ERRORS[code][1], code }, ERRORS[code][0]);

export function createMediaHandler(deps: { verify: VerifyJwt; ledger: MediaLedger; stores: Record<string, MediaStore> }) {
  const { ledger, stores } = deps;
  const storeOf = (provider: string): MediaStore => {
    const store = stores[provider];
    if (!store) throw new Error('provedor desconhecido');
    return store;
  };

  /** Mede os dois arquivos no provedor; null no que não existe. */
  const measure = (o: Pick<MediaObject, 'provider' | 'object_key' | 'thumb_key'>) => {
    const store = storeOf(o.provider);
    return Promise.all([store.stat(o.object_key), store.stat(o.thumb_key)]);
  };

  /** Apaga os arquivos das excluídas de vez e resolve as reservas vencidas. */
  async function sweep(userId: string): Promise<void> {
    const done: string[] = [];
    const discarded = new Map<string, MediaObject[]>();
    for (const o of await ledger.sweepList(userId)) {
      if (o.state === 'discarded') {
        discarded.set(o.provider, [...(discarded.get(o.provider) ?? []), o]);
        continue;
      }
      const [photo, thumb] = await measure(o);
      if (photo && thumb) await ledger.confirm(userId, o.media_id, photo.bytes, thumb.bytes);
      else if (!photo && !thumb) done.push(o.media_id);
    }
    for (const [provider, list] of discarded) {
      await storeOf(provider).remove(list.flatMap((o) => [o.object_key, o.thumb_key]));
      done.push(...list.map((o) => o.media_id));
    }
    if (done.length) await ledger.sweepDone(userId, done);
  }

  async function run(userId: string, req: MediaRequest): Promise<Response> {
    switch (req.action) {
      case 'upload': {
        // A faxina pode abrir espaço para esta foto, mas não é motivo para recusá-la.
        await sweep(userId).catch(() => console.error('media-sign', 'sweep', 'unavailable'));
        const r = await ledger.reserve(userId, req);
        if (r.status === 'no_space' || r.status === 'gone') return fail(r.status);
        if (r.status === 'stored') return json({ status: 'stored' });
        const store = storeOf(r.provider);
        const [photo_url, thumb_url] = await Promise.all([store.createUploadUrl(r.object_key), store.createUploadUrl(r.thumb_key)]);
        return json({ status: 'ok', photo_url, thumb_url });
      }
      case 'confirm': {
        const [object] = await ledger.keys(userId, [req.id]);
        if (!object) return fail('missing');
        if (object.state === 'discarded' || object.state === 'removed') return fail('gone');
        const [photo, thumb] = await measure(object);
        if (!photo || !thumb) return fail('missing');
        if (!(await ledger.confirm(userId, req.id, photo.bytes, thumb.bytes))) return fail('gone');
        return json({ bytes: photo.bytes, thumb_bytes: thumb.bytes });
      }
      case 'view': {
        const urls: Record<string, string> = {};
        const stored = (await ledger.keys(userId, req.ids)).filter((o) => o.state === 'stored');
        const keyOf = (o: MediaObject) => (req.variant === 'thumb' ? o.thumb_key : o.object_key);
        for (const provider of new Set(stored.map((o) => o.provider))) {
          const list = stored.filter((o) => o.provider === provider);
          const signed = await storeOf(provider).createViewUrls(list.map(keyOf), MEDIA.viewSeconds);
          for (const o of list) if (signed[keyOf(o)]) urls[o.media_id] = signed[keyOf(o)]!;
        }
        return json({ urls, expires_in: MEDIA.viewSeconds });
      }
      case 'usage':
        return json({ used: await ledger.usage(userId), limit: MEDIA.limitBytes });
      case 'sweep':
        await sweep(userId);
        return json({ ok: true });
    }
  }

  return async function handler(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
    const auth = await requireAal2(req, deps.verify);
    if ('status' in auth) return json({ error: auth.error }, auth.status);

    const parsed = mediaRequestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail('invalid');
    try {
      return await run(auth.userId, parsed.data);
    } catch {
      console.error('media-sign', parsed.data.action, 'unavailable');
      return fail('unavailable');
    }
  };
}
