// Galeria ao vivo (fotos e fila), composta na raiz com o banco local, o dono da sessão e a `media-sign`.
import type { LocalDb } from '@glife/domain/core';
import type { GalleryRepository, GallerySnapshot } from '@glife/domain/gallery';
import type { SearchSource } from '@glife/domain/search';
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { syncedAfter, useSyncOnline, useSyncState } from '@/shared/lib/powersync';
import { createSnapshotProvider } from '@/shared/lib/snapshotProvider';

import { exclusive } from '../data/exclusive';
import { galleryExit } from '../data/exit';
import { createGallerySearchSources } from '../data/gallerySearch';
import { createLocalGallery } from '../data/localGallery';
import type { MediaApi } from '../data/mediaApi';
import { createMediaFiles, dropOtherOwners } from '../data/mediaFiles';
import { createPhotoLoader, type PhotoLoader } from '../data/photoLoader';
import { photoPicker } from '../data/photoPicker';
import { prepareImage, type PhotoSource } from '../data/prepareImage';
import { openGallerySession, type AddResult, type GallerySession } from '../data/session';
import { createUploader, type Uploader } from '../data/uploader';
import { uploadPart } from '../data/uploadPart';

const gallery = createSnapshotProvider<GalleryRepository, GallerySnapshot>('a galeria', (db, userId) => createLocalGallery(db, userId));
// Com nome de hook: chamar pelo objeto congelaria a tela (o React Compiler guarda o resultado).
const useSnapshot = gallery.use;
const useSnapshotMaybe = gallery.useMaybe;

interface Live {
  /** quando a conta abriu nesta tela */
  since: number;
  session: GallerySession;
  uploader: Uploader;
  loader: PhotoLoader;
}
/** null sem conta aberta */
const LiveContext = createContext<Live | null>(null);

export function GalleryProvider({ db, userId, api, children }: { db: LocalDb; userId: string | null; api: MediaApi; children: ReactNode }) {
  return (
    <gallery.Provider db={db} userId={userId}>
      <GalleryRunner userId={userId} api={api}>
        {children}
      </GalleryRunner>
    </gallery.Provider>
  );
}

function GalleryRunner({ userId, api, children }: { userId: string | null; api: MediaApi; children: ReactNode }) {
  const repo = useSnapshotMaybe()?.repo ?? null;
  const online = useSyncOnline();
  const [live, setLive] = useState<Live | null>(null);

  useEffect(() => {
    if (!repo || !userId) return;
    const files = createMediaFiles(userId);
    const uploader = createUploader({ repo, files, api, upload: uploadPart, exclusive });
    const session = openGallerySession({ userId, repo, files, uploader, prepare: prepareImage, lost: photoPicker.lost, dropOtherOwners, sweep: api.sweep });
    galleryExit.opened(session);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLive({ since: Date.now(), session, uploader, loader: createPhotoLoader({ files, view: api.view }) });
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      session.kick('session');
      session.kick('foreground');
    });
    return () => {
      sub.remove();
      setLive(null);
      void session.close();
    };
  }, [repo, userId, api]);

  useEffect(() => {
    if (online) live?.session.kick('online');
  }, [online, live]);

  const sync = useSyncState();
  const fresh = !!live && syncedAfter(sync, live.since);
  useEffect(() => {
    if (fresh) void live?.session.purge();
  }, [fresh, live]);

  return <LiveContext.Provider value={live}>{children}</LiveContext.Provider>;
}

const NOTHING: AddResult = { added: [], notices: [] };

export interface Gallery {
  repo: GalleryRepository;
  /** null enquanto a primeira leitura não termina */
  data: GallerySnapshot | null;
  online: boolean;
  add(sources: PhotoSource[]): Promise<AddResult>;
  /** tenta de novo tudo o que está parado */
  retry(): void;
  /** apaga de vez o que está na lixeira; devolve quantas */
  remove(ids: string[]): Promise<number>;
}

/** Telas da galeria (só existem com conta aberta). */
export function useGallery(): Gallery {
  const { data, repo } = useSnapshot();
  const live = useContext(LiveContext);
  const online = useSyncOnline();
  return useMemo(
    () => ({
      repo,
      data,
      online,
      add: async (sources) => (live && sources.length ? live.session.add(sources) : NOTHING),
      retry: () => live?.session.kick('manual'),
      remove: async (ids) => (live ? live.session.remove(ids) : 0),
    }),
    [repo, data, online, live],
  );
}

const NO_SOURCES: SearchSource[] = [];
/** Fontes da busca do app; vazias sem conta. */
export function useGallerySearchSources(): SearchSource[] {
  const repo = useSnapshotMaybe()?.repo;
  return useMemo(() => (repo ? createGallerySearchSources(repo) : NO_SOURCES), [repo]);
}

/** Quantas fotos há (bloco do Início); null sem conta ou antes da primeira leitura. */
export const usePhotoCount = (): number | null => useSnapshotMaybe()?.data?.media.length ?? null;

/** Situação da fila e sessão, para a saída da conta. */
export function useGalleryExit() {
  const snapshot = useSnapshotMaybe()?.data ?? null;
  const live = useContext(LiveContext);
  const online = useSyncOnline();
  return { queue: snapshot?.queue ?? null, session: live?.session ?? null, online };
}

export const usePhotoLoader = (): PhotoLoader | null => useContext(LiveContext)?.loader ?? null;

const noStore = () => () => undefined;
/** De 0 a 1 enquanto a foto sobe; null fora disso. */
export function useUploadProgress(id: string): number | null {
  const uploader = useContext(LiveContext)?.uploader;
  return useSyncExternalStore(
    uploader?.subscribe ?? noStore,
    () => uploader?.progress().get(id) ?? null,
    () => null,
  );
}
