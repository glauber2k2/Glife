# Status: 2026-11-28
- Tarefa atual: Open Finance (MeuPluggy) — fila "Para revisar", lançamento pré-preenchido, pago automaticamente e avisos — concluída em código
- Branch: open-finance (empilhada sobre integracao-ia-investimentos, que ainda espera o PR #6)
- Feito: domain openfinance; migrações 20261204000001 e 20261205000001; funções pluggy-sync e pluggy-webhook; telas Para revisar e Ajustes → Open Finance; blocos em Finanças e Hoje; executor de pago automaticamente; aviso imediato e tarefa em segundo plano; revisão final com correções; 215+811+724 testes verdes
- Falta (com ok do dono): pnpm sb db push --remote; secrets PLUGGY_CLIENT_ID/SECRET, PLUGGY_OWNER_USER_IDS, PLUGGY_WEBHOOK_TOKEN (+ SIGNING_SECRET); pnpm sb functions deploy pluggy-sync e pluggy-webhook --import-map supabase/functions/deno.json (webhook com --no-verify-jwt); sync-config (pnpm ps validate → deploy → --yes); webhook no painel da Pluggy; APK novo (expo-background-task: prebuild --clean)
- Atenção (riscos/decisões): telas não conferidas no aparelho; validar com payload real da Pluggy (formato de date e createdAtFrom); pendências menores no ledger da revisão (desfazer não restaura data do previsto avulso; nome do banco com 2+ bancos); spec e plano em docs/superpowers/*/2026-11-28-open-finance*
- Último commit: a79fa8b
