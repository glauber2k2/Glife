# Pendências do usuário

O que só o dono do projeto pode fazer (contas, chaves, testes no aparelho, decisões). Ao concluir um item, apague-o.

## MCP do Glife: agenda e lembretes no Claude (02/12/2026) — branch `mcp-glife`

- [ ] Protótipo da tela de autorização do Claude (`/oauth/consent`): a versão básica está no ar (cartão com o nome do app,
  o que ele poderá fazer, Permitir/Negar); enviar protótipo se quiser outro visual.

Publicar e conectar (nessa ordem; o Claude prepara os comandos com os valores quando você pedir):
- [ ] 1. Hospedar o Glife web: `pnpm build:web` e publicar `apps/app/dist` na Cloudflare Pages (abre qualquer rota sem
  configuração) ou na Vercel (precisa de `vercel.json` reescrevendo tudo para `/index.html`). Variáveis `EXPO_PUBLIC_*`
  iguais às do `.env.local` do app. Anotar o endereço em `INFRA.local.md`.
- [ ] 2. Supabase (projeto GLIFE) → Authentication → URL Configuration: Site URL = endereço do web; conferir a lista de
  redirects. Depois entrar no app Android para confirmar que o login continua igual.
- [ ] 3. Authentication → JWT Keys (Signing Keys): conferir que a chave em uso é assimétrica (ES256/RS256). Se for a
  antiga (HS256), criar a assimétrica e girar antes de seguir.
- [ ] 4. Authentication → OAuth Server: ligar; Authorization Path `/oauth/consent`; **cadastro dinâmico desligado**.
  Authentication → OAuth Apps → novo app "Claude", confidencial, redirect `https://claude.ai/api/mcp/auth_callback`.
  Guardar client id e segredo em `INFRA.local.md` (nunca no repositório).
  **Nunca** tornar esse cliente público (sem segredo) nem ligar o cadastro dinâmico: o token do conector vem sem MFA, e
  é o segredo (guardado só pelo claude.ai) mais a página de autorização com MFA que impedem alguém com só a senha de
  conseguir um token para a agenda.
- [ ] 5. Migração do Plano B **já publicada** (02/12/2026; `events`/`reminders` com "exige mfa ou mcp"). Falta, depois do
  passo 4, no SQL Editor: `insert into private.trusted_oauth_clients (client_id) values ('<client id>');`
- [ ] 6. Função `mcp` **já publicada** (02/12/2026) com `MCP_PUBLIC_URL` e `MCP_REQUIRE_AAL2=false`. Até ganhar o client id
  ela responde `misconfigured` (500) e recusa tudo. Falta: `pnpm sb secrets set MCP_OAUTH_CLIENT_ID=<client id> --yes`.
  Depois do passo 4, conferir que `https://<ref>.supabase.co/.well-known/oauth-authorization-server/auth/v1` responde 200
  (hoje 404, porque o servidor OAuth ainda está desligado no hospedado).
- [ ] 7. claude.ai → Configurações → Conectores → Adicionar conector personalizado: URL
  `https://<ref>.supabase.co/functions/v1/mcp`; em opções avançadas, client id e segredo do passo 4. Conectar: abre a
  página do Glife; entrar (senha + código) e Permitir.
- [ ] 8. Testar no app Claude do celular: "o que tenho hoje?", criar um evento, mudar o horário, concluir e reabrir um
  lembrete, mandar um item para a lixeira; conferir tudo no app Glife (e restaurar da Lixeira).
- [ ] 9. Se o claude.ai não conseguir conectar ou o Claude disser que não acessa (401), avisar o Claude: no Supabase
  local a descoberta OAuth só responde em `/auth/v1/.well-known/...` (no hospedado a documentação diz que também na raiz).

## Open Finance (MeuPluggy) e Novo ativo (28/11/2026) — branch `open-finance` (versão 0.12.1)

Já feito: migrações aplicadas, funções `pluggy-sync` e `pluggy-webhook` publicadas, sync-config publicado, os 4 segredos
`PLUGGY_*` cadastrados e o webhook cadastrado no painel da Pluggy.
- [ ] Instalar o APK 0.12.1 (Desktop/Glauber) por cima do atual e conferir "Glife 0.12.1" em Ajustes.
- [ ] Ajustes → Open Finance: nome "Nubank", colar o itemId (Pluggy: Demo → Connected Items), Buscar contas, ligar
  Conta → Nubank e Cartão → Nubank Ultravioleta (crie o cartão antes, se faltar), importar a partir de Hoje, Conectar.
- [ ] Android → Apps → Glife → Bateria: "Sem restrições" (senão a conferência com o app fechado pode não rodar).
- [ ] Primeiro dia com compra: conferir o aviso, a tela "Para revisar", o lançamento pré-preenchido (valor, data, conta,
  categoria) e "Buscar agora" em Ajustes → Open Finance. Se a data vier um dia antes/depois, avisar (formato da Pluggy).
- [ ] Opcional (mais seguro): no painel da Pluggy, "Gerar secret de assinatura" e pedir para cadastrar
  `PLUGGY_WEBHOOK_SIGNING_SECRET` (o webhook passa a exigir a assinatura).
- [ ] Renovar a autorização no Meu Pluggy antes de 1 ano (o app avisa 15 dias antes); trocar o Client Secret antes de
  vencer (27/05/2027 no painel).
- [ ] Mercado Pago e Inter: conectar no Meu Pluggy, autorizar em Demo → Connect Account → MeuPluggy, copiar o itemId e
  usar "Adicionar outro banco". Antes, pedir a correção do nome do banco na tela com 2+ bancos (pendência menor abaixo).
- [ ] Novo ativo refeito como o protótipo: conferir no aparelho (360 dp, claro/escuro) os tipos com ícone, o visto verde
  do código, "Seus ativos / Mais buscados" ao tocar na busca, Cotas + Preço pago e "Sai de". Carteira vazia mostra o
  ranking do mercado.

Menores adiados da revisão (código): desfazer um pago automaticamente não restaura a data original do previsto avulso e
apaga edição numa ocorrência gravada; mesmo previsto entre lotes muito próximos (raro); `transactions/updated` não
atualiza valor/descrição já importados; parser da assinatura aceita formato frouxo; confirmar remoção de notas ligadas
quando salvar da fila falha; nome do banco na tela usa a primeira conexão (errado com 2+ bancos). Também ficou sem backup
manual antes das migrações (só criaram tabelas novas).

## Botão da Glife IA, voz, anexos, versículos e previsto (28/11/2026) — branch `integracao-ia-investimentos`

Já feito: código, testes (lint, typecheck e todas as suítes verdes) e extração de PDF testada com `unpdf` no Deno.
Funções `extract-text` e `ai-agent` publicadas em 28/11 (respondem 401 sem sessão). Nada conferido logado (exige MFA).

- [ ] **Instalar o APK 0.10.0** (gerado em 28/11: `Desktop/Glauber/Glife-0.10.0.apk`, 54 MB; `.zip` de 23 MB para
  mandar pelo chat). Migrações: as 18 já estão no GLIFE (nada a aplicar).
- [ ] Conferir no Chrome e no APK (claro/escuro, 360 dp):
  - Barra: Início · Agenda · mascote · Notas · Finanças (o novo fluxo do mascote está na seção abaixo).
  - Conversa em `/ia` (com voltar): a conversa continua ao sair e voltar; clipe anexa PDF/TXT/MD/CSV (teste um PDF
    digitalizado: deve avisar que não tem texto).
  - Bíblia (tradução Livre): Romanos 10:13 e 1 Coríntios 9:9 mostram referências como link; tocar abre o versículo e
    voltar retorna. Trocar de capítulo pelas setas: só o texto desliza e esmaece, as barras ficam paradas.
  - Início → "Mês até agora": tag "Saldo esperado em DD/MM" igual ao "Esperado" da tela Finanças.
  - Investimentos → ativo → aba IA → escolher pergunta → "Perguntar à Glife IA".
- [ ] Acompanhar o gasto da DeepSeek: o anexo mais recente vai inteiro a cada mensagem da conversa (os antigos vão
  só num trecho de 2 mil caracteres).

Menores adiados da revisão: com o JS ocupado, um toque pode virar gravação curta ("Não ouvi nada"); no web, negar o
microfone gera aviso duplo; TXT/CSV enormes são lidos inteiros; leitor de tela não alcança os links dentro do
versículo; pergunta do ativo cortada em 2 mil caracteres.

## Glife IA Central: mascote, balão e voz no aparelho (28/11/2026) — branch `integracao-ia-investimentos`

Protótipo aprovado em 28/11 (`docs/prototipos/glife-ia-central/`); spec `docs/superpowers/specs/2026-11-28-glife-ia-central-design.md`.
Código, lint, typecheck, testes e build web ok. **Não conferido em tela** (o app exige login com MFA): precisa de APK novo.

- [ ] **Instalar o APK 0.11.0** (gerado em 28/11: `Desktop/Glauber/Glife-0.11.0.apk`, 57 MB; `.zip` de 24 MB para
  mandar pelo chat). Cobre também tudo do 0.10.0 acima. Sem migrações novas.
- [ ] Conferir no S23 Ultra e no Tab S10 FE (claro/escuro):
  - Mascote no centro, um pouco acima da barra, olha para os lados e solta um brilho a cada 5 s.
  - Toque abre a conversa. Segurar: botão vira círculo com ondas, balão com a transcrição; soltar envia sem sair da
    tela e a resposta volta no balão (some em 12 s; toque fora fecha; expandir abre a conversa).
  - Arrastar para cima: cápsula enche, cadeado fecha, mascote olha para cima; ao travar, faíscas e o cadeado voa para
    o canto do botão; Cancelar/Enviar no balão.
  - Pedido que muda dados ("me lembra de…", "lança 45 de mercado"): "Confirmar?" ou "Desfazer" no balão.
  - Conversa: mascote ao lado das respostas, animado enquanto digita; microfone dita no campo vazio.
- [ ] Voz no aparelho: no S23 Ultra, conferir em modo avião se o ditado funciona (sinal de que o pacote pt-BR está
  instalado). Se não funcionar offline, abra o app uma vez com Wi-Fi: ele pede o download do pacote pt-BR.
  Sem o pacote, a voz usa o serviço online do Google (o áudio sai do aparelho); com ele, não sai.

## Investimentos v2 (28/11/2026) — juntada na branch `integracao-ia-investimentos`

Sync Streams republicado em 28/11 (versão 11 no painel, com `investment_targets`; validação ok).
- [ ] Conferir no Chrome e no APK (claro/escuro, 360 dp, nomes longos): painel (gráfico com arraste e períodos,
  rosca Atual/Meta, "Definir metas" somando 100, ranking Minha carteira e Mercado, leitura da carteira), detalhe do
  ativo (Resumo com preço médio, Estatísticas tocando nos números, IA salvando nota, Notas) e o "Novo ativo" com a
  busca ("logis", "itau", "btc", "BOVA11" digitado).
- [ ] Ver se o histórico de 3 meses da brapi chega com a sua chave (gráfico de ITSA4 com ~60 pontos). Se vier vazio,
  as estatísticas da B3 dependem só do histórico que o app acumula a partir de agora.

Menores adiados da revisão: "abaixo da meta" com meta igual/0%; sugestão diz "hoje" com preço de até 24 h; histórico
do app sem prazo diário; gravação do histórico sequencial; sombra na lista de sugestões; números soltos (swatch,
faixa ±2, limiar 3 p.p.); preço médio calculado em 4 lugares; chaves React duplicáveis em InsightBlocks; vínculo que
falha não tenta de novo; área do gráfico com último valor nulo; marcas de busca sem limite; "Mais negociadas" mistura
papéis e reais; cripto com data de Brasília e UTC.

## Glife IA etapa 6.1: agente com DeepSeek Flash (28/11/2026) — juntada na branch `integracao-ia-investimentos`

Já feito: 3 migrações aplicadas no GLIFE, função `ai-agent` publicada (`--import-map`), secret `DEEPSEEK_API_KEY`
conferido, teto US$ 2,00/mês. A conversa real com o modelo **não** foi testada.

- [ ] Testar no Chrome (`pnpm web`, não no navegador do Claude) e no APK a aba **IA** com as 44 frases de
  `docs/ia/frases-de-teste.md`, anotando o resultado no arquivo. Conferir: resposta chega aos poucos (streaming) no
  Android; "Desfazer" funciona; lixeira pede "Confirmar?"; telefone digitado é gravado inteiro.
- [ ] Se o streaming não funcionar no Android: implementar o modo sem stream (`createAgentTransport` com `mode:
  'single'` e resposta sem stream na função), previsto no desenho.
- [ ] Conferir a aba IA e Finanças (agora aberta pelo Início, com voltar) nos dois temas e em 360 dp.
- [ ] Acompanhar o gasto no painel da DeepSeek (saldo de US$ 2).

Menores adiados da revisão (fazer quando der): regex de telefone pega intervalos como `2025-2026` (o modelo vê
`[tel1]`, o app grava certo); não há ferramenta para listar pastas; se o registro da ação falhar depois de gravar, a
IA pode repetir; `event_update` só com `start_date` não guarda o `end_date` ajustado para desfazer; comentário da
busca universal fora do lugar em `src/app/_layout.tsx`; sem teste do hook `useAgentChat`.

Próximas etapas (plano em `docs/PLANO_DE_IMPLEMENTACAO.md`, Fase 6): 6.2 finanças/investimentos/compras, 6.3 dieta
e Bíblia, 6.4 caixa de entrada, Conversas, Ações da IA e Ajustes (teto editável em US$).

## Versão 0.9.0: lembretes com vários horários e notas vinculadas (27/11/2026)

- [ ] Conferir no Android e no Chrome (claro/escuro, 360 dp): lembrete com "Horários" (08:00, 14:00 e 20:00) e com
  "Intervalo" (a cada 2 h das 08:00 às 18:00): cada horário aparece na agenda e no Início, tem aviso próprio, e
  "Feito" e "Adiar" no aviso valem só para aquele horário.
- [ ] Conferir as notas vinculadas em lembrete, evento, refeição, refeição do plano, gasto e investimento:
  "Vincular nota" e "Nova nota", tocar para abrir, o X desfaz. Na nota, "Mencionada em" mostra o item.

## Notas sem tipo (27/11/2026)

- [ ] Conferir: notas que eram devocional ou diário ganharam as tags `devocional` e `diário`; o editor não tem mais o seletor de tipo e a lista de notas só tem os filtros Todas e Fixadas (mais as tags).

## Bíblia v2: planos de leitura (27/11/2026)

- [ ] Conferir no Chrome e no APK 0.10.0 (claro/escuro, 360 dp): leitor em Outfit, Aa (tamanho, entrelinhas, letras), grifo e sublinhado com respiro, seleção em sobretom, busca ("aguas", "Jo 3:16"), início com AT/NT e últimos registros, criar plano, ler pelo plano e marcar como lido, pausar/retomar, lembrete às 06:30.

## Bíblia (26/11/2026)

- [ ] Conferir no Chrome e no APK (claro/escuro, 360 dp): Início → Bíblia, abrir um capítulo, grifar nas 4 cores e sublinhar, remover, Anotar (vira nota com [[Jo 3:16]]), ver o marcador no versículo, abrir o versículo pela nota, trocar BLIVRE/BPM, importar uma tradução (USFM) e remover.
- [ ] Saber: traduções importadas ficam só no aparelho e somem ao sair da conta (importar de novo depois).

## Fechamento da Fase R2 (26/11/2026)

- [ ] Conferir no APK 0.10.0 e no Chrome: dois temas, largura de 360 dp e textos longos.
- [ ] Testar uma alteração offline entre Android e web, a preferência do olhinho após reabrir e os botões Feito, Registrar e Adiar com o app aberto e com o app fechado (incluindo concluir um item adiado).

## Agenda e dieta (26/11/2026)

- [ ] No APK 0.10.0, permitir as notificações quando o app pedir.
- [ ] Testar: evento com aviso 15 min antes, lembrete avulso, refeição do plano com aviso, tudo com o celular offline.

## Investimentos (25/11/2026)

- [ ] Opcional: gerar chaves novas na brapi e na CoinGecko (as atuais foram coladas num chat) e regravar com
      `pnpm sb secrets set --env-file supabase/functions/.env.secrets.local --yes` (arquivo local, ignorado pelo git).
- [ ] Testar Investimentos no Chrome e no APK: claro/escuro, 360 dp, nomes longos, ação (ITSA4), FII (HGLG11),
      cripto (bitcoin), "Já tenho", aporte com conta (saldo e extrato), encerrar, excluir e desfazer.

## Compras (25/11/2026)

- [ ] Testar Compras no Chrome e no APK (claro/escuro, 360 dp).
- [ ] Confirmar: "pago por outra pessoa" deve contar como **receita**?

## Já publicado (não precisa fazer)

Migrações até `20261127000002` (R2 publicada em 26/11/2026 após backup em `../backups/glife-r2-20261126/`); verificação de RLS hospedado sem problemas. A Edge Function `quotes` e os Sync Streams v7 já estavam publicados; Sync Streams v8 (com `diet_goals`) publicados em 26/11/2026; v10 (com `bible_plans` e `bible_plan_reads`) publicados em 27/11/2026. Migrações `20261130000001` (notas sem tipo) e
`20261201000001` (lembretes com vários horários) aplicadas em 27/11/2026; `rls_check.sql` = 0 linhas. Secrets `BRAPI_TOKEN` e `COINGECKO_DEMO_KEY` gravados em 27/11/2026.
