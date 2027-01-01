// O que o cofre aberto já sabe e ajuda a preencher: nome pelo site, contas usadas, site e senha repetidos. Só em memória.
import type { Listed } from './list.ts';
import { cleanSite } from './model.ts';

/** Segundo nível que não é o nome de ninguém (`com` em `loja.com.br`). */
const SHARED = new Set(['com', 'co', 'org', 'net', 'gov', 'edu', 'ac']);

const capital = (text: string) => (text === text.toLowerCase() ? text.charAt(0).toUpperCase() + text.slice(1) : text);

/** "https://www.minhaloja.com.br/entrar" → "Minhaloja". Nome de app fica como foi escrito; sem nome, vazio. */
export function siteName(text: string): string {
  const typed = text.trim();
  if (!/[./:]/.test(typed)) return capital(typed);
  const host = cleanSite(typed);
  if (!host || /^[\d.]+$/.test(host)) return '';
  const labels = host.split('.').slice(0, -1);
  if (labels.length > 1 && SHARED.has(labels.at(-1)!)) labels.pop();
  return capital(labels.at(-1) ?? '');
}

const others = <T extends Listed>(items: readonly T[], except: string | null) => items.filter((i) => i.id !== except);

/** Item que já guarda este site. */
export function sameSite<T extends Listed>(items: readonly T[], site: string, except: string | null): T | null {
  const clean = cleanSite(site);
  return (clean && others(items, except).find((i) => i.content?.sites.includes(clean))) || null;
}

/** Outro item com exatamente esta senha. */
export function samePassword<T extends Listed>(items: readonly T[], password: string, except: string | null): T | null {
  return (password && others(items, except).find((i) => i.content?.password === password)) || null;
}

/** Usuários e e-mails já guardados, do mais usado para o menos. */
export function usedAccounts(items: readonly Listed[], limit: number): string[] {
  const count = new Map<string, number>();
  for (const { content } of items) if (content?.username) count.set(content.username, (count.get(content.username) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name]) => name);
}
