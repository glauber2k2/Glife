# Status: 2026-11-28
- Tarefa atual: Open Finance (MeuPluggy) publicado + Novo ativo refeito como no protótipo — versão 0.12.1
- Branch: open-finance (empilhada sobre integracao-ia-investimentos, que ainda espera o PR #6); nada enviado ao GitHub
- Feito: migrações 20261204000001/20261205000001 aplicadas; segredos PLUGGY_* (4) cadastrados; funções pluggy-sync e pluggy-webhook publicadas (401 sem credencial); sync-config publicado; Novo ativo no padrão Cobalto com sugestões e conta do 1º aporte; carteira vazia com ranking do mercado; APK 0.12.1 em Desktop/Glauber
- Falta: instalar o APK 0.12.1; cadastrar o webhook no painel da Pluggy (URL da função + header x-glife-webhook-token do INFRA.local.md); conectar o Nubank em Ajustes → Open Finance; conferir telas no aparelho (360 dp, claro/escuro)
- Atenção (riscos/decisões): sem backup manual antes das migrações (só tabelas novas); validar com payload real da Pluggy (date e createdAtFrom); pendências menores da revisão (desfazer não restaura data do previsto avulso; nome do banco com 2+ bancos); Cotas+Preço pago na mesma linha a pedido do usuário
- Último commit: 14ae2ba
