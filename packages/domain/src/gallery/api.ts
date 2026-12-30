// Contrato da Edge Function `media-sign`, usado pelo servidor (validar o pedido) e pelo app (validar a resposta).
import { z } from 'zod';

import { MEDIA, fileBytesSchema, mediaMimeSchema } from './model.ts';

const id = z.uuid();
export const mediaRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('upload'), id, mime: mediaMimeSchema, bytes: fileBytesSchema, thumb_bytes: fileBytesSchema }),
  z.strictObject({ action: z.literal('confirm'), id }),
  z.strictObject({ action: z.literal('view'), ids: z.array(id).min(1).max(MEDIA.viewBatch), variant: z.enum(['thumb', 'full']) }),
  z.strictObject({ action: z.literal('usage') }),
  z.strictObject({ action: z.literal('sweep') }),
]);
export type MediaRequest = z.infer<typeof mediaRequestSchema>;

export const uploadGrantSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ok'), photo_url: z.url(), thumb_url: z.url() }),
  z.object({ status: z.literal('stored') }),
]);
export type UploadGrant = z.infer<typeof uploadGrantSchema>;

export const confirmResultSchema = z.object({ bytes: z.number().int().min(1), thumb_bytes: z.number().int().min(1) });
export type ConfirmResult = z.infer<typeof confirmResultSchema>;

export const viewResultSchema = z.object({ urls: z.record(z.string(), z.url()), expires_in: z.number() });
export type ViewResult = z.infer<typeof viewResultSchema>;

export const usageResultSchema = z.object({ used: z.number(), limit: z.number() });
export type UsageResult = z.infer<typeof usageResultSchema>;

/** 409 sem espaço · 410 excluída de vez · 404 arquivo ausente · 400 pedido inválido · 503 serviço fora */
export type MediaErrorCode = 'no_space' | 'gone' | 'missing' | 'invalid' | 'unavailable';
