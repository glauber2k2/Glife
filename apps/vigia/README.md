# Vigia (antipausa)

Worker agendado na Cloudflare (`glife-vigia`, de 6 em 6 horas), separado do site. A cada rodada entra no Supabase com uma
**conta-robô**, abre uma conexão curta no PowerSync, grava o sinal com `keep_alive()` e sai. Assim o plano grátis dos dois
serviços vê uso real mesmo com o Glife parado. Não é garantia: as empresas podem mudar a regra.

A conta-robô não tem segundo fator, então o banco e a sincronização recusam qualquer dado a ela.

## Ligar (uma vez, pelo dono)

Com a migração `20261231000001_antipausa.sql` aplicada e o Worker publicado (`npx wrangler deploy` nesta pasta):

```powershell
pnpm vigia:ligar
```

O comando sorteia a senha, cria a conta-robô (`vigia@glife.invalid`, endereço que não existe), cadastra no banco, guarda os cinco
segredos no Worker e faz uma rodada de teste. A senha não aparece nem fica em arquivo. Rodar de novo troca a senha.

Usa o token de `.env.supabase.local`, os endereços de `apps/app/.env.local` e o login do wrangler. As rodadas aparecem em
Ajustes › Servidores; falhas, no painel da Cloudflare, só com a etapa e o código HTTP.
