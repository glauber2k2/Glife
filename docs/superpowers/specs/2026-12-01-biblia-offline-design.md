# BKJ e NVI disponíveis offline

O usuário esclareceu que a leitura precisa funcionar offline. A implementação 0.14.2 consultava o REST do site BKJ Fiel e a API ABíbliaDigital por capítulo, o que não atende ao requisito. Ele não possui arquivos locais. A correção proposta na conversa é baixar uma vez no aparelho e usar exclusivamente armazenamento local durante leitura e busca.

## Abordagem

Reutilizar as tabelas `bible_local_translations` e `bible_local_chapters`, que já são `localOnly`. O leitor compõe somente traduções embutidas e locais. O adaptador HTTP anterior fica restrito à ação explícita de download. Não haverá fallback para internet na leitura/busca. Nenhum texto integral será obtido ou embutido pelo processo de desenvolvimento/build; o download é executado pelo app no aparelho do usuário.

Cada tradução tem um id estável `offline-bkj` ou `offline-nvi`, nome, sigla e crédito. Os capítulos ficam em staging nas tabelas locais sob esse id; a tradução só aparece como instalada após os 66 livros/1.189 capítulos estarem completos. Falha ou cancelamento preserva o progresso local para retomar, sem expor uma Bíblia incompleta. Limitar a duas requisições simultâneas, propagar cancelamento e validar os textos e referências existentes no adaptador.

Na tela Traduções, oferecer Baixar/Pausar/Continuar com contagem de capítulos. Ao concluir, selecionar a tradução instalada; as duas também aparecem no seletor comum com identificação offline. Remover a cópia apaga apenas o texto local; grifos, notas e planos permanecem por referência. Créditos das edições permanecem visíveis. Nada vai ao Supabase e não há mudança de servidor, permissão ou dependência nativa.

As alternativas de abrir páginas externas e consultar APIs enquanto lê foram rejeitadas. O download inicial requer internet; depois de concluído, leitura, busca e reabertura do aplicativo usam apenas SQLite/assets. A disponibilidade/licença editorial das fontes continua sendo uma questão dos respectivos provedores; não se afirma autorização de redistribuição dos textos integrais no APK.

## Validação

Testar instalação completa com corpus artificial, falha sem publicação parcial, retomada sem repetir capítulos salvos, cancelamento, siglas existentes, mutex e limite de concorrência. Recriar a fonte de leitura para simular reinício e comprovar leitura e busca com uma rede que falha em qualquer chamada. Lint, tipos, suíte completa, export web e APK 0.14.3; nenhum download integral real durante testes ou build.

## Reabertura offline: autorização pendente

A revisão encontrou um impedimento anterior à Bíblia: com JWT expirado, falha na renovação pode resultar em `INITIAL_SESSION` sem sessão; `supabaseAuthService.ts` emite `signed_out`, e `RootStack` chama `localSync.apply`, que limpa o banco PowerSync com suas tabelas locais. Assim, testar a fonte SQLite não garante reabrir o aplicativo offline depois da expiração.

O `AGENTS.md` exige pedido explícito para autenticação. Foi solicitada autorização ao usuário; nenhuma alteração nesse fluxo foi feita. A proposta é conservar apenas o acesso local de uma sessão previamente validada em MFA quando a falha for de conexão, mantendo o bloqueio configurado; saída explícita e rejeição definitiva pelo servidor continuam encerrando o acesso e limpando dados. Sessão ausente ou sem MFA não recebe acesso offline. O conector não pode enviar credenciais expiradas como se fossem válidas.

Antes de afirmar que o app completo reabre offline, é necessário aprovar, implementar e testar essa correção de autenticação, inclusive logout, troca de usuário, MFA incompleto e retorno da conexão. Até lá, o APK final desta etapa permanece pendente.
