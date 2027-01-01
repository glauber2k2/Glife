// Nova senha e edição: do que foi digitado ao que é gravado, e em que campo está o problema.
import { cleanSite, siteName, type ItemContent } from '@glife/domain/vault';

/** De onde vem a senha: sorteada, frase ou digitada. */
export type FormMode = 'random' | 'phrase' | 'own';
export type FormField = 'name' | 'site' | 'sites' | 'password';
export type FormReading = { ok: true; content: ItemContent } | { ok: false; field: FormField; message: string };

const refuse = (field: FormField, message: string): FormReading => ({ ok: false, field, message });
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function readForm(form: ItemContent, needsPassword: boolean): FormReading {
  const [first = '', ...rest] = form.sites.map((s) => s.trim());
  const name = form.name.trim() || siteName(first);
  if (!name) return form.kind === 'note' ? refuse('name', 'Dê um nome para achar depois.') : refuse('site', 'Diga o site ou dê um nome.');
  const sites: string[] = [];
  for (const [i, text] of [first, ...rest].entries()) {
    // "Banco Aurora" no campo do site é o nome do app, não um endereço.
    if (!text || (i === 0 && !text.includes('.') && same(text, name))) continue;
    const site = cleanSite(text);
    if (!site) return refuse(i === 0 ? 'site' : 'sites', 'Confira o site: só o endereço, como exemplo.com.');
    if (!sites.includes(site)) sites.push(site);
  }
  if (needsPassword && !form.password) return refuse('password', 'Falta a senha.');
  return { ok: true, content: { ...form, name, username: form.username.trim(), sites, notes: form.notes.trimEnd() } };
}

/** `suggested`: a senha foi sorteada pelo Glife ao abrir a tela; sozinha ela não é algo a perder. */
export function hasChanges(start: ItemContent, form: ItemContent, suggested: boolean): boolean {
  const plain = (c: ItemContent) => JSON.stringify({ ...c, sites: c.sites.filter(Boolean), password: suggested ? '' : c.password });
  return plain(start) !== plain(form);
}
