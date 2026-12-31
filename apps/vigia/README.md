# Vigia (antipausa)

Worker agendado na Cloudflare (`glife-vigia`, de 6 em 6 horas), separado do site. A cada rodada entra no Supabase com uma
**conta-robô**, abre uma conexão curta no PowerSync, grava o sinal com `keep_alive()` e sai. Assim o plano grátis dos dois
serviços vê uso real mesmo com o Glife parado. Não é garantia: as empresas podem mudar a regra.

A conta-robô não tem segundo fator, então o banco e a sincronização recusam qualquer dado a ela.

## Ligar (uma vez, só com o ok do dono)

1. Aplicar a migração `20261231000001_antipausa.sql`.
2. O dono cria a conta-robô no painel do Supabase (Authentication › Users › Add user, com "Auto Confirm User") e uma senha longa só dela.
3. No SQL Editor: `insert into private.keep_alive_robots (user_id) select id from auth.users where email = '<e-mail da conta-robô>';`
4. Publicar, na pasta `apps/vigia`: `npx wrangler deploy`.
5. Segredos, um a um, digitados pelo dono: `npx wrangler secret put <NOME> --name glife-vigia` para `SUPABASE_URL`, `SUPABASE_KEY` (chave pública),
   `POWERSYNC_URL`, `ROBOT_EMAIL` e `ROBOT_PASSWORD`.
6. Conferir a primeira rodada em Ajustes › Servidores. Falhas aparecem no painel da Cloudflare só com a etapa e o código HTTP.
