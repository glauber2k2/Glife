// Seleção de várias fotos. Funções puras.
import type { MediaItem } from '@glife/domain/gallery';

export function toggle(selected: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selected);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** As marcadas que ainda existem, na ordem da tela: outro aparelho pode ter excluído alguma no meio. */
export const present = (selected: ReadonlySet<string>, media: MediaItem[]): MediaItem[] => media.filter((m) => selected.has(m.id));

export const selectionTitle = (count: number): string => (count === 0 ? 'Toque nas fotos' : count === 1 ? '1 selecionada' : `${count} selecionadas`);
