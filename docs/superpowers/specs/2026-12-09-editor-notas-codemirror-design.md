# Editor de notas sem símbolos (CodeMirror) e links `[[tipo:ref]]` — design

Data: 09/12/2026 · Aprovado pelo usuário em conversa (spike `spike/editor-codemirror` testado no aparelho: "Gostei").

## Por quê

Escrever nota tem de ser intuitivo: a formatação aparece na hora, sem `**`, `==`, `[[`… na tela, mas o markdown continua
guardado por baixo (sync, busca, IA e exportação não mudam). Links entre módulos mostram o título, não o código.

## Objetivos

- O corpo da nota é um editor **CodeMirror 6** num componente DOM do Expo (`'use dom'`), **dentro da tela atual**
  (barra do topo, título, pílulas de pasta/tag, "Ligações" no fim e barra de formatação nativa continuam como estão).
- Marcações sempre escondidas e **atômicas** (o cursor pula por cima). Ao fechar `*tal coisa*`, formata na hora.
- Apagar logo depois de uma marcação escondida apaga a última letra visível, não a marcação.
- Tamanhos de texto: Título (`#`), Subtítulo (`##`), Seção (`###`) e normal.
- Código: em linha (`` `x` ``) e em bloco (```` ``` ````), em fonte mono e fundo próprio.
- Marca-texto nas **cores da Bíblia** (amarelo, verde, azul, rosa, laranja; tokens `highlight.*`). Sintaxe:
  `==texto==` (amarelo, como hoje) e `=={green}texto==` para as demais.
- Copiar à mão leva texto limpo (links viram o título); "…" ganha **Copiar texto** e **Copiar com markdown**.
- Links no formato `[[tipo:ref]]` em inglês (`[[note:<uuid>]]`, `[[bible:Mt 14:9]]`, `[[event:<uuid>]]`…), exibidos como
  chip com o título. Ao digitar `[[`, sugestões de **todos os módulos** (notas, Bíblia, eventos, lembretes, lançamentos,
  ativos, refeições, itens do plano); tocar no chip abre o item.
- Conversão única dos links antigos: `[[Título]]` → `[[note:<uuid>]]` (se a nota existir), `[[Jo 3:16]]` → `[[bible:Jo 3:16]]`.
- Módulos ↔ notas: além das "Notas vinculadas" que já existem (agenda, dieta, lançamentos, ativos, Bíblia), cada item
  mostra também as notas que **citam** o item no texto (somente leitura).

## Não objetivos / anti-objetivos

- Não trocar o markdown por outro formato nem reescrever a nota ao abrir/salvar (nenhuma conversão ida e volta).
- Não mudar o design da tela além do corpo e da barra de formatação.
- Nada de tremida: o editor é dono do texto enquanto aberto; o app recebe mudanças em lote (fila de salvamento atual).

## Abordagens consideradas

1. **CodeMirror num componente DOM (escolhida).** Markdown é a própria fonte; decorações escondem marcações. Contras:
   webview (dependência nativa nova), teclado/rolagem precisam de ponte.
2. TipTap/ProseMirror: mais "Word", mas converte markdown ida e volta a cada salvamento (risco de perder `++`, `==`, links).
3. Campo nativo com fonte invisível nas marcações: cursor cai dentro das marcações e o Android treme. Descartada.

## Como funciona

- `NoteBodyEditor` (DOM): recebe `initial`, `titles` (mapa `tipo:ref` → título), `colors`, `fonts`, `raw` (modo
  "Markdown integral" = sem esconder). Expõe por `useDOMImperativeHandle`: `run(command)` (negrito, títulos, código,
  cor…), `insertLink(from, to, text)`, `setText`, `focus`, `blur`. Avisa o app: `onChange(md)` (debounce 250 ms),
  `onFocusChange`, `onLinkQuery({ query, from, to } | null)`, `onOpenLink(type, ref)`, `onCaret(y)` (para rolar acima do teclado).
- Altura: `matchContents` (a webview cresce com o texto e a rolagem é a da tela nativa, como hoje).
- Sugestões de link: o DOM só avisa a consulta; o cartão "Ligar a" nativo (já existente) lista resultados de
  `TargetSource.search` de cada módulo + Bíblia (`parseBibleRef`) e insere `[[tipo:ref]]` pela ponte.
- Fonte Outfit carregada na webview por `@font-face` com os arquivos do `@expo-google-fonts/outfit`.
- Regras puras (análise das marcações, texto limpo, conversão de links, sintaxe de cor) ficam em `packages/domain`
  com testes; o DOM e o app usam as mesmas.

## Decisões do builder (conferir)

- Cursor no fim de palavra formatada continua a formatação (como Word/Notion); sair: tocar o botão de novo ou fechar a marca.
- Link `[[Título]]` sem nota com esse título fica como está (aparece como texto de link "não encontrado").
- Remove o modo leitura por blocos (`NoteDocument`/`MarkdownView` no editor); `MarkdownView` continua onde mais é usado.
- Itens sem tela própria (compras, contas, caixa de entrada) ficam fora do autocomplete nesta etapa.
