# Status: 2026-12-02
- Tarefa atual: MCP do Glife (agenda e lembretes no Claude), plano docs/superpowers/plans/2026-12-02-mcp-glife.md
- Branch: mcp-glife (worktree .worktrees/mcp-glife, base origin/master); commits locais, sem push
- Feito: consentimento /oauth/consent, Conexões em Segurança, função mcp (token OAuth, JSON-RPC, agenda via PostgREST com RLS), reminder_uncomplete na Glife IA, migração 20261207000001 (Plano B); teste ponta a ponta no Supabase local ok
- Falta: usuário publicar (PENDENCIAS.md, seção MCP): hospedar web, ligar OAuth, cliente Claude, migração + client id confiável, secrets, deploy, conector no claude.ai; revisão final da branch
- Atenção (riscos/decisões): token OAuth vem aal1 (Etapa 0) → eventos/reminders aceitam aal1 só do cliente confiável; MCP sem máscara (decisão do usuário); migração 20261207000001 publicada no GLIFE em 02/12 (client id confiável ainda não cadastrado); função mcp publicada, falta o secret MCP_OAUTH_CLIENT_ID; descoberta OAuth na raiz 404 no local
- Último commit: ver git log -1 (docs(mcp))
