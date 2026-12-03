# Status: 2026-12-02
- Tarefa atual: MCP do Glife (agenda e lembretes no Claude) concluído e conectado; plano docs/superpowers/plans/2026-12-02-mcp-glife.md
- Branch: master (PR #9 mesclado em 200028c)
- Feito: consentimento /oauth/consent, Conexões em Segurança, função mcp publicada com secrets, migração 20261207000001 (Plano B) e cliente confiável cadastrados, web na Cloudflare (Workers, wrangler.jsonc, deploy automático na master), conector no claude.ai com token emitido
- Falta: usuário testar pelo celular, reconfirmar login no Android e (opcional) protótipo da tela de autorização (PENDENCIAS.md)
- Atenção (riscos/decisões): token OAuth vem aal1 → events/reminders aceitam aal1 só do cliente confiável; cliente "Claude" confidencial com client_secret_post (basic quebra o claude.ai); não revogar a chave HS256 antiga (anon key); MCP sem máscara (decisão do usuário); revogar conexão leva até 1 h
- Último commit: ver git log -1 (docs(mcp): conector conectado)
