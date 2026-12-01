# Finanças, planos e chat — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Entregar as correções visuais, caixinhas com taxa anual fixa, dividendos recebidos em conta e planos de leitura por trechos ordenados.
**Architecture:** Manter SQLite/PowerSync e regras puras no domínio. Caixinhas reutilizam contas e transferências; dividendos usam um movimento de investimento como fonte única; planos estendem a origem do cronograma com ranges JSON. Chat usa layout limitado pela área útil com teclado.
**Tech Stack:** Expo 58, React Native, TypeScript, Zod, SQLite, Supabase, PowerSync, Vitest/PGlite, react-native-keyboard-controller instalado.
**Spec:** docs/superpowers/specs/2026-11-30-financas-planos-chat-design.md (aprovada pelo usuário em 30/11/2026 com taxa fixa e visual atual).

## Global Constraints

- Dinheiro em centavos inteiros; taxa anual fixa informada pelo usuário, em pontos-base inteiros; estimativa bruta para os próximos 12 meses, sem crédito automático.
- Interface Cobalto existente, textos pt-BR, ambos os temas, 360 dp, sem novas dependências.
- Não alterar credenciais Pluggy, texto bíblico, permissões de dono ou MFA; novas migrações aditivas e versionadas.
- Não duplicar saldo/patrimônio, receita de dividendos, nem capítulos de planos silenciosamente.
- Preservar registros antigos e novas colunas inicialmente nulas no sync; defaults no codec e no domínio.
- Agentes não publicam, não fazem commits nem modificam STATUS.md; coordenação integra e executa checks antes dos commits.

## Review Focus

1. Dinheiro transferido entra exatamente uma vez; dividendos pagos não aumentam cotas ou valor do ativo manual.
2. Contas antigas, planos por grupos e colunas nulas continuam legíveis.
3. Ranges preservam ordem fora do cânon entre trechos; início/fim inclusivos; sobreposições são recusadas.
4. Rodapé alto, teclado e texto grande não ocultam campos nem criam rolagem da tela inteira do chat.
5. Exclusão/restauração/edição mantêm extrato e investimentos coerentes; arquivamento de reserva com saldo é recusado.

## Organização e dependências

Tarefas 1–4 podem ser implementadas em paralelo em conjuntos de arquivos separados. Coordenação é dona de exports centrais, catálogo de colunas compartilhado e integração final em overview.ts. Implementadores comunicam alterações necessárias nesses arquivos em vez de disputar sua escrita.

### Task 1: Gráficos, rodapé medido e chat limitado à área útil

Files: shared/ui/Screen.tsx, shared/ui/theme/tokens.ts, finance/components/charts/InvestLineChart.tsx, finance/screens/InvestmentsScreen.tsx, ai/screens/AiChatScreen.tsx; testes pertinentes de geometria/layout quando verificarem comportamento real.

- [x] Substituir seis usos indevidos de size.ring por size.chartStroke=2; preservar size.ring=112.
- [x] Medir footer com onLayout e reservar sua altura real mais respiro no scroll; evitar loops de medição e preservar tabBar quando presente.
- [x] Substituir Screen do chat por SafeAreaView com KeyboardAvoidingView da biblioteca instalada, cabeçalho fixo, ScrollView flex:1 e composer no fluxo normal; teclado reduz área disponível. Rolar mensagens ao enviar/receber mantendo acesso ao histórico; preservar ditado/anexos.
- [x] Verificar tipos, geometria existente e build; registrar limitação se não houver aparelho autenticado.

### Task 2: Caixinhas (spec §2)

Files: finance/model.ts, repository.ts, novo reserves.ts; app finance/data codecs, telas novas ReservesScreen e ReserveFormScreen (ou formulário em Sheet), navegação em FinanceHomeScreen; migration 20261205000001_reserves.sql; testes de domínio/local/banco.

- [x] Teste primeiro: metadados is_reserve (false) e annual_rate_bps (0) compatíveis com contas antigas; reserva deve ser savings, taxa finita não negativa e limitada a inteiro seguro.
- [x] Implementar helper de estimativa anual: saldo confirmado × taxa/10000, arredondamento em centavos, saldo negativo não gera estimativa positiva. Não produzir lançamentos automaticamente.
- [x] Testar e implementar criação/edição de reservas, transferência para guardar/resgatar e renda confirmada; cartões proibidos, data/valor válidos. Guardar/resgatar reutilizam transação tipo transfer, rendimento usa income.
- [x] Testar e impedir arquivamento/exclusão de reserva com saldo diferente de zero, preservando dados históricos.
- [x] Criar telas com lista, saldo, taxa, estimativa 12 meses, ações por caixinha e formulário. Reservas separadas do saldo livre mas incluídas no patrimônio total uma vez.
- [x] Migration adiciona somente metadados/defaults/checks, sem nova política; listar adaptações de catálogo/exports para a coordenação.
- [x] Rodar testes de caixinhas, contas e transferências; reportar resultados e arquivos modificados.

### Task 3: Dividendos em conta (spec §3)

Files: finance/investments.ts, investmentsRepository.ts, ledger.ts, investmentSeries.ts/investmentStats.ts se necessário; app telas/componentes de movimentos e InvestmentAssetScreen; migration 20261205000002_dividends.sql; testes domain/app/supabase.

- [x] Testes primeiro: income com account_id válido e valor positivo é recebimento; sem conta continua rendimento interno; quantidade é nula, conta não pode ser cartão/estrangeira.
- [x] paid income soma caixa, receitas mensais e resultado; não altera cotas, preço pago ou valor do ativo manual. Exemplo manual: aporte100 + interno10 + pago5 → ativo110, caixa5, resultado15.
- [x] Estender AccountFlow com classificação de recebimento e vínculo do ativo; manter aportes/resgates patrimoniais. monthSummary passa a aceitar flows opcionais para computar somente dividendos positivos do mês uma vez. Coordenação passa flows ao overview.
- [x] UI ação Registrar dividendo seleciona conta/data/valor; histórico, editar e excluir usam o mesmo movimento. Extrato aponta de volta ao ativo/movimento; confirmação de exclusão de ativo explica efeito nos recebimentos.
- [x] Migration ajusta CHECK que hoje impede conta em income, sem relaxar propriedade/MFA; testar persistência e edição/exclusão/restauração.
- [x] Reportar mudanças de catálogo/exports/integradores para coordenação; rodar testes de investimentos, saldo e resumo.

### Task 4: Planos personalizados e correções do editor (spec §4)

Files: domain bible/plans.ts, planRepository.ts; app bible/data/schema.ts/localPlans.ts, PlanEditScreen.tsx/PlanDetailScreen.tsx/PlanCard.tsx e helpers; migration 20261205000003_plan_ranges.sql; testes bible/domain/local/banco.

- [x] Testes primeiro: ranges [{from:'MAT.1',to:'MRK.3'},{from:'GEN.1',to:'EXO.5'}] expandem para86 capítulos na ordem escolhida. Testar limites reais, intervalos invertidos, sobreposição e lista vazia.
- [x] Estender PlanRule/validação/repositório com ranges opcionais e helper único de expansão; grupos antigos e ranges null caem no comportamento legado. Reiniciar copia fonte completa.
- [x] Cronograma sem dias vazios, duração1..capítulos; rótulos de dias descontínuos separados com '+'. Fonte de plano com progresso não muda na edição.
- [x] Editor oferece grupos/modelos ou sequência de trechos com seletores de livro/capítulo e subir/descer/remover/adicionar. Reusar componentes e tokens; resumo deve usar contagem da fonte real.
- [x] Migration e codec JSON aceitam grupos ou ranges, respeitam defaults legados. Testar ida/volta local e banco, manutenção de modelos e progresso existente.
- [x] Rodar testes de planos e persistência; listar modificações necessárias em catálogos centrais.

### Task 5: Integração, revisão e entrega

- [x] Integrar exports, colunas PowerSync locais e módulos públicos. Conferir codecs de booleanos e números nulos, rotas e links de extrato.
- [x] Executar pnpm lint, pnpm typecheck, pnpm test; corrigir regressões e incompatibilidade SQL em PGlite.
- [x] Revisão independente de cada conjunto e revisão integrada de dinheiro/progresso/legado; tratar problemas importantes antes de concluir.
- [x] Build web. Preparar migrações para publicação; backup e destino GLIFE conferidos antes de publicar. Não alterar sync-config sem aprovação exigida se houver diff.
- [x] Atualizar versão/changelog, gerar APK assinado compatível e ZIP, verificar versão/hash/assinatura; informar pendências reais de teste em aparelho.
- [x] Atualizar STATUS.md ao encerrar, mantendo no máximo10 linhas; não criar handoff sem pedido.

Execucao concluida 2026-12-01: checks1874 verdes, web/Android0, migrationsGLIFE aplicadas apos backup. APK0.14.0 code24 e ZIP verificados. Revisao financeira independente identificou dois problemas, resolvidos; revisao independente restante indisponivel por limite do servico, coordena??o completou revisao estatica e regressao. Validacao visual real permanece pendente por ausencia de aparelho/navegador autenticado.
