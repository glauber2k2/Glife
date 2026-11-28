# Glife IA Central (botão do mascote, balão e voz no aparelho) — 28/11/2026

Protótipo aprovado pelo usuário em 28/11: `docs/prototipos/glife-ia-central/glife-ia-central-v1.html` (versão 4).

## Comportamento

- **Toque** no mascote (centro da barra): abre a conversa `/ia` (o compositor rápido sai).
- **Segurar 250 ms**: começa a ouvir. Botão vira círculo, cresce 8%, ondas pulsam; balão acima mostra a transcrição.
  **Soltar** envia o pedido sem sair da tela.
- **Segurar e arrastar 52 px para cima**: trava. O trilho (cápsula 40×70, 30 px acima do botão) enche conforme o
  dedo sobe, o arco do cadeado fecha aos poucos, o mascote olha para cima e o botão sobe no máximo 16 px. Ao travar:
  vibração, faíscas, o cadeado voa até o canto do botão (selo). O balão ganha Cancelar e Enviar.
- **Resposta no balão**: o Glife "digita" (mascote com olhos e corpo animados) e a resposta aparece resumida (até
  5 linhas). Pedido que muda dados mostra o "Confirmar?" no balão; ação feita mostra "Desfazer". Botão expandir abre
  `/ia` com a conversa. Resposta some em 12 s (ação feita em 6 s); toque fora fecha. A conversa continua na raiz.
- **Conversa `/ia`**: mensagens do Glife com o mascote ao lado, que anima enquanto ele digita; microfone no campo
  quando está vazio.
- Web largo (barra no topo): o trilho e o balão abrem para baixo e o arraste para travar é para baixo.

## Voz ("da maneira mais eficiente", S23 Ultra e Tab S10 FE)

- Android com reconhecimento no aparelho e o pacote pt-BR instalado no serviço do Google (`com.google.android.as`):
  `requiresOnDeviceRecognition` (sem rede, mais rápido, áudio não sai do aparelho).
- Sem o pacote: usa o serviço online e pede o download do modelo pt-BR uma vez por execução (Android 14+ baixa em
  segundo plano).
- Se o modo no aparelho falhar antes de começar (`language-not-supported`, `service-not-allowed`), tenta de novo
  online na mesma sessão e não usa mais o modo no aparelho até reabrir o app.

## Fora do escopo

Resumo da resposta pelo modelo (o balão corta em 5 linhas e o expandir mostra tudo).
