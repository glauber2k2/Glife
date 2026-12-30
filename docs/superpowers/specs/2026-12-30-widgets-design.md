# Widgets da tela inicial (Android)

Protótipo aprovado em 30/12/2026 (canvas "Glife: widgets da tela inicial"), com dois ajustes do dono do projeto: de
Finanças ficam só os Investimentos, e o calendário ganha a versão 4 × 2.

## Para quê

Ver o dia e registrar sem abrir o app. Toque curto resolve; o resto abre a tela certa.

## Widgets

| Grupo | Widgets |
|---|---|
| Dia | Seu dia 4×3 e 4×2, Próximo 2×2 e 4×1, Mês 2×2 e 4×2 |
| Registrar | Capturar 4×1, Atalhos 4×1 (Nota, Lembrete, Compra, Foto), Falar 2×2, Entrada 2×2 |
| Bíblia | Versículo do dia 4×2, Continuar lendo 2×2, Plano 2×2 e 4×1 |
| Compras e dieta | Lista de compras 4×2 e 4×1, Próxima refeição 2×2, Dieta de hoje 2×2 |
| Investimentos | 2×2 e 4×1 |
| Memória | Notas recentes 4×2, Nota fixada 2×2, Álbum 2×2 |

Estados próprios: dia livre, lista concluída, leitura feita, vazio (com convite para criar) e sem sessão.

## Fora

Outros números de Finanças; iOS; widgets na web; escrever texto dentro do widget (o Android não permite).

## Abordagens

1. **`react-native-android-widget` (escolhida).** O desenho é feito em TypeScript, com os tokens do app, e vira imagem.
   Usa as fontes do Glife, os dois temas e áreas de toque por item. Custo: uma dependência nativa.
2. Módulo Kotlin com RemoteViews. Sem dependência, mas RemoteViews não aceita as fontes nem os desenhos do Glife, e
   cada widget teria layout em XML com cores repetidas fora dos tokens.
3. Módulo Kotlin com Glance. Mesmo limite das fontes e mais uma pilha (Compose) no projeto.

## Como funciona

- **Retrato.** Cada feature monta a sua fatia (`use…Widgets`), só com o que aparece no widget. `today/WidgetsSync` junta
  as fatias e grava um retrato no aparelho. O widget desenha a partir dele, com o app fechado e sem internet. Fatias que
  mudam com o relógio levam dias à frente (agenda 14 dias, versículos 31, plano 14).
- **Ação.** O toque grava a intenção numa fila durável e muda o retrato na hora. O `WidgetsSync` aplica a fila no banco
  quando o app está vivo ou ao abrir. Cada intenção é idempotente e guarda o dono; a de outra conta é descartada.
- **Relógio.** O Android redesenha a cada 30 min (mínimo do sistema). Por isso o Próximo diz "em até 1 h", e não
  "em 45 min": um número exato ficaria velho na tela.
- **Tamanho.** O desenho é feito na medida do protótipo e escala com o espaço que a tela inicial dá.
- **Escolha.** Nota fixada e Álbum começam pela nota fixada mais recente e pelo álbum da foto mais nova. "Mostrar no
  widget", no menu da nota e no do álbum, troca a escolha. Não há tela nova.

## Segurança

- Retrato só com sessão aal2. Ao sair da conta, retrato, fila, escolhas e desenhos são apagados junto com o banco local.
- Valor em reais começa escondido e só aparece com toque no olho; a porcentagem fica à vista.
- O bloqueio do app não cobre a tela inicial: quem põe o widget escolhe mostrar aquele conteúdo.
- "Falar" abre o microfone só com a chave sorteada no aparelho; um link de fora (`glife://ia?voz=…`) não liga nada.
- Os endereços dos widgets são montados pelo app e só com ids conhecidos.
