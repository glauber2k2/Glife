# Nova conta ou cartão · cadastro guiado (design curto) — 28/11/2026

Pedido do usuário em 28/11/2026 (conta/cartão de Finanças, escolhido por ele). Base: spec
`glife/docs/superpowers/specs/2026-11-24-financas-modelo-design.md`. Tela no protótipo: `conta-nova` (`s-contas.js`);
a tela antiga `nova-conta` continua para comparação.

## Fluxo
- Conta (corrente, poupança, carteira): Tipo → Nome e cor → Saldo de hoje → Revisar → Pronto (4 etapas).
- Cartão: Tipo → Nome e cor → Fatura (fechamento, vencimento, limite, conta que paga) → Já está em uso? → Revisar → Pronto (5 etapas).
- Prévia do cartão/conta muda ao vivo (nome, cor, saldo, dias).

## Regras da spec aplicadas
- Saldo inicial pode ser negativo (cheque especial); não mexe no orçamento.
- Compra com data < fechamento cai na fatura que fecha naquele dia; vencimento = 1º dia de vencimento depois dele;
  orçamento conta no mês do vencimento. Conta que paga é obrigatória no cartão.
- Cartão em uso: fatura aberta vira "Saldo anterior" sem categoria; parcelamentos informam o valor da parcela e a
  parcela atual (cria só as que faltam). Ou começar do zero.

## Para validar no modelo
- **Cor da conta** não existe em `accounts` (só nome, tipo, saldo inicial, arquivada; cartão com dias, limite e conta
  que paga). Se a cor for mantida, precisa de campo novo (migração).
- Escolha rápida de banco mostra só nome e cor aproximada, sem logotipo.
