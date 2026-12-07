// Textos da conversa do Glife (protótipo de 04/12/2026): saudação pela hora, frase de estado do cabeçalho e a
// etiqueta de data no topo das mensagens.
import { localNow, type IsoDate } from '@glife/domain/time';

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function greeting(hour: number): string {
  if (hour < 5 || hour >= 18) return 'Boa noite!';
  return hour < 12 ? 'Bom dia!' : 'Boa tarde!';
}

export interface ChatStatusInput {
  listening: boolean;
  busy: boolean;
  /** a resposta acabou de chegar (o mascote sorri) */
  happy: boolean;
  /** há texto no campo */
  draft: boolean;
  hour: number;
}

export function chatStatus({ listening, busy, happy, draft, hour }: ChatStatusInput): string {
  if (listening) return 'Ouvindo';
  if (busy) return 'Pensando';
  if (happy) return 'Feito. Mais alguma coisa?';
  if (draft) return 'Lendo com você';
  return `${greeting(hour)} Como posso ajudar?`;
}

const dayBefore = (date: IsoDate): IsoDate => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10) as IsoDate;
};

/** "Hoje · 14:32", "Ontem · 21:47" ou "sáb, 05/12 · 09:05" (hora local de quando a conversa começou). */
export function chatDateTag(iso: string, today: IsoDate): string {
  const { date, time } = localNow(new Date(iso));
  if (date === today) return `Hoje · ${time}`;
  if (date === dayBefore(today)) return `Ontem · ${time}`;
  const weekday = WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];
  return `${weekday}, ${date.slice(8, 10)}/${date.slice(5, 7)} · ${time}`;
}

/** Hora à direita na lista de conversas: "14:32" (hoje e ontem), "ter" (últimos 7 dias) ou "28/11". */
export function conversationTime(iso: string, today: IsoDate): string {
  const { date, time } = localNow(new Date(iso));
  if (date === today || date === dayBefore(today)) return time;
  const days = Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${date}T12:00:00Z`)) / 86_400_000);
  if (days > 0 && days < 7) return WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]!;
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}
