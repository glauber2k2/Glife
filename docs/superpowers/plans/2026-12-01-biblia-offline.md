# Bíblia offline Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans na sessão atual, com testes RED/GREEN e revisão independente ao final.

**Goal:** BKJ e NVI instaláveis uma vez no aparelho, sem consultas à internet durante leitura e busca.
**Architecture:** Catálogo de downloads, instalação local com staging e metadados publicados somente após validação completa; fonte HTTP usada apenas para baixar. Leitor composto somente com assets e SQLite.
**Tech Stack:** TypeScript, React Native/Expo, PowerSync localOnly, Vitest. Sem nova dependência.
**Spec:** `docs/superpowers/specs/2026-12-01-biblia-offline-design.md`

## Global Constraints

- Download inicial explícito no aparelho; nenhum texto integral em repositório ou APK.
- Depois de instalado, leitura/busca não podem fazer requisição HTTP nem fallback online.
- Preservar referências, créditos, grifos, notas e planos.
- Usar tabelas locais existentes, sem sincronização, migração remota ou alteração de permissões.
- Manter os tokens e componentes do design system.

## Review Focus

- Falha ou cancelamento não pode publicar uma tradução incompleta.
- Progresso deve sobreviver à recriação do serviço, sem repetir capítulos válidos.
- Dois downloads não podem concorrer gravando a mesma instalação.
- Cópia já instalada, leitura e busca precisam funcionar com a rede indisponível.
- Remoção/reinstalação não pode conservar índice antigo nem excluir marcações.

### Task 1: Instalação e fonte local

**Files:** `translationCatalog.ts`, `offlineDownloads.ts`, `importedText.ts`, `onlineText.ts`, `text.ts`, testes `bibleOfflineDownloads.test.ts`.
**Interfaces:** catálogo com id local/upstream e créditos; `createOfflineDownloads(db, source?)` com `download(id, progress?, signal?)`; origem HTTP recebe AbortSignal opcional no capítulo; origem local reconhece ids baixados como `source: downloaded`.

- [x] Escrever e executar RED: pacote completo artificial, persistência/reabertura, falha/retomada/cancelamento, concorrência e sigla duplicada.
- [x] Implementar staging por capítulo e publicação atômica após 1.189 capítulos canônicos; manter créditos e cache local.
- [x] Executar GREEN e verificar composição local sem rede.

### Task 2: Fluxo e entrega

**Files:** `BibleData.tsx`, `TranslationSheet.tsx`, `TranslationsScreen.tsx`, `BibleSearchScreen.tsx`, `app.json`, changelog/STATUS.

- [x] Remover fonte online da composição do leitor; expor serviço de download separado.
- [x] Exibir baixar/pausar/continuar e traduções locais; invalidar índice ao instalar/remover; cancelar ao sair da tela.
- [x] Lint, tipos, testes completos, revisão e export web.
- [x] Gerar APK 0.14.3/código 27 e validar assinatura; integração local por fast-forward preparada, sem push.

### Task 3: Reabertura offline autorizada

**Files:** `features/auth/data/sessionState.ts`, `authTransitions.ts`, `supabaseAuthService.ts`, AuthProvider, AppLockProvider, SignInScreen, `shared/lib/supabase.ts`, ciclo de vida PowerSync, composição raiz e testes `authOffline.test.ts`/`authOfflineStorage.test.ts`/`authTransitions.test.ts`.

- [x] Autorização explícita recebida do usuário: “corrija”.
- [x] RED para sessão expirada offline, MFA incompleto, ausência/rejeição, logout, concorrência de eventos e troca de usuário.
- [x] Ler a sessão no armazenamento original do SDK e só restaurar estado local diante de erro de conexão; usar o nível MFA do token persistido sem nova chamada de AAL.
- [x] GREEN para cache nativo/web, revogação, renovação e ausência de credenciais de sincronização durante a restauração offline.
- [x] Revisão: cache parcial bloqueia sem apagar; saída e nova entrada aguardam limpeza independente de renders; sessionKey reinicia bloqueio e conexão mesmo com ready→ready agrupado.
- [x] Revisão independente da correção, lint/tipos/suíte completa, export web e APK final.

## Evidências da etapa local

- 1.909 testes verdes: domain 855, banco 238, app 816. Lint, tipos e export web passaram. Os dez testes de download usam apenas texto artificial, com SQLite real no formato de views/gatilhos PowerSync.
- Revisão de publicação concorrente corrigida RED/GREEN: sigla e cobertura canônica revalidadas na mesma transação; mesmo id completo aceito de forma idempotente; refresh após publicação mesmo se a tela sair; progresso resetado ao remover.
- Autenticação offline autorizada pelo usuário e implementada; testes específicos passaram. Detalhes e limites na seção final da spec.
- Revisão final sem problemas críticos/importantes no escopo corrigido. Validação final: 1.934 testes (domain 855, banco 238, app 841), lint, tipos e export web passaram.
- Android `assembleRelease` concluído em 5min01s. APK 0.14.3/código 27, pacote app.glife.pessoal, assinatura válida e igual à 0.14.2; bundle com catálogo offline/controle de sessão conferido; 22 arquivos de produção da cópia curta comparados com a fonte.
- Entregáveis fora do repositório: Glife-0.14.3.apk (57.435.837 bytes) e ZIP com uma cópia idêntica. SHA256 do APK: `96c4aa0c9d6f1ac710a0964a69210335062763b21f64871fb460f3dc625fdb1d`. Sem aparelho ADB conectado; validação visual no Android e download completo real no aparelho permanecem pendentes. Nenhum corpus integral obtido nos testes/build.
