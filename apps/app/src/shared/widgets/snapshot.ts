// O retrato que os widgets desenham: cada feature preenche a sua fatia, só com o que aparece na tela inicial. Fica no
// aparelho (AsyncStorage) e some ao sair da conta. O que muda com o relógio leva os próximos dias junto.
import type { MealLog, MealPlanItem } from '@glife/domain/diet';
import type { IsoDate, LocalTime } from '@glife/domain/time';

export interface AgendaWidgetItem {
  kind: 'event' | 'reminder';
  id: string;
  date: IsoDate;
  /** null = dia inteiro */
  time: LocalTime | null;
  /** evento: quando acaba neste dia (null = sem fim marcado) */
  end: LocalTime | null;
  title: string;
  place: string | null;
  done: boolean;
  /** lembrete único: se ninguém fizer, continua aparecendo como atrasado (o que se repete dá lugar ao próximo) */
  stays: boolean;
  /** aviso do aparelho deste lembrete, para cancelar ao concluir */
  notice: string | null;
}

export interface AgendaSlice {
  /** por dia e hora; lembrete atrasado mantém a data em que venceu */
  items: AgendaWidgetItem[];
  /** dias com evento, do começo do mês em diante */
  busy: IsoDate[];
}

export type WidgetMeal = Pick<MealPlanItem, 'id' | 'name' | 'time' | 'description' | 'weekdays' | 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>;
export type WidgetMealLog = Pick<MealLog, 'id' | 'date' | 'time' | 'plan_id' | 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>;

export interface DietSlice {
  plan: WidgetMeal[];
  logs: WidgetMealLog[];
  goals: { kcal: number | null; protein: number | null; carbs: number | null; fat: number | null };
}

export interface WidgetPlanDay {
  /** o dia do calendário em que isto vale */
  date: IsoDate;
  planId: string;
  n: number;
  total: number;
  label: string;
  /** capítulos do dia que ainda faltam */
  unread: string[];
  done: boolean;
  /** 0..1 do plano inteiro */
  progress: number;
  /** quanto o plano anda ao ler o dia */
  gain: number;
  href: string;
}

export interface BibleSlice {
  verses: { date: IsoDate; ref: string; text: string; href: string }[];
  /** null = nunca abriu o leitor */
  last: { title: string; verse: number | null; progress: number; href: string } | null;
  plan: WidgetPlanDay[];
}

export interface ShoppingSlice {
  list: { id: string; name: string; items: { id: string; name: string; on: boolean }[] } | null;
}

export interface InvestmentsSlice {
  /** null = nenhum ativo aberto */
  portfolio: { totalCents: number; monthPct: number; line: number[] } | null;
}

export interface InboxSlice {
  count: number;
  last: string | null;
}

export interface WidgetNote {
  id: string;
  title: string;
  text: string;
  at: string;
}
export interface NotesSlice {
  recent: WidgetNote[];
  pinned: WidgetNote | null;
}

export interface AlbumSlice {
  /** as que já estão no aparelho; `ratio` = largura / altura */
  album: { id: string; name: string; count: number; photos: { uri: string; ratio: number }[] } | null;
}

export interface WidgetSlices {
  agenda: AgendaSlice;
  diet: DietSlice;
  bible: BibleSlice;
  shopping: ShoppingSlice;
  investments: InvestmentsSlice;
  inbox: InboxSlice;
  notes: NotesSlice;
  album: AlbumSlice;
}

/** Fatia ausente = a feature ainda não leu os dados. */
export type WidgetSnapshot = { v: typeof SNAPSHOT_VERSION; owner: string } & Partial<WidgetSlices>;

/** Mudou o formato de uma fatia? Suba a versão: o retrato antigo é ignorado até o app abrir. */
export const SNAPSHOT_VERSION = 1;

export function parseSnapshot(raw: string | null): WidgetSnapshot | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return null;
    const s = v as WidgetSnapshot;
    return s.v === SNAPSHOT_VERSION && typeof s.owner === 'string' && s.owner ? s : null;
  } catch {
    return null;
  }
}
