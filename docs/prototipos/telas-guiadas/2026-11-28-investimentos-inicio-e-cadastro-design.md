# Investimentos · começo e cadastro guiado (design curto) — 28/11/2026

Aprovado pelo usuário em 28/11/2026. Base: spec `glife/docs/superpowers/specs/2026-11-27-investimentos-v2-design.md`.

## Intenção
Quem abre Investimentos pela primeira vez precisa entender em segundos o que o módulo faz e cadastrar o primeiro
ativo sem dúvida. Tudo intuitivo, animado ("curto e gentil"), padrão Glife Cobalto.

## Telas (novas, em `s-investimentos.js`; as atuais ficam para comparação)
1. **Investimentos · começo** (`investimentos-inicio`): mascote + anel de alocação que se desenha; "Comece sua
   carteira em 1 minuto"; 3 passos (tipo → ativo → quanto tem); grade de 6 tipos com selo automático/manual
   (toque abre o cadastro com o tipo escolhido); prévia esmaecida do painel; CTA fixo "Adicionar primeiro ativo".
2. **Cadastrar ativo** (`cadastro-ativo`): 4 etapas com barra de progresso — Tipo · Ativo (busca com sugestões e
   destaque do trecho; manual = nome + instituição) · Quanto você tem (cotas × preço = total ao vivo; conta de
   origem; "já tenho, sem lançar aporte") · Revisar → sucesso animado → painel.

## Regras herdadas da spec
- Cotação automática só para Ação, FII (brapi) e Cripto (CoinGecko); demais manuais.
- Busca: mínimo 2 letras; código B3 completo pode ser salvo sem escolher sugestão.
- Aporte com conta sai como "Investimento" (não é gasto nem entra no orçamento).
- Sem recomendação de compra/venda; aviso "Não é recomendação".

## Abordagens
- Formulário único (atual): rápido para quem já sabe, denso para iniciante.
- **Etapas guiadas (escolhida):** uma decisão por vez, revisão antes de salvar, melhor para animação e clareza.
- Folha (bottom sheet): pouco espaço para busca e revisão.

## Mini-plano (execução direta, a pedido do usuário)
1. `s-investimentos.js`: estilos próprios (injetados, só tokens), dados de exemplo, as 2 telas, folha "Como funciona" e ações.
2. `index.html`: uma linha `<script src="s-investimentos.js">` antes do `G.boot()`.
3. Verificar no navegador: as 2 telas, todas as etapas, busca, cálculo ao vivo, claro/escuro, sem erros no console.

## Deixado para quem constrói
Textos finais, ordem fina dos blocos, dados de exemplo.
