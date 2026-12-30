# Galeria e mídia (Fase 5) — desenho (29/12/2026)

Situação: **aprovado pelo dono em 29/12/2026**. Os itens marcados com ◆ são escolhas de quem desenhou, aprovadas junto.

## Por quê
O dono quer guardar no Glife as fotos do que registra (cupom, prato, viagem) e achar cada uma junto da nota, do gasto ou
da refeição. As telas estão aprovadas desde 29/12/2026 no protótipo "Glife responsivo completo" (seção "Galeria e
vínculos": celular, tablet, notebook e desktop). O app é de uso pessoal, com um só usuário, sem custo fixo.

## Metas
- A foto aparece na hora, com ou sem internet, e já pode ser vinculada, legendada e posta em álbum.
- **Nenhuma foto se perde na fila:** fechar o app, cair a rede, acabar o espaço ou expirar a sessão não apaga uma foto
  ainda não enviada.
- Vínculo nos dois sentidos: a foto mostra onde é usada; a nota, o gasto e a refeição mostram a foto.
- O armazenamento nunca estoura o plano grátis: aviso em 800 MB, recusa em 950 MB, garantida no servidor.
- Trocar o Supabase Storage pelo Cloudflare R2 não mexe em nenhuma tela.
- Android e web, claro e escuro, de 320 a 2560 px, com o padrão "folha".

## Fora desta entrega
- **Leitura do cupom pela IA** (decisão do dono, 29/12/2026): é a etapa seguinte. O cartão "Parece um cupom… Criar gasto"
  do protótipo não aparece; o cupom se liga ao gasto em "Vincular a…".
- Calorias pela foto da refeição, foto na conversa da Glife IA e fotos no conector MCP.
- Vídeo, PDF e outros arquivos ◆ (o planejamento citava "fotos e arquivos"; o protótipo aprovado só tem fotos).
- Guardar o original em tamanho cheio: o planejamento já previa reduzir. O Glife não é backup do celular.
- Editar a imagem (cortar, girar, filtros), reconhecer rostos, importar o rolo inteiro da câmera.
- `R2Store` funcionando ◆: fica a interface e a coluna `provider`; o R2 é escrito quando o aviso de 800 MB aparecer.
- As telas novas de Vínculos (mapa e afins), ainda sem aprovação.
- **Cópia de segurança dos arquivos.** O backup da Fase 7 (`pg_dump`) guarda os dados, não as fotos. Até lá, cada foto enviada existe
  só na nuvem e, por um tempo, no aparelho. A Fase 7 precisa decidir isso.

## Anti-metas
- Passar arquivo pelo PowerSync, ou a chave de serviço chegar ao app.
- Apagar um arquivo da nuvem por conta própria. Só some o que o dono apagou de vez ou o que passou 30 dias na lixeira.
- Baixar a foto cheia para montar a lista: a lista usa só miniaturas (o tráfego do plano grátis é dividido com a sincronização).

## Abordagens
- **A. Fila própria, com o servidor autorizando: escolhida pelo dono.** O app guarda a foto numa fila local e pede à função
  `media-sign` um endereço de envio de curta duração. Mais código nosso, mas o limite vale no servidor e o provedor é trocável.
- B. Fila de anexos do PowerSync, com o mesmo servidor. Repetição pronta, mas a versão instalada (2.5.0) marca a parte como
  experimental e sujeita a mudar; miniatura, progresso e pausa por espaço ainda teriam de ser encaixados.
- C. App direto no Storage, sem função. Menos código, mas prende o app ao Supabase e deixa o limite mais frágil.

## Como funciona

```
escolher/tirar ─► reduzir + miniatura ─► gravar arquivos ─► gravar linha + fila ─► aparece na tela
                                                                    │ (com internet)
        confirmar ◄── enviar os 2 arquivos ◄── media-sign: sessão, espaço, endereço
            └─► foto marcada como enviada ─► outros aparelhos baixam a miniatura quando precisam
```

### Dados
Migração nova, no padrão da casa (`vida_apply_standard`, FK composta, publicação `powersync`, `sync-streams.yaml`).

| Tabela | Sincroniza | Campos além do padrão |
|---|---|---|
| `media` | sim | `caption`, `taken_at`, `mime`, `width`, `height`, `bytes`, `thumb_bytes`, `uploaded_at` (nulo = ainda não subiu) |
| `albums` | sim | `name` |
| `album_items` | sim | `album_id`, `media_id`; par único entre os vivos; apaga em cascata com o álbum ou a foto |
| `private.media_objects` | **não** (só o servidor) | `media_id`, `provider`, `object_key`, `thumb_key`, `mime`, `bytes`, `thumb_bytes`, `state` (`reserved`, `stored`, `discarded`) |
| `media_queue` | **não** (só o aparelho) | passo, tentativas, próxima tentativa, motivo da pausa |

- ◆ O planejamento punha `provider` e `storage_key` em `media`. Ficam em `media_objects`, que o app não lê: ele pede pelo id
  da foto, e o servidor acha a chave **do próprio usuário**. Assim um aparelho nunca escolhe caminho de arquivo.
- `media_objects` fica no esquema `private`, como as cotações e os clientes do MCP: chave primária `(user_id, media_id)`, sem
  nenhuma permissão para `anon` e `authenticated`. A função chega a ela por funções SQL liberadas só para `service_role`.
- Depois do `confirm`, o app grava `uploaded_at` e os tamanhos medidos em `media`, e isso chega aos outros aparelhos pela
  sincronização. É só informação de tela.
- A foto pode subir antes de a linha em `media` chegar ao servidor: `media_objects` não tem chave estrangeira para ela.
- `bytes` em `media` serve à tela. O limite usa só os tamanhos que o servidor mediu em `media_objects`.
- Uma foto pode estar em vários álbuns. A capa é a colagem das três primeiras, como no protótipo; não há campo de capa.
- Lixeira: `deleted_at`, 30 dias. A limpeza roda uma vez por abertura, só depois de a sincronização trazer o que há na nuvem:
  outro aparelho pode ter restaurado a foto (30/12/2026).
- **Exclusão definitiva, mesmo offline:** o `DELETE` em `media` sobe pela fila do PowerSync; um gatilho no banco marca o objeto
  como `discarded`; a `media-sign` apaga os arquivos marcados na próxima chamada. O arquivo é removido pela API do Storage,
  nunca por SQL (apagar por SQL deixa o arquivo órfão).

### Arquivos
- Foto: lado maior até 2.000 px, WebP qualidade 80 (~300 KB). Miniatura: lado maior até 600 px (~45 KB) ◆. O planejamento
  dizia 400; as linhas do protótipo mostram fotos maiores que isso em tela de alta densidade. Cabem ~2,7 mil fotos em 950 MB.
- Navegador que não grava WebP (Safari) usa JPEG ◆. O balde aceita só `image/webp` e `image/jpeg`, até 5 MB por arquivo.
- A redução descarta os metadados, inclusive **a localização**. A data da foto é lida antes: EXIF, data do arquivo, agora.
- Foto que o navegador não abre (ex.: HEIC): "Este navegador não abre esta foto. Envie em JPG ou PNG.", sem derrubar as outras.
- Chave neutra, montada no servidor: `{user_id}/{ano}/{mês}/{media_id}.webp` e `…_thumb.webp`.
- Balde `media` privado e **sem políticas** em `storage.objects`: ninguém lê ou grava sem passar pela função.

### Função `media-sign`
Exige sessão com segundo fator (`requireAal2`), como as outras. Ações, todas em POST:

| Ação | O que faz |
|---|---|
| `upload` | confere o espaço numa transação com trava, reserva os bytes e devolve os dois endereços de envio |
| `confirm` | lê o tamanho real dos dois arquivos no provedor, grava `stored`; repetir devolve o mesmo resultado |
| `view` | até 100 ids; devolve endereços de leitura de 10 minutos (miniatura ou foto) |
| `usage` | bytes usados e limite |
| `sweep` | apaga arquivos `discarded` e solta reservas com mais de 24 h **sem arquivo**; roda dentro de `upload` e depois de uma exclusão definitiva |

- O endereço de envio do Supabase vale 2 horas e não limita o tamanho: por isso o teto do balde e a medição no `confirm`.
- Limite: guardado + reservado + pedido ≤ 950 MB. Acima, responde "sem espaço" e nada é enviado.
- Reserva vencida com os dois arquivos presentes vira `stored`; com um só, espera o reenvio. Objeto guardado sem linha em `media`
  **não é apagado**: só conta no espaço.
- Interface `MediaStore` (`createUploadUrl`, `stat`, `createViewUrl`, `remove`) com `SupabaseStore`. Os registros de erro
  levam só código e ação, nunca legenda, chave ou endereço.

### Fila de envio
- Máquina de estados pura em `packages/domain/src/gallery`, testada sem rede nem disco; o app só executa os passos.
- **Ordem ao adicionar:** grava os arquivos e um pequeno registro ao lado deles (id, data, legenda, medidas); depois, numa só
  transação, a linha em `media` e a da fila. Se o app cair no meio, a abertura seguinte acha o registro e **recupera** a foto.
- Um envio por vez, da mais antiga para a mais nova; progresso na miniatura, como no protótipo.
- Os arquivos ficam na pasta de documentos do app, não na de cache. No web, em IndexedDB, com pedido de armazenamento persistente.
- Várias abas do navegador: só uma envia (Web Locks).

| O que aconteceu | O que a fila faz | O que o dono vê |
|---|---|---|
| Sem internet, servidor fora | tenta de novo: 5 s dobrando até 15 min, e ao voltar a rede ou o app | "Esperando a internet" |
| Endereço vencido | pede outro | nada |
| Sessão expirada | pausa até entrar de novo | aviso de sessão que já existe |
| Sem espaço | pausa; volta quando o espaço cair | "Sem espaço. Esperando no aparelho" |
| Arquivo recusado | para só essa foto | "Não subiu" com "Tentar de novo" |

- O envio roda com o app aberto e continua na próxima abertura ◆. Envio com o app fechado (tarefa em segundo plano do Android)
  fica para depois: exige abrir o banco fora da tela.
- Foto na lixeira antes de subir: o envio espera. Restaurar retoma; excluir de vez tira da fila e apaga os arquivos do aparelho.
- Antes de cada passo a fila confere se a linha em `media` ainda existe (outro aparelho pode ter excluído de vez).

### Sair da conta
Hoje sair apaga o banco local, e levaria junto fotos ainda não enviadas. Muda assim ◆:
- **"Sair deste aparelho" com fotos na fila** pergunta: "3 fotos ainda não subiram", com "Enviar e sair" e "Sair e perder as fotos".
  Sem internet ou sem espaço, só a segunda opção fica ativa, com o motivo escrito.
- Sair de verdade apaga também miniaturas, fotos baixadas e a fila.
- **Sessão encerrada pelo servidor** (sem o dono pedir): no Android, as fotos pendentes ficam na pasta privada do app, presas ao id
  do usuário, e voltam para a fila quando ele entrar; outra conta que entrar apaga. No web, valem as regras de hoje (apaga tudo),
  porque o navegador pode ser de outra pessoa.

### Vínculos
Usa a tabela `links` que já existe. ◆ O item é sempre a origem e a foto é o alvo, como já é com as notas:

| Origem | Relação | Quando |
|---|---|---|
| nota | `embed` | `![[media:id]]` no texto (criado ao salvar a nota) |
| nota | `about` | vinculada pela foto, sem entrar no texto |
| gasto | `receipt` | comprovante |
| refeição, evento, lembrete | `about` | foto do registro |
| **foto** → versículo | `about` | exceção: a Bíblia só pode ser alvo |

- "Vincular a…" oferece notas, gastos, eventos, lembretes, refeições e versículos. A busca usa as fontes de alvo que cada módulo já
  registra em `links` (`TargetSource.search`); o versículo entra pela referência digitada ("Lc 2:11"). Os filtros da galeria
  seguem esses tipos: "Agenda" junta evento e lembrete.
- "Usada em" = quem aponta para a foto + os versículos para onde ela aponta. Item na lixeira não aparece; volta ao ser restaurado.
- Desvincular um `embed` pela foto não reescreve a nota: a linha leva à nota em vez de oferecer o botão ◆.
- A `gallery` entrega uma porta à feature `links` (como `NoteLinkerProvider`); gasto e refeição usam um campo comum
  `LinkedPhotosField` e não conhecem a galeria.
- Na nota, a foto entra por um botão da barra do editor (tirar, escolher ou pegar da galeria) e ocupa uma linha própria,
  com a legenda. Sem o arquivo: "Foto na lixeira" ou "Foto ainda não chegou"; o texto não muda.
- Excluir a foto de vez remove os vínculos manuais dela. O trecho na nota fica, como "Foto excluída".

### Telas
Seguem o protótipo aprovado em medidas, textos e movimento; aqui, só o que ele não resolve.

| Rota | Tela |
|---|---|
| `/galeria` | Fotos e Álbuns, filtros, busca e seleção na mesma página |
| `/galeria/album/[id]` | álbum |
| `/galeria/foto/[id]` | foto aberta, "Usada em", detalhes, tira de fotos |
| `/galeria/espaco` | Espaço das fotos |
| `/galeria/lixeira` | lixeira das fotos ◆ |

- **Lixeira das fotos** ◆: o protótipo leva à lixeira do app, que só tem notas. A nova usa a mesma tela das notas (aviso, Restaurar,
  Esvaziar com confirmação) com a grade da galeria no lugar da lista.
- Galeria entra no menu lateral, em "Seus espaços" do Início e na busca universal (legenda, álbum e nome do item vinculado).
- O encaixe em linhas justificadas vira função pura em `domain/gallery`, portada do protótipo, com teste de "toda linha cheia".
  A lista é virtualizada: só monta o que está perto da tela.
- "Baixar original" vira **"Baixar foto"** ◆, porque o original não fica no Glife.
- "Onde está" conta cada foto uma vez: comprovante, refeição, nota, depois **"Outros vínculos"** ◆ (evento, versículo), que só
  aparece se houver, e "Só na galeria". O que está na lixeira tem uma faixa cinza própria, para a soma bater com o total.
- "Limpar miniaturas" apaga só o que já está na nuvem, nunca o que espera envio.
- Fotos cheias já vistas ficam guardadas até 150 MB ◆, saindo primeiro as menos vistas.
- Android: escolher usa o seletor do sistema, sem permissão para a galeria inteira; a câmera pede permissão no primeiro uso.
- Web: escolher, colar e arrastar arquivos; setas e Esc na foto.
- "Enviar" usa o compartilhamento do sistema; no navegador que não tem, baixa os arquivos. Precisa da foto cheia, então baixa antes
  se ela não estiver no aparelho.
- Sem internet, foto cheia que não está no aparelho mostra a miniatura ampliada e "A foto inteira abre com internet".

### Bibliotecas novas
`expo-image-picker`, `expo-image-manipulator` e `expo-sharing`, pelo `npx expo install`. São nativas: pedem APK novo.

## Ordem de entrega
Cada etapa termina utilizável, com testes passando e conferida no Android e no web antes da seguinte.

1. **Base.** Tabelas, balde, `media-sign`, fila, miniaturas, saída da conta e a tela Fotos só com a grade, "Adicionar", a foto
   aberta e a entrada pelo menu e pelo Início. Pronta quando uma foto adicionada em modo avião sobe
   sozinha ao voltar a rede e aparece no outro aparelho, e quando fechar o app no meio do envio não perde nada.
2. **Galeria.** Álbuns, filtros, busca, seleção, legenda, enviar, baixar e lixeira; busca universal.
3. **Vínculos.** "Usada em", "Vincular a…", imagem na nota, comprovante no gasto, foto na refeição.
4. **Espaço das fotos** e os avisos de 800 e 950 MB.

**Só com o ok do dono, em cada vez:** aplicar a migração no Supabase, publicar a `media-sign` e publicar o `sync-streams.yaml`.

## Testes
- Domínio: passos da fila (cada linha da tabela de falhas), limite de espaço, encaixe das linhas, "Onde está", nomes e datas.
- Banco (PGlite): RLS e segundo fator nas três tabelas; `authenticated` não lê nem grava `media_objects`; gatilho de exclusão;
  FK entre usuários recusada. O ambiente de teste ganha um esquema `storage` mínimo.
- `media-sign`: sem sessão, sem segundo fator, id de outro usuário, dois envios ao mesmo tempo perto do limite, `confirm` repetido.
- App: queda entre gravar arquivo e linha, recuperação na abertura, saída com fila, miniaturas limpas sem tocar na fila.
- À mão: avião ligado e desligado, app fechado no meio, Android e Chrome, os quatro tamanhos, claro e escuro.

## Fica com quem constrói
Divisão dos arquivos, formato exato das respostas da função, como a imagem chega ao editor de notas no Android (ele roda numa
página embutida que não lê arquivos do app), a biblioteca de lista e os textos menores.
