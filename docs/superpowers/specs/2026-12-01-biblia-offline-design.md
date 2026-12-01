# BKJ e NVI disponíveis offline

O usuário esclareceu que a leitura precisa funcionar offline. A implementação 0.14.2 consultava o REST do site BKJ Fiel e a API ABíbliaDigital por capítulo, o que não atende ao requisito. Ele não possui arquivos locais. A correção proposta na conversa é baixar uma vez no aparelho e usar exclusivamente armazenamento local durante leitura e busca.

## Abordagem

Reutilizar as tabelas `bible_local_translations` e `bible_local_chapters`, que já são `localOnly`. O leitor compõe somente traduções embutidas e locais. O adaptador HTTP anterior fica restrito à ação explícita de download. Não haverá fallback para internet na leitura/busca. Nenhum texto integral será obtido ou embutido pelo processo de desenvolvimento/build; o download é executado pelo app no aparelho do usuário.

Cada tradução tem um id estável `offline-bkj` ou `offline-nvi`, nome, sigla e crédito. Os capítulos ficam em staging nas tabelas locais sob esse id; a tradução só aparece como instalada após os 66 livros/1.189 capítulos estarem completos. Falha ou cancelamento preserva o progresso local para retomar, sem expor uma Bíblia incompleta. Limitar a duas requisições simultâneas, propagar cancelamento e validar os textos e referências existentes no adaptador.

Na tela Traduções, oferecer Baixar/Pausar/Continuar com contagem de capítulos. Ao concluir, selecionar a tradução instalada; as duas também aparecem no seletor comum com identificação offline. Remover a cópia apaga apenas o texto local; grifos, notas e planos permanecem por referência. Créditos das edições permanecem visíveis. Nada vai ao Supabase e não há mudança de servidor, permissão ou dependência nativa.

As alternativas de abrir páginas externas e consultar APIs enquanto lê foram rejeitadas. O download inicial requer internet; depois de concluído, leitura, busca e reabertura do aplicativo usam apenas SQLite/assets. A disponibilidade/licença editorial das fontes continua sendo uma questão dos respectivos provedores; não se afirma autorização de redistribuição dos textos integrais no APK.

## Validação

Testar instalação completa com corpus artificial, falha sem publicação parcial, retomada sem repetir capítulos salvos, cancelamento, siglas existentes, mutex e limite de concorrência. Recriar a fonte de leitura para simular reinício e comprovar leitura e busca com uma rede que falha em qualquer chamada. Lint, tipos, suíte completa, export web e APK 0.14.3; nenhum download integral real durante testes ou build.

## Reabertura offline: correção autorizada

A revisão encontrou um impedimento anterior à Bíblia: com JWT expirado, falha na renovação pode resultar em `INITIAL_SESSION` sem sessão; `supabaseAuthService.ts` emite `signed_out`, e `RootStack` chama `localSync.apply`, que limpa o banco PowerSync com suas tabelas locais. Assim, testar a fonte SQLite não garante reabrir o aplicativo offline depois da expiração.

O usuário autorizou explicitamente com “corrija”. A correção conserva apenas o acesso local de uma sessão previamente persistida pelo SDK quando a falha for de conexão, mantendo o bloqueio configurado; saída explícita e rejeição definitiva pelo servidor continuam encerrando o acesso e limpando dados. Sessão ausente ou sem MFA não recebe acesso aos dados. O conector não pode enviar credenciais expiradas como se fossem válidas.

O leitor de sessão usa a mesma chave padrão e o mesmo armazenamento do SDK: SecureStore em pedaços no celular e localStorage no web. Não cria uma segunda cópia de tokens. A feature auth valida estrutura, vínculo do sujeito do JWT com o usuário, audiência e nível MFA; isso representa confiança no armazenamento local já usado pelo app, não verificação criptográfica ou autorização do servidor. Não usar esse resultado em credenciais do PowerSync.

Eventos com sessão usam os níveis já presentes no JWT, evitando uma nova renovação para ler AAL. INITIAL_SESSION vazio consulta o resultado do SDK; só AuthRetryableFetchError ou falha de fetch reconhecida pode ler a cópia local. Rejeição definitiva não consulta cache. SIGNED_OUT é sempre respeitado. Cada observador invalida resultados atrasados e operações explícitas de saída/login invalidam restaurações em andamento. Falha de leitura do armazenamento não emite uma falsa saída que limparia dados.

Cache ausente, parcial ou ilegível durante uma falha de rede produz `unavailable`: bloqueia o acesso e oferece Tentar novamente, preservando o banco e o bloqueio local. Uma leitura inconclusiva fora do lock interno do SDK nunca confirma logout.

Uma barreira serializada no AuthProvider executa a limpeza do banco, senha local e biometria antes de publicar a próxima sessão após uma saída real ou troca de identidade. Eventos SIGNED_OUT nunca são descartados por login posterior. Falha de limpeza mantém o acesso indisponível e permite nova tentativa. `sessionKey` recria o portão do AppLock e reaplica a conexão do PowerSync mesmo quando o React agrupa saída e entrada no mesmo render. A barreira garante transições no processo ativo; não introduz um protocolo persistente de propriedade para troca entre contas interrompida pela morte do processo.

Testar cache nativo/web, sessão expirada offline, MFA incompleto, ausência/corrupção da sessão, logout, troca de usuário, resultado atrasado, renovação, revogação e falha/retomada de limpeza. As políticas remotas permanecem como estão; o bloqueio do aparelho continua exigido para acesso local.
