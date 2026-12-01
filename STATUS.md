# Status: 2026-12-01
- Tarefa atual: BKJ/NVI com download único e leitura local preparadas; reabertura offline aguarda autorização para corrigir autenticação; APK 0.14.3 pendente
- Branch: biblia-nativa, integrada localmente em telas-guiadas, sem push; worktree .worktrees/biblia-nativa
- Feito: staging localOnly, pausa/retomada, 1189 capítulos validados antes de publicar, créditos e leitura/busca só SQLite; publicação concorrente testada e revisada; lint/tipos, 1909 testes e export web passaram; corpus de teste inteiramente artificial
- Falta: autorização explícita solicitada ao usuário para login offline com JWT expirado; corrigir/testar esse fluxo se autorizado, gerar APK 0.14.3/código 27 e conferir no aparelho; pendências antigas de telas guiadas/webhook permanecem
- Atenção (riscos/decisões): auth atual pode emitir signed_out após falha de refresh offline e limpar PowerSync/localOnly, impedindo garantir reabertura offline; não foi alterada por regra explícita do AGENTS; nenhuma mudança de servidor ou download integral real; APK disponível ainda é 0.14.2, que lê via API
- Último commit: b810701 (base da etapa offline)
