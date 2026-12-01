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
- [ ] Gerar APK 0.14.3/código 27, validar assinatura e integrar localmente, sem push.

## Evidências e impedimento de autenticação

- 1.909 testes verdes: domain 855, banco 238, app 816. Lint, tipos e export web passaram. Os dez testes de download usam apenas texto artificial, com SQLite real no formato de views/gatilhos PowerSync.
- Revisão de publicação concorrente corrigida RED/GREEN: sigla e cobertura canônica revalidadas na mesma transação; mesmo id completo aceito de forma idempotente; refresh após publicação mesmo se a tela sair; progresso resetado ao remover.
- Autenticação existente pode limpar o banco ao interpretar falha de renovação offline como saída. Pedido explícito de autorização enviado conforme AGENTS; sem resposta ainda. Não editar autenticação nem anunciar reabertura offline garantida enquanto isso estiver pendente.
- Antes do APK final, implementar a correção de login somente se autorizada e verificar sessão expirada offline, MFA incompleto, ausência de sessão, logout explícito, troca de usuário e reconexão. Detalhes na seção final da spec.
