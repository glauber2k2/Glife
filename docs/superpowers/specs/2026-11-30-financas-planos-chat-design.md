# Finanças, planos de leitura e chat — proposta de implementação

Estado: proposta para aprovação. As opções de rendimento e de protótipo foram perguntadas ao usuário e ainda não respondidas. Nada deste documento representa uma função já implementada.

Revisão de construção concluída: esclarecidos horizonte de simulação e mudanças de taxa; resta a escolha de taxa fixa/CDI pelo usuário. Base atual verificada com lint, tipos e 1.809 testes aprovados. Essa verificação não comprova correção dos defeitos visuais descritos abaixo.

## Pedido

Corrigir os gráficos de investimentos e a tela de planos de leitura; criar caixinhas/reserva de emergência com transferências e taxa anual; registrar dividendos vinculados a Finanças e Investimentos; criar planos bíblicos com trechos na ordem exata escolhida; ajustar o chat para caber na área acima do teclado.

## Abordagem recomendada

Reutilizar contas, transferências, movimentos de investimento e cronogramas existentes. Acrescentar apenas os metadados necessários, mantendo uma fonte de verdade para cada saldo e recebimento.

Alternativas consideradas:

- Caixinhas como subcontas de Finanças, usando transferências existentes: recomendada. O dinheiro sai da origem e entra na reserva sem virar despesa ou duplicar patrimônio.
- Caixinhas como ativos de investimento: reaproveita aportes, mas dificulta a experiência de transferir entre contas e mistura reserva com carteira. Não recomendada para este pedido.
- Dividendos como movimento de investimento com crédito na conta: recomendada. O mesmo registro aparece no ativo e no extrato financeiro.
- Gerar um segundo lançamento independente para cada dividendo: exige reconciliação de edição/exclusão e pode duplicar receitas. Não recomendada.

As telas seguem o padrão Cobalto existente como proposta. O usuário pode fornecer um protótipo antes da implementação das telas novas.

## 1. Correções confirmadas

### Gráficos de investimentos

`InvestLineChart` e a legenda de `InvestmentsScreen` usam `t.size.ring` como espessura. Esse token vale 112 px e representa o diâmetro de um anel de progresso. Isso estoura gráficos de 150 px e marcadores de 7 px com dados normais.

Criar um token semântico de traço de gráfico, de 2 px, e utilizá-lo nas linhas, bordas dos pontos e legendas afetadas. Preservar o diâmetro dos anéis e a geometria existente. Não atribuir o defeito a SVG/Reanimated sem evidência.

### Rodapé dos planos

O rodapé de criação/edição contém resumo e botão, ocupando pelo menos 178 px. `Screen` reserva apenas 120 px no fim da rolagem. Medir a altura real do rodapé e usá-la na reserva de espaço; recalcular quando texto, largura ou aviso mudarem. Manter a área dos últimos campos acessível em 360 dp e nos dois temas.

A investigação identificou sobreposição de layout, não comprovou fechamento do app. Se o usuário relatar um erro de execução, capturar e tratar esse erro também.

### Chat

O rodapé atual é deslocado por `KeyboardStickyView`, mas a conversa mantém a altura anterior. A correção precisa ajustar a área disponível, em vez de apenas deslocar a barra.

Usar uma estrutura própria de conversa: área segura, cabeçalho fixo, lista de mensagens com `flex: 1` e barra de composição em fluxo normal. No nativo, o `KeyboardAvoidingView` da biblioteca já instalada reduz a área disponível considerando a posição real na janela. A rolagem fica somente nas mensagens, não no cabeçalho ou na tela inteira. A barra continua ocupando a largura entre os botões e permanece visível ao abrir/fechar o teclado. Preservar anexos, ditado, envio e parada. No web, preservar a adaptação à área visível.

## 2. Caixinhas e reserva de emergência

### Experiência proposta

Em Finanças, uma entrada `Caixinhas e reserva` abre a lista das reservas. Cada uma mostra nome, saldo confirmado, taxa anual configurada e estimativa de rendimento separada do saldo.

Esboço:

```text
Finanças → Caixinhas e reserva
  Reserva de emergência
  Saldo confirmado                 R$ ...
  Taxa anual                       ...% a.a.
  Estimativa para próximos 12 meses R$ ...
  [Guardar dinheiro] [Resgatar]
  [Registrar rendimento] [Editar]
  [Criar caixinha]
```

Criar caixinha pede nome e taxa opcional. Guardar e resgatar pedem conta de origem/destino, valor e data, reutilizando a gravação de transferência existente. Cartão de crédito não pode ser origem/destino. Transferências não contam como receita/despesa. A reserva aparece uma vez no patrimônio e fica identificada separadamente do dinheiro disponível para uso.

Não movimentar dinheiro em instituições financeiras: estes são registros do organizador financeiro, como as transferências já existentes no app.

### Rendimento — decisão pendente

Proposta inicial: taxa fixa efetiva ao ano, opcional, informada pelo usuário. Mostrar uma projeção bruta para os próximos 12 meses sobre o saldo confirmado atual, mantendo esse saldo sem novas entradas/saídas. Por exemplo, saldo de R$ 1.000 a 12% a.a. mostra R$ 120 estimados para os próximos 12 meses. Esta é uma simulação futura, não um total de juros acumulados ou pendentes.

Mudar a taxa recalcula apenas a simulação futura; não recalcula receitas passadas e não exige histórico de taxas com vigência nesta primeira versão. `Registrar rendimento` grava o valor realmente recebido na data informada como receita da caixinha. Não liquida períodos de estimativa nem gera outro crédito automático. Depois de um aporte, resgate ou rendimento confirmado, a simulação usa o novo saldo. Não projetar impostos, garantias de rentabilidade ou entradas/saídas futuras.

Foi perguntado se o usuário prefere taxa fixa, percentual do CDI ou ambas. CDI requer definir origem e atualização da taxa; não substituir CDI por uma constante apresentada como taxa atual. Esta escolha deve ser resolvida antes do plano de implementação desta parte.

### Dados

Representar a reserva por uma conta financeira existente de tipo poupança, identificada por metadados explícitos de reserva e taxa anual, adicionados com padrões compatíveis com contas antigas. Não inferir que toda conta de poupança é caixinha. Validar taxa finita e não negativa. Transferências e confirmações de rendimento usam o repositório de Finanças. Arquivar uma caixinha com saldo pede antes resgatar/transferir o valor, preservando histórico.

## 3. Dividendos integrados

### Experiência

No detalhe de um ativo, ação `Registrar dividendo` pede valor recebido, data, conta de recebimento e observação opcional. Ao salvar, o valor passa a aparecer no histórico do ativo, no extrato da conta e nas receitas do mês. Um atalho de Finanças pode selecionar o ativo para abrir o mesmo formulário.

### Uma fonte de verdade

Reutilizar o movimento `income`, distinguindo rendimento mantido no ativo (sem conta) de recebimento em dinheiro (com conta). Dividendos recebidos exigem valor positivo e conta financeira válida, sem quantidade de cotas.

- Recebimento em conta não aumenta cotas nem o valor de mercado do ativo.
- Entra no resultado/rendimento do investimento e no caixa da conta exatamente uma vez.
- Para ativos manuais, rendimento mantido aplicado aumenta o valor do ativo; dividendo pago em conta não aumenta esse valor, mas entra no resultado total.
- Ampliar as projeções `AccountFlow`, extrato e resumo mensal para reconhecer recebimentos de investimento como receita. Aportes e resgates continuam sendo movimentações patrimoniais, fora da receita/despesa.
- Editar ou excluir o dividendo recalcula os dois módulos a partir do mesmo movimento. A navegação do extrato leva ao registro do ativo.
- Encerrar um ativo mantém os dividendos históricos. Excluir o ativo inteiro continua excluindo seus movimentos como na operação atual, mas a confirmação deve explicitar o efeito sobre os recebimentos e saldos; desfazer restaura o conjunto. Não apresentar exclusão total como simples arquivamento.
- Preservar o comportamento de movimentos antigos sem conta, inclusive ajustes negativos de rendimento interno.
- Ajustar a validação do domínio e o CHECK do banco que hoje proíbem `account_id` em `income`. A permissão de dono/MFA permanece a mesma.

Não criar um lançamento de receita independente sem vínculo nem reinvestir o dividendo automaticamente. Reinvestimento posterior é um aporte registrado pelo usuário.

## 4. Plano de leitura personalizado por sequência

Adicionar a alternativa `Sequência de trechos` à criação de planos, preservando os modelos e planos por grupos existentes.

```text
Meu plano
  1. Mateus 1 → Marcos 3       [↑] [↓] [Remover]
  2. Gênesis 1 → Êxodo 5       [↑] [↓] [Remover]
  [Adicionar trecho]
  Dias de leitura / dias da semana / início / lembrete
  Resumo e [Criar plano]
```

Cada trecho tem livro/capítulo inicial e final, inclusivos. Dentro do trecho, seguir a ordem bíblica. Entre trechos, preservar a ordem da lista e permitir subir/descer. O exemplo do usuário expande para exatamente 86 capítulos: Mateus inteiro, Marcos 1–3, Gênesis inteiro, Êxodo 1–5.

### Validação e progresso

- Validar livros reais, limites de capítulos, começo anterior ou igual ao fim e lista não vazia.
- Não reordenar automaticamente os trechos nem os deduplicar silenciosamente.
- Proposta: recusar sobreposição de capítulos com mensagem específica, porque o progresso atual é guardado por capítulo e não por ocorrência. Repetição independente exigiria outro modelo de progresso.
- Duração pode começar em 1 dia e nunca superar o número de capítulos. Evitar dias vazios contados como concluídos.
- Quando um dia atravessa a mudança de sequência, mostrar os trechos separados, por exemplo `Marcos 3 + Gênesis 1`, sem criar um intervalo bíblico invertido.
- Reutilizar cronograma, dias da semana, pausas, lembretes e leitor existentes.
- Fonte do plano com progresso permanece fixa na edição, como hoje; criar/reiniciar com cópia deve preservar a sequência original.

### Persistência

Adicionar `ranges` JSON opcional aos planos e um único expansor de fonte. Planos antigos ou linhas locais com coluna inicialmente nula continuam usando `groups`. Ajustar validações do domínio, codec JSON local e CHECK de origem no banco para aceitar grupos ou trechos. Reiniciar um plano deve copiar sua fonte completa. Não alterar o texto bíblico.

## 5. Implementação e verificação

Dividir em etapas revisáveis: correções de layout/gráficos; caixinhas; dividendos; planos personalizados; integração e release. Usar TDD nas regras de dinheiro, sequência e persistência, com revisões independentes.

Testes de aceitação:

1. Gráficos com séries vazias, constantes e variadas usam traços finos e não invadem legendas ou marcadores.
2. Rodapé dos planos considera altura real, avisos e texto grande; último campo continua acessível.
3. Chat vazio e com histórico, teclado aberto/fechado, ditado e anexos: cabeçalho e barra fixos; somente mensagens rolam.
4. Transferir R$ 100 da conta para a reserva reduz uma e aumenta a outra; patrimônio não muda e despesa não aumenta. Resgate faz o inverso. Histórico e tentativas repetidas não duplicam movimentos.
5. Projeção dos próximos 12 meses não vira saldo real. Taxa zero gera estimativa zero; mudar taxa preserva receitas passadas; depósitos, resgates e rendimentos reais atualizam somente a base da próxima simulação. Valores e datas inválidos são recusados.
6. Dividendo de R$ 10 aparece uma vez na receita e na conta, soma R$ 10 ao resultado do investimento e não muda cotas. Edição, exclusão e restauração mantêm os dois módulos coerentes.
7. A sequência exata de 86 capítulos sobrevive ao salvamento, sync, reinício e leitura; ordem fora do cânon entre trechos é preservada. Rejeitar limites impossíveis e sobreposição.
8. Planos, contas e investimentos antigos continuam funcionando após migração, inclusive durante o período em que novas colunas chegam nulas pelo sync.

Executar lint, tipos, testes dos pacotes, testes de migração e build web. Conferir claro/escuro e 360 dp em Android e web. Sem aparelho/navegador autenticado disponível, declarar a limitação em vez de afirmar validação visual.

Migrações são aditivas e versionadas. Fazer backup e verificar o destino GLIFE antes de publicação. Se for necessária alteração na configuração PowerSync, apresentar o diff e obter o consentimento exigido pelo projeto. Gerar um APK novo após a conclusão; não alterar credenciais Pluggy nesta tarefa.
