# Glife IA v2 — conversa, conversas antigas e ajustes (protótipo de 04/12/2026)

Protótipo: `docs/prototipos/glife-ia-v2/Main.dc.html` (canvas "Glife — Glife IA (protótipo)", 8 telas).

## Intenção

O usuário quer o módulo da Glife IA **idêntico ao protótipo**: botão da barra, balão de voz, conversa, a tela nova de
conversas antigas e a tela nova de ajustes. Também quer as funções que o protótipo pede (histórico, memória, jeito de
responder, contexto fixo) e uma a mais: **em coisas importantes, o Glife pergunta se pode guardar na memória**.
Conversas, memória e ajustes **sincronizam entre aparelhos** (decisão do usuário, 07/12/2026: S23, Tab S10 e web).

## Metas, não-metas e anti-metas

- Metas: fidelidade visual e de movimento ao protótipo; histórico persistente e sincronizado; memória com
  consentimento; jeito de responder e contexto que mudam de fato as respostas; arquitetura em camadas
  (domain → repositório → hooks → telas), testável.
- Não-metas: o Início muda só no botão da Glife (a 5ª aba continua **Bíblia**, não Finanças); títulos de conversa
  gerados pelo modelo (o título é a primeira pergunta); busca semântica.
- Anti-metas: guardar memória sem o "sim" do usuário; mandar ids reais ou dados pessoais crus ao modelo; perder o
  "Desfazer" das ações; quebrar o "Perguntar ao Glife" do leitor da Bíblia.

## Abordagem escolhida

Tabelas novas no Supabase (sincronizadas pelo PowerSync), lidas e gravadas pelo app como todo o resto (local-first).
A Edge Function continua sem ler o banco: o app manda junto com cada pedido um **perfil** (jeito, contexto e memórias)
já mascarado, e o servidor valida, limpa dados pessoais e o injeta como mensagem de sistema.
Alternativas descartadas: só no aparelho (o usuário escolheu sincronizar); o servidor ler o perfil do banco (quebra a
regra "o servidor não lê o banco do usuário" e exige service_role na função).

## Dados (migração `20261210000001_ia_conversas_memoria.sql`)

- `ai_conversations`: `title` (≤ 120), `icon` (`chat|wallet|alarm|calendar|note|book`), `preview` (≤ 200),
  `last_message_at timestamptz`. Padrão `vida_apply_standard`.
- `ai_messages`: `conversation_id` (FK composta, `on delete cascade`), `seq int`, `role (user|assistant)`,
  `parts text` (JSON das partes do AI SDK, texto já desmascarado), `voice bool`, `cards text` (JSON: cartões
  mostrados — ação, número ou lista). Índice `(user_id, conversation_id, seq)`.
- `ai_memories`: `text` (1–200), `source (chat|manual)`.
- `ai_preferences`: uma linha por usuário com **`id = user_id`** (check), `memory_enabled`, `style
  (direct|balanced|detailed|custom)`, `custom_style` (≤ 400), `context` (≤ 600). Dois aparelhos gravam a mesma linha:
  vence a última gravação.
- As quatro entram na publicação `powersync` e no `sync-streams.yaml` com o filtro de dono + aal2.
- `ai_actions` continua **só local** (o "antes" para desfazer não sobe). Em outro aparelho o cartão aparece sem
  "Desfazer".

## Domínio (`packages/domain/src/ai/`)

- `conversations.ts`: esquemas Zod e repositório (`createAiConversationsRepository` sobre `RowStore`): listar,
  abrir mensagens, iniciar conversa, anexar mensagens (tudo ou nada), apagar (lixeira lógica), agrupar por dia
  (Hoje, Ontem, Esta semana, nome do mês) e buscar por título/prévia sem acento.
- `memory.ts`: repositório de memórias (adicionar, esquecer, esquecer tudo, restaurar para o Desfazer) e de ajustes
  (ler com padrão, gravar campos); limites e textos de cada jeito.
- `profile.ts`: `aiProfileSchema` (o que o app manda) e `profileMessage(profile)` (a mensagem de sistema). Jeitos:
  Direto = uma frase curta; Equilibrado = padrão; Detalhado = explica, compara com o período anterior e sugere o
  próximo passo; Personalizado = segue o texto do usuário. Memória desligada = sem memórias e "não proponha guardar".
- `display.ts`: tipo `AiDisplay` (cartão que a conversa mostra): `action` (módulo, título, detalhe, texto de
  desfeito), `stat` (módulo, rótulo, valor, barra 0–1, legenda) e `list` (linhas hora · título · módulo).
  `AiExecResult` ganha `display?`.
- Ferramenta nova `memory_save` (risco `confirm`, entrada `{ text ≤ 200 }`) com pedido próprio:
  `AiToolDefinition.ask = { title: 'Guardar na memória?', yes: 'Guardar', no: 'Agora não' }`. Instrução no prompt:
  quando o usuário disser "lembra que…" ou contar algo duradouro e importante (rotina, preferência, data fixa,
  objetivo), chame `memory_save` com uma frase curta; nunca guarde senhas, documentos ou dados de terceiros.
- Ferramenta nova `finance_spending` (leitura, `{ month?: AAAA-MM, category?: texto }`): total gasto no mês (ou na
  categoria), comparação com o mês anterior e orçamento; devolve cartão `stat`. Kit em `features/finance/ai/`.
- `agenda_list` passa a devolver cartão `list`; criar lembrete/evento/nota devolve cartão `action`.

## App (`features/ai`)

- `data/`: tabelas locais das quatro tabelas, repositórios locais e o perfil.
- `hooks/useConversations`, `useAiMemory`, `useAiSettings`; `useAgentChat` passa a: iniciar a conversa na 1ª mensagem,
  gravar cada mensagem concluída (usuário e Glife, com `voice` e `cards`), abrir uma conversa antiga (carrega as
  mensagens no `useChat`), mandar o perfil no corpo do pedido e mascarar o texto do Glife também.
- **Refazer**: o registro local guarda a entrada da ferramenta; "Refazer" roda a mesma ferramenta de novo e o cartão
  volta a "Desfazer" (só no aparelho que fez).
- Rotas: `/ia` (conversa), `/ia/conversas` (conversas antigas), `/ia/ajustes` (ajustes). Movimento lateral.

## Telas (fiéis ao protótipo)

- **Botão da barra**: cantos 22 em repouso e círculo ouvindo; sem o brilho periódico; ondas ao ouvir; selo do
  cadeado em cartão com cadeado cobalto; faíscas e sorriso quando a resposta chega; saudação "Oi! Toque para conversar
  ou segure para falar comigo." uma vez por abertura do app (0,9 s → 5,4 s), só no Início.
- **Balão**: véu escuro atrás (toque fora fecha). Ouvindo: mascote ouvindo em quadradinho tonal, "Estou ouvindo" /
  "Fale com calma, sem pressa", tempo com ponto vivo, texto ouvido 19/26 com cursor, 28 barrinhas, trilho dentro do
  balão ("Solte para enviar · suba para travar" → "Continue subindo para travar") com cadeado que cresce. Travado:
  "Gravação travada" / "Pode soltar o dedo, eu continuo ouvindo" e Cancelar · Enviar. Pensando: o pedido em bolha
  cobalto com "Por voz", mascote pensando, pontinhos e "Só um instante…". Resposta: mascote feliz, texto 16/23,
  expandir e fechar; cartão da ação com Desfazer/Refazer. O trilho separado e o cadeado voando saem.
- **Conversa**: cabeçalho com voltar; no centro o botão de identidade (mascote com ponto de presença verde/cobalto,
  "Glife **AI** ✦" e a frase de estado: saudação da hora, "Lendo com você", "Ouvindo", "Pensando", "Feito. Mais
  alguma coisa?") que abre os Ajustes; relógio (conversas antigas) e lápis (nova). Vazia: mascote grande flutuando,
  "Oi! Eu sou o Glife." e a frase do protótipo. Mensagens: etiqueta de data da conversa, bolhas como no protótipo,
  cartões ação/número/lista, bolha "Ouvindo · solte para enviar", pontinhos. Compositor flutuante (cápsula 56):
  "+", campo "Escreva ou fale…", botão que fala (segurar grava, subir trava, travado mostra Cancelar, tempo, ondas e
  cadeado) ou envia. Toque no microfone vazio: aviso "Segure para falar. Solte para enviar.".
- **Conversas antigas**: cabeçalho com voltar, "Conversas" / "N conversas com o Glife", engrenagem e lápis; busca;
  grupos por dia; linha com ícone do módulo, título, "Atual", prévia e hora; vazio da busca "Nenhuma conversa com
  “…”".
- **Ajustes do Glife**: Memória (interruptor "Lembrar das conversas", contagem, itens com X, vazio, "Apagar toda a
  memória"); Jeito de responder (4 cartões com anel e check; Personalizado abre o texto com 3 ideias e contador
  /400, "Salvo automaticamente"); Contexto (texto /600 com 3 ideias que inserem "Minha rotina: " etc.); rodapé.

## Decisões do construtor (minhas, para conferir)

1. Fundo do compositor sem degradê (regra do projeto): cor de fundo sólida.
2. "Salvar nota", "Copiar" e "Gerar outra" saem da linha sob a resposta (não estão no protótipo) e passam a abrir num
   toque longo na bolha do Glife. Anexos ("+"), o assunto vindo da Bíblia, o "Confirmar?", o "Parar" e os avisos de
   erro ficam (funções que o app já tem).
3. "Esquecer" e "Apagar toda a memória" agem na hora, como no protótipo, mas o aviso traz "Desfazer".
4. O título da conversa é a 1ª pergunta (até 60 letras); o ícone vem do primeiro cartão (ou balão de conversa).
5. O nome no cabeçalho segue o protótipo: "Glife AI".
6. Limites: 200 memórias ativas; até 50 vão no pedido (as mais recentes); conversa reaberta manda as 40 últimas
   mensagens.

## Testes

Domínio: esquemas, agrupamento por dia, busca, perfil/mensagem de sistema, memória (limites), `memory_save` e
`finance_spending`. App: repositórios locais (memória e conversas, tudo ou nada), executor com `ask`, refazer,
transporte com perfil e máscara do texto do Glife. Banco: RLS genérico das tabelas novas + FK composta de
`ai_messages`. Função: perfil inválido → 400; perfil limpo de dados pessoais.
