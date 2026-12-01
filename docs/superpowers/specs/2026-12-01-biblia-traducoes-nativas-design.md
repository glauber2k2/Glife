# BKJ e NVI no leitor do Glife

O usuário quer BKJ e NVI em português como traduções do leitor existente, com os textos, a navegação por capítulo, os grifos e os planos do Glife. Rejeitou abrir páginas externas e não possui arquivos para importar. Já autorizou a implementação. O app é de uso pessoal.

## Abordagem

Reutilizar `BibleTextSource` e acrescentar uma fonte de capítulos online: BKJ pela API REST pública do site da edição Fiel 1611; NVI pela API pública ABíbliaDigital. A consulta devolve dados para `VerseRow`, sem navegador ou WebView. As traduções atuais continuam embutidas e offline. As novas serão identificadas como dependentes de internet, sem prometer download completo.

Incorporar arquivos integrais exigiria um arquivo disponível para essa finalidade; não foi encontrado um download oficial utilizável. Links externos foram explicitamente rejeitados. A implementação não empacota nem publica o texto integral das duas edições, nem remove DRM. Fontes: https://bkjfiel.com.br/faq-perguntas-frequentes/ e https://abibliadigital.api.br/; API desta última é de terceiros, não uma comprovação de licença editorial da NVI.

## Comportamento

- Seleção na mesma lista; fonte `online`, créditos no leitor, seção própria em Traduções. Nenhuma tela nova.
- Ler apenas o capítulo pedido; validar livro, capítulo e numeração; preservar índices e lacunas legítimas, sem deslocar grifos.
- Cache limitado em memória, sem sincronizar ou baixar uma Bíblia inteira automaticamente.
- Busca textual consulta a fonte online, em vez de tentar indexar 1.189 capítulos pela rede. Referências continuam abrindo o leitor.
- Falhas de rede mostram erro com opção de tentar novamente, mantendo a tradução escolhida.
- Android e web usam os mesmos endpoints públicos com CORS verificado. Sem dependências nativas, migração ou mudança de servidor.
- Usar tokens e componentes atuais, respeitando as margens e os temas existentes.

## Validação

Testes de respostas inválidas, numeração, tradução/livro corretos, HTML como texto, cache/repetição e busca sem download integral. Consultas reais conferem apenas metadados e contagens, sem registrar versículos nos logs. Lint, tipos, suíte completa, export web e APK pessoal atualizado.
