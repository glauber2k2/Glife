# Telas guiadas: carteira vazia, cadastro de ativo e nova conta/cartão (design)

Protótipo aprovado pelo usuário em 28/11/2026: `docs/prototipos/telas-guiadas/` (telas `investimentos-inicio`,
`cadastro-ativo`, `conta-nova`; fichas de cada tela no próprio protótipo). Pedido de 29/11/2026: implementar as três no app.

## Intenção
Quem chega pela primeira vez em Investimentos, ou vai cadastrar um ativo, uma conta ou um cartão, entende o que fazer
sem esforço: uma decisão por vez, prévia do resultado, revisão antes de salvar e confirmação animada. Nada de regra
nova: as telas usam o que o domain já faz (`createAsset` com primeiro aporte, `createAccount`, `createCard` com fatura
aberta e parcelamentos, `currentInvoiceMonth`/`invoiceDates`).

## Objetivos
1. **Investimentos · começo** (estado vazio de `InvestmentsScreen`): topo com mascote e anel de alocação que se desenha
   (4 arcos em SVG), "Comece sua carteira · Leva 1 minuto"; "Como funciona" em 3 passos animados; "Por onde começar?"
   com os tipos de ativo e selo Automático/Manual (o toque abre o cadastro já no tipo); prévia esmaecida do painel;
   aviso "não é recomendação"; botão fixo "Adicionar primeiro ativo". O bloco de mercado que já existe na carteira
   vazia (`MarketRankingCard`) continua, abaixo, como "Em alta no mercado".
2. **Cadastrar ativo (guiado)** substitui o modo "novo" de `AssetFormScreen` (`/financas/investimento/novo`):
   Tipo → Ativo (busca `SymbolSearchField` para ação/FII/cripto; nome, sugestões, instituição para os manuais) →
   Quanto você tem ("Estou comprando agora" = sai de uma conta; "Já tenho" = sem conta; total ao vivo; saldo antes e
   depois, com aviso se ficar negativo) → Revisar (lápis por linha; observação e notas vinculadas opcionais aqui) →
   Pronto ("Ver meu painel" / "Adicionar outro"). Vindo do mercado (`?symbol=&type=&name=`), começa na etapa 3.
3. **Nova conta ou cartão (guiada)** substitui o modo "novo" de `NewAccountScreen` (`/financas/nova-conta`):
   Tipo (4 cartões) → Nome (escolha rápida de banco preenche só o nome) → Conta: Saldo de hoje (positivo/negativo,
   atalhos) | Cartão: Fatura (fechamento e vencimento com − e +, linha do tempo Hoje → Fecha → Vence calculada pelo
   domain, melhor dia de compra, limite opcional, conta que paga) → Cartão em uso (trazer fatura aberta e
   parcelamentos | começar do zero) → Revisar → Pronto. Prévia da conta/cartão no topo, atualizada a cada tecla.
4. Barra de etapas, troca de etapa deslizando para o lado (voltar faz o inverso), Continuar apagado até a etapa estar
   completa (tocar mostra o que falta), confirmação com ondas e visto que se desenha; tudo respeitando "reduzir movimento".

## Não objetivos
- Editar ativo e editar conta continuam nos formulários atuais (`?id=` / `editar/[id]`).
- Sem migração: **a cor da conta do protótipo não entra** (não existe em `accounts`); a prévia usa o cartão
  invertido do tema (`t.colors.inverse`) com o ícone do tipo.
- Sem logotipos de banco; sem dados de mercado novos.

## Anti-objetivos
- Gradiente, hex ou número solto (AGENTS.md): o cartão de prévia é sólido; a cor de módulo só nos blocos de ícone.
- Gravar pela metade: ativo + aporte e cartão + fatura/parcelas continuam tudo ou nada (já é assim no domain/ações).
- Selecionar uma opção mudar o tamanho do layout.

## Abordagens
1. **Assistente por etapas numa única rota, estado local (escolhida).** Uma tela com `step` no estado; voltar do
   sistema/cabeçalho volta uma etapa; dados não se perdem entre etapas. Simples, sem rotas novas.
2. Uma rota por etapa (`/novo/tipo`, `/novo/ativo`…): histórico nativo, mas estado precisa viver fora da tela e as
   rotas multiplicam. Descartada.
3. Folha (sheet) em etapas: pouco espaço para busca, linha do tempo e revisão. Descartada.

## Como fica no código (feature `finance`)
- `components/wizard.tsx` (novo): `WizardShell` (cabeçalho com voltar/fechar, "Etapa n de N", barra de etapas,
  conteúdo que desliza, rodapé com o botão), `OptionCard`/`OptionTile` (selecionável, tamanho fixo), `ReviewList`
  (linhas com lápis), `SuccessBurst` (ondas + visto). Tokens novos se faltarem.
- `screens/AssetWizardScreen.tsx` (novo) + regras puras em `components/assetWizard.ts` (validação por etapa, total,
  texto de saldo) com testes; `AssetFormScreen` passa a ser só edição; a rota `novo.tsx` aponta para o assistente.
- `screens/AccountWizardScreen.tsx` (novo) + `components/accountWizard.ts` (etapas por tipo, validação, linha do tempo a
  partir de `currentInvoiceMonth`/`invoiceDates`) com testes; `nova-conta.tsx` decide: com `id` → formulário atual,
  sem `id` → assistente.
- `components/investmentsEmpty.tsx` (novo): o começo de Investimentos, usado por `InvestmentsScreen` quando não há ativos.

## Verificação
`pnpm lint && pnpm typecheck && pnpm test`; web no Chrome (claro/escuro, 360 dp e largura grande) percorrendo os
fluxos: ativo automático, ativo manual, vindo do mercado, conta, cartão em uso e do zero. Android fica para o usuário
(APK), registrado em PENDENCIAS.md.

## Deixado para quem constrói
Nomes internos, divisão fina dos componentes, textos finais próximos aos do protótipo.
