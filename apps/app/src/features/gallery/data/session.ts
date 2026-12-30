// A galeria enquanto a conta está aberta: recupera o que ficou pela metade, adiciona fotos e conversa com o enviador.
// Fechar espera o que está em curso e garante que nada mais é gravado (o banco e os arquivos vão ser apagados).
import { trashCutoff } from '@glife/domain/core';
import type { GalleryRepository, KickReason } from '@glife/domain/gallery';

import { addPhotos } from './addPhotos';
import type { MediaFiles } from './mediaFilesCore';
import type { PhotoSource, prepareImage } from './prepareImage';
import { recoverPending } from './recover';
import { removePhotos } from './removePhotos';
import type { Uploader } from './uploader';

/** Tempo para a exclusão chegar ao servidor antes de pedir a limpeza dos arquivos de lá. */
export const SWEEP_WAIT_MS = 15_000;

/** Quantos arquivos o servidor apaga por limpeza (`media_sweep_list`). */
const SWEEP_BATCH = 100;

export interface AddResult {
  added: string[];
  /** motivos das que não entraram, sem repetir */
  notices: string[];
}

export interface GallerySession {
  /** Termina quando a abertura acabou de arrumar o que ficou da última vez. */
  ready: Promise<void>;
  add(sources: PhotoSource[]): Promise<AddResult>;
  kick(reason: KickReason): void;
  /** Fotos que ainda não subiram, inclusive as que estão sendo preparadas. */
  pending(): Promise<number>;
  /** Tenta enviar todas agora; true = não falta nenhuma. */
  sendAll(): Promise<boolean>;
  /** Apaga de vez o que está na lixeira. Devolve quantas. */
  remove(ids: string[]): Promise<number>;
  /**
   * Apaga de vez o que passou de 30 dias na lixeira. Só depois de receber o que há na nuvem: outro aparelho pode ter
   * restaurado a foto, e apagar pela cópia antiga daqui a apagaria de todos.
   */
  purge(): Promise<void>;
  close(): Promise<void>;
}

export function openGallerySession(deps: {
  userId: string;
  repo: GalleryRepository;
  files: MediaFiles;
  uploader: Uploader;
  prepare: typeof prepareImage;
  /** fotos de quando o sistema fechou o app com a câmera aberta */
  lost: () => Promise<PhotoSource[]>;
  dropOtherOwners: (userId: string) => Promise<void>;
  /** apaga da nuvem os arquivos das fotos excluídas de vez */
  sweep: () => Promise<void>;
}): GallerySession {
  const { userId, repo, files, uploader, prepare, lost, dropOtherOwners, sweep } = deps;
  let closing: Promise<void> | null = null;
  const isClosed = () => closing !== null;

  // Cada passo da abertura é independente: um disco com problema não pode impedir o envio das outras fotos.
  const attempt = async <T>(what: string, run: () => Promise<T>): Promise<T | null> => {
    if (isClosed()) return null;
    try {
      return await run();
    } catch (e) {
      console.warn(`Galeria: falha ao ${what}`, e instanceof Error ? e.name : '');
      return null;
    }
  };
  /** apagadas de vez cujos arquivos ainda estão na nuvem */
  let toSweep = 0;
  const tidy = (async () => {
    await attempt('limpar fotos de outra conta', () => dropOtherOwners(userId));
    await attempt('recuperar fotos', () => recoverPending(files, repo));
    kick('session');
    kick('foreground');
    void sweepCloud();
  })();

  // Sem internet não faz mal: o próximo envio e a próxima abertura fazem a mesma limpeza.
  async function sweepCloud() {
    const rounds = Math.max(1, Math.ceil(toSweep / SWEEP_BATCH));
    toSweep = 0;
    try {
      for (let i = 0; i < rounds && !isClosed(); i++) await sweep();
    } catch {
      // fica para a próxima
    }
  }
  let sweepTimer: ReturnType<typeof setTimeout> | null = null;
  let removing: Promise<unknown> = Promise.resolve();
  const remove = (ids: string[]): Promise<number> => {
    if (isClosed()) return Promise.resolve(0);
    const job = removePhotos(ids, { repo, files }).then(({ length }) => {
      if (length && !isClosed()) {
        toSweep += length;
        if (sweepTimer) clearTimeout(sweepTimer);
        sweepTimer = setTimeout(() => void sweepCloud(), SWEEP_WAIT_MS);
      }
      return length;
    });
    removing = Promise.allSettled([removing, job]);
    return job;
  };

  function kick(reason: KickReason) {
    if (!isClosed()) uploader.kick(reason);
  }

  // Pedidos seguidos entram em fila: uma foto preparada por vez.
  let adding: Promise<unknown> = tidy;
  /** escolhidas que ainda não entraram na fila */
  let preparing = 0;
  const add = (sources: PhotoSource[]): Promise<AddResult> => {
    let left = sources.length;
    preparing += left;
    const onDone = () => {
      left--;
      preparing--;
    };
    const job = adding
      .then(() => addPhotos(sources, { userId, files, repo, prepare, closed: isClosed, onAdded: () => kick('timer'), onDone }))
      .finally(() => (preparing -= left));
    adding = job.catch(() => undefined);
    return job;
  };
  const ready = tidy.then(async () => {
    const sources = await attempt('recuperar a foto da câmera', lost);
    if (sources?.length) await add(sources);
  });

  const pending = async () => {
    const s = await repo.snapshot();
    return preparing + s.queue.filter((q) => !s.trashed.includes(q.id)).length;
  };

  return {
    ready,
    add,
    kick,
    pending,
    remove,
    async purge() {
      await tidy;
      const cutoff = trashCutoff();
      await attempt('limpar a lixeira', async () => remove(await repo.expired(cutoff)));
      await attempt('limpar álbuns excluídos', () => repo.purgeAlbums(cutoff));
    },
    async sendAll() {
      await adding;
      kick('manual');
      await uploader.idle();
      return (await pending()) === 0;
    },
    close: () => (closing ??= (async () => {
      if (sweepTimer) clearTimeout(sweepTimer);
      await uploader.stop();
      await removing;
      await ready;
      await adding;
    })()),
  };
}
