# Changelog

## 0.30.0 — 2027-01-01

- Senhas, preenchimento (Android 9 ou mais novo): usuário e senha aparecem como sugestão na barra do teclado, em apps e sites, e entram com
  a digital. Funciona com o Glife fechado. Liga em Senhas › Segurança do cofre › Preenchimento.
- Senhas, preenchimento: depois de um login novo, guarda a senha; se ela mudou, oferece trocar. No cadastro, cria uma senha forte, que
  entra no cofre antes de ir para o campo.
- Senhas, preenchimento: numa conta usada pela primeira vez em outro lugar, mostra de onde ela é e onde vai parar; se os endereços forem
  diferentes, avisa que pode ser um site falso.
- Senhas: botão "Senhas" no painel rápido, para buscar e copiar quando a sugestão não aparece.
- Senhas: o item mostra os apps ligados a ele, com como desligar. Importar e exportar tratam o app ligado como o mesmo app.

Validação: app 1.659 testes, domínio 1.210, banco 473, vigia 21 e módulo Android 27, mais tipos e lint. Em emulador (Android 17, Chrome 145), com
contas fictícias: preencher em app e site, subdomínio, site parecido, página http, login em duas telas, trocar senha, criar no cadastro,
painel rápido, Credential Manager, digital cancelada e Glife encerrado com senha na fila. Com o celular bloqueado, nada
aparece e o índice não se perde. Falta no aparelho do dono e no Samsung Internet.

APK `arm64-v8a` (versionCode 53), mesma assinatura da 0.29.0, sem permissão nova e sem migração.

## 0.29.0 — 2027-01-01

- Senhas: tela "Nova senha" refeita. Cartão que se monta enquanto você escreve, gerador dentro da tela (aleatória, frase ou a sua),
  contas já usadas a um toque, aviso de site e de senha repetidos e o cadeado que fecha ao guardar. Em duas partes no notebook e no desktop.
- Senhas: a lista entra com animação, mostra a senha recém-guardada, e os botões principais vibram de leve.
- Senhas, importar: lê o `.spass` do Samsung Pass, CSV (Google e outros gerenciadores) e o `.glifecofre` do próprio Glife. Tudo é lido
  no aparelho e conferido antes; o que já existe igual é pulado, o diferente entra ao lado, e a gravação é tudo ou nada.
- Senhas, exportar: arquivo cifrado, que volta para o Glife, ou planilha CSV, com aviso e confirmação de quem é.
- Senhas: quando o servidor recusa o cofre ou a troca de senha-mestra ou kit, o aviso diz isso, e não mais que falta internet.
- Banco: a regra do tamanho da chave embrulhada recusava todo cofre novo (erro 23514). Corrigida em `20270101000001`; vale também
  para o 0.28.0, sem APK novo. O teste do banco agora usa a cifra de verdade, não um texto inventado.

Validação: app 1.642 testes, domínio 1.208, banco 473 e vigia 21, mais tipos e lint. Em emulador Android, com dados fictícios: importar
`.spass` (senha errada e certa), exportar os dois arquivos e reabrir o cifrado (19 de 19 iguais). Falta no aparelho, com o `.spass` real.

## 0.28.0 — 2027-01-01

- Senhas: módulo novo. Cofre cifrado no aparelho, com senha-mestra, kit de papel e digital; itens, notas seguras, versões
  anteriores, lixeira de 30 dias e gerador. Tranca com o Glife, parado e ao apagar a tela; no Android, print fica bloqueado nele.
- Senhas, backup: dois arquivos cifrados que se revezam no lugar escolhido, relidos a cada gravação, com teste de restauração.
  `tools/abrir-cofre/abrir-cofre.html` abre o arquivo num computador, sem o Glife e sem internet.
- Site: política de segurança (CSP) gerada no build, só com os endereços que o app usa.
- Ajustes › Servidores: mostra o último sinal do antipausa.
- Botões: o leitor de tela não repete mais "ocupado" depois que a ação termina.

Validação: app 1.632 testes, domínio 1.188, banco 471 e vigia 21, mais tipos e lint. Em emulador Android e em modo avião: criar,
trancar, digital, senha-mestra, backup, teste com o kit e cópia que se apaga em 60 s (antes das últimas correções do backup e da
troca de senha-mestra e kit). O 0.28.0 instalou por cima do 0.27.1 e abriu no emulador. Falta no aparelho do dono.

## 0.27.1 — 2026-12-31

- Widgets, opacidade: a amostra de "Fundo do widget" não pisca mais ao arrastar. Cada passo gera uma imagem nova; antes a anterior
  sumia e a nova surgia aos poucos. Agora o quadro atual fica até o próximo estar pronto, e os passos intermediários são pulados.

Validação: app 1.569 testes, domínio 1.111 e banco 444, mais tipos e lint. Em emulador, o mesmo arrasto gravado antes e depois: de
67 quadros com o widget apagado ou esmaecendo para nenhum. Falta no aparelho.

## 0.27.0 — 2026-12-31

- Widgets, desenho: os dois calendários ficaram mais leves (ponto no dia com evento, hoje num quadrado) e o largo mostra o dia em
  destaque; o quadrado de concluir vem antes do texto; cantos nos raios padrão (cartão 20, botões dos Atalhos 12).
- Widgets, tamanho: o cartão ocupa a célula inteira em qualquer grade, sem vão em volta e alinhado aos vizinhos; em célula alta o
  conteúdo cresce junto. A imagem preenche a moldura desde o começo (antes, só depois do primeiro toque).
- Widgets, opacidade: segurar o widget › configurações abre "Fundo do widget", de 0 a 100%, com amostra. Vale para aquele widget
  só; com o fundo vazado, os textos de apoio ganham contraste. O Álbum não tem, porque a foto cobre o fundo.
- Widgets, sem abrir o app: refeição em "Seu dia", lembrete em "Próximo" e "Próximo em uma linha", "Marcar lido" no plano em uma
  linha. O + das Compras, "Compra" nos Atalhos e o campo de Capturar abrem uma janela de escrita sobre a tela inicial.
- O que tem data, foto, voz ou leitura continua abrindo o app. Sem migração de banco.

Validação: app 1.567 testes, domínio 1.111 e banco 444, mais tipos e lint. Em emulador, com dados fictícios: widgets alinhados na
grade, opacidade no claro e no escuro, teclado abrindo sozinho e janela de escrita. Falta no aparelho, com a conta aberta.

## 0.26.0 — 2026-12-30

- Widgets na tela inicial do Android: 23, nos temas claro e escuro. Seu dia (2 tamanhos), Próximo (2), Calendário (2×2 e 4×2 com os
  próximos), Capturar, Atalhos, Falar, Caixa de entrada, Versículo do dia, Continuar lendo, Plano de leitura (2), Compras (2),
  Próxima refeição, Dieta de hoje, Investimentos (2), Notas recentes, Nota fixada e Álbum.
- Sem abrir o app: concluir lembrete, marcar item da compra, marcar leitura do plano, "Já comi" e mostrar ou esconder o valor investido.
- Nota e álbum: "Mostrar no widget" no menu de cada um. Sem escolha, valem a nota fixada mais recente e o álbum da foto mais nova.
- Sem a conta aberta, os widgets não mostram dado nenhum. Sem migração de banco.

Validação: lint, tipos e testes aprovados (1.554 no app, 1.111 no domain, 444 no supabase). Os 23 desenhos e os toques conferidos
num emulador Android 15 com dados fictícios; com a conta aberta e num celular, ainda não.

## 0.25.1 — 2026-12-30

- Telas em colunas: o conteúdo preenche só até a altura à vista, sem vão no meio (Investimentos, Histórico e outras).
- Campos: o rótulo fica no meio em qualquer tamanho de tela, em todos os formulários.
- Ajustes visuais em Compras, Caixinhas, Agenda do mês, Traduções, Open Finance e Trocar senha. Sem migração de banco.

Validação: lint, tipos e testes aprovados (1.401 no app, 1.111 no domain, 444 no supabase). Telas conferidas no navegador;
nada testado no aparelho.

## 0.25.0 — 2026-12-30

- Galeria (etapa 2): álbuns com colagem que ocupa a largura toda, legenda, foto inteira com ampliação e lixeira própria de 30 dias.
- Galeria: segurar uma foto (ou Ctrl + clique) seleciona várias para pôr num álbum, enviar ou mandar para a lixeira, com "Desfazer".
- Galeria: enviar e baixar até 100 fotos de uma vez; no Android, por um módulo próprio (`modules/photo-export`), em Imagens › Glife.
- Galeria: busca por legenda e nome do álbum; fotos e álbuns também aparecem na busca do app.
- Apagar de vez tira a foto do aparelho e da nuvem; o que passa 30 dias na lixeira sai sozinho, só depois de receber o que há na nuvem.
- Avisos do app com até duas linhas. Sem migração de banco.

Validação: lint, tipos e testes aprovados (1.400 no app, 1.111 no domain, 444 no supabase). Uso completo conferido no navegador;
nada testado no aparelho.

## 0.24.0 — 2026-12-29

- Galeria (etapa 1): telas Fotos e Foto aberta; adicionar da câmera ou do aparelho; fotos reduzidas e sem localização antes de subir.
- Galeria: fila de envio própria, que funciona sem internet, continua ao reabrir o app e avisa o motivo quando uma foto para.
- Sair da conta com fotos que ainda não subiram pergunta antes.
- Telas de 600 px em diante no padrão "folha": menu lateral, lista e item lado a lado, janelas centrais.
- Ajustes: saiu a demonstração do design system.
- Conector MCP: finanças, investimentos, compras e dieta.
- Banco: migração `20261229000001_galeria`, função `media-sign` e três tabelas na sincronização, já em produção.

Validação: lint, tipos e testes aprovados (1.342 no app, 1.079 no domain, 444 no supabase). Telas conferidas no navegador; envio real e
conferência no aparelho pendentes.

## 0.23.0 — 2026-12-20

- Notas: o corpo da nota virou editor de texto rico (TipTap); o cursor não passa mais por marcações escondidas. A nota continua gravada em markdown.
- Notas: recuo de lista com Tab/Shift+Tab, lista, título e código dentro de citação; "Markdown integral" é um campo de texto simples.
- Glife IA: tocar no cartão de uma ação abre a nota, o evento ou o lembrete (ou a Lixeira e os ajustes da IA).
- Conector MCP: buscar, ler, criar, editar, mandar para a lixeira e restaurar notas; listar, criar, mudar e excluir pastas.
- Sem migração de banco.

Validação: lint, tipos e testes aprovados (1.181 no app, 1.014 no domain, 332 no supabase). Editor conferido numa página de teste no navegador; conferência no aparelho pendente.

## 0.22.1 — 2026-12-14

- Investimentos: escolher ou digitar em "Adicionar ativo" um código que você já tem (ação, FII ou cripto) não cria outro ativo; abre o ativo existente direto no "Aportar", com o aviso "Você já tem X. Registre a compra como aporte.".
- Sem migração de banco.

Validação: lint, tipos e testes aprovados (1.171 no app, 975 no domain, 317 no supabase). Conferência visual pendente.

## 0.22.0 — 2026-12-14

- Investimentos: o código do ativo (PETR4, MXRF11, BTC) é o título em todas as telas (lista, detalhe, visão geral, ranking, folhas, lembretes, leituras e vínculos); o nome vai para o subtítulo. Sem código (renda fixa, Tesouro, fundos, poupança, cripto fora de BTC/ETH/SOL/USDT), fica o nome.
- Busca de vínculo acha o ativo pelo código.
- Sem migração de banco.

Validação: lint, tipos e testes aprovados (1.165 no app, 975 no domain, 317 no supabase). Conferência visual pendente.

## 0.21.0 — 2026-12-09

- Finanças refeitas pelo protótipo v2 (`docs/prototipos/financas-v2.md`): Início, Lançamentos, Novo lançamento, Confirmar previsto, Extrato, Revisar do banco, Contas, Nova conta/cartão, Fatura, Pagar fatura, Ajustes de Finanças (`/financas/ajustes`), Recorrentes e editor, Orçamentos, Categorias, Gráficos, Caixinhas, Compras.
- Novas ações: excluir recorrência, "Após N vezes", mudar limite e copiar orçamentos do mês anterior, Guardar/Resgatar/Rendimento em folha, "Desmarcar tudo" na lista de compras (com desfazer).
- Sem migração de banco.

Validação: lint, tipos e testes aprovados (1.154 no app, 974 no domain, 317 no supabase). Conferência visual pendente (PENDENCIAS.md).

## 0.19.1 — 2026-12-09

- Avisos: alarmes exatos no Android (USE_EXACT_ALARM/SCHEDULE_EXACT_ALARM), para o Doze não atrasar os lembretes.
- Toast: flutua sozinho acima da barra de abas, da barra de seleção das notas e do CTA do rodapé (some a opção `aboveTabBar`).

Validação: lint, tipos e testes aprovados (1.136 no app, 947 no domain, 317 no supabase); `assembleRelease` concluído a partir de `a4e86ce`. APK arm64-v8a, pacote `app.glife.pessoal`, versionCode 38, assinatura igual à da 0.19.0 (`fac61745...`). APK e ZIP na pasta Glauber. Instalação e teste no aparelho pendentes.

APK SHA-256: `bd0892c191f8e4c0530f66532743a3cd30a910c78a0531b74b2b12eba19a066f`.

## 0.19.0 — 2026-12-08

- Glife AI na Bíblia: conversa aberta da Bíblia vira estudo e devocional centrado em Cristo (mensagem central, contexto da época e do capítulo, aplicações práticas), com instruções fixas no servidor (`topic: 'bible'`).
- Comandos "/" no chat da Bíblia (/explicar, /resumir, /contexto, /cristo, /aplicar, /devocional, /palavras, /perguntas), até 5 sugestões filtradas acima do campo.
- Leitor, plano e planos só abrem o chat com o trecho, sem perguntas automáticas.
- Texto bíblico em Literata.
- Nova tradução NTLH (online e para baixar), via bolls.life.

Validação: lint, tipos e testes aprovados (1.128 no app, 947 no domain, 317 no supabase); função `ai-agent` publicada; `assembleRelease` concluído a partir de `7ac7065`. APK arm64-v8a, pacote `app.glife.pessoal`, versionCode 37, assinatura igual à da 0.18.2 (`fac61745...`). APK e ZIP na pasta Glauber. Instalação e teste no aparelho pendentes.

APK SHA-256: `e0858d60b2226b44e906aee46d157ae5a4b16dd978e892eee2a5e58160ffcbec`.

## 0.18.2 — 2026-12-08

- Notas: o editor abre já desenhado com a nota da lista e as ligações do fim da nota só carregam quando a transição assenta (menos travadinhas ao abrir).
- Glife AI: respostas renderizam Markdown no chat.
- Bíblia: folha Aa ganha peso da letra e espaço entre letras.

Validação: lint, tipos e testes aprovados (1.116 testes no app, além de domain e supabase); `assembleRelease` concluído a partir de `bc7b9a3`. APK arm64-v8a, pacote `app.glife.pessoal`, versionCode 36, assinatura igual à da 0.18.1 (`fac61745...`) e alinhamento de 16 KB aprovados. APK e ZIP na pasta Glauber. Instalação e teste no aparelho pendentes.

APK SHA-256: `efe636eb27c3fe7a64a970e941b58c223ae5925c654e4230b7e5f5f8ab438573`.

## 0.18.1 — 2026-12-07

- Bíblia (leitor): corrige a altura de linha esmagada e as letras cortadas no Android (número do versículo e links de referência agora acompanham a altura de linha e o tamanho do texto do versículo) e restaura os ajustes de leitura (Aa) no web; mantém o tracking base (`-0,1 px`) e impede sobreposição das faixas de grifo sob escala de fonte do sistema.
- Bíblia (início e telas internas): restaura o espaço e o esmaecido da barra de abas em `Mais na Bíblia`, e soma a área segura inferior (`insets.bottom`) no rodapé e nos CTAs fixos do leitor, das telas da Bíblia e do esqueleto padrão (`Screen`).
- Bíblia (abertura do capítulo): chip do plano ajustado para `13 px / 600` como no protótipo de 06/12.

Validação: lint, tipos e testes aprovados (1.107 testes no app, além de domain e supabase); `assembleRelease` concluído a partir de `52bba20`. APK arm64-v8a, pacote `app.glife.pessoal`, versionCode 35, assinatura igual à da 0.18.0 (`fac61745...`) e alinhamento de 16 KB aprovados. APK e ZIP na pasta Glauber. Instalação e teste no aparelho pendentes.

APK SHA-256: `08383d3511ecea849f6358272d284e8eca27fd30eb279bbfee6ef45f71bf99b2`.

## 0.18.0 — 2026-12-07

- Glife AI no protótipo de 04/12: botão da barra com saudação na Início, segurar para falar e subir para travar, balão com a resposta e cartões (ação com Desfazer/Refazer, número, lista).
- Conversa nova: cabeçalho com mascote, presença e estado; etiqueta de data, "Por voz", segurar um balão para Salvar nota · Copiar · Gerar outra; compositor flutuante com segurar para falar.
- Conversas antigas (busca, grupos por data, "Atual") e Ajustes do Glife (memória com Esquecer/Apagar e Desfazer, jeito de responder, contexto da vida), tudo sincronizado.
- O Glife pergunta antes de guardar na memória; jeito, contexto e memórias vão em cada pedido, com dados pessoais mascarados.
- Exige no hospedado a migração `20261210000001_ia_conversas_memoria`, o sync-streams novo e o `ai-agent` publicado.

Validação: lint, tipos e testes aprovados; `assembleRelease` concluído a partir de `1330200`. APK arm64-v8a, pacote `app.glife.pessoal`, versionCode 34, assinatura igual à da 0.17.0 (`fac61745...`) e alinhamento de 16 KB aprovados. APK e ZIP na pasta Glauber. Migração aplicada no hospedado em 07/12 (sem dump: Docker indisponível; a migração só cria tabelas). Instalação e teste no aparelho pendentes.

APK SHA-256: `84f6b4f801fc451cabea7254be12369ee0c6b64a0ea32af3222a924e8300d5f0`.

## 0.17.0 — 2026-12-06

- Bíblia no protótipo de 06/12: leitor com cabeçalho e menu "…", fim do capítulo (marcar lido, anotar, a seguir), barra do trecho com cores, sublinhar e Anotar · Copiar · Ligar a… · Glife.
- Rodapé do leitor: ‹ · Perguntar ao Glife · ›, com o mesmo botão do Glife da barra (toque abre, segure fala, arraste trava) levando o capítulo como contexto.
- Busca, Marcações, Traduções, Planos, detalhe e edição de plano no padrão novo; folha Leitura (Aa) com tamanho, entrelinhas, números e tradução.
- Grifo laranja (quinta cor).
- Conversa com o Glife: chip do assunto com X, "Experimente pedir" conforme o contexto e Salvar nota · Copiar · Gerar outra em cada resposta.
- Barra de abas com o Glife no centro: Início · Agenda · Glife · Notas · Bíblia.

Validação: lint, tipos e testes aprovados; `assembleRelease` concluído a partir de `f3bfdc4`. APK arm64-v8a, pacote `app.glife.pessoal`, versionCode 33, assinatura igual à da 0.16.0 (`fac61745...`) e alinhamento de 16 KB aprovados. APK e ZIP na pasta Glauber. Instalação e teste no aparelho pendentes. Migração do grifo laranja aplicada no hospedado em 07/12.

APK SHA-256: `d47a4fad8399bfecd08468f04118c704e8391dd71204c7c42b9140f58061bfe0`.

## 0.16.0 — 2026-12-04

- Bíblia refeita fiel ao protótipo "Glife — Bíblia": raiz com Continuar lendo em arte, cartão vivo do Glife, Plano de hoje, Versículo do dia, Marcações recentes e Mais na Bíblia.
- Leitor na moldura fixa padrão com título clicável (folha Capítulos em 6 colunas), folha Leitura (Aa) com véu leve, barra invertida do trecho com Ligar a… (notas e eventos) e rodapé flutuante com anterior · Glife · próximo.
- Folha do Glife na Bíblia com 5 estados animados, chip de contexto removível, versículos tocáveis, Salvar nota, Copiar, Gerar outra e ditado por voz.
- Livros em 5 seções canônicas, Buscar com campo fixo e destaque, Marcações por período, Planos/Detalhe (recomeçar do dia 1 atômico com Desfazer), Novo/Editar plano e Traduções offline.
- Carregamento instantâneo com cache síncrono de capítulos, LRU multi-livro, pré-carregamento de vizinhos e aquecimento ocioso do índice de busca.
- Inclui também o layout padrão do PR #10 (cabeçalho fixo, abas Início · Agenda · + · Notas · Bíblia, folha Criar, Início/Agenda/Notas redesenhados) e as animações do protótipo de Investimentos.

Validação: lint, tipos, 2.300 testes (domain 925, app 1.072, supabase 303) e `build:web` aprovados; `assembleRelease` concluído a partir de `f6118ed`. APK arm64-v8a, pacote `app.glife.pessoal`, versionCode 32, assinatura igual à da 0.15.0 (`fac61745...`) e alinhamento de 16 KB aprovados. APK e ZIP na pasta Glauber. Instalação e teste no aparelho pendentes.

APK SHA-256: `dc46e4fc1f503df6da88a68138fb1c1570c2728faf6f77cb71fcea6b0674b785`.

## 0.15.0 — 2026-12-04

- Investimentos e detalhe do ativo refeitos: rentabilidade comparada ao CDI, distribuição, próximos vencimentos, posição e proventos por mês.
- Histórico de preços, CDI e ranking guardados no aparelho: a tela abre com o que já tem e atualiza por trás.
- Vencimento, taxa e liquidez (opcionais) nos ativos sem cotação automática.
- Avisos de lembrete e refeição com a descrição inteira em texto limpo.
- Caixinha pode ser criada já com valor inicial.

Validação: lint, tipos e 2.245 testes aprovados; `assembleRelease` concluído a partir de `c5c7cdf`. APK arm64-v8a, pacote `app.glife.pessoal`, versionCode 31, assinatura igual à da 0.14.6 e alinhamento de 16 KB aprovados. APK e ZIP na pasta Glauber. Instalação e teste no aparelho pendentes.

APK SHA-256: `b5b211267f5fb78f8dcb3af30b3582a34426a7f4e3cebbbc1373bc1bda15f3db`.

## 0.14.6 — 2026-12-02

- Navegação principal sem animações, mantendo os estados das telas.
- Notas em documento com Markdown automático e edição integral discreta; correções de rolagem, cursor e preservação de quebras de linha.
- Caixa de entrada para rascunhos da Home, saldo disponível e previsto do mês e acesso ao Glife IA em Meus espaços.
- Calendário com dias dos meses vizinhos selecionáveis, Glife IA adaptado ao teclado e planejamento financeiro no menu superior.
- Bíblia com livros e capítulos em tela cheia, traduções alinhadas, perguntas ao Glife IA com contexto e downloads que continuam ao navegar, com pausa e retomada.
- Integração com o MCP/OAuth e o ícone de notificações da 0.14.5 preservados.

Validação: lint, tipos e 2.184 testes aprovados; `assembleRelease` concluído. APK arm64-v8a, pacote `app.glife.pessoal`, versionCode 30, assinatura igual à da 0.14.5 e alinhamento de 16 KB aprovados. Fontes do snapshot `dc9a741` conferidos antes e depois do build (986 arquivos); ícone de notificações preservado nas 5 densidades. APK e ZIP na pasta Glauber. Instalação e teste no aparelho pendentes.

## 0.14.5 — 2026-12-02

- Ícone das notificações na barra de status do Android: silhueta própria do Glife, recortada para ocupar a área útil (antes o sistema usava o ícone do app, com margem de zona segura, e ele aparecia minúsculo). Cor de destaque cobalto.

Validação: lint, tipos e testes aprovados. APK de teste gerado a partir de `59ab655` (antes do merge `16e0f74`; não inclui o MCP nem os refinamentos de uso): versionCode 29, arm64-v8a, assinatura igual à da 0.14.4, `notification_icon` (5 densidades) e cor conferidos no manifesto. Gerar novo APK desta árvore para a versão completa; teste no aparelho pendente.

APK de teste (59ab655) SHA-256: `af9629ec8ba1a7f3e28ba21e92a332a5ba91711fde0e39cf095e83089ae1d507`.

## 0.14.4 — 2026-12-01

- Navegação com transições por contexto: detalhes com profundidade, formulários e busca com entrada suave por baixo, leitura e conversa com movimento discreto.
- Cards de notas do Início se expandem até a tela real do editor. As abas têm movimento direcional mais sutil e não repetem a entrada ao voltar de um detalhe.
- Rascunhos e efeitos dos editores são preservados quando outras telas os cobrem; telas inativas ficam fora da interação e da acessibilidade.
- Reduzir movimento mantém apenas esmaecimento curto. Tema escuro conserva um fundo opaco durante as transições, e voltar sem histórico também anima no sentido correto.
- Correções de compatibilidade da biblioteca Screen Transitions são aplicadas automaticamente pelo lockfile.
- Ferramentas de desenvolvimento fixam `cross-spawn` 7.1.2 com a [correção de segurança para execução no Windows](https://github.com/advisories/GHSA-ghv9-86vm-4v8m).

Validação: lint, tipos e 2.008 testes aprovados; `assembleRelease` concluído; pacote `app.glife.pessoal`, versionCode 28, arm64-v8a. Assinatura compatível com a 0.14.3, alinhamento de 16 KB e integridade do APK/ZIP verificados. Teste de instalação no aparelho permanece pendente, sem ADB conectado.

APK SHA-256: `8f6dc77af2dcf1a07814b2e4775ed064c7d7542a3fd8d8358b3a344b9a38a7c0`.

## 0.14.3 — 2026-12-01

- BKJ e NVI podem ser baixadas uma única vez no aparelho. Leitura e busca usam somente SQLite após a instalação; não há consulta à API durante o uso.
- Download mostra progresso, permite pausar e retomar sem repetir os capítulos salvos e só publica a tradução após os 66 livros/1.189 capítulos estarem completos.
- Cópias locais preservam os créditos; remover ou reinstalar não afeta grifos, notas e planos. Nenhum texto integral é embutido no APK ou sincronizado com o servidor.
- Falha de renovação por conexão permite reabrir com a sessão MFA já guardada, sem tratar falta de rede como saída e apagar os dados locais. Logout, rejeição do servidor e bloqueio do aparelho continuam sendo respeitados.

## 0.14.2 — 2026-12-01

- BKJ Fiel 1611 e NVI em português no seletor do leitor do Glife, com os textos dos capítulos carregados pela internet e as mesmas referências de grifos, notas e planos. Sem navegador ou página separada.
- Busca nas novas traduções consulta a fonte, sem baixar toda a Bíblia. Falhas de carregamento ou busca oferecem Tentar novamente.
- As traduções embutidas continuam offline; BKJ e NVI dependem da disponibilidade das fontes online e não são incluídas integralmente no APK.

## 0.14.1 — 2026-12-01

- Novo plano e Personalizado abrem diretamente a sequência por livros e capítulos, com o primeiro trecho pronto para preencher.
- A criação personalizada tem uma seção própria na lista de planos; os campos mostram explicitamente livro/capítulo inicial e final e explicam como adicionar trechos na ordem desejada.

## 0.14.0 — 2026-12-01

- Caixinhas e reserva de emergência em Finanças: guardar, resgatar, registrar rendimento recebido e simular os próximos 12 meses com uma taxa anual fixa. O saldo reservado aparece separado do disponível.
- Dividendos recebidos em conta aparecem no extrato, nas receitas e no resultado do ativo sem duplicar saldo ou alterar cotas. Datas futuras são recusadas no registro do recebimento.
- Planos bíblicos permitem combinar trechos na ordem escolhida, mover trechos e selecionar livros e capítulos de início/fim, preservando os planos existentes.
- Gráficos de investimentos usam traços finos, e o rodapé do editor de planos reserva seu espaço real na rolagem.
- Glife IA mantém cabeçalho e barra de mensagem fixos; o teclado reduz a área de rolagem das mensagens.
- Interfaces seguem os espaçamentos, margens e componentes do design system Cobalto.

## 0.13.2 — 2026-11-29

- Barra de mensagem do Glife IA acompanha o teclado no Android e iOS, permanecendo visível ao digitar.
- Cada banco em Ajustes → Open Finance tem seu botão Remover integração, com confirmação pelo nome e estado de carregamento.
- A remoção preserva os lançamentos importados e as demais integrações; a confirmação permanece aberta se a operação falhar.

## 0.13.1 — 2026-11-29

- Novo ativo permite informar a data da compra e o preço pago, com revisão e gravação na data escolhida.
- Campo de mensagem do Glife IA ocupa o espaço disponível entre os botões de anexo e envio.
- Servidor Open Finance deixa de enviar pageSize na consulta de transações v2, corrigindo o erro 400 em Buscar agora.

## 0.13.0 — 2026-11-29

- Investimentos sem ativos apresenta como começar, tipos de investimento, prévia do painel e mercado em alta.
- Novo ativo e Nova conta/cartão agora usam etapas com revisão, prévia e confirmação animada.
- Trocar de ativo descarta o preço anterior; mudar o tipo exige nova seleção. Se a conta de origem desaparecer
  durante a revisão, o aporte volta à escolha antes de salvar.
- Conta corrente tem seletor de saldo positivo/negativo. Cartão em uso explica como informar a fatura sem duplicar
  as parcelas e mostra o total da primeira fatura na revisão.
- Conta e cartão já gravados são confirmados mesmo se a releitura da lista falhar, com ação para tentar atualizar.

## 0.12.2 — 2026-11-28

- Corrige o app que fechava ao abrir no Android desde a 0.12.0: a minificação do build (R8) apagava uma peça do
  WorkManager usada pela conferência do banco em segundo plano. As regras de proteção agora entram em todo prebuild.

## 0.12.1 — 2026-11-28

- Novo ativo refeito como no protótipo: tipo em chips com ícone primeiro; ação e FII pelo código da B3 com visto verde,
  nome e preço de hoje; cripto pela moeda; "Registrar o primeiro aporte" com cotas e preço pago (ou valor aplicado)
  e de qual conta o dinheiro saiu; detalhes opcionais no fim e botão "Adicionar ativo" fixo.
- Busca de ativo mostra "Seus ativos" e "Mais buscados" ao tocar, antes de digitar.
- Investimentos sem ativos mostra o ranking do mercado (toque para cadastrar já com o código).

## 0.12.0 — 2026-11-28

- Open Finance pelo MeuPluggy (Ajustes → Open Finance): conectar o banco colando o código da conexão, ligar cada conta
  do banco a uma conta do Glife e escolher a partir de quando importar.
- "Para revisar" em Finanças: as movimentações do banco chegam numa fila que não mexe no saldo até você confirmar.
  Lançar abre o Novo lançamento já preenchido (valor, conta, data da compra, descrição e categoria sugerida), com
  "Lembrar a categoria" para as próximas do mesmo lugar; "Lançar as N com sugestão" resolve de uma vez.
- Pago automaticamente: previsto com valor exato (até 5 dias, um só compatível) e fatura fechada com o mesmo valor
  viram pagos sozinhos, com Desfazer. Parcela 2 de N em diante é reconhecida como já lançada.
- Avisos no celular: compra nova e pagos sozinhos, inclusive com o app fechado (conferência em segundo plano).

## 0.11.0 — 2026-11-28

- Glife IA no centro: tocar no mascote abre a conversa; segurar fala e, ao soltar, a resposta volta resumida num
  balão acima do botão (com "Confirmar?" e "Desfazer" quando a IA mexe em dados, e expandir para a conversa).
- Travar a gravação: arrastar até o cadeado enche uma cápsula, fecha o cadeado e o leva até o canto do botão.
- Mascote animado: olha para os lados, arregala os olhos ouvindo e mexe os olhos enquanto digita (no botão e na
  conversa). Microfone para ditar no campo da conversa.
- Voz reconhecida no próprio aparelho quando o pacote de português do Google está instalado (mais rápido, sem rede);
  sem ele, usa o serviço online e pede o download do pacote.

## 0.10.0 — 2026-11-28

- Glife IA no centro da barra (mascote): toque para digitar; segure para falar e solte para enviar; segure e arraste
  para cima para travar e enviar quando quiser. A conversa abre numa tela própria e continua ao sair e voltar.
- Anexos na conversa da IA: PDF, TXT, MD e CSV (o texto do PDF é lido pelo servidor, sem guardar o arquivo).
- Finanças volta a ser a 5ª aba. No Início, "Mês até agora" mostra o saldo esperado no fim do mês.
- Bíblia: referências citadas no texto (ex.: "Salmo 118:22") viram links para o versículo; trocar de capítulo ficou
  mais suave (só o texto desliza; as barras ficam paradas).
- Investimentos v2: painel com gráfico, metas por grupo, ranking, detalhe do ativo e "Perguntar à Glife IA".
- Glife IA (etapa 6.1): agente que cria e organiza notas, lembretes e eventos, com Desfazer.

## 0.9.2 — 2026-11-27

- Agenda: lembrete feito fica mais apagado e desce para o fim da lista; os pendentes ficam em cima, do mais próximo ao
  mais longe (atrasados primeiro). Vale na Agenda, no "Para hoje" do Início e no dia do calendário do mês.

## 0.9.1 — 2026-11-27

- Agenda: lembrete marcado como feito não some mais. Ele fica na lista com o círculo cheio e o texto riscado; outro
  toque desmarca (para quando marcou sem querer). Vale na Agenda, no "Para hoje" do Início e no calendário do mês
  ("· Feito"). Atrasado marcado hoje fica riscado na lista de hoje até o dia acabar.
- Calendário: dia livre fica sem ponto. As refeições do plano da dieta não marcam mais o dia (o ponto verde aparecia
  em todos os dias); os pontos mostram só eventos e lembretes.

## 0.9.0 — 2026-11-27

- Agenda: lembrete mais de uma vez no dia. Em "Quantas vezes no dia", escolha **Horários** (uma lista, ex.: 08:00,
  14:00 e 20:00) ou **Intervalo** (de tanto em tanto tempo, a partir de uma hora até outra, ex.: a cada 2 h das 08:00
  às 18:00). Cada horário aparece na agenda, no Início e na central, tem o próprio aviso e se conclui sozinho
  ("Feito" e "Adiar" no aviso valem só para aquele horário).
- Notas vinculadas: nos campos de descrição de lembrete, evento, refeição, refeição do plano, lançamento e investimento,
  "Vincular nota" liga uma nota que já existe e "Nova nota" cria uma nota já ligada. Toque na nota para abri-la; o X
  desfaz o vínculo. Na nota, "Mencionada em" mostra o item que a vinculou.

## 0.8.2 — 2026-11-27

- Notas: o filtro não mostra mais chips de tag; para achar, busque `#nome` no campo de busca (acha as notas com a tag e as que têm o texto).
- Bíblia: sublinhado mais firme (2,75) e desenhado por linha no Android; nota excluída some na hora do leitor e dos registros.
- Movimento: abas deslizam do lado da aba escolhida; telas entram empurrando da direita com paralaxe e o voltar faz o caminho
  inverso; capítulo anterior entra pela esquerda; telas que não tinham transição própria agora têm.

## 0.8.1 — 2026-11-27

- Correção: o app fechava sozinho no Android sempre que mostrava uma caixinha de marcar (lembrete no Início, lista de compras, plano de leitura, seleção de notas). Um teste agora barra esse tipo de erro nas animações.
- Notas: nota é só nota — sem os tipos Devocional e Diário (viram tags). A migração `20261130000001` só deve ser aplicada depois de instalar esta versão.

## 0.8.0 — 2026-11-27

- Bíblia: texto todo em Outfit (a mesma fonte do app), um versículo por linha, cabeçalho leve e barras que somem ao rolar.
- Bíblia: ajustes de leitura em "Aa" (tamanho, espaço entre linhas e entre letras, números dos versículos); grifos com respiro entre as linhas; seleção em sobretom, sem borda; barra de seleção em três linhas.
- Bíblia: novo início com busca no texto (sem acento, sem internet, reconhece referências), Antigo/Novo Testamento, continuar lendo e últimos registros (anotações, grifos, sublinhados) com filtro.
- Bíblia: planos de leitura — vários ao mesmo tempo, criar a partir de modelos ou personalizado, ler pelo plano e marcar como lido, dias perdidos e recuperar, pausar/retomar e lembrete diário.
- Banco: tabelas dos planos de leitura (migrações aplicadas no GLIFE); Sync Streams com as tabelas novas (republicar no painel).

## 0.7.0 — 2026-11-27

- Bíblia: leitor offline com a Bíblia Livre e a Bíblia Portuguesa Mundial; troca de tradução; livros, "Ir para" e continuar de onde parou.
- Bíblia: toque nos versículos para grifar em 4 cores ou sublinhar; "Anotar" cria uma nota comum já ligada ao versículo, e o versículo mostra as notas que o citam (a nota também abre o versículo).
- Bíblia: importar uma tradução própria (USFM ou JSON), guardada só no aparelho.
- Início: atalho da Bíblia em "Seus espaços".
- Notas: editor no Android sem entrelinha fixa (texto não treme com linhas vazias); erro que fecha o app aparece num aviso na abertura seguinte.
- Sincronização: Sync Streams v9 publicados (marcações da Bíblia).

## 0.6.1 — 2026-11-26

- Notas: duas linhas em branco depois de uma lista não criam mais espaço no topo nem fecham o app ao tocar; o cursor não atrasa ao formatar; subir de pasta volta em vez de empilhar a mesma tela; mover pasta para dentro dela mesma explica o motivo.
- Finanças: campo de data volta a dizer Hoje, Ontem ou Amanhã; total menor que o número de parcelas não deixa salvar e explica o mínimo.
- Sincronização: Sync Streams v8 publicados (metas da dieta sincronizam).

## 0.6.0 — 2026-11-26

- Início: olhinho no resumo financeiro, com a mesma preferência de visibilidade salva no Financeiro.
- Finanças: em compras parceladas, escolha entre informar o total da compra e o valor de cada parcela; a simulação mostra o total e preserva os centavos.
- Notas: criar e navegar por subpastas, mover pastas sem formar ciclos e escolher destinos pelo caminho completo; contagens agregadas sem carregar corpos das notas.
- Editor: corrigidos índices inválidos de seleção e formatação da primeira linha vazia; estrutura de texto ao vivo estabilizada para espaços e quebras, preservando o Markdown. O crash relatado ainda precisa de confirmação em aparelho Android.
- Agenda, dieta e finanças: tocar em data/hora abre o seletor nativo da plataforma; campos opcionais permitem limpar o valor.

## 0.5.1 — 2026-11-26

- Avisos: "Feito" e "Adiar" funcionam também com o app fechado.
- Finanças: restaurar um lançamento é recusado (com o motivo) quando a conta foi excluída ou quando é uma parcela isolada.
- Mensagens de erro mostram o motivo real sem expor erro técnico; desfazer ajuste de saldo que falha avisa.
- Item não encontrado com textos neutros; vínculos para itens sem tela não ficam mudos; abertura sem piscar no primeiro acesso.
- Notas: nome do arquivo .md exportado usa a data local.

## 0.5.0 — 2026-11-26

- Finanças: gerenciar e ordenar categorias, contas e cartões, arquivar e ajustar saldo sem afetar o orçamento; olhinho com preferência salva para ocultar valores.
- Notas: gerenciar tags, juntar sem duplicar vínculos e selecionar várias notas para mover, aplicar tags, fixar, exportar ou excluir, com desfazer.
- Agenda: calendário mensal com indicadores de eventos, lembretes e refeições.
- Dieta: calorias, macros, metas diárias e histórico por semana ou mês; meta calórica zero equivale a não acompanhar.
- Sistema: central de notificações e ações nos avisos; folha Adiar com 10 minutos, 1 hora, amanhã às 9h ou horário escolhido.
- Sincronização: fila de alterações e contagens locais, primeira sincronização sem piscar offline e mensagens distintas para falha, sessão recusada e tempo esgotado; sucesso só após uma troca concluída.
- Vínculos: restaurar item na lixeira, tentar sincronizar item ausente e informar quando um item existe sem tela disponível.
- Marca: ícone Cobalto no Android e no navegador e nova imagem de abertura.

## 0.4.0 — 2026-11-26

- Redesign Cobalto em todo o app: fonte Outfit, fundo cinza com cartões brancos, cobalto só nas ações, cor própria em cada módulo e mascote nos estados vazios; tema escuro refeito.
- Navegação: barra de abas flutuante (Início · Agenda · + · Notas · Finanças); no web, barra no topo com busca (Ctrl+K) e folhas como janela central.
- Início: saudação, "Para hoje" com lembretes que se riscam, mês até agora, próxima refeição, notas fixadas em cartões e atalhos de "Seus espaços".
- Agenda virou aba: faixa da semana, lembretes com check e linha do tempo com a marca de agora.
- Notas, Finanças, Compras, Investimentos, Dieta, Ajustes, acesso e bloqueio refeitos no novo visual; Dieta mostra quantas refeições do plano já foram feitas.
- Movimento mais curto: toque afunda e volta com mola, listas em cascata, folhas sobem em 400 ms.

## 0.3.2 — 2026-11-25

- Notas (Android): a formatação aparece enquanto se escreve (títulos, negrito, itálico, sublinhado, tachado, marca-texto, citação e vínculos), com as marcações em cinza claro; saiu a troca Escrever/Ler. Ligações e "Mencionada em" ficam no fim da nota.

## 0.3.1 — 2026-11-25

- Toast: texto e ação alinhados; a ação ("Desfazer") responde em toda a sua pílula.
- Notas: barra de formatação com título, subtítulo, negrito, itálico, sublinhado, tachado e marca-texto (rola para o lado em telas estreitas); o modo Ler desenha cada um.

## 0.3.0 — 2026-11-25

- Compras: listas e itens; "Comprei" vira gasto com um toque (com desfazer).
- Investimentos: ativos, aportes, resgates, rendimentos e cotação; ações e FIIs (brapi) e cripto (CoinGecko) com cotação automática; aportes e resgates mexem no saldo da conta.
- Gráficos (Finanças → Planejamento → Gráficos, ou o bloco "Últimos 6 meses"): entradas e saídas, para onde foi o dinheiro, saldo das contas e patrimônio, por mês, 6 ou 12 meses; tocar ou arrastar mostra o valor; cada categoria abre o detalhe com orçamento e lançamentos.
- Hoje: bloco "Mês até agora" (gasto contra o orçamento, como o mês fecha com os previstos e a maior categoria).
- Hoje: tocar numa nota expande a linha até a tela da nota; voltar encolhe até a linha.
- Web largo: abas no topo.

## 0.2.5 — 2026-11-24

- Recorrentes: excluir uma ocorrência marca só ela como pulada (não volta como prevista); previstos da fatura e do extrato abrem ao tocar, com Confirmar, Outra pessoa pagou e Excluir.
- Saldo insuficiente: pagar fatura ou confirmar conta acima do saldo mostra aviso e pede "… mesmo assim".
- Outra pessoa pagou: fatura ou conta marcada como paga sem sair dinheiro das suas contas (entrada + pagamento; saldo igual).

## 0.2.4 — 2026-11-24

- Novo lançamento: o valor é digitado no teclado do aparelho (saiu o teclado próprio).
- Novo lançamento: campos em ordem lógica (valor, conta ou cartão, parcelas, categoria, descrição, data, previsto, repetir).
- Repetição mensal ou a cada N meses: escolha o dia da cobrança; a 1ª cobrança cai no próximo dia escolhido.
- Recorrentes: ao encerrar, a regra sai na hora da lista e da contagem de ativas.

## 0.2.3 — 2026-11-24

- Notas: na barra do editor, "Ler/Escrever" fica na mesma linha do seletor de tipo e dos botões (estava mais alto).

## 0.2.2 — 2026-11-24

- Teclado: ao tocar num campo, a tela (ou a folha) sobe e rola até ele; o teclado não cobre mais o conteúdo no Android.
- Campos: o texto não encosta mais na borda de baixo no Android e o rótulo corta com reticências em vez de vazar.
- Nova conta: os chips de tipo e de conta pagadora não mudam de largura ao marcar (a linha não quebra mais).
- Nova conta (cartão em uso): "Valor da parcela" em linha própria; se o histórico falhar, o cartão não fica pela metade
  e o aviso diz o motivo.
- Notas: no seletor "Tipo da nota", marcar uma opção não muda mais a quebra de linha da descrição.

## 0.2.1 — 2026-11-24

- Finanças: tocar num lançamento (Início, fatura, extrato) mostra os detalhes e "Excluir lançamento", com "Desfazer";
  numa compra parcelada, dá para excluir só a parcela ou a compra inteira.
- Finanças: "Excluir conta" (no extrato) e "Excluir cartão" (na fatura) levam junto os lançamentos e as recorrências;
  conta que paga a fatura de um cartão pede para excluir o cartão antes.
- Notas: toque longo numa nota da lista abre "Abrir" e "Mover para a lixeira".
- Notas: menu ⋯ da pasta com "Renomear pasta" e "Excluir pasta" (manter as notas ou mandá-las para a lixeira).
- Notas: na Lixeira, apagar uma nota de vez (além de esvaziar tudo).

## 0.2.0 — 2026-11-24

- Finanças (Fase 2), seguindo o protótipo "Glife Finanças":
  - Início: saldo hoje, esperado no fim do mês, a confirmar (confirmar, corrigir valor, pular, com "Desfazer"),
    próximos, cartões com a fatura atual, orçamento do mês, contas, últimos lançamentos e seletor de mês.
  - Novo lançamento: gasto, receita ou transferência; teclado em centavos; parcelamento no cartão; previsto e repetir.
  - Cartão e fatura: aberta, fechada, parcial, paga e vencida; previstos do cartão; pagar fatura (total ou parcial).
  - Nova conta ou cartão, com "Este cartão já está em uso?" (fatura em aberto e parcelamentos em andamento).
  - Recorrentes e editor de regra ("Aplicar a partir de quando?", "Encerrar recorrência").
  - Orçamentos por categoria, editáveis na linha; extrato da conta com saldo por dia, busca e filtro.
  - Categorias padrão criadas no primeiro uso, com id fixo (não duplicam entre aparelhos).

## 0.1.0 — 2026-11-23

- Primeira versão: acesso com MFA, notas, busca universal, bloqueio do app e Ajustes.
