// Contrato dos dados da galeria no aparelho: fotos (sincronizam) e a fila de envio (só deste aparelho).
import type { ErrorListener, Listener, Unsubscribe } from '../core/index.ts';
import type { ConfirmResult } from './api.ts';
import type { MediaItem } from './model.ts';
import type { QueueEntry } from './queue.ts';

export interface GallerySnapshot {
  /** fora da lixeira, da mais nova para a mais antiga pela data da foto */
  media: MediaItem[];
  queue: QueueEntry[];
  /** ids na lixeira: o envio delas espera */
  trashed: string[];
}

export interface GalleryRepository {
  snapshot(): Promise<GallerySnapshot>;
  watch(listener: Listener<GallerySnapshot>, onError?: ErrorListener): Unsubscribe;
  /** Foto e vez na fila, juntas ou nenhuma. O que já existe não muda; foto já enviada não volta para a fila. */
  add(media: MediaItem): Promise<void>;
  /** Inclui a lixeira. */
  exists(id: string): Promise<boolean>;
  /** Atualiza as que ainda estão na fila (nunca traz de volta uma que saiu). */
  saveQueue(entries: QueueEntry[]): Promise<void>;
  leaveQueue(id: string): Promise<void>;
  /** Marca enviada e tira da fila, juntas. */
  confirmUpload(id: string, sizes: ConfirmResult): Promise<void>;
}
