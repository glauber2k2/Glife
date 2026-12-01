# Traduções nativas BKJ e NVI Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans para executar os passos na sessão atual.

**Goal:** Oferecer BKJ e NVI em português no leitor existente, buscando o texto por capítulo.
**Architecture:** Fonte `online` composta com as fontes embutida e importada; adaptadores HTTP públicos devolvem capítulos e resultados de busca normalizados. A UI continua usando os mesmos versículos e referências.
**Tech Stack:** TypeScript, React Native/Expo, fetch, Vitest. Sem dependência adicional.
**Spec:** `docs/superpowers/specs/2026-12-01-biblia-traducoes-nativas-design.md`

## Global Constraints

- Nenhum navegador ou WebView; manter os textos nas telas existentes.
- Não empacotar texto integral, baixar automaticamente todos os capítulos ou prometer disponibilidade offline das novas traduções.
- Nenhuma mudança em permissões, servidor ou banco; preservar as traduções existentes.
- Somente tokens e componentes do design system nas alterações visuais.

## Review Focus

- Resposta de outro livro/capítulo não pode aparecer sob uma referência incorreta.
- Versículos omitidos e paginação não podem deslocar as marcações.
- Uma busca não pode provocar download de toda a tradução online.
- Falhas de rede e respostas inválidas não ficam presas no cache.
- Mudança de tradução/consulta não mostra resultados antigos como atuais.

### Task 1: Fontes de texto e busca

**Files:** `packages/domain/src/bible/text.ts`, `packages/domain/src/bible/__tests__/text.test.ts`, `apps/app/src/features/bible/data/onlineText.ts`, `apps/app/tests/bibleOnlineText.test.ts`, `apps/app/src/features/bible/data/textIndex.ts`, `apps/app/tests/bibleTextIndex.test.ts`.
**Interfaces:** `BibleTextSource.search?(id, query, {scope?, signal?}): Promise<IndexedVerse[] | null>`; `createOnlineText(fetcher = fetch): BibleTextSource`; `TextIndex.search(id, query, scope, progress?, signal?)`.

- [x] Escrever e executar testes RED para composição da busca, respostas HTTP, referências, cache, erros e ausência de indexação em massa.
- [x] Implementar fonte online com URLs fixas, entrada validada, timeout e cache limitado. Extrair somente texto dos campos JSON.
- [x] Executar os testes GREEN e conferir metadados de capítulos reais, incluindo Jó/João e Salmos 119.

### Task 2: Integração com as telas e entrega

**Files:** `BibleData.tsx`, `TranslationSheet.tsx`, `TranslationsScreen.tsx`, `BibleSearchScreen.tsx`, `useChapter.ts`, `ReaderScreen.tsx`, `apps/app/app.json`, changelog e STATUS.
**Interfaces:** Compor `createOnlineText()` no provider, incluir `online` na seleção e consultar `TextIndex.search`. `useChapter` recebe contador opcional para tentar novamente.

- [x] Integrar fonte no seletor e créditos; indicar internet nas traduções e na busca.
- [x] Tratar estado de busca por chave de consulta/tradução e falhas; botão para repetir leitura/busca.
- [x] Rodar lint, tipos e testes completos; revisar o diff e exportar web.
- [x] Gerar APK com versão incrementada, validar versão/assinatura, integrar no checkout do usuário e registrar o resultado.

## Evidências da revisão

- Lint e tipos passaram; 1.898 testes (854 domain, 238 banco, 806 app).
- Revisão independente apontou filtro de testamento após truncamento, contagem de registros NVI distinta da numeração e curingas em busca SQL. Todos reproduzidos RED e corrigidos GREEN, incluindo cancelamento da paginação.
- Início usa o estado do capítulo atual; registros não disparam downloads em massa para prévias online e não exibem trechos de outra tradução; destaque de referência aguarda o texto carregar. Revisão das correções sem achados críticos/importantes restantes.
- Exportação web passou. Sete capítulos reais e buscas de ambas as fontes conferidos por contagens e referências; os 66 mapeamentos de livros conferidos por metadados. Conferência visual em aparelho pendente: nenhum Android conectado.
- Android release passou (8m43s). APK 0.14.2/código 26, assinatura igual à 0.14.1, ids das duas traduções no bundle e hashes das cópias APK/ZIP conferidos. Fontes da cópia curta de build equivalentes ao commit `baa95df`, normalizando CRLF/LF; integração local por fast-forward em `telas-guiadas`, sem push.
- Verificações repetidas no checkout integrado: tipos gerados do Expo regenerados por cache antigo; um teste de fronteiras excedeu o timeout durante o R8, e a suíte completa passou novamente com o build encerrado, sem mudança no produto ou nos timeouts.
