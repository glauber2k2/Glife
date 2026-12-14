# Código do ativo como título — design curto (aprovado em 14/12/2026)

**Por quê:** identificar o ativo de bate-pronto pelo código (PETR4, MXRF11, BTC) em todas as telas de investimentos.

**Regra:** `assetTitle(asset)` devolve o código quando existe, senão o nome.
- Ações e FIIs: `quote_symbol`. Cripto: sigla de `coinTicker` (BTC, ETH, SOL, USDT); moeda fora da lista usa o nome (decisão do Claude).
- Renda fixa, Tesouro, fundos, poupança, outros: nome (decisão do usuário).

**Onde:** lista "Seus ativos" e encerrados (subtítulo começa pelo nome quando o título é o código), tela do ativo
(título = código, eyebrow inclui o nome, hero "Seu saldo em PETR4"), visão geral, ranking, folhas (menu, movimento,
estatísticas, vínculos), lembretes de provento/vencimento e insight da carteira.

**Abordagens:** (1) função única de exibição usada pelas telas — escolhida; (2) trocar o nome nos dados — descartada
(quebra edição e busca).

**Fora do escopo:** banco, cadastro, campo novo de código. Formulário de edição continua editando o nome.
