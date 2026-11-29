# Status: 2026-11-29
- Tarefa atual: diagnóstico da falha ao adicionar conexão Pluggy
- Branch: telas-guiadas (empilhada sobre open-finance, que espera o PR #6); não enviada
- Feito: diagnóstico publicado com autorização do usuário; pluggy-sync ACTIVE v3, JWT preservado; registra só etapa fixa e HTTP; lint/typecheck, 1807 testes e deno check passaram; APK 0.13.0 anterior disponível
- Falta: usuário preencher .env.pluggy.local com Client ID/Client Secret corretos; validar /auth e atualizar somente esses secrets; conferir rejeições 401 do webhook; conferência visual das telas guiadas e PR continuam pendentes
- Atenção (riscos/decisões): nova tentativa confirmou operation=auth status=401: Pluggy recusa credenciais antes de consultar o itemId; arquivo de credenciais criado vazio e ignorado pelo Git; sem alterações em autenticação ou permissões; .claude/launch.json local não versionado
- Último commit: e53270e (diagnóstico Pluggy)
