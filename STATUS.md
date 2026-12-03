# Status: 2026-12-02
- Tarefa atual: refinamentos de UX concluídos e reconciliados localmente com o MCP/OAuth do Claude
- Branch: telas-guiadas; histórico master fb9a545 preservado no merge; sem push ou publicação desta entrega
- Feito: abas estáticas, notas em documento, caixa de entrada, saldos e ajustes de agenda, Glife IA, financeiro e Bíblia; OAuth recupera sessão indisponível em Entrar e mantém o pedido pendente
- Validação: lint/tipos e 2184 testes aprovados; exportações web/Android com a configuração 0.14.5; app web real exibe login e trata consentimento inválido/pendente sem erros
- Falta: teclado/rolagem e fluxos autenticados em Android físico; testes do MCP no celular e demais itens de PENDENCIAS.md; APK 0.14.5 do Claude é anterior à integração e foi preservado
- Atenção (riscos/decisões): inbox local limpa no logout; downloads continuam ao navegar e retomam após reinício; preservar cliente MCP confidencial com client_secret_post e a chave HS256 antiga; nenhuma configuração remota alterada
- Preservado: app.json, CHANGELOG, ícone de notificações e .claude/launch.json preexistentes no checkout principal; não incluídos no commit por este trabalho
- Último commit: ver git log -1; decisões e verificações em docs/superpowers/plans/2026-12-01-refinamentos-ux.md
