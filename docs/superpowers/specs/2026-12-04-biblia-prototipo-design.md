# Bíblia fiel ao protótipo "Glife — Bíblia"

Situação: **implementada (branch `biblia-prototipo`), aguardando conferência visual/Android**. Protótipo: `docs/prototipos/biblia/` (`Main.dc.html` é o módulo inteiro; `Padroes.dc.html`, as regras).

## Intenção

O usuário pediu (04/12/2026): seguir o protótipo à risca, inclusive animações; carregar sem que ele perceba demora; bom
fluxo de uso; **manter a barra de navegação atual**; animar o aparecimento dos componentes e as trocas de tela.

- **Objetivo:** as 9 telas, as 5 folhas/menus e o Glife da Bíblia iguais ao protótipo, nos dois temas, no Android e no web.
- **Fora:** barra de abas e folha Criar (+) do protótipo; outros módulos; tela /ia.
- **Seria um fracasso se:** aparecesse um "carregando" ao ler; algo que hoje funciona sumisse; a animação atrasasse o toque.
- **Limites:** regras do `AGENTS.md`; leitura e busca continuam 100% offline (decisão de 01/12); textos do protótipo são
  exemplos: tudo na tela vem de dados reais.

## Abordagens

1. **Refazer as telas sobre os componentes do app, criando só o que falta (minha escolha).** Fiel, nativo e offline; reaproveita
   dados, navegação e testes.
2. Ajustar as telas atuais aos poucos: menos código, mas a estrutura delas é outra e o resultado ficaria só parecido.
3. Mostrar o HTML do protótipo dentro do app: idêntico no papel, mas sem dados reais, sem offline e pesado no celular.

O usuário fala de resultado, não de técnica; por isso a escolha é minha e fica aberta a correção.

## Carregar sem o usuário perceber

| Espera de hoje | Como fica |
|---|---|
| Trocar de capítulo pisca um "carregando" | Capítulos em memória, lidos na hora; anterior e próximo já preparados |
| Abrir o leitor espera o texto | O capítulo de "Continuar lendo" e o do plano de hoje são preparados ao abrir a Bíblia |
| Virar de livro relê o arquivo (só 1 livro fica guardado) | Alguns livros ficam guardados |
| A primeira busca lê os 66 livros | O índice é preparado com o app ocioso, depois das animações |
| Baixar BKJ/NVI | Continua por trás em qualquer tela; avisa quando ficar pronta. Só aparece para ler quando completa |
| Glife demora a responder | A pergunta entra na hora, o Glife reage (pensando → escrevendo) e o texto surge conforme chega |

Se algo ainda demorar, o conteúdo anterior fica na tela; um esqueleto só aparece depois de 300 ms. Marcar lido e grifar mudam
na tela na hora e voltam atrás, com aviso, se a gravação falhar.

## Movimento

Valores do protótipo, na thread da interface. "Reduzir movimento" vira esmaecer de 160 ms.

| O que | Como |
|---|---|
| Abrir detalhe | Desliza da direita, 420 ms; a tela de trás recua 30% e apaga até 40% |
| Voltar | O inverso, 420 ms |
| Novo plano / editar | Sobe de baixo, 400 ms |
| Blocos da tela | Sobem 18 px e surgem em 500 ms, 70 ms entre um e outro, até o 6º. Só na primeira abertura: voltar não repete |
| Folhas | Sobem em 400 ms, descem em 240 ms |
| Menu "…" | Cresce do canto em 240 ms |
| Segmentos | Indicador tonal desliza em 400 ms |
| Trocar de capítulo | Só o texto desliza, do lado certo; as barras ficam paradas |
| Trecho tocado | Cor muda em 200 ms; a barra de ações sobe em 400 ms |
| Aviso | Sobe com mola, 480 ms |
| Mensagens do Glife | Sobem 10 px em 360 ms; cursor piscando enquanto escreve |
| Toque | Afunda a 0,96 em 90 ms e volta com mola em 380 ms |
| Cabeçalho | Linha de 1 px ao rolar |

As rotas da Bíblia trocam o movimento "leitura" pelo "empurrar" já usado em Investimentos; "subir de baixo" é um movimento novo,
só para o plano.

## Telas (o detalhe está no protótipo)

- **Raiz:** cabeçalho com a tradução, buscar e livros; Continuar lendo com progresso; Glife vivo com dicas; Plano de hoje;
  Versículo do dia; Marcações recentes; Mais na Bíblia.
- **Leitor:** um cartão de texto, chip do plano, "Fim de…" com marcar lido e itens ligados; rodapé anterior · Glife · próximo;
  barra invertida do trecho. Folhas Capítulos e Leitura (Aa).
- **Livros, Buscar, Marcações, Planos, Plano, Novo plano, Traduções:** conforme os quadros.
- **Folha Glife:** responde sem sair da leitura; cinco estados do mascote; versículos tocáveis, Salvar nota, Copiar, Gerar outra.

### Menus e ações (todos funcionam de verdade; no protótipo alguns são só aviso)

- **Leitor "…":** ir para capítulo, trocar tradução, leitura, copiar capítulo, compartilhar (menu do aparelho).
- **Planos "…":** lembretes de leitura, montar com o Glife.
- **Plano "…":** editar, lembrete diário, pausar/retomar, recomeçar do dia 1, excluir. Recomeçar cria o plano de novo a partir de
  hoje e manda o antigo para a lixeira, tudo ou nada, com Desfazer.
- **Ligar a…:** busca uma nota ou um evento que já existe e liga ao trecho, pela feature `links`.
- **Traduções:** baixar, pausar e continuar de onde parou.

### Chamadas minhas (corrija se discordar)

- **Barra:** a barra atual da `main` (PR #10: Início · Agenda · + · Notas · Bíblia) fica exatamente como está, com a Bíblia como aba raiz (sem botão voltar), igual ao protótipo `Main.dc.html`.
- **Mantido do app atual, sem lugar no protótipo:** importar e remover tradução (menu "…" de Traduções); recuperar dia perdido
  (menu do plano e toque na célula); dias da semana e horário do lembrete (Novo plano); marcador de notas no versículo; links para
  referências citadas no texto; apagar marcação (tocar de novo na cor ativa).
- **Sai:** ajuste de espaço entre letras, que o protótipo não tem.
- **Progresso do capítulo:** passa a acompanhar a rolagem, não só o toque. **Lido** = marcado em algum plano.
- **Versículo do dia:** lista fixa de referências, uma por dia, com o texto da tradução em uso.
- **Anotar** continua abrindo a nota já preenchida, em vez de criar uma vazia.

## Técnica

- **Texto:** `useChapter` lê de um cache de capítulos síncrono (`peek`) com preparo antecipado; um módulo só para isso, testável.
- **Glife na folha:** a Bíblia não pode importar a feature da IA. Uma porta em `shared/` (perguntar, acompanhar, parar, ditar) é
  implementada pela IA e ligada na raiz. Usa a mesma conversa do /ia; a folha mostra só o que veio desde que foi aberta.
- **Ações do Glife que gravam** seguem a política atual de confirmação e Desfazer.
- **Componentes novos em `shared/ui`:** cabeçalho com linha ao rolar, menu "…", segmento tonal. `Mascot` ganha sorriso e respiração.
- **Tokens:** cores, medidas e durações do protótipo entram em `tokens.ts`; nada solto.

## Banco

Uma migração: aceitar a cor `orange` em `bible_highlights` e criar `bible_plans.balance` (Dividir por tempo). Não muda permissões
e não exige republicar o sync (`SELECT *`). **Só vai ao banco hospedado com ok do usuário**; até lá, as duas opções ficam
escondidas, porque gravar antes faria o envio falhar.

## Entrega

Em um worktree próprio, uma etapa por commit: (1) carregamento, tokens e movimento; (2) leitor; (3) raiz, livros, busca, marcações;
(4) Glife; (5) planos e traduções; (6) conferência.

Regras puras com teste antes do código. Lint, tipos e suíte completa a cada commit. Conferência lado a lado com o protótipo em 360 e
390 px, claro e escuro. O Android fica para o usuário: gerar APK só com ok.

## Fica com quem constrói

Nomes de arquivos e componentes, tamanho dos caches, textos de erro e estados vazios no tom do protótipo.
