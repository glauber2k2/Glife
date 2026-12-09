# Bíblia: Glife de estudo, comandos "/", fonte Literata e NTLH (design curto, 08/12/2026)

## Intenção
Quando a conversa com o Glife nasce da Bíblia, ele deve agir como professor de estudo e devocional: centrado em
Cristo e em Deus, com a mensagem central do trecho, o contexto da época e do capítulo e aplicações práticas, em
linguagem simples. Esse contexto fica por trás e não aparece como mensagem. Além disso, a leitura passa a usar a
fonte Literata e a NTLH entra no app junto com as outras traduções.

## Objetivos
1. **Contexto de estudo no servidor.** O app manda `topic: 'bible'` quando o chip do assunto é da Bíblia. A Edge
   Function `ai-agent` junta às instruções de sempre um bloco de estudo e devocional. Esse bloco diz:
   - responder centrado em Cristo e fiel ao texto, sem puxar para uma denominação;
   - trazer a mensagem central, o contexto histórico (época, autor, destinatários) e o contexto do capítulo e do livro;
   - incluir aplicações práticas;
   - usar linguagem bem explicativa e fácil.

   Vale tanto para versículos quanto para capítulos. Na Bíblia, o teto de resposta sobe de 2000 para 4000 tokens.
2. **Sem perguntas automáticas.** O leitor, o plano e a tela de planos só abrem o chat com o assunto, sem mandar
   texto. Na busca, o envio do que a própria pessoa digitou continua.
3. **Comandos "/" só no chat da Bíblia:** `/explicar` (estudo completo), `/resumir` (curto e objetivo),
   `/contexto` (época, autor, lugar no livro), `/cristo` (como aponta para Jesus), `/aplicar` (aplicações
   práticas), `/devocional` (reflexão curta com oração), `/palavras` (termos-chave do original), `/perguntas`
   (para meditar ou para um grupo).
   - Com o texto começando por "/", aparecem acima do campo **no máximo 5** sugestões. A lista é filtrada pelo que
     foi digitado: primeiro os comandos que começam com o texto, depois os que só contêm o texto no nome ou na
     descrição.
   - Tocar numa sugestão preenche o comando com um espaço depois, para a pessoa poder completar.
   - O servidor reconhece o comando no começo da mensagem. O que vier depois dele é um pedido extra.
4. **Fonte Literata** no texto dos versículos (os pesos 200 a 600 da folha Aa continuam valendo). Os números dos
   versículos e a interface continuam na Outfit.
5. **NTLH** como tradução online e baixável, igual à NVI e à BKJ. A fonte é o serviço público bolls.life:
   - capítulo em `/get-text/NTLH/<livro>/<cap>/`;
   - busca em `/v2/find/NTLH?search=…`;
   - livros numerados de 1 a 66;
   - o `<br>` vira espaço e o `<mark>` é tirado.

   Crédito: "Nova Tradução na Linguagem de Hoje · © Sociedade Bíblica do Brasil · Texto: bolls.life".

## Fora do escopo
Novos comandos fora da Bíblia; guardar o assunto em conversas reabertas do histórico; protótipo (a lista de comandos
usa o estilo de chip que já existe).

## Abordagens
- **Escolhida:** instruções no servidor, ativadas pelo `topic`. Ficam fixas, não pesam no histórico e não podem ser
  trocadas pelo aparelho.
- Descartada: texto de contexto enviado pelo app em toda mensagem. Ele viajaria a cada pedido e poderia ser alterado.
- Descartada: o app expandir "/explicar" num pedido longo. Polui a conversa e não esconde o contexto.

## Decisões do construtor
- O `topic` é validado com `z.enum(['bible'])` e é opcional. Sem chip de Bíblia, nada muda.
- O catálogo de comandos fica em `packages/domain/src/ai/bibleCommands.ts`, com nome, descrição e instrução. O app
  usa o nome e a descrição; o servidor usa a instrução.
