# Galeria, etapa 1 (Base): plano

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development ou superpowers:executing-plans,
> tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhar.

**Objetivo:** adicionar uma foto (câmera, seletor, arrastar ou colar), vê-la na hora em `/galeria`, e ela subir sozinha para a
nuvem privada sem nunca se perder na fila.

**Arquitetura:** regras puras em `packages/domain/src/gallery` (modelo, fila, encaixe). O app grava os arquivos no aparelho e, numa
transação, a linha `media` (sincronizada) e a da fila (só local). Um enviador executa os passos que a fila manda, pedindo endereços à
função `media-sign`, que controla o espaço em `private.media_objects`.

**Tecnologias:** Expo SDK 58, PowerSync, Supabase (Postgres, Storage, Edge Function em Deno), Zod, vitest, PGlite;
novas: `expo-image-picker` ~58.0.10 e `expo-image-manipulator` ~58.0.16.

**Spec:** `docs/superpowers/specs/2026-12-29-galeria-design.md` (leia junto). Protótipo aprovado: artifact "Glife responsivo
completo", telas "Fotos", "Foto aberta", "Adicionar fotos" e "Primeira vez".

## Regras gerais
- Direto na `main`, sem branch, sem co-autoria. Antes de cada commit: `pnpm lint`, `pnpm typecheck` e `pnpm test` (podem rodar juntos).
- **Só com o ok do dono, cada um na sua vez:** `pnpm sb db push --remote`, publicar a `media-sign`, `pnpm ps deploy sync-config --yes`.
- Foto: lado maior 2.000 px, WebP qualidade 0,8. Miniatura: lado maior 600 px. JPEG quando o navegador não grava WebP.
- Balde `media`: privado, sem políticas, até 5 MB por arquivo, só `image/webp` e `image/jpeg`.
- Espaço: recusa em 950 MB, aviso em 800 MB, total mostrado 1.000 MB (1 MB = 1.000.000 bytes).
- Endereço de envio: 2 h. De leitura: 10 min, até 100 ids por pedido.
- Registros e erros nunca levam legenda, chave de arquivo, endereço assinado ou id de usuário.
- Textos em pt-BR; só tokens do tema; features não se conhecem (`gallery` não importa `auth`, e vice-versa).
- Fora desta etapa: álbuns, filtros, busca, seleção, legenda, lixeira, enviar e baixar (etapa 2); vínculos (3); Espaço das fotos (4). As tabelas de álbum
  já nascem na migração, para publicar o banco e o sync uma vez só. O menu e o bloco do Início vêm para cá (o spec os punha na etapa
  2): sem eles não há como chegar à galeria no celular.

## Foco da revisão (cada item tem teste na tarefa indicada)
1. O Android fecha o app enquanto a câmera está aberta: a foto tirada volta na abertura seguinte (tarefa 9).
2. 30 fotos escolhidas de uma vez, uma delas ilegível: entram 29, com um aviso só sobre a que falhou (tarefa 9).
3. Aparelho sem espaço ao gravar o arquivo: nada fica pela metade e o aviso diz o motivo (tarefa 6).
4. Relógio do aparelho atrasado depois de uma falha: a fila não dorme até a hora antiga; abrir o app ou voltar a rede envia (tarefa 2).
5. Foto panorâmica ou muito alta (10:1): a miniatura e a linha continuam visíveis e tocáveis (tarefa 3).

## Arquivos

| Onde | Arquivo | Responsabilidade |
|---|---|---|
| `packages/domain/src/gallery/` | `model.ts`, `queue.ts`, `layout.ts`, `repository.ts`, `api.ts`, `index.ts` | regras puras e contratos |
| `supabase/migrations/` | `20261229000001_galeria.sql` | tabelas, balde, funções do espaço, gatilho |
| `supabase/functions/media-sign/` | `index.ts`, `handler.ts`, `ledger.ts`, `store.ts` | composição, regras HTTP, contas no banco, arquivos |
| `apps/app/src/features/gallery/data/` | `schema.ts`, `localGallery.ts`, `mediaFiles.ts` + `.native.ts`, `prepareImage.ts`, `mediaApi.ts`, `uploadPart.ts` + `.native.ts`, `uploader.ts`, `recover.ts`, `signOut.ts` | dados |
| `apps/app/src/features/gallery/` | `hooks/GalleryData.tsx`, `hooks/usePhotoUri.ts`, `hooks/usePhotoPicker.ts`, `hooks/useSignOutGuard.tsx`, `components/PhotoGrid.tsx`, `components/PhotoTile.tsx`, `components/AddPhotosSheet.tsx`, `components/DropZone.tsx` + `.web.tsx`, `screens/GalleryScreen.tsx`, `screens/PhotoScreen.tsx`, `index.ts` | telas |
| `apps/app/src/app/` | `galeria/index.tsx`, `galeria/foto/[id].tsx` | rotas finas |

---

## Tarefa 1: modelo da foto

**Arquivos:** criar `packages/domain/src/gallery/model.ts` e `index.ts`; teste `packages/domain/src/gallery/__tests__/model.test.ts`.

**Produz:**
```ts
export const MEDIA = { longSide: 2000, thumbSide: 600, quality: 0.8, fileBytes: 5_000_000, warnBytes: 800_000_000, limitBytes: 950_000_000, totalBytes: 1_000_000_000, viewSeconds: 600, viewBatch: 100 } as const;
export type MediaMime = 'image/webp' | 'image/jpeg';
export type MediaItem = BaseEntity & { caption: string; taken_at: string; mime: MediaMime; width: number; height: number; bytes: number; thumb_bytes: number; uploaded_at: string | null };
export type MediaDraft = Pick<MediaItem, 'taken_at' | 'mime' | 'width' | 'height' | 'bytes' | 'thumb_bytes'> & { caption?: string };
export function newMedia(draft: MediaDraft, userId: string, clock?: () => Date): MediaItem;
export function fitSize(width: number, height: number, max: number): { width: number; height: number };
export function pickTakenAt(from: { exif?: string | null; modified?: number | null; now: Date }): string;
```

- [ ] **Passo 1: teste.** `fitSize`: 4000×3000 com 2000 dá 2000×1500; 800×600 não aumenta; 10000×20 com 600 dá 600×1 (nunca zero).
  `pickTakenAt`: EXIF `"2026:12:24 20:18:00"` vira esse horário local em ISO; EXIF `"0000:00:00 00:00:00"` ou com data no futuro é
  ignorado; sem EXIF usa `modified`; sem os dois usa `now`. `newMedia`: legenda padrão `''`, cortada em 200 caracteres,
  `uploaded_at` nulo; bytes acima de `MEDIA.fileBytes`, medida zero ou mime `image/png` dão erro de validação.
- [ ] **Passo 2:** `pnpm --filter @glife/domain test gallery` falha (módulo não existe).
- [ ] **Passo 3:** implementar com `createEntity` de `../core/index.ts`.
- [ ] **Passo 4:** o mesmo comando passa.
- [ ] **Passo 5:** commit `feat(galeria): modelo da foto`.

## Tarefa 2: regras da fila

**Arquivos:** criar `packages/domain/src/gallery/queue.ts`; teste `__tests__/queue.test.ts`.

**Produz:**
```ts
export type QueuePause = 'auth' | 'space' | 'rejected';
export interface QueueEntry { id: string; step: 'upload' | 'confirm'; attempts: number; next_at: string; pause: QueuePause | null; created_at: string }
export type QueueOutcome = 'uploaded' | 'confirmed' | 'retry' | 'expired' | 'auth' | 'no_space' | 'rejected' | 'gone';
export type KickReason = 'timer' | 'online' | 'foreground' | 'session' | 'space' | 'manual';
export function newQueueEntry(id: string, now: Date): QueueEntry;
/** null = sai da fila */
export function advance(entry: QueueEntry, outcome: QueueOutcome, now: Date): QueueEntry | null;
/** o que esse motivo destrava; devolve só as entradas que mudaram */
export function kick(entries: QueueEntry[], reason: KickReason, now: Date): QueueEntry[];
/** a mais antiga pronta agora, ignorando as fotos na lixeira */
export function nextEntry(entries: QueueEntry[], trashed: ReadonlySet<string>, now: Date): QueueEntry | null;
/** ms até a próxima tentativa; null se nada espera por tempo */
export function wakeIn(entries: QueueEntry[], trashed: ReadonlySet<string>, now: Date): number | null;
export function retryDelayMs(attempts: number): number;
```

- [ ] **Passo 1: teste**, uma linha da tabela de falhas do spec por caso:
  - `retryDelayMs`: 1 → 5.000; 2 → 10.000; 3 → 20.000; 20 → 900.000 (teto de 15 min).
  - `uploaded` leva a `confirm` com `attempts: 0`; `confirmed` e `gone` devolvem `null`.
  - `retry` soma uma tentativa e adia; `expired` volta a `upload` pronto agora, sem somar.
  - `auth`, `no_space` e `rejected` pausam com o motivo `auth`, `space` e `rejected`.
  - `kick`: `online` e `foreground` zeram a espera das que não estão pausadas; `session` solta só `auth`; `space` e `foreground` soltam
    `space`; `manual` solta tudo, inclusive `rejected`; `timer` não muda nada.
  - **Relógio atrasado:** `next_at` um dia à frente de `now` com `foreground` fica pronta agora; `wakeIn` nunca passa de 900.000.
  - `nextEntry`: ordem por `created_at`; foto na lixeira é pulada e a seguinte vai; pausada não sai.
- [ ] **Passo 2:** o teste falha. **Passo 3:** implementar. **Passo 4:** passa.
- [ ] **Passo 5:** commit `feat(galeria): regras da fila de envio`.

## Tarefa 3: encaixe das linhas

**Arquivos:** criar `packages/domain/src/gallery/layout.ts`; teste `__tests__/layout.test.ts`.

**Produz:**
```ts
export interface LayoutPhoto { id: string; ratio: number; month: string } // 'AAAA-MM'
export interface PlacedPhoto { id: string; x: number; y: number; w: number; h: number }
export interface PlacedMonth { month: string; x: number; y: number; w: number; count: number }
export function planGallery(photos: LayoutPhoto[], width: number, compact: boolean): { photos: PlacedPhoto[]; months: PlacedMonth[]; height: number };
export function visibleIn(plan: { photos: PlacedPhoto[] }, top: number, height: number, margin: number): PlacedPhoto[];
export function monthLabel(month: string, now: Date): string; // 'Dezembro' neste ano; 'Dezembro de 2025' nos outros
```
O algoritmo é o do protótipo (`m-galeria.js`: funções `rows`, `put` e `plan1`): escolhe os cortes de linha que minimizam
`log(altura/alvo)²`; vão de 6 px no compacto e 8 nos demais; altura-alvo 156 (compacto), 212 (< 800), 208 (< 1080) e 226; mês curto
divide a linha com o próximo fora do compacto. As constantes ficam no topo do arquivo, com nome.

- [ ] **Passo 1: teste.** Com as 15 proporções do protótipo e larguras 344, 706, 1046 e 1580: nenhuma foto se sobrepõe; toda linha que
  não é a última do mês termina a até 1 px da largura; as alturas dentro de uma linha são iguais. Proporções 10 e 0,1: largura e altura
  ≥ 44 px. Lista vazia: altura 0. 3.000 fotos: menos de 200 ms. `visibleIn` devolve só o que cruza a janela mais a margem.
- [ ] **Passo 2:** o teste falha. **Passo 3:** implementar (limitar a proporção usada no encaixe a 0,4–2,5; a imagem é cortada, não
  esticada). **Passo 4:** passa.
- [ ] **Passo 5:** commit `feat(galeria): encaixe das fotos em linhas`.

## Tarefa 4: banco

**Arquivos:** criar `supabase/migrations/20261229000001_galeria.sql` (skill `migracao-supabase`) e `supabase/tests/gallery.test.ts`;
alterar `supabase/tests/harness.ts` (esquema `storage` mínimo com `buckets`) e `supabase/powersync/sync-streams.yaml`.

**Produz** (todas `security definer`, `set search_path = ''`, executáveis só por `service_role`):
```sql
public.media_reserve(p_user uuid, p_media uuid, p_mime text, p_bytes bigint, p_thumb_bytes bigint, p_limit bigint)
  returns table (status text, provider text, object_key text, thumb_key text)  -- 'ok' | 'stored' | 'no_space' | 'gone'
public.media_confirm(p_user uuid, p_media uuid, p_bytes bigint, p_thumb_bytes bigint) returns boolean
public.media_keys(p_user uuid, p_ids uuid[]) returns table (media_id uuid, state text, provider text, object_key text, thumb_key text)
public.media_usage(p_user uuid) returns bigint
public.media_sweep_list(p_user uuid) returns table (media_id uuid, state text, provider text, object_key text, thumb_key text)
public.media_sweep_done(p_user uuid, p_ids uuid[]) returns void
```

- `public.media`, `public.albums` (`name` 1 a 80) e `public.album_items` com `vida_apply_standard`, publicação e sync. FKs compostas com
  `on delete cascade`; `unique (album_id, media_id) where deleted_at is null`.
- `private.media_objects`: chave `(user_id, media_id)`; `state` em `reserved`, `stored`, `discarded`, `removed`; `reserved_at`,
  `discarded_at`; RLS ligado e `revoke all` de `public, anon, authenticated`.
- Chave: `{user}/{AAAA}/{MM}/{media}.webp` (ou `.jpg`) e `…_thumb.…`, montada em `media_reserve`.
- `media_reserve` usa `pg_advisory_xact_lock` por usuário, como `ai_reserve_budget`. Repetir com a mesma foto renova a reserva sem somar.
- Gatilho `after delete on public.media`: objeto existente vira `discarded`; sem objeto, insere uma linha `removed`, para um envio
  atrasado receber `gone`.
- `media_sweep_list`: `discarded`, mais `reserved` com mais de 24 h. `media_sweep_done`: zera os bytes; passa a `removed` só 3 h
  depois do descarte, porque um endereço de envio ainda pode valer 2 h.
- Balde: `insert into storage.buckets … on conflict (id) do update`, com `public = false`, limite e tipos das Regras gerais.

- [ ] **Passo 1: teste.** `authenticated` não lê nem grava `private.media_objects` e não executa nenhuma das seis funções; sem `aal2`,
  `media` não devolve nada; A não põe foto de B em álbum; mesma foto duas vezes no álbum é recusada; reservar até 950 MB passa e 1 byte a
  mais dá `no_space`; repetir a reserva não soma; `confirm` repetido devolve `true` com o mesmo total; excluir a linha descarta o objeto e
  o próximo `reserve` dá `gone`; excluir antes de reservar também dá `gone`; `sweep_list` ignora reserva de 23 h; o balde é privado.
- [ ] **Passo 2:** `pnpm --filter @glife/supabase test gallery` falha. **Passo 3:** migração, stub e sync. **Passo 4:** passa, junto com
  `rls.test.ts` e `syncStreams.test.ts`.
- [ ] **Passo 5:** commit `feat(galeria): tabelas, balde e controle de espaço`. **Não aplicar no projeto hospedado.**

## Tarefa 5: função `media-sign`

**Arquivos:** criar `packages/domain/src/gallery/api.ts`, `supabase/functions/media-sign/{index,handler,ledger,store}.ts` e
`supabase/tests/mediaSign.test.ts`; alterar `supabase/functions/deno.json` (`@glife/domain/gallery`).

**Consome:** as funções SQL da tarefa 4, `requireAal2`, `MEDIA`.
**Produz:**
```ts
// domain/gallery/api.ts — contrato Zod usado pelos dois lados
export const mediaRequestSchema; // união por `action`: upload {id, mime, bytes, thumb_bytes} · confirm {id} · view {ids, variant: 'thumb'|'full'} · usage · sweep
export type UploadGrant = { status: 'ok'; photo_url: string; thumb_url: string } | { status: 'stored' };
export type ConfirmResult = { bytes: number; thumb_bytes: number };
export type ViewResult = { urls: Record<string, string>; expires_in: number };
export type UsageResult = { used: number; limit: number };
export type MediaErrorCode = 'no_space' | 'gone' | 'missing' | 'invalid' | 'unavailable';
// store.ts
export interface MediaStore { createUploadUrl(key: string): Promise<string>; stat(key: string): Promise<{ bytes: number } | null>; createViewUrls(keys: string[], seconds: number): Promise<Record<string, string>>; remove(keys: string[]): Promise<void> }
// handler.ts
export function createMediaHandler(deps: { verify: VerifyJwt; ledger: MediaLedger; stores: Record<string, MediaStore> }): (req: Request) => Promise<Response>;
```
`MediaLedger` espelha as seis funções SQL, uma a uma. Erros: 409 `no_space`, 410 `gone`, 404 `missing`, 400 `invalid`, 503 `unavailable`,
sempre `{ error, code }`.

- [ ] **Passo 1: teste** (livro de contas e armazenamento em memória): sem token 401; `aal1` 403; ação ou id inválido 400; `upload` já
  guardado devolve `stored` sem endereço; sem espaço 409 e nenhum endereço criado; `confirm` com um arquivo só dá 404 `missing`; `confirm`
  usa o tamanho medido, não o declarado; `view` com id de outro dono omite o id, sem erro; 101 ids 400; `sweep` com reserva vencida e os
  dois arquivos presentes confirma em vez de apagar, e com um só não apaga nada; falha do armazenamento 503, sem chave na resposta nem no
  registro.
- [ ] **Passo 2:** falha. **Passo 3:** implementar (`createSignedUploadUrl` com `upsert: true`; `remove` pela API do Storage; `sweep`
  roda no começo do `upload`, e uma falha dele não impede o envio). **Passo 4:** passa, e
  `deno check --config supabase/functions/deno.json supabase/functions/media-sign/index.ts` não acusa nada.
- [ ] **Passo 5:** commit `feat(galeria): função media-sign`. **Não publicar.**

## Tarefa 6: arquivos no aparelho

**Arquivos:** criar `apps/app/src/features/gallery/data/mediaFiles.ts` (contrato + web, IndexedDB) e `mediaFiles.native.ts`
(`expo-file-system`); teste `apps/app/tests/galleryFiles.test.ts` sobre um disco falso.

**Produz:**
```ts
export type Variant = 'photo' | 'thumb';
export interface MediaPart { mime: MediaMime; bytes: number; body: Blob | string } // string = caminho do arquivo (Android)
export interface PreparedPhoto { media: MediaItem; photo: MediaPart; thumb: MediaPart }
export interface MediaFiles {
  /** grava os dois arquivos e o registro `media` ao lado; tudo ou nada */
  savePending(p: PreparedPhoto): Promise<void>;
  pendingRecords(): Promise<MediaItem[]>;
  pendingPart(id: string, variant: Variant): Promise<MediaPart | null>;
  /** enviada: passa para o cache e apaga o registro */
  settle(id: string): Promise<void>;
  uri(id: string, variant: Variant): Promise<string | null>;
  cache(id: string, variant: Variant, url: string): Promise<string>;
  remove(id: string): Promise<void>;
  clear(what: 'cache' | 'pending' | 'all'): Promise<void>;
}
export function createMediaFiles(userId: string): MediaFiles;
/** apaga pendentes de qualquer outro usuário */
export function dropOtherOwners(userId: string): Promise<void>;
```
Android: `documentos/galeria/{user}/pendentes` e `cache/galeria/{user}`. O registro é escrito por último: sem ele, a foto não conta como
salva. Fotos cheias no cache até 150 MB, saindo as menos vistas; miniaturas não entram nessa conta.

- [ ] **Passo 1: teste.** Sem espaço ao gravar a miniatura: rejeita com `UserFacingError('Seu aparelho está sem espaço para guardar esta
  foto.')` e nada sobra em `pendentes`; registro sem os arquivos é ignorado e limpo; `settle` faz `uri` continuar respondendo;
  `clear('cache')` não toca nos pendentes; passar de 150 MB tira a foto cheia menos vista; `dropOtherOwners` mantém as do dono.
- [ ] **Passo 2:** falha. **Passo 3:** implementar; no web, pedir `navigator.storage.persist()` no primeiro `savePending`.
  **Passo 4:** passa.
- [ ] **Passo 5:** commit `feat(galeria): arquivos das fotos no aparelho`.

## Tarefa 7: repositório local e recuperação

**Arquivos:** criar `packages/domain/src/gallery/repository.ts` e, em `features/gallery/data/`, `schema.ts`, `localGallery.ts` e
`recover.ts`; testes `apps/app/tests/galleryLocal.test.ts`; alterar `apps/app/tests/localSchema.test.ts`.

**Consome:** tarefas 1, 2 e 6. **Produz:**
```ts
export interface GallerySnapshot { media: MediaItem[]; queue: QueueEntry[]; trashed: string[] } // media viva, da mais nova para a mais antiga por taken_at
export interface GalleryRepository {
  snapshot(): Promise<GallerySnapshot>;
  watch(listener: Listener<GallerySnapshot>, onError?: ErrorListener): Unsubscribe;
  /** linha + fila numa transação; id que já existe não muda nada */
  add(media: MediaItem): Promise<void>;
  exists(id: string): Promise<boolean>; // inclui a lixeira
  saveQueue(entries: QueueEntry[]): Promise<void>;
  leaveQueue(id: string): Promise<void>;
  /** marca enviada e tira da fila, numa transação */
  confirmUpload(id: string, sizes: ConfirmResult): Promise<void>;
}
export function createLocalGallery(db: LocalDb, userId: string, clock?: () => Date): GalleryRepository;
export function recoverPending(files: MediaFiles, repo: GalleryRepository): Promise<number>; // quantas voltaram
export const galleryTables, galleryLocalTables, galleryTableLabels; // media, albums, album_items · media_queue
```

- [ ] **Passo 1: teste** (com `createSqliteLocalDb`): `add` grava as duas linhas ou nenhuma; `confirmUpload` grava `uploaded_at` e
  tamanhos e esvazia a fila; fotos de outro dono não aparecem; `recoverPending` recria linha e fila de um registro solto, não duplica o que
  já existe, e só chama `settle` para foto já enviada; foto excluída de vez por outro aparelho sai da fila e perde os arquivos.
- [ ] **Passo 2:** falha. **Passo 3:** implementar. **Passo 4:** passa.
- [ ] **Passo 5:** commit `feat(galeria): dados locais e recuperação de fotos`.

## Tarefa 8: enviador

**Arquivos:** criar `data/mediaApi.ts`, `data/uploadPart.ts` (XHR), `data/uploadPart.native.ts` (`File.upload` com `onProgress`) e
`data/uploader.ts`; testes `apps/app/tests/galleryUploader.test.ts` e `galleryApi.test.ts`.

**Produz:**
```ts
export interface MediaApi { reserve(m: MediaItem): Promise<UploadGrant | QueueOutcome>; confirm(id: string): Promise<ConfirmResult | QueueOutcome>; view(ids: string[], variant: Variant): Promise<Record<string, string>>; usage(): Promise<UsageResult> }
export type UploadPart = (url: string, part: MediaPart, onProgress: (sent: number) => void, signal: AbortSignal) => Promise<QueueOutcome>;
export interface Uploader { kick(reason: KickReason): void; progress(): ReadonlyMap<string, number>; subscribe(l: () => void): () => void; idle(): Promise<void>; stop(): Promise<void> }
export function createUploader(deps: { repo: GalleryRepository; files: MediaFiles; api: MediaApi; upload: UploadPart; exclusive: <T>(fn: () => Promise<T>) => Promise<T>; now?: () => Date }): Uploader;
```
Respostas viram resultado assim: sem rede, 408, 429 e 5xx → `retry`; 401 e 403 da função → `auth`; 409 → `no_space`; 410 → `gone`; 404 no
`confirm` → `expired`; no envio, 400 e 403 → `expired`, 413 e 415 → `rejected`. `exclusive` usa `navigator.locks` no web.

- [ ] **Passo 1: teste** (relógio falso): sucesso envia miniatura, depois foto, confirma e chama `settle`; um envio por vez, na ordem;
  dois `kick` seguidos não duplicam; cair a rede no meio da segunda parte tenta de novo sem perder o arquivo; `stored` pula direto para
  `confirm`; linha que sumiu antes do passo vira `gone` e apaga os arquivos; foto recusada não segura as outras; `stop()` aborta e não
  grava mais nada; `saveQueue` que falha não vira envio em laço; progresso vai de 0 a 1 somando as duas partes.
- [ ] **Passo 2:** falha. **Passo 3:** implementar. **Passo 4:** passa.
- [ ] **Passo 5:** commit `feat(galeria): envio das fotos em fila`.

## Tarefa 9: escolher e preparar

**Arquivos:** `cd apps/app && npx expo install expo-image-picker expo-image-manipulator`; em `app.json`, plugin `expo-image-picker` com
`cameraPermission: "O Glife usa a câmera para você fotografar cupons, refeições e momentos."` e `microphonePermission: false`; criar
`data/prepareImage.ts`, `hooks/usePhotoPicker.ts`; teste `apps/app/tests/galleryPrepare.test.ts`.

**Produz:**
```ts
export interface PhotoSource { uri: string; file?: File; width: number; height: number; exifDate?: string | null; modified?: number | null }
export function prepareImage(source: PhotoSource, userId: string, now: Date): Promise<PreparedPhoto>;
/** uma de cada vez; as que falham viram avisos */
export function addPhotos(sources: PhotoSource[], deps: { userId: string; files: MediaFiles; repo: GalleryRepository; prepare: typeof prepareImage; onAdded: (id: string) => void }): Promise<{ added: string[]; notices: string[] }>;
export function usePhotoPicker(): { camera(): Promise<PhotoSource[]>; library(): Promise<PhotoSource[]>; lost(): Promise<PhotoSource[]> };
```
`lost()` chama `getPendingResultAsync` (Android) e roda na abertura, depois de `recoverPending`.

- [ ] **Passo 1: teste** (manipulador e seletor falsos): 30 fontes com uma ilegível dão 29 e um aviso `Este navegador não abre esta foto.
  Envie em JPG ou PNG.` (no Android: `Não deu para ler uma das fotos.`); nunca duas preparações ao mesmo tempo; quem devolve PNG ao pedir
  WebP é refeito em JPEG; a foto cheia ou a miniatura acima de 5 MB é refeita com qualidade 0,6; `lost()` com foto pendente a adiciona uma
  vez só; câmera negada dá aviso com "Abrir ajustes", sem erro; se `repo.add` falha depois de
  `savePending`, os arquivos são removidos e a foto vira aviso (nada volta sozinho na abertura seguinte).
- [ ] **Passo 2:** falha. **Passo 3:** implementar. **Passo 4:** passa.
- [ ] **Passo 5:** commit `feat(galeria): câmera, seletor e redução das fotos`.

## Tarefa 10: ligar no app e sair da conta

**Arquivos:** criar `hooks/GalleryData.tsx`, `hooks/usePhotoUri.ts`, `hooks/useSignOutGuard.tsx`, `data/signOut.ts`, `index.ts`; alterar
`src/app/_layout.tsx`, `src/app/ajustes.tsx`, `features/auth/components/AccountSection.tsx`; teste `apps/app/tests/gallerySignOut.test.ts`.

**Produz:**
```ts
export function GalleryProvider(p: { db: LocalDb; userId: string | null; children: ReactNode }): ReactNode;
export function useGallery(): { data: GallerySnapshot | null; add(sources: PhotoSource[]): Promise<{ added: string[]; notices: string[] }>; progressOf(id: string): number | null; retry(id: string): void; status: 'ok' | 'offline' | 'space' | 'auth' };
export function usePhotoUri(id: string, variant: Variant): { uri: string | null; state: 'ready' | 'loading' | 'offline' | 'missing' };
export function clearGalleryOnSignOut(): Promise<void>; // chamado em clearSignedOutSession
export function useSignOutGuard(): { confirm(): Promise<boolean>; element: ReactNode };
// AccountSection ganha a prop opcional `beforeSignOut?: () => Promise<boolean>`; a rota ajustes.tsx junta as duas
```
Ao abrir: `dropOtherOwners` → `recoverPending` → `lost()` → `kick('foreground')`. `usePhotoUri` junta os pedidos de miniatura em lotes de
até 100 e reaproveita o endereço por 9 min. A saída só apaga pendentes no Android se o dono escolheu "Sair e perder as fotos"; sessão
encerrada pelo servidor ou "Entrar com a conta" no bloqueio os mantém. No web, apaga sempre.

- [ ] **Passo 1: teste.** Fila vazia: `confirm()` devolve `true` sem perguntar. Com 3 na fila: título `3 fotos ainda não subiram`, ações
  `Enviar e sair` e `Sair e perder as fotos`; sem internet ou sem espaço a primeira fica desligada com o motivo; "Enviar e sair" espera
  `idle()` e só sai se a fila esvaziou; fechar a folha não sai. Nas saídas: escolha explícita apaga tudo; sessão encerrada no Android
  mantém pendentes e apaga o cache; no web apaga tudo; outra conta que entra não vê nem herda nada.
- [ ] **Passo 2:** falha. **Passo 3:** implementar; `galleryTables`, `galleryLocalTables` e `galleryTableLabels` entram em
  `createLocalSync` e `syncLabels`. **Passo 4:** passa, junto com `authTransitions.test.ts` e `boundaries.test.ts`.
- [ ] **Passo 5:** commit `feat(galeria): provedor e saída da conta sem perder fotos`.

## Tarefa 11: telas

**Arquivos:** criar os componentes, as duas telas e as rotas da tabela; alterar `shared/navigation/sideNavItems.ts`, `SideNav.tsx`,
`routeMotion.ts`, `src/app/_layout.tsx` (rotas), `features/today/screens/TodayScreen.tsx` e `components/ArtTile.tsx`; testes
`apps/app/tests/sideNavItems.test.ts` e `galleryScreen.test.ts` (textos e estados em funções puras). Use a skill `tela-modulo`.

- **Fotos:** `Screen` com título "Galeria" e contagem ("15 fotos", "1 foto"); `PhotoGrid` com `planGallery` e `visibleIn` pelo `onScroll`;
  "Adicionar" como CTA (rodapé no celular, tonal no cabeçalho da folha). Sem fotos: tela "Primeira vez" do protótipo.
- **PhotoTile:** miniatura com `expo-image`, progresso no canto enquanto sobe, e selo "Não subiu", "Sem espaço" ou "Esperando a internet".
- **Adicionar:** folha com "Tirar foto" e "Escolher fotos"; no computador, área de arrastar. Soltar ou colar em qualquer ponto de
  `/galeria` também adiciona. Aviso "Foto adicionada" ou "3 fotos adicionadas".
- **Foto aberta:** cresce da miniatura; anterior e próxima por arrastar, setas na tela e no teclado; Esc e voltar fecham na mesma posição da
  lista; detalhes com data, tamanho e situação do envio; "Tentar de novo" se não subiu. "Usada em" só na etapa 3.
- **Entrada:** "Galeria" no menu lateral (grupo `spaces`, rota `/galeria`, ícone `Images`) e bloco no Início com a contagem, na posição do
  protótipo (depois de Dieta, antes de Glife IA).

- [ ] **Passo 1: teste.** `navKeyOf(['galeria', 'foto', '[id]'])` é `gallery`; contagem no singular e plural; estado do selo para cada
  `pause`, sem rede e enviada; foto vizinha no início e no fim da lista é nula.
- [ ] **Passo 2:** falha. **Passo 3:** implementar. **Passo 4:** `pnpm test`, `pnpm lint` e `pnpm typecheck` passam.
- [ ] **Passo 5:** conferir no Chrome, com a rede cortada (a nuvem ainda não existe): adicionar, reabrir, ver "Esperando a internet"; em
  360, 800, 1366 e 1920 px, claro e escuro, com "reduzir movimento" ligado e desligado.
- [ ] **Passo 6:** commit `feat(galeria): telas Fotos e Foto aberta`.

## Tarefa 12: publicar e conferir de verdade

- [x] **Passo 1:** skill `revisao-seguranca`, com atenção ao balde sem políticas, à `media-sign` e ao esquema `private`.
- [ ] **Passo 2:** com o ok do dono: backup (`pg_dump`) e `pnpm sb db push --remote`; rodar `supabase/tests/rls_check.sql` (zero linhas).
- [ ] **Passo 3:** com o ok do dono: `pnpm sb functions deploy media-sign --import-map supabase/functions/deno.json`.
- [ ] **Passo 4:** com o ok do dono: `pnpm ps validate`, `pnpm ps deploy sync-config` (prévia) e `pnpm ps deploy sync-config --yes`.
- [ ] **Passo 5:** abrir o endereço direto de um arquivo do balde sem assinatura: tem de ser recusado.
- [ ] **Passo 6:** APK pela skill `release-android` e, no aparelho do dono: foto em modo avião sobe ao voltar a rede e aparece no Chrome;
  fechar o app no meio do envio e reabrir; tirar foto pela câmera; sair com foto na fila (as duas opções); foto com localização chega sem
  ela.
- [ ] **Passo 7:** atualizar `STATUS.md`, `docs/CHANGELOG.md` e a Fase 5 do plano; commit `docs(status): base da galeria`.
