# Pendências do usuário

O que só o dono do projeto pode fazer (contas, chaves, testes no aparelho, decisões). Ao concluir um item, apague-o.

## Senhas (01/01/2027) — APK 0.29.0 pronto, site ainda não

- Migração do cofre aplicada e sincronização publicada em 01/01/2027.
- Correção `20270101000001_cofre_tamanho_da_chave.sql` aplicada em 01/01/2027: a regra antiga recusava todo cofre novo. Vale para o 0.28.0.
- [ ] Instalar o `Glife-0.29.0.apk` (Drive) por cima do atual.
- [ ] Dar o ok para publicar o site.
- [ ] Depois de instalar: criar o cofre com papel à mão, imprimir ou anotar o kit, escolher o Google Drive para o backup e rodar "Testar a restauração".
- [ ] Guardar uma cópia de `tools/abrir-cofre/abrir-cofre.html` junto do backup: ela abre o arquivo num computador, sem o Glife.
- [ ] Senhas › ⋮ › Importar senhas, com o `.spass`. Conferir algumas contas e só então apagar o arquivo do Drive e do celular. Manter o Samsung Pass até lá.
- [ ] Preenchimento (código pronto, falta o APK): ligar em Senhas › Segurança do cofre › Preenchimento e testar num app, no Chrome e no Samsung Internet.
- [ ] Opcional, com `Glife-Provas-2.apk`: Chrome, Samsung Internet e regravar no Drive com o app fechado.

## Antipausa (31/12/2026) — ligado

- Migração aplicada e Worker `glife-vigia` publicado em 31/12/2026. Conta-robô criada e primeiro sinal gravado no mesmo dia, com os dois serviços respondendo.
- [ ] Depois de uma semana, conferir em Ajustes › Servidores se o quadro está verde, e no painel do PowerSync se a conexão
  curta aparece como uso (é o único ponto que só dá para provar no ar).

## Widgets da tela inicial (30/12/2026) — APK `0.27.1`

- APK na pasta Glauber e no Google Drive (versionCode 49, mesma assinatura; sem migração de banco). Vale por cima de qualquer versão anterior.
- [ ] Instalar, abrir o app uma vez e desbloquear. Segurar num espaço vazio da tela inicial › Widgets › Glife.
- O primeiro toque num widget recém-colocado pode só acertar o tamanho dele; do segundo em diante vale.
- [ ] Conferir os widgets com os seus dados, no claro e no escuro, e se o tamanho encaixa na grade do seu aparelho.
- [ ] Com o app fechado: concluir um lembrete, marcar um item, adicionar um item pelo + e escrever em Capturar; depois abrir o app e ver se tudo ficou gravado, sem repetir.
- [ ] Segurar um widget › configurações (lápis): mudar a opacidade do fundo e salvar. Só aquele widget muda.
- [ ] Decidir se quer protótipo para as duas telas novas ("Fundo do widget" e a janela de escrita), feitas na versão básica.
- [ ] "Falar": abre a Glife IA já ouvindo, depois do desbloqueio.
- [ ] Sair da conta: os widgets passam a convidar para entrar, sem dado nenhum.

## Galeria, etapa 2 (30/12/2026) — APK `0.25.0`

- Site no ar com a 0.25.0. APK e ZIP na pasta Glauber (versionCode 46, mesma assinatura; sem migração de banco).
- [ ] Instalar o APK `0.25.0` por cima (pode pular o 0.24.0; os testes da etapa 1 abaixo valem nele).
- [ ] Enviar 1 e depois 5 fotos para o WhatsApp.
- [ ] Baixar uma foto e achar em Imagens › Glife. Baixar várias e tocar em "Cancelar" no meio: nenhuma fica.
- [ ] Segurar uma foto para selecionar; o voltar do Android sai da seleção e da busca sem sair da galeria.
- [ ] Ampliar a foto inteira com dois dedos e fechar com o voltar.
- [ ] Em modo avião, adicionar uma foto, excluir e apagar de vez: ao voltar a rede ela não reaparece.
- [ ] Criar um álbum, mudar o nome e a legenda de uma foto (o teclado abre sozinho e não cobre o campo).

## Galeria, etapa 1 (29/12/2026) — APK `0.24.0`

- Banco, função `media-sign` e sincronização já em produção. APK e ZIP na pasta Glauber (versionCode 45, mesma assinatura).
- [ ] Instalar o APK `0.24.0` por cima no celular e conferir as telas também no tablet, se houver.
- [ ] Foto em modo avião: sobe ao voltar a rede e aparece no Chrome. Fechar o app no meio do envio e reabrir.
- [ ] Tirar foto pela câmera; escolher várias de uma vez; foto com localização chega sem ela.
- [ ] Sair da conta com foto na fila: testar "Enviar e sair" e "Sair e perder as fotos".

## Editor de notas em texto rico (19/12/2026) — APK `0.23.0`

- APK `Glife-0.23.0.apk` e ZIP na pasta Glauber (versionCode 44, mesma assinatura; sem migração de banco).
- [ ] Instalar o APK `0.23.0` por cima no celular.
- [ ] Abrir uma nota antiga e uma nova e conferir: o cursor anda sem tropeçar; negrito/itálico/
  marca-texto pela barra e por `**x**`/`==x==`; listas (Enter, recuo); `[[` abre sugestões e o chip abre o item;
  Backspace apaga o chip inteiro com o teclado do Android; "Markdown integral" mostra e grava o texto.

## Conector MCP com notas e pastas + cartões da Glife IA que abrem o item (18/12/2026)

- Função `mcp` publicada em 18/12 (responde 401 sem sessão).
- [ ] No Claude, reconectar o conector Glife (a lista de ferramentas muda) e testar: criar, buscar, editar e mandar
  uma nota para a lixeira; criar, renomear, mover e excluir uma pasta (as notas dela sobem para a pasta de cima).
- [ ] No app (APK `0.23.0`): pedir à Glife IA para criar uma nota ou um lembrete e tocar no cartão; deve abrir o item
  (no balão, o balão se fecha). Nota mandada para a lixeira abre a Lixeira; memória abre os ajustes da IA.

## Finanças: telas do protótipo v2 (09/12/2026) — APK `0.21.0`

- [ ] Instalar o APK `0.21.0` por cima no celular (versionCode 41, mesma assinatura; sem migração de banco).
- Todas as telas de Finanças foram refeitas pelo protótipo v2 (`docs/prototipos/financas-v2.md`); não houve conferência
  visual (o navegador embutido não abre o banco local).
- [ ] Conferir no Chrome (`pnpm web`) e no aparelho, claro/escuro e 360 dp: Início, Lançamentos, Extrato, Contas, Fatura,
  Recorrentes, Orçamentos, Categorias, Gráficos, Caixinhas e Compras.
- [ ] Testar as ações novas: Orçamentos → "Copiar do mês anterior" e "Mudar limite"; Caixinhas → Guardar/Resgatar;
  Lista → "Desmarcar tudo" (com Desfazer); Recorrente → Excluir.
- [ ] Decidir (opcional): "Ordenar listas" (Compras) e "Ordenar caixinhas" do protótipo ficaram de fora; as duas precisam
  guardar a ordem no banco (migração nova). Hoje as listas seguem o nome e as caixinhas a ordem das contas.

## Notas: editor sem marcações, cores e links entre módulos (09/12/2026) — APK `0.20.0`

- APK `Glife-0.20.0.apk` e ZIP na pasta Glauber (versionCode 40, mesma assinatura; sem migração de banco).
- Ao abrir a primeira vez, os links antigos das notas viram `[[note:…]]`/`[[bible:…]]` (uma vez por aparelho).
- [ ] Instalar o APK `0.20.0` por cima no celular (pode apagar o `Glife-0.19.1-teste-editor`).
- [ ] Conferir no aparelho (claro/escuro e 360 dp):
  - Escrever `*assim*` e `**assim**`: formata ao fechar, sem mostrar os símbolos; apagar não deixa `**` soltos.
  - Barra de formatação: Título/Subtítulo/Seção, código (bloco e em linha), marca-texto nas 5 cores da Bíblia.
  - Tocar numa linha da metade de baixo: o teclado não cobre o cursor (inclusive nas últimas linhas da nota).
  - `[[` mostra sugestões de notas, Bíblia, agenda, finanças e dieta; o chip mostra o título e abre o item.
  - "…" → Copiar texto / Copiar com markdown; copiar à mão sai sem marcações.
  - Num lembrete/gasto citado numa nota: aparece "Citado nas notas".

## Bíblia: estudo no Glife, comandos "/", Literata e NTLH (08/12/2026) — APK `0.19.0`

- Função `ai-agent` publicada em 08/12. APK `Glife-0.19.0.apk` e ZIP na pasta Glauber (versionCode 37, mesma assinatura).
- [ ] Instalar o APK `0.19.0` por cima no celular.
- [ ] Conferir no aparelho (claro/escuro e 360 dp):
  - Leitor → `Perguntar ao Glife`: abre o chat só com o chip, sem pergunta automática; digitar "/" mostra até 5 comandos e filtra ao digitar ("/de" → `/devocional`); `/explicar` dá o estudo completo.
  - Plano → `Estudar com o Glife` e `/resumir`: resume a leitura do dia.
  - Texto bíblico em Literata: pesos da folha `Aa`, grifo e sublinhado sem encostar nas linhas vizinhas.
  - Traduções → NTLH: ler João 3, buscar "Nicodemos" e baixar para usar offline.

## Bíblia: entrelinhas no leitor e espaço da barra (07/12/2026) — APK `0.18.1`

- APK `Glife-0.18.1.apk` e `Glife-0.18.1.zip` prontos na pasta Glauber (versionCode 35, mesma assinatura da 0.18.0, sem migrações novas; inclui tudo da 0.18.0).
- [ ] Instalar o APK `0.18.1` por cima no celular.
- [ ] Conferir no aparelho (claro/escuro e 360 dp):
  - Leitor da Bíblia: entrelinhas abertas sem letras cortadas (`p`, `q`, `g`), faixas de grifo com respiro entre linhas, ajustes de tamanho/espaçamento na folha `Aa`, chip do plano e rodapé com `Perguntar ao Glife` acima da barra do Android.
  - Início da Bíblia: rolar até o fim e confirmar que os três cartões de **Mais na Bíblia** (Planos, Marcações, Traduções) ficam totalmente acima da barra de abas flutuante, com o esmaecido.
  - Planos / Detalhe do plano: botões fixos no rodapé (`Criar plano`, `Ler …`) acima da barra do Android.

## Glife AI v2 (07/12/2026) — branch `glife-ia-v2`

Conversa, botão, Conversas antigas e Ajustes do Glife do protótipo de 04/12; memória com consentimento, jeito de
responder e contexto da vida atual, sincronizados.
- Migração, sync-streams e `ai-agent` publicados em 07/12. APK 0.18.0 e ZIP na pasta Glauber.
- [ ] Instalar o APK 0.18.0 no celular.
- [ ] Conferir no Chrome (logado) e no aparelho, claro/escuro e 360 dp: saudação na Início; segurar o botão, subir
  para travar; resposta que não fecha sozinha; conversa (data, "Por voz", cartões com Desfazer/Refazer, segurar um balão);
  compositor (segurar para falar, subir para travar); Conversas antigas (busca, "Atual", reabrir); Ajustes (memória,
  Esquecer/Apagar com Desfazer, jeito, Personalizado, contexto "Salvo automaticamente"); "lembra que…" pergunta antes de guardar.

## Branch principal renomeada para `main` (03/12/2026)

- [x] Cloudflare: branch de produção do Worker do Glife trocada de `master` para `main` em 21/12/2026 (antes, cada push na
  `main` rodava `npx wrangler preview`, que falhava, e o site não era atualizado).

## Avisos com a descrição completa (03/12/2026)

- [ ] Gerar APK novo e conferir no Android: lembrete com descrição longa e lista (`- item`, `- [ ] tarefa`, `**negrito**`)
  aparece inteiro e sem marcas; o aviso do topo vem expandido e os outros expandem ao arrastar.

## Refinamentos de uso (02/12/2026)

Implementação e verificação web registradas em `docs/superpowers/plans/2026-12-01-refinamentos-ux.md`.
- [ ] Android físico: editar uma nota longa até o fim, concluir e reler sem reabrir o teclado; alternar abas sem animação.
- [ ] Android físico: conferir o Glife IA com teclado aberto, Voltar entre livros/capítulos e pausar/retomar download após navegar.
- [ ] Conferir caixa de entrada e posição de leitura com uma sessão real. A caixa de entrada é local neste aparelho e é limpa ao sair da conta.

## Telas guiadas (29/11/2026) — branch `telas-guiadas` (sobre `open-finance`)

Carteira vazia nova, Novo ativo e Nova conta/cartão em etapas (protótipo `docs/prototipos/telas-guiadas/`).
APK e ZIP **0.13.0** (versionCode 21) prontos em `Desktop/Glauber/`, fonte `be8d720`; assinatura igual à 0.12.2.
- [ ] Conferir no Chrome (logado) e no aparelho, claro/escuro e 360 dp: Investimentos sem ativos (anel animado, tipos,
  prévia, "Em alta no mercado"); Novo ativo automático, manual e vindo do mercado; rodapé empilhado na tela Pronto;
  "Definir metas" abrindo a folha de metas; Nova conta corrente (saldo negativo), cartão em uso com parcelamento e do zero.
- [ ] Conferir as correções da revisão: trocar o ativo usa a nova cotação; mudar de ação para FII pede outra seleção;
  conta corrente aceita saldo negativo pelo seletor; fatura de R$ 500 com parcela de R$ 100 pede R$ 400 no campo
  "Fatura sem as parcelas" e mostra R$ 500 na revisão. Se a conta do aporte desaparecer durante a revisão, voltar a Quanto.
- [ ] Instalar `Glife-0.13.0.apk` no S23 e conferir a versão em Ajustes, as animações do anel e do visto, o teclado
  no saldo negativo e o botão Voltar do Android retornando uma etapa. Nenhum aparelho estava conectado nesta sessão.

Menores adiados da revisão (código): validar o código vindo do mercado já na entrada (hoje só na gravação); regra de
contas que pagam duplicada nas duas telas; lápis da revisão da conta refaz as etapas seguintes; sem testes de useWizard;
dica de "Começar do zero" usa a próxima fatura a pagar mesmo entre fechamento e vencimento; nome longo do ativo pode
truncar na linha da confirmação a 360 dp (o título acima também mostra o nome).

## MCP do Glife: agenda e lembretes no Claude (conectado em 02/12/2026)

Já feito: web publicado na Cloudflare (Workers, `wrangler.jsonc`, publica sozinho a cada merge na `main`; endereço em
`INFRA.local.md`), Site URL apontando para ele, chave de assinatura ECC, OAuth Server ligado (`/oauth/consent`, cadastro
dinâmico desligado), cliente "Claude" confidencial cadastrado como confiável, secrets da função `mcp` e conector
adicionado no claude.ai (token emitido com sucesso).
- [ ] Testar no app Claude do celular: "o que tenho hoje?", criar um evento, mudar o horário, concluir e reabrir um
  lembrete, mandar um item para a lixeira; conferir tudo no app Glife (e restaurar da Lixeira).
- [ ] Entrar de novo no app Android para confirmar que o login continua igual depois da troca do Site URL.
- [ ] Protótipo da tela de autorização (`/oauth/consent`): a versão básica está no ar; enviar protótipo se quiser outro visual.

Para não quebrar: o cliente "Claude" precisa ficar **confidencial** e com **client_secret_post** (o claude.ai manda o
segredo no corpo; com `client_secret_basic` a troca do código falha com "invalid authentication method"). **Nunca**
torná-lo público nem ligar o cadastro dinâmico: o token do conector vem sem MFA, e são o segredo mais a página de
autorização com MFA que protegem a agenda. Não revogar a chave HS256 antiga em JWT Keys (a anon key do app depende dela).
Desligar o acesso: Glife → Segurança → Conexões (o token já emitido vale até 1 h).

## Open Finance (MeuPluggy) e Novo ativo (28/11/2026) — branch `open-finance` (versão 0.12.1)

Já feito: migrações aplicadas, funções `pluggy-sync` e `pluggy-webhook` publicadas, sync-config publicado, os 4 segredos
`PLUGGY_*` cadastrados e o webhook cadastrado no painel da Pluggy.
- [ ] Usar o APK 0.13.0 (Desktop/Glauber), que inclui o Open Finance e a correção do crash ao abrir, e conferir a versão em Ajustes.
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
