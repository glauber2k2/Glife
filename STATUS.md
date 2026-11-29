# Status: 2026-11-29
- Tarefa atual: diagnóstico da falha ao adicionar conexão Pluggy
- Branch: telas-guiadas (empilhada sobre open-finance, que espera o PR #6); não enviada
- Feito: logs confirmam 502 no pluggy-sync e 401 no webhook; diagnóstico preserva só etapa fixa e HTTP; lint/typecheck, 1807 testes e deno check passaram; APK 0.13.0 anterior disponível
- Falta: autorização explícita para publicar pluggy-sync com --yes, nova tentativa do usuário e leitura do status original da Pluggy; conferência visual das telas guiadas e PR continuam pendentes
- Atenção (riscos/decisões): CLI bloqueou deploy com HostedMutationConsentRequiredError; nada publicado; causa da falha ainda não confirmada; sem alterações em credenciais, autenticação ou permissões; .claude/launch.json local não versionado
- Último commit: ba5e52c (diagnóstico local preparado nesta sessão)
