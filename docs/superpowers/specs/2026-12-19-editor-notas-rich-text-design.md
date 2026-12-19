# Editor de notas em texto rico (TipTap) — design

Data: 19/12/2026 · Pedido do usuário: "o cursor fica estranho com as marcações escondidas, prefiro rich text, faça a
mudança" (mantendo as funcionalidades). Substitui o editor CodeMirror de `2026-12-09-editor-notas-codemirror-design.md`.

## Por quê

No CodeMirror o texto é o markdown com as marcações escondidas: o cursor tropeça nelas (pula, para em lugar invisível,
apagar precisa de regra especial). Num editor de texto rico o cursor anda sobre o texto formatado, sem marcação nenhuma.

## Decisões

- **Editor:** TipTap 3 (ProseMirror) no mesmo componente DOM do Expo (`NoteBodyEditor`, `'use dom'`), com a mesma ponte
  (`run`, `insertLink`, `replaceAll`, `insertText`, `focus`, `blur` e os mesmos avisos). A tela não muda.
- **Formato guardado não muda:** `notes.body_md` continua markdown. Sync, busca, IA, MCP, exportação, "notas que
  citam", hashtags e cópia seguem iguais. A conversão fica em `@glife/domain/notes` (`markdownToDoc`/`docToMarkdown`),
  lendo as marcações pelas mesmas regras do preview (`inlinePieces`).
- **Ida e volta sem perda:** só se converte de volta quando há edição; mesmo assim, abrir e gravar devolve o mesmo
  texto. O que o editor não mostra fica em atributos de origem (`prefix` de título/item, `open`/`close` da cerca de
  código, `raw` do link). Testes: casos fixos, 3 mil textos aleatórios e 5 mil formatações aleatórias.
- **Marcas aninhadas:** negrito por fora do itálico; se o leitor não entender o aninhamento (`**a*b***`), grava negrito
  e itálico como um delimitador só (`**a*****b***`). Espaço nas pontas fica fora da marcação (limite do markdown).
- **Fora do esquema** (o markdown das notas não guarda): lista numerada, linha horizontal, link web. `1. ` fica texto.
- **Links:** nó atômico (chip) com o título; `[[` abre as sugestões como antes; colar ou digitar `[[tipo:ref]]` vira chip.
- **Atalhos de markdown ao digitar:** `**x**`, `*x*`, `~~x~~`, `` `x` ``, `==x==`, `# `, `> `, `- `, ```` ``` ````.
- **Formatar sem seleção** formata a palavra do cursor (como antes). **Código:** trecho numa linha = código em linha;
  sem seleção ou várias linhas = bloco.
- **"Markdown integral":** campo de texto simples com o markdown (no lugar do CodeMirror sem preview).
- Sai a dependência `@codemirror/*`.

## Limites conhecidos (decisões do builder)

- Sem escape: `**x**` escrito como texto puro (colado de uma vez sem passar pelos atalhos) vira negrito ao reabrir.
- Citação normaliza `>x` para `> x` e `>> x` para `> > x` (só ao editar a nota). Bloco de código vazio
  `` ```\n``` `` ganha uma linha.
- Recuo de lista vira lista dentro do item (Tab/Shift+Tab funcionam ao reabrir); recuo escrito que ainda diz o mesmo
  é mantido, senão o editor grava 2 espaços por nível. Citação lê o conteúdo como blocos (lista, título e código).
- Código pode ficar dentro de outras marcas (`**a `b` c**`). Copiar de dentro de um bloco de código leva o texto como está.

## Revisão final (19/12)

Revisor independente: 2 importantes corrigidos com teste (link digitado deixava `[[`/`]]` em volta do chip; recuo de
lista reaberta não desfazia) e menores corrigidos (passo falso no desfazer ao abrir, "Markdown integral" mostrando o
texto reescrito, origem da mudança pendente, blocos dentro de citação, cópia de código, `[[ ]]` vazio, código dentro
de negrito). Pendente: teste no aparelho (teclado do Android, apagar o chip, composição do IME).
