# Status: 2026-11-29
- Tarefa atual: teclado do chat e remoção de integração por banco; APK 0.13.2 pronto
- Branch: telas-guiadas (empilhada sobre open-finance, que espera o PR #6); não enviada
- Feito: rodapé do chat acompanha teclado nativo com KeyboardStickyView; botão Remover integração em cada banco, confirmação pelo nome e carregamento; preserva histórico e outras conexões; revisão sem problemas importantes; lint/typecheck, 1809 testes e builds web/Android passaram
- Falta: instalar APK e conferir chat com teclado aberto/fechado e remoção por banco em claro/escuro e 360 dp (sem aparelho conectado); conferir rejeições 401 do webhook; pendências anteriores das telas guiadas e PR
- Atenção (riscos/decisões): APK/ZIP 0.13.2 (código 23) em Desktop/Glauber; versão, assinatura igual à 0.13.1 e integridade conferidas; sem mudanças no servidor nesta etapa; .env.pluggy.local contém credenciais, ignorado pelo Git; .claude/launch.json local não versionado
- Último commit: af360a0
