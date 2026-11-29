# Status: 2026-11-29
- Tarefa atual: correções Pluggy, data/preço de compra do ativo e largura do chat; APK 0.13.1 pronto
- Branch: telas-guiadas (empilhada sobre open-finance, que espera o PR #6); não enviada
- Feito: removido pageSize incompatível com API v2; funções publicadas e nova busca HTTP 200 nos logs; data de compra validada e gravada no aporte; preço pago explícito; contêiner do input do chat flexível; lint/typecheck, 1809 testes, deno check e build web passaram
- Falta: instalar APK e conferir chat e cadastro em claro/escuro e 360 dp (sem aparelho conectado); conferir rejeições 401 do webhook; pendências anteriores das telas guiadas e PR
- Atenção (riscos/decisões): APK/ZIP 0.13.1 (código 22) em Desktop/Glauber; versão, assinatura igual à 0.13.0 e integridade conferidas; .env.pluggy.local contém credenciais, ignorado pelo Git; .claude/launch.json local não versionado
- Último commit: 2311fd2
