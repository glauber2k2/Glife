// Histórico de um item: toda edição é uma versão nova. A atual é a mais recente; empate decide pelo id,
// então dois aparelhos que editaram no mesmo instante mostram a mesma.
import type { ItemContent } from './model.ts';

export interface VersionStamp {
  id: string;
  createdAt: string;
}

/** O banco pode devolver a data com espaço no lugar do `T`. */
const time = (iso: string) => Date.parse(iso.replace(' ', 'T'));

const newestFirst = (a: VersionStamp, b: VersionStamp) => time(b.createdAt) - time(a.createdAt) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

export const orderVersions = <V extends VersionStamp>(versions: readonly V[]): V[] => [...versions].sort(newestFirst);

export const currentVersion = <V extends VersionStamp>(versions: readonly V[]): V | null => orderVersions(versions)[0] ?? null;

/** Data da próxima versão: sempre depois da atual, mesmo com o relógio do aparelho atrasado. */
export function nextVersionTime(current: VersionStamp | null, now: Date): string {
  const at = current ? Math.max(now.getTime(), time(current.createdAt) + 1) : now.getTime();
  return new Date(at).toISOString();
}

export function nextContent(old: ItemContent, edit: Partial<Omit<ItemContent, 'passwordChangedAt'>>, now: Date): ItemContent {
  const next = { ...old, ...edit };
  return next.password === old.password ? next : { ...next, passwordChangedAt: now.toISOString() };
}
