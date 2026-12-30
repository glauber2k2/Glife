# Galeria, etapa 2 (Galeria): plano

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development ou superpowers:executing-plans,
> tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhar.

**Objetivo:** organizar as fotos que já entram na galeria: álbuns, legenda, busca, seleção, enviar, baixar e lixeira.

**Arquitetura:** regras puras em `packages/domain/src/gallery` (álbum, busca, colagem). O repositório local ganha álbuns, legenda e lixeira;
a sessão ganha a exclusão definitiva (arquivos, linha e nuvem). Enviar e baixar passam por uma porta única, com um módulo nativo pequeno
no Android. Nenhuma mudança no servidor: tabelas, sync e a ação `sweep` já foram publicados na etapa 1.

**Tecnologias:** Expo SDK 58, PowerSync, Zod, vitest; módulo local em Kotlin (Expo Modules API). Nenhuma biblioteca nova.

**Spec:** `docs/superpowers/specs/2026-12-29-galeria-design.md` (leia junto). Protótipo aprovado: artifact "Glife responsivo completo",
telas "Fotos", "Álbuns", "Álbum aberto", "Buscar fotos", "Selecionar fotos", "Foto aberta", "Novo álbum", "Pôr no álbum".

## Diferenças em relação ao spec (o dono aprova junto com o plano)
1. **Filtros por módulo vão para a etapa 3.** "Notas", "Finanças", "Sem vínculo" e os outros dependem dos vínculos, que só nascem lá; agora
   sairiam sempre vazios. Pelo mesmo motivo ficam para lá o botão "Vincular", "Vinculado a" e achar foto pelo nome do item vinculado.
2. **`expo-sharing` não entra.** No Android ele envia um arquivo por vez, e o protótipo envia várias fotos. O `expo-media-library`, que
   salvaria no aparelho, pede acesso à galeria inteira, o que o spec proíbe. No lugar dos dois: um módulo nosso, só com
   "enviar arquivos" e "salvar em Imagens › Glife", sem permissão nova no Android 10 em diante.
3. **"Tirar do álbum"** ◆: o protótipo põe foto em álbum e não tem como tirar. Entra no menu da foto aberta a partir de um álbum.
4. **"Lixeira das fotos"** entra no menu da galeria, no lugar de "Espaço das fotos", que chega na etapa 4.

## Regras gerais
- Direto na `main`, sem branch, sem co-autoria. Antes de cada commit: `bash .superpowers/sdd/check.sh` (lint, tipos e testes juntos).
- Nenhuma tarefa toca em `supabase/`. Gerar APK e subir para o Git: só com o ok do dono, cada um na sua vez.
- Legenda até 200 caracteres (`CAPTION_MAX`), nome de álbum de 1 a 80 (`ALBUM_NAME_MAX`), sempre aparados.
- Lixeira: 30 dias, contados de `deleted_at`. Excluir álbum nunca exclui foto.
- Enviar ou baixar: até 100 fotos por vez (`EXPORT_MAX`).
- Toda ação que esconde algo tem "Desfazer" no aviso. Várias linhas na mesma ação: uma transação só.
- Erros e registros nunca levam legenda, nome de álbum, endereço assinado ou id de usuário.
- Textos em pt-BR; só tokens do tema; padrão "folha"; claro e escuro; 320 a 2560 px. Marcar uma foto não muda o tamanho dela.
- Fora desta etapa: vínculos e filtros (3), Espaço das fotos e avisos de 800/950 MB (4), mover foto entre álbuns, capa escolhida.

## Foco da revisão (cada item tem teste na tarefa indicada)
1. Os dois aparelhos põem a mesma foto no mesmo álbum sem internet: vira uma linha só, sem erro na sincronização (tarefas 1 e 3).
2. Apagar de vez uma foto que ainda não subiu, com o app fechando no meio: ela não volta sozinha na abertura seguinte (tarefa 4).
3. "Enviar" 40 fotos no navegador: baixar demora, a permissão do clique vence, e o envio ainda funciona (tarefa 5).
4. Uma foto selecionada é excluída por outro aparelho: a contagem e as ações ignoram a que sumiu (tarefa 6).
5. Aparelho com o relógio atrasado muda uma legenda: a tela atualiza mesmo com `updated_at` menor que o das outras (tarefa 3).

## Arquivos

| Onde | Arquivo | Responsabilidade |
|---|---|---|
| `packages/domain/src/core/` | `uuid.ts`, `trash.ts` (novos) | `uuidV5` (sai de `finance/recurrence.ts`) e `trashCutoff` (sai de `notes/model.ts`) |
| `packages/domain/src/gallery/` | `albums.ts`, `find.ts`, `collage.ts` (novos), `repository.ts`, `index.ts` | álbum, busca, colagem, contrato |
| `apps/app/modules/photo-export/` | `expo-module.config.json`, `index.ts`, `android/…/PhotoExportModule.kt` | enviar vários arquivos, salvar em Imagens |
| `apps/app/src/features/gallery/data/` | `localAlbums.ts`, `removePhotos.ts`, `exportPhotos.ts`, `savePhoto.ts` + `.native.ts`, `selection.ts`, `gallerySearch.ts` (novos), `localGallery.ts`, `session.ts`, `mediaApi.ts`, `photoText.ts` | dados |
| `apps/app/src/features/gallery/hooks/` | `usePhotoActions.tsx`, `useSelection.ts`, `useExport.tsx` (novos), `GalleryData.tsx`, `useAddPhotos.tsx` | ações com aviso e "Desfazer" |
| `apps/app/src/features/gallery/components/` | `SelectionBar.tsx`, `AlbumGrid.tsx`, `AlbumCover.tsx`, `AlbumPhotos.tsx`, `AlbumPicker.tsx`, `NewAlbumSheet.tsx`, `NameSheet.tsx`, `FullPhoto.tsx` (novos), `PhotoGrid.tsx`, `PhotoTile.tsx` | peças |
| `apps/app/src/features/gallery/screens/` | `AlbumScreen.tsx`, `PhotoTrashScreen.tsx` (novos), `GalleryScreen.tsx`, `PhotoScreen.tsx` | telas |
| `apps/app/src/app/galeria/` | `album/[id].tsx`, `lixeira.tsx` | rotas finas |

---

## Tarefa 1: álbum e busca no domínio

**Arquivos:** criar `core/uuid.ts`, `core/trash.ts`, `gallery/albums.ts`, `gallery/find.ts`; alterar `core/index.ts`, `finance/recurrence.ts`,
`notes/model.ts` (reexporta de `core`, sem mudar quem usa), `gallery/index.ts`; testes `gallery/__tests__/albums.test.ts` e `find.test.ts`.

**Produz:**
```ts
// core
export function uuidV5(namespace: string, value: string): string;
export const TRASH_RETENTION_DAYS = 30;
export function trashCutoff(now?: Date, days?: number): string;
// gallery/albums.ts
export const ALBUM_NAME_MAX = 80;
export const ALBUM_ITEM_NAMESPACE = '5d0c1f3a-7b62-5e84-9c1d-2f6a8b3e4d70'; // nunca mudar
export type Album = BaseEntity & { name: string };
export type AlbumItem = BaseEntity & { album_id: string; media_id: string };
export function newAlbum(name: string, userId: string, clock?: () => Date): Album; // nome vazio = RepositoryError('validation')
export function newAlbumItem(albumId: string, mediaId: string, userId: string, clock?: () => Date): AlbumItem; // id = uuidV5 de `album|foto`
/** álbum com as fotos vivas, da mais nova para a mais antiga */
export interface AlbumView { id: string; name: string; photos: MediaItem[] }
export function albumViews(albums: Album[], items: AlbumItem[], media: MediaItem[]): AlbumView[]; // último criado primeiro
// gallery/find.ts
export function findPhotos(media: MediaItem[], albums: AlbumView[], query: string): { photos: MediaItem[]; albums: AlbumView[] };
```

- [ ] **Passo 1: teste.** `newAlbumItem` com o mesmo álbum e foto dá o mesmo `id` em duas chamadas, e outro `id` para outra foto. Nome
  `'  Serra '` vira `'Serra'`; `'   '` é recusado; 81 caracteres viram 80. `albumViews`: foto na lixeira não aparece; álbum sem foto fica, com
  lista vazia; item cuja foto não existe é ignorado. `findPhotos`: `'cafe'` acha a legenda "Café da pausa"; `'natal'` acha as fotos do álbum
  "Natal em família" e o álbum; duas palavras precisam casar as duas; `''` devolve todas as fotos e nenhum álbum.
- [ ] **Passo 2:** `pnpm --filter @glife/domain test gallery` falha (módulos não existem).
- [ ] **Passo 3:** implementar; a busca usa `matchesWords` de `../search/index.ts` sobre legenda + nomes dos álbuns da foto.
- [ ] **Passo 4:** passa, junto com `test finance` e `test notes` (as funções só mudaram de lugar).
- [ ] **Passo 5:** commit `feat(galeria): álbum e busca de fotos`.

## Tarefa 2: colagem do álbum

**Arquivos:** criar `gallery/collage.ts`; teste `__tests__/collage.test.ts`.

**Produz:**
```ts
export function planAlbum(photos: { id: string; ratio: number }[], width: number, height: number, compact: boolean): { photos: PlacedPhoto[]; height: number };
```
É a função `colagem` do protótipo (`m-galeria.js`). Até 6 fotos: testa as divisões da área em dois (lado a lado ou empilhadas) e fica com a
que menos corta as fotos, com multa de 0,12 × log(maior área ÷ menor área); até 4 fotos testa também a ordem. Mais de 6: as linhas
justificadas de `layout.ts` (exportar `splitRows` e `placeRow` dentro da pasta), altura-alvo 150 no compacto e 190 fora. Vão 6 e 8.

- [ ] **Passo 1: teste.** Com 1 a 6 fotos de proporções 1, 1,333 e 0,75, em 344×385, 706×607 e 640×700: nada se sobrepõe, nada passa da
  largura, a soma das áreas mais os vãos cobre o retângulo usado (diferença até 1%). Proporções 10 e 0,1: lados ≥ 44 px. Zero fotos:
  altura 0. 300 fotos: menos de 100 ms. A mesma entrada dá sempre a mesma saída.
- [ ] **Passo 2:** falha. **Passo 3:** implementar. **Passo 4:** passa, com `layout.test.ts`.
- [ ] **Passo 5:** commit `feat(galeria): colagem do álbum`.

## Tarefa 3: álbuns, legenda e lixeira no aparelho

**Arquivos:** alterar `packages/domain/src/gallery/repository.ts` e `localGallery.ts`; criar `localAlbums.ts`; teste
`apps/app/tests/galleryAlbums.test.ts`.

**Produz** (soma ao que existe; `trashed` continua, a fila usa):
```ts
export interface GallerySnapshot { media: MediaItem[]; queue: QueueEntry[]; trashed: string[]; trash: MediaItem[]; /** só vivos */ albums: Album[]; albumItems: AlbumItem[] }
// GalleryRepository
setCaption(id: string, caption: string): Promise<void>;
trash(ids: string[]): Promise<void>;
restore(ids: string[]): Promise<void>;
/** linha, vez na fila e itens de álbum; só do que está na lixeira. Devolve os ids apagados. */
deleteForever(ids: string[]): Promise<string[]>;
/** ids na lixeira desde antes de `cutoff` */
expired(cutoff: string): Promise<string[]>;
createAlbum(name: string, mediaIds: string[]): Promise<string>;
renameAlbum(id: string, name: string): Promise<void>;
/** devolve só as que não estavam lá (é o que o "Desfazer" tira) */
addToAlbum(albumId: string, mediaIds: string[]): Promise<string[]>;
removeFromAlbum(albumId: string, mediaIds: string[]): Promise<void>;
trashAlbum(id: string): Promise<void>;
restoreAlbum(id: string): Promise<void>;
/** álbuns excluídos antes de `cutoff`, com os itens deles */
purgeAlbums(cutoff: string): Promise<void>;
```
- `trash` da mais recente exclusão para a mais antiga. Item tirado do álbum fica com `deleted_at`; pôr de novo revive a mesma linha, porque
  o `id` é fixo. O banco local não tem cascata: `deleteForever` e `purgeAlbums` apagam os itens também.
- O sinal do `watch` passa a cobrir as três tabelas e a usar `group_concat(id || updated_at || coalesce(deleted_at, ''))` no lugar de
  `count || max(updated_at)`: com o relógio atrasado o máximo não muda e a tela ficaria velha.
- **Limite conhecido:** o conector descarta o resto da transação quando o servidor recusa uma linha. Se outro aparelho apagou de vez uma das
  fotos enquanto este estava sem internet, as que vinham depois dela na mesma ação podem não entrar no álbum. É raro, nenhuma foto se
  perde e basta pôr de novo; mudar o conector mexeria em todos os módulos.

- [ ] **Passo 1: teste.** Legenda aparada e cortada em 200, e a linha da fila não muda. Mandar 3 fotos para a lixeira e restaurar devolve a
  mesma lista; foto de outro dono não muda. `deleteForever` ignora foto fora da lixeira. `expired` com corte de 30 dias pega a de 31 e deixa a
  de 29. Pôr a mesma foto duas vezes dá uma linha e a segunda chamada devolve `[]`; tirar e pôr de novo mantém o `id`. Criar álbum com
  uma escrita que falha no meio não deixa álbum nem itens. Excluir e restaurar o álbum devolve as mesmas fotos. **Relógio atrasado:** com
  uma foto de `updated_at` em 2027, `setCaption` em 2026 ainda chama quem está em `watch`.
- [ ] **Passo 2:** `cd apps/app && npx vitest run tests/galleryAlbums.test.ts` falha. **Passo 3:** implementar. **Passo 4:** passa, com
  `tests/galleryLocal.test.ts`.
- [ ] **Passo 5:** commit `feat(galeria): álbuns, legenda e lixeira no aparelho`.

## Tarefa 4: apagar de vez

**Arquivos:** criar `data/removePhotos.ts`; alterar `session.ts`, `mediaApi.ts` (`sweep(): Promise<void>`), `GalleryData.tsx`; teste
`tests/galleryRemove.test.ts`.

**Produz:**
```ts
export function removePhotos(ids: string[], deps: { repo: GalleryRepository; files: MediaFiles }): Promise<string[]>;
// GallerySession
/** devolve quantas foram apagadas */
remove(ids: string[]): Promise<number>;
```
- **Ordem:** primeiro os arquivos do aparelho, depois a linha. Ao contrário, o app fechando no meio deixaria o registro da foto pendente, e
  `recoverPending` a traria de volta.
- Só apaga arquivo de foto que está na lixeira (confere no `snapshot` antes).
- Na abertura, depois de recuperar as pendentes: `expired(trashCutoff())` passa por `removePhotos`, e `purgeAlbums(trashCutoff())`.
- `api.sweep()` roda uma vez por abertura e 15 s depois de uma exclusão (o `DELETE` precisa chegar ao servidor antes). Falha é ignorada: o
  próximo envio faz a mesma limpeza.

- [ ] **Passo 1: teste.** Foto pendente na lixeira: `remove` apaga os três arquivos, a linha e a vez na fila. **Queda no meio:** com
  `deleteForever` falhando, a abertura seguinte não ressuscita a foto e ela segue na lixeira. Id fora da lixeira: arquivos intactos. Na
  abertura some a de 31 dias e fica a de 29. `sweep` com erro não derruba nada; depois de `close` nada mais roda.
- [ ] **Passo 2:** falha. **Passo 3:** implementar. **Passo 4:** passa, com `tests/gallerySession.test.ts`.
- [ ] **Passo 5:** commit `feat(galeria): exclusão definitiva e limpeza de 30 dias`.

## Tarefa 5: enviar e baixar

**Arquivos:** criar o módulo `apps/app/modules/photo-export/`, `data/exportPhotos.ts`, `data/savePhoto.ts` + `.native.ts`,
`hooks/useExport.tsx`; alterar `.gitignore`; teste `tests/galleryExport.test.ts`.

**Produz:**
```ts
export const EXPORT_MAX = 100;
export interface ExportFile { uri: string; name: string; mime: MediaMime }
export type Shared = 'shared' | 'saved' | 'cancelled' | 'needs_tap';
// exportPhotos.ts: puro, com `load` injetado
export function collectPhotos(media: MediaItem[], load: PhotoLoader['load'], onStep: (done: number) => void, signal: AbortSignal): Promise<{ files: ExportFile[]; missing: number }>;
export function fileName(media: MediaItem, taken: ReadonlySet<string>): string; // 'Mesa da ceia.webp'; sem legenda, 'Foto 2026-12-24 20h18.webp'; repetido ganha ' 2'
// savePhoto(.native).ts
export function shareFiles(files: ExportFile[]): Promise<Shared>;
export function saveFiles(files: ExportFile[]): Promise<void>;
// useExport.tsx
export function useExport(): { share(media: MediaItem[]): void; save(media: MediaItem[]): void; element: ReactNode };
```
- **Android** (Kotlin): `share(uris, mime)` monta `ACTION_SEND` ou `ACTION_SEND_MULTIPLE` com os endereços de conteúdo do
  `FileSystemFileProvider` que o `expo-file-system` já registra (`File.contentUri`), `ClipData` e `FLAG_GRANT_READ_URI_PERMISSION`;
  `save(uri, name, mime)` grava pelo `MediaStore` em `Pictures/Glife` com `IS_PENDING`, apagando a linha se a cópia falhar. No Android 9 ou
  anterior salvar exigiria permissão: "Baixar" abre o compartilhar. Mime misturado vira `image/*`.
- **Web:** `navigator.canShare({ files })` decide entre compartilhar e baixar um por um. `NotAllowedError` (o clique venceu enquanto baixava)
  devolve `needs_tap`; `AbortError` devolve `cancelled`.
- `useExport` mostra "Preparando 3 de 12" numa folha com "Cancelar". Com `needs_tap`, a folha fica com "Suas fotos estão prontas" e o botão
  "Enviar". Faltou alguma: "2 fotos não estão neste aparelho e precisam de internet", e segue com as outras; nenhuma: só o aviso. Acima de
  100: "Envie até 100 fotos por vez". Salvo: "Foto salva em Imagens, na pasta Glife" no Android e "Foto baixada" no navegador.
- `.gitignore` tem `android/`, que esconderia o código nativo do módulo: acrescentar `!apps/app/modules/*/android/`.

- [ ] **Passo 1: teste.** `fileName`: tira `/ \ : * ? " < > |`, corta em 80, legenda só de símbolos cai na data, dois iguais não colidem.
  `collectPhotos`: carrega uma por vez, conta as que faltam, para ao cancelar. Web com `navigator` falso: compartilha as 40; sem
  `canShare` baixa as 40; `NotAllowedError` dá `needs_tap` e o segundo toque compartilha sem baixar de novo.
- [ ] **Passo 2:** falha. **Passo 3:** implementar. **Passo 4:** passa; `git check-ignore apps/app/modules/photo-export/android/build.gradle`
  não devolve nada.
- [ ] **Passo 5:** em `C:\gl`, `npx expo prebuild --clean` e `gradlew :photo-export:compileReleaseKotlin` terminam sem erro.
- [ ] **Passo 6:** commit `feat(galeria): enviar e baixar fotos`.

## Tarefa 6: seleção

**Arquivos:** criar `data/selection.ts`, `hooks/useSelection.ts`, `hooks/usePhotoActions.tsx`, `components/SelectionBar.tsx`,
`components/AlbumPicker.tsx`; alterar `PhotoGrid.tsx`, `PhotoTile.tsx`, `GalleryScreen.tsx`; teste `tests/gallerySelection.test.ts`.

**Produz:**
```ts
// selection.ts
export function toggle(selected: ReadonlySet<string>, id: string): Set<string>;
export function present(selected: ReadonlySet<string>, media: MediaItem[]): MediaItem[]; // na ordem da tela, sem as que sumiram
export function selectionTitle(count: number): string; // 'Toque nas fotos' · '1 selecionada' · '3 selecionadas'
// usePhotoActions.tsx: cada uma com aviso e "Desfazer"
export function usePhotoActions(): { trash(ids: string[]): Promise<boolean>; putInAlbum(albumId: string, ids: string[]): Promise<boolean>; takeFromAlbum(albumId: string, ids: string[]): Promise<boolean>; setCaption(id: string, caption: string): Promise<boolean> };
// PhotoTile / PhotoGrid: nova prop
selection?: { selected: ReadonlySet<string>; onToggle: (id: string) => void };
```
- Entrar: segurar a foto, "Selecionar fotos" no menu, ou no computador clicar no círculo que surge ao passar o mouse, ou Ctrl/⌘ + clique.
  Sair: X, voltar do Android, Esc, ou concluir uma ação.
- Cabeçalho: X, título da contagem, "Todas"/"Nenhuma". A barra (`SelectionBar`) flutua embaixo com "Pôr no álbum", "Enviar" e "Lixeira";
  desligada sem nada marcado; no celular fica no lugar da barra de abas. A grade é a mesma: nada desliza ao entrar ou sair.
- `AlbumPicker` (folha "Pôr em qual álbum?"): capa, nome, contagem e "Novo álbum" (tarefa 7) no fim.
- Avisos: "Foto movida para a lixeira" / "3 fotos movidas para a lixeira"; "No álbum “Serra”"; se já estavam lá: "Já estava no álbum".
- Leitor de tela: a foto vira `checkbox` com `checked`; a legenda, quando há, abre o rótulo.

- [ ] **Passo 1: teste** das três funções puras, com a foto excluída por outro aparelho no meio da seleção.
- [ ] **Passo 2:** falha. **Passo 3:** implementar dados e telas. **Passo 4:** passa.
- [ ] **Passo 5:** ver no navegador, 360, 820, 1280 e 1920 px, claro e escuro: segurar, Ctrl + clique, Esc, "Todas", "Desfazer".
- [ ] **Passo 6:** commit `feat(galeria): selecionar várias fotos`.

## Tarefa 7: álbuns

**Arquivos:** criar `AlbumGrid.tsx`, `AlbumCover.tsx`, `AlbumPhotos.tsx`, `NewAlbumSheet.tsx`, `NameSheet.tsx`, `AlbumScreen.tsx`,
`app/galeria/album/[id].tsx`; alterar `GalleryScreen.tsx`, `useAddPhotos.tsx`, `photoText.ts`, `index.ts`; teste em `tests/galleryScreen.test.ts`.

**Produz:**
```ts
export function periodText(photos: MediaItem[], now?: Date): string; // '22/12 a 24/12' · '24/12' · com ano se não for este · '' sem fotos
useAddPhotos(options?: { albumId?: string }) // as que entrarem vão também para o álbum
<NameSheet title label value maxLength onSave visible onClose /> // usada também pela legenda
```
- `GalleryScreen`: `SegmentedControl` "Fotos | Álbuns" na barra da folha; cada lado guarda a própria rolagem. Subtítulo "5 álbuns".
- `AlbumCover`: 1 foto inteira; 2 lado a lado; 3 com a primeira em pé, ocupando 2/3; vão de 4. Sem foto: ícone. Grade de 2 colunas no celular
  e no tablet, 3 a partir de 860 de folha, com "Novo álbum" no fim.
- "Novo álbum": janela central com nome e as fotos para marcar (já marcadas as da seleção). "Criar" exige nome e uma foto. Cria e abre.
- Álbum: título, subtítulo "3 fotos · 22/12 a 24/12", colagem (`planAlbum`) e, com espaço, a lateral com "Adicionar fotos" e "Detalhes".
  Menu: Adicionar fotos, Mudar nome, Enviar álbum, Excluir álbum. Excluir volta e avisa "Álbum excluído. As fotos continuam na galeria",
  com "Desfazer". Álbum que não existe mais: "Álbum não encontrado" com "Ver os álbuns".
- Sem nenhum álbum: "Junte as fotos de um assunto" com "Novo álbum".

- [ ] **Passo 1: teste** de `periodText`: um dia, dois meses, dois anos, vazio.
- [ ] **Passo 2:** falha. **Passo 3:** implementar. **Passo 4:** passa.
- [ ] **Passo 5:** ver no navegador nos quatro tamanhos e nos dois temas: criar, renomear com 80 letras, pôr, excluir e desfazer.
- [ ] **Passo 6:** commit `feat(galeria): álbuns`.

## Tarefa 8: foto aberta

**Arquivos:** alterar `PhotoScreen.tsx`, `photoText.ts`; criar `components/FullPhoto.tsx`; teste em `tests/galleryScreen.test.ts`.

**Produz:**
```ts
/** título e apoio: legenda + 'Qui, 24 de dez · 20:05'; sem legenda, o dia + a hora */
export function photoHeading(media: MediaItem, now?: Date): { title: string; subtitle: string };
/** as vizinhas seguem a lista de onde a foto foi aberta */
export function photoList(data: GallerySnapshot, from: { album?: string; busca?: string }): MediaItem[];
```
- A rota recebe `album` ou `busca` como parâmetro; passar de foto mantém. Álbum ou busca sem a foto aberta: usa a galeria toda.
- Cabeçalho: "Enviar foto" (a partir do tablet) e o menu: Ver inteira, Mudar legenda, Pôr no álbum, Tirar do álbum (só vindo de um), Baixar
  foto, Mover para a lixeira. Ir para a lixeira abre a vizinha; sem vizinha, volta.
- Detalhes ganha a linha "Álbum" com os nomes, ou "Nenhum", que abre o `AlbumPicker`.
- `FullPhoto`: a imagem sobre o véu escuro, com a legenda; toque, X, Esc ou voltar fecha; pinça amplia até 4× no Android.

- [ ] **Passo 1: teste** das duas funções: com e sem legenda; lista do álbum, da busca, e a volta para a galeria toda.
- [ ] **Passo 2:** falha. **Passo 3:** implementar. **Passo 4:** passa.
- [ ] **Passo 5:** ver no navegador: legenda de 200 letras em 360 px, setas dentro de um álbum, lixeira na última foto.
- [ ] **Passo 6:** commit `feat(galeria): legenda e ações da foto`.

## Tarefa 9: busca

**Arquivos:** criar `data/gallerySearch.ts`; alterar `GalleryScreen.tsx`, `packages/domain/src/search/model.ts` (grupos `photos` e `albums`,
limites 8 e 5), `SearchScreen.tsx`, `searchActions.ts`, `app/_layout.tsx`, `index.ts`; teste `tests/gallerySearch.test.ts`.

**Produz:**
```ts
export function createGallerySearchSources(repo: GalleryRepository): SearchSource[];
export function useGallerySearchSources(): SearchSource[]; // [] sem conta
```
- Na galeria: a lupa troca o cabeçalho por "Buscar fotos", a contagem e o campo "Legenda ou álbum". Álbuns achados vêm numa lista acima da
  grade. Nada achado: "Nenhuma foto com “x”" e "A busca olha a legenda e o nome do álbum.". Voltar e Esc saem.
- Na busca universal: foto com a legenda como título e a data ao lado (`/galeria/foto/<id>`); álbum com a contagem. Foto sem legenda só aparece
  pelo nome do álbum, com a data como título. Ações novas: "Ir para Galeria" e "Abrir Lixeira das fotos". O texto de nada achado passa a
  "Procurei em notas, pastas, tags, fotos, álbuns e ações."

- [ ] **Passo 1: teste.** Sem acento acha; foto na lixeira não aparece; o limite é respeitado; endereços certos; `runSearch` com as fontes
  novas põe os grupos na ordem ações, notas, pastas, tags, fotos, álbuns.
- [ ] **Passo 2:** falha. **Passo 3:** implementar. **Passo 4:** passa, com os testes de busca que já existem.
- [ ] **Passo 5:** commit `feat(galeria): busca na galeria e no app`.

## Tarefa 10: lixeira das fotos

**Arquivos:** criar `PhotoTrashScreen.tsx` e `app/galeria/lixeira.tsx`; alterar `usePhotoActions.tsx`, `GalleryScreen.tsx` (menu),
`features/notes/screens/TrashScreen.tsx` (dois textos), `index.ts`; teste em `tests/galleryScreen.test.ts`.

**Produz:** `export function trashText(photos: MediaItem[]): string; // '1 foto será apagada de vez' · '4 fotos serão apagadas de vez'`

- A grade de fotos com a seleção sempre ligada. Aviso no alto: "As fotos ficam aqui por 30 dias e depois são apagadas de vez.".
- Com fotos marcadas: "Restaurar" e "Apagar de vez". Sem nada marcado: "Esvaziar lixeira". As duas exclusões confirmam numa folha: "4 fotos
  serão apagadas de vez, neste e nos outros aparelhos. Não dá para desfazer.". Foto ainda não enviada acrescenta "1 delas ainda não subiu.".
- Vazia: "Lixeira vazia", "O que você excluir fica aqui por 30 dias.".
- **Correção junto:** a lixeira das notas diz que a nota fica "até você esvaziar a lixeira", mas o app já a apaga em 30 dias
  (`NotesData.tsx`). Os dois textos passam a dizer 30 dias.

- [ ] **Passo 1: teste** de `trashText`. **Passo 2:** falha. **Passo 3:** implementar. **Passo 4:** passa.
- [ ] **Passo 5:** ver no navegador: restaurar, apagar uma, esvaziar, vazia; a foto restaurada volta ao álbum.
- [ ] **Passo 6:** commit `feat(galeria): lixeira das fotos`.

## Tarefa 11: conferência e entrega

- [ ] **Passo 1:** `bash .superpowers/sdd/check.sh` e `pnpm build:web` sem erro.
- [ ] **Passo 2:** no navegador, com o banco local de teste: as telas em 320, 360, 820, 1280, 1920 e 2560 px, claro e escuro, com 0, 1, 16 e 500
  fotos, legendas longas e "reduzir movimento"; teclado do começo ao fim (Tab, Enter, Esc, setas).
- [ ] **Passo 3:** revisão do trabalho inteiro, com o "Foco da revisão" acima; corrigir o que for sério, cada um com teste antes.
- [ ] **Passo 4:** atualizar `STATUS.md`, `docs/CHANGELOG.md` e `PENDENCIAS.md`, com o roteiro do celular: enviar 1 e 5 fotos para o WhatsApp,
  baixar e achar em Imagens › Glife, segurar para selecionar, voltar do Android, apagar de vez uma foto que não subiu.
- [ ] **Passo 5 (ok do dono):** subir para o Git, o que publica o site.
- [ ] **Passo 6 (ok do dono):** gerar o APK pela skill `release-android` (o módulo nativo pede versão nova).
