import type { Note } from '@glife/domain/notes';

/**
 * A nota que a lista já tinha em mãos, entregue ao editor que vai abrir. Sem ela o editor entra vazio e
 * monta o corpo inteiro no meio do deslize da tela (travadinhas). Só serve para desenhar: o editor só
 * aceita edição depois de ler a nota gravada. Uma por vez; abrir outra nota troca a semente.
 */
let seed: Note | null = null;

export function seedNote(note: Note) {
  seed = note;
}

/** Leitura sem consumir (o React pode chamar o inicializador duas vezes). */
export function noteSeed(id: string): Note | undefined {
  return seed?.id === id ? seed : undefined;
}

export function clearNoteSeed(id: string) {
  if (seed?.id === id) seed = null;
}
