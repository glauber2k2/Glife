// Contrato dos dados da galeria no aparelho: fotos e álbuns (sincronizam) e a fila de envio (só deste aparelho).
import type { ErrorListener, Listener, Unsubscribe } from '../core/index.ts';
import type { Album, AlbumItem } from './albums.ts';
import type { ConfirmResult } from './api.ts';
import type { MediaItem } from './model.ts';
import type { QueueEntry } from './queue.ts';

export interface GallerySnapshot {
  /** fora da lixeira, da mais nova para a mais antiga pela data da foto */
  media: MediaItem[];
  queue: QueueEntry[];
  /** ids na lixeira: o envio delas espera */
  trashed: string[];
  /** a última excluída primeiro */
  trash: MediaItem[];
  /** só os que não foram excluídos (ver `albumViews`) */
  albums: Album[];
  albumItems: AlbumItem[];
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

  /** Aparada e cortada em `CAPTION_MAX`; vazia tira a legenda. */
  setCaption(id: string, caption: string): Promise<void>;
  /** As que já estão lá mantêm o prazo. */
  trash(ids: string[]): Promise<void>;
  restore(ids: string[]): Promise<void>;
  /** Linha, vez na fila e itens de álbum, só do que está na lixeira. Devolve os ids apagados. */
  deleteForever(ids: string[]): Promise<string[]>;
  /** ids na lixeira desde antes de `cutoff` (ver `trashCutoff`) */
  expired(cutoff: string): Promise<string[]>;

  /** Álbum e fotos, juntos ou nenhum. Foto que não existe mais fica de fora. Devolve o id. */
  createAlbum(name: string, mediaIds: string[]): Promise<string>;
  renameAlbum(id: string, name: string): Promise<void>;
  /** Devolve só as que não estavam no álbum (é o que o "Desfazer" tira). */
  addToAlbum(albumId: string, mediaIds: string[]): Promise<string[]>;
  removeFromAlbum(albumId: string, mediaIds: string[]): Promise<void>;
  /** As fotos continuam na galeria. */
  trashAlbum(id: string): Promise<void>;
  restoreAlbum(id: string): Promise<void>;
  /** Apaga de vez os álbuns excluídos antes de `cutoff`, com os itens deles. */
  purgeAlbums(cutoff: string): Promise<void>;
}
