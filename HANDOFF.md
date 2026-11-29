# Handoff — Telas guiadas (29/11/2026)
## Objetivo
Levar ao app o protótipo aprovado `docs/prototipos/telas-guiadas/` (abrir `index.html` por servidor estático): carteira
vazia de Investimentos, Novo ativo e Nova conta/cartão em etapas. Spec `docs/superpowers/specs/2026-11-29-telas-guiadas-design.md`;
plano `docs/superpowers/plans/2026-11-29-telas-guiadas.md`.

## Estado atual
- Branch `telas-guiadas` (local, não enviada), empilhada sobre `open-finance` (que espera o PR #6). Último commit 011cb0c.
- Tasks 1–3 do plano feitas, revisadas por tarefa e pela revisão final, com correções. `pnpm lint && pnpm typecheck &&
  pnpm test` verdes (supabase 215, domain 812, app 764). Sem migração.
- **Nada foi visto rodando**: o web para no login (só o usuário entra) e não há APK novo.

## Próximos passos (em ordem)
1. Task 4 do plano: `pnpm web`, usuário entra no Chrome; percorrer em claro/escuro e 360 dp — roteiro em `PENDENCIAS.md`
   (seção "Telas guiadas"). Pontos de risco: anel SVG animado no web (`animatedProps` em `strokeDasharray`), ícones
   flutuantes passando da borda do cartão, altura igual dos 4 tiles da conta, rodapé empilhado da tela Pronto,
   "Definir metas" abrindo a folha (`dismissTo` + `metas=1`), voltar do Android uma etapa.
2. Corrigir o que a conferência mostrar (commits `fix(financas): …`).
3. Menores adiados (abaixo), se o usuário quiser.
4. APK novo (skill release-android), PR de `telas-guiadas` depois que `open-finance` entrar.

## Arquivos-chave (`apps/app/src/features/finance`)
- `components/wizard.tsx`: useWizard, WizardShell (barra de etapas, deslize, `locked`, `scrollKey` do Screen),
  OptionCard/OptionTile, QuoteBadge, WizardTip, ReviewList, SuccessBurst, WizardNext, WizardDoneFooter.
- Ativo: `screens/AssetWizardScreen.tsx` + `components/assetWizard.ts` (regras puras, `tests/assetWizard.test.ts`);
  rota `/financas/investimento/novo`; `AssetFormScreen` agora só edita. Parâmetros: `?kind=`, `?symbol=&type=&name=&price=`.
- Conta: `screens/AccountWizardScreen.tsx` + `components/accountWizard.ts` (`tests/accountWizard.test.ts`);
  `NewAccountScreen` sem `id` abre o assistente, com `id` edita.
- Carteira vazia: `components/investmentsEmpty.tsx`, `ringArcs.ts` (+ teste); `InvestmentsScreen` (footer só no vazio,
  `metas=1` abre TargetsSheet); `MarketRankingCard` ganhou `title`. Tokens novos em `shared/ui/theme/tokens.ts`.

## Decisões tomadas
- Sem cor de conta (não existe em `accounts`); prévia sólida `t.colors.inverse`. Sem gradiente, sem logotipo de banco.
- Gravação reusa `createAsset` (quantidade ×1e8) e `createAccount/createCard` como antes; erro sempre diz o motivo.
- Aporte sempre com data de hoje; sem campo Rentabilidade (fora do brief).

## Pendências (menores adiados)
Validar o código vindo do mercado já na entrada; falha do `refresh` após criar conta/cartão parece falha de gravação
(anterior ao branch); regra de contas pagadoras duplicada nas duas telas (extrair `payingAccounts`); lápis da revisão da
conta refaz as etapas seguintes; sem testes de `useWizard`; `.claude/launch.json` local não versionado.
