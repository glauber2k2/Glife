// O que existe dentro de um item do cofre. Só circula cifrado (seal.ts) ou em memória, com o cofre aberto.
import { z } from 'zod';

export const itemContentSchema = z.object({
  kind: z.enum(['login', 'note']),
  name: z.string().max(200),
  username: z.string().max(500),
  password: z.string().max(2000),
  sites: z.array(z.string().max(253)).max(20),
  apps: z.array(z.string().max(200)).max(20),
  notes: z.string().max(10_000),
  favorite: z.boolean(),
  /** quando a senha mudou pela última vez (ISO) */
  passwordChangedAt: z.string(),
});

export type ItemContent = z.infer<typeof itemContentSchema>;

export function blankContent(kind: ItemContent['kind'], now: string): ItemContent {
  return { kind, name: '', username: '', password: '', sites: [], apps: [], notes: '', favorite: false, passwordChangedAt: now };
}

/** Só o endereço do site, sem `www`, caminho nem porta. Texto que não é endereço: null. */
export function cleanSite(text: string): string | null {
  const host = text
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/^.*@/, '')
    .replace(/:\d*$/, '')
    .replace(/^www\./, '');
  return host && !/\s/.test(host) ? host : null;
}
