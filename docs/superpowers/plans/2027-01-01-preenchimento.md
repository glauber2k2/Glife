# Preenchimento no Android (etapa 4): plano de implementação

> Execução na `main`, com superpowers:executing-plans e TDD. Nada aqui publica, migra ou envia.

**Meta:** tocar num campo de login, encostar a digital e ter usuário e senha preenchidos; salvar e criar senhas ali mesmo; e um botão no painel
rápido para quando a sugestão não aparece.
**Desenho:** `docs/superpowers/specs/2026-12-31-senhas-design.md`, "Preenchimento no Android". **Protótipo aprovado:** "Glife Senhas", telas "fora do Glife".
**Arquitetura:** módulo Kotlin `apps/app/modules/vault-autofill`, que funciona com o React Native fechado. Regras puras (selo, correspondência, campos,
gerador, arquivos) separadas do Android e testadas em JUnit. O app publica o espelho e o índice e recolhe a fila.

## Regras
- Senha, usuário, nome e chave nunca vão para log, erro, aviso ou `Intent`: pelo sistema passam só ids do item e dos campos. A senha digitada que o
  Android entrega para salvar fica na memória do processo até a digital.
- A resposta ao Android é a única saída de uma senha, e só depois da digital.
- Tudo em `noBackupFilesDir`; gravação em arquivo temporário, `fsync` e troca atômica.
- O Glife nunca oferece nada nas próprias telas.

## Decisões de quem constrói
1. **Chave própria no Keystore** (`glife.vault.fill.v1`), separada da que abre o app: biometria forte a cada uso, anulada com digital nova. Ligar pede a digital.
2. **Índice** com `setUnlockedDeviceRequired`. Espelho: linhas como no banco, sem nada aberto.
3. **Domínio registrável** pela Public Suffix List que já vem no OkHttp do app.
4. **Navegadores conhecidos:** lista de assinaturas publicada pelo Google (`gpm-passkeys-privileged-apps`), só os de uso comum.
5. **HTTPS:** `http` declarado não recebe sugestão nem preenchimento, só copiar. Navegador que não informa o esquema recebe sugestão, mas confirma antes.
6. **App ligado:** `pacote#sha256` em `apps`. Pacote sem assinatura (veio de importação) é sugerido, pede confirmação uma vez e passa a ter assinatura.
7. **Ligação nova** (conta escolhida na busca em outro site ou app) sempre confirma, dizendo de onde é a conta e onde vai ser usada.
8. Android 9 ou mais novo. Credential Manager a partir do 14.

## Foco de revisão
1. Site parecido (`banco.com.br.golpe.com`), página dentro de outra (iframe) e app que se diz navegador: nenhum recebe a conta do banco.
2. O processo morre entre "Guardar e usar" e o preenchimento: a senha já está na fila.
3. A fila é recolhida duas vezes, ou o app fecha antes de confirmar: uma versão só, nada perdido.
4. Cancelar a digital ao salvar: pergunta de novo, não descarta calado.
5. Sair da conta com fila: entra no banco antes de apagar; se não der, o arquivo cifrado fica.

## Tarefas
- [ ] 1. Kotlin puro e testes: `Seal`, `Match`, `Fields`, `Generator`, `Content`, `FillStore`.
- [ ] 2. Android: `Keys`, `GlifeAutofillService`, janelas (preencher, buscar, criar, salvar), botão do painel, Credential Manager.
- [ ] 3. App: `createFillSync` (publicar, recolher, sair), `VaultProvider`, tela `/senhas/preenchimento`, apps no item.
- [ ] 4. Emulador com contas fictícias: app comum, Chrome, site errado, salvar, atualizar, criar, painel, sem rede, processo morto.
- [ ] 5. Revisão de segurança do módulo inteiro, documentos, commit.
