// Tabelas locais (SQLite via PowerSync) da galeria. Espelham supabase/migrations (conferido em tests/localSchema.test.ts);
// `media_queue` só existe neste aparelho.
import { Table, column } from '@powersync/common';

import type { SyncTableLabel } from '@/shared/lib/powersync';

const base = { user_id: column.text, created_at: column.text, updated_at: column.text, deleted_at: column.text };

export const galleryTables = {
  media: new Table({
    ...base,
    caption: column.text,
    taken_at: column.text,
    mime: column.text,
    width: column.integer,
    height: column.integer,
    bytes: column.integer,
    thumb_bytes: column.integer,
    uploaded_at: column.text,
  }),
  albums: new Table({ ...base, name: column.text }),
  album_items: new Table({ ...base, album_id: column.text, media_id: column.text }, { indexes: { by_album: ['album_id'], by_media: ['media_id'] } }),
};

export const galleryLocalTables = {
  /** id = id da foto */
  media_queue: new Table(
    { user_id: column.text, step: column.text, attempts: column.integer, next_at: column.text, pause: column.text, created_at: column.text },
    { localOnly: true },
  ),
};

/** Nome de cada tabela na fila de envio de Ajustes › Sincronização (nunca o conteúdo). */
export const galleryTableLabels: Record<keyof typeof galleryTables, SyncTableLabel> = {
  media: { noun: 'Foto', gender: 'f' },
  albums: { noun: 'Álbum', gender: 'm' },
  album_items: { noun: 'Foto do álbum', gender: 'f' },
};
