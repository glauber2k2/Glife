# Bíblia fiel ao protótipo "Glife — Bíblia" (06/12/2026)

Fonte: canvas "Glife — Bíblia (protótipo)", copiado em `docs/prototipos/biblia-v2/` (`Main.dc.html` é o módulo
navegável; `Padroes.dc.html` resume as regras). O protótipo usa dados de exemplo (Romanos 8); o app usa os dados reais.

## Decisões do usuário (06/12)

- **Barra de abas:** fica a do app (Início · Agenda · Glife no centro com voz · Notas · Finanças). A Bíblia continua
  sendo detalhe aberto do Início, sem aba própria e sem o "+"/folha Criar do protótipo.
- **Glife no leitor:** o rodapé vira ‹ · pílula "Perguntar ao Glife" · ›, reaproveitando o botão da Glife IA (tocar
  abre a conversa, segurar fala, arrastar trava, resposta no balão) com o capítulo/trecho como contexto.
- **Conversa:** a tela `/ia` ganha o chip de contexto (com X), as sugestões "Experimente pedir" que mudam com o
  contexto e as ações por resposta (Salvar nota, Copiar, Gerar outra).

## Padrões (Padroes.dc.html)

- Cabeçalho raiz (só a Bíblia): sobrelinha 13 com a tradução, título 26, lupa e livro (42). Detalhe: voltar, título 16
  centrado com a origem embaixo, até 2 ações, "…" por último. Criação: X, título, Salvar em pílula 36.
- Faixa de ferramentas logo abaixo do cabeçalho (segmentos 40 com indicador tonal, ou o campo de busca 48).
- Ação principal da tela é CTA fixo embaixo (Criar plano, Ler capítulo). Menu "…" com no máximo 6 ações, destrutiva
  por último e em vermelho. Aviso com Desfazer quando algo grava.
- Rosa da Bíblia (matiz 350) só em ícones, no cartão Continuar lendo e nos chips de referência.

## Telas

1. **Início:** cartão Continuar lendo (rosa, %, versículo X de Y e minutos), cartão do Glife (dicas que mudam, campo
   "Pergunte sobre a Bíblia…"), Plano de hoje (grade de dias + marcar lido + Ler), Versículo do dia, Marcações recentes
   (3), Mais na Bíblia (Planos · Marcações · Traduções).
2. **Livros:** faixa Antigo/Novo, grupos (Pentateuco…) em grade de 2; livro atual tonal com "cap. N"; tocar abre a
   folha de capítulos (onde parou cobalto, lidos tonais, legenda, "Trocar livro").
3. **Leitor:** título "Livro N ⌄" abre a folha de capítulos; Aa e "…" (Ir para capítulo, Trocar tradução, Leitura,
   Copiar capítulo, Compartilhar). Abertura do capítulo com número grande; "Fim de Livro N" com marcar lido e itens
   ligados; barra de trecho invertida (5 cores, sublinhar, Anotar · Copiar · Ligar a… · Glife).
4. **Buscar:** campo na faixa; buscas recentes; cartão "Não lembra a palavra exata?"; Tudo/Antigo/Novo + contagem;
   "Perguntar ao Glife sobre…"; vazio com o mascote.
5. **Planos / Plano / Novo plano:** segmentos Em andamento/Concluídos, anéis de progresso e etiqueta; Modelos;
   sugestão do Glife; CTA Criar plano. Plano: cartão "Você está no Dia N", grade numerada, Lidos/Sequência/Faltam,
   Leitura de hoje, Próximos dias, lembrete; CTA Ler. Novo plano em criação (X · Salvar).
6. **Marcações:** faixa Tudo/Notas/Grifos/Sublinhados; grupos por período.
7. **Traduções:** Neste aparelho (rádio), Baixar com progresso, crédito.

## Fora do escopo / pendências

- Cor laranja de grifo (5ª cor) exige migração nova no banco hospedado: aplicar só com o ok do usuário.
- Título do capítulo (perícope, ex.: "A vida no Espírito") não existe nos dados: não é mostrado.
