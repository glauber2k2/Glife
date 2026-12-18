# MCP de notas e pastas + cartões da Glife IA que abrem o item (18/12/2026)

## Por quê
- O conector MCP (Claude) só cuida de agenda/lembretes; o dono quer criar, gerenciar, editar e excluir notas e pastas por ele.
- Na Glife IA, o cartão "o que eu fiz" não leva a lugar nenhum; tocar nele deve abrir o item.

## Abordagens
- MCP: (A) executores próprios sobre o PostgREST usando as regras do domínio (`newNote`, `applyNotePatch`,
  `wouldCreateFolderCycle`) — **escolhida**, segue o padrão da agenda; (B) portar o repositório SQL do app para um
  RowStore genérico — mais código e acoplamento ao SQLite.
- Cartão: (A) usar `touches[0]` já gravado + `useOpenTarget` do módulo links — **escolhida**; (B) gravar rota no
  `display` — muda o formato gravado sem ganho.

## Desenho
- Ferramentas MCP novas (UUIDs reais, objetos estritos, texto sem máscara como na agenda):
  `notes_search` (query, folder, pinned, limit ≤ 50; sem corpo), `notes_get`, `notes_create`, `notes_update`,
  `notes_trash`, `notes_restore`, `note_folders_list`, `note_folder_create`, `note_folder_update` (nome e/ou pai,
  recusa ciclo), `note_folder_trash` (pasta com conteúdo: subpastas e notas sobem para a pasta de cima, como
  `removeWithContents(…, 'keep')`). Excluir = lixeira; apagar de vez fica de fora.
- Erros: inexistente → "Item não encontrado"; ciclo/validação → motivo em pt-BR.
- Cartão de ação: criou/alterou nota, evento ou lembrete → abre o item; lixeira → abre a lixeira de notas;
  memória → tela de memória da IA; desfeito → não abre. Acessível como botão.

## Fica com quem constrói
- Nome exato das rotas; formato do retorno das listas.
