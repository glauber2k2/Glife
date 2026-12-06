// Período de uma marcação na tela Marcações (protótipo Bíblia, 06/12/2026): Hoje · Esta semana · o mês ("Outubro";
// com o ano quando é de outro ano).
const DAY_MS = 86_400_000;
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function recordBucket(iso: string, now: Date = new Date()): string {
  const when = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(when)) / DAY_MS);
  if (days <= 0) return 'Hoje';
  if (days < 7) return 'Esta semana';
  const month = MONTHS[when.getMonth()]!;
  return when.getFullYear() === now.getFullYear() ? month : `${month} de ${when.getFullYear()}`;
}

/** Grupos na ordem dos itens (que já vêm do mais novo para o mais antigo). */
export function groupRecords<T extends { at: string }>(items: readonly T[], now: Date = new Date()): { title: string; items: T[] }[] {
  const out: { title: string; items: T[] }[] = [];
  for (const it of items) {
    const title = recordBucket(it.at, now);
    const last = out[out.length - 1];
    if (last?.title === title) last.items.push(it);
    else {
      const prev = out.find((g) => g.title === title);
      if (prev) prev.items.push(it);
      else out.push({ title, items: [it] });
    }
  }
  return out;
}
