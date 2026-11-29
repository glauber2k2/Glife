# Status: 2026-11-29
- Tarefa atual: credenciais Pluggy corrigidas; aguarda confirmação no app
- Branch: telas-guiadas (empilhada sobre open-finance, que espera o PR #6); não enviada
- Feito: novas credenciais fornecidas pelo usuário autenticam com HTTP 200; conexão retorna HTTP 200 e duas contas; atualizados somente PLUGGY_CLIENT_ID/SECRET no GLIFE e hashes remotos conferidos; diagnóstico ACTIVE v3; lint/typecheck, 1807 testes e deno check passaram antes da publicação
- Falta: confirmar adição da conexão no app; conferir rejeições 401 do webhook; conferência visual das telas guiadas e PR continuam pendentes
- Atenção (riscos/decisões): falha original era auth HTTP 401 com as credenciais anteriores; .env.pluggy.local contém credenciais e é ignorado pelo Git; sem alteração em permissões; .claude/launch.json local não versionado
- Último commit: f237285 (diagnóstico da recusa 401)
