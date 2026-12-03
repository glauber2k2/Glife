# Avisos com a descrição completa e limpa (design curto, aprovado em 2026-12-03)

**Intenção:** o aviso de lembrete ou refeição no aparelho cortava a descrição. O usuário quer ler tudo pelo próprio
aviso, como no WhatsApp: o aviso do topo já aberto com várias linhas, os outros expansíveis; se o texto passar de um
limite aceitável, toca e abre o item no app. O texto deve aparecer "bonitinho", sem as marcas do markdown.

**Causa:** `agendaNotices` e `dietNotices` mandavam só `notes/description.split('\n')[0]`. O expo-notifications já usa
`BigTextStyle` no Android (o texto todo aparece ao expandir), então não havia o que expandir com uma linha só.

**Abordagens consideradas**
- *Escolhida:* corpo do aviso = `noticeText(markdown)` (`@glife/domain/notifications`): texto puro, várias linhas.
  - Títulos, citações, negrito/itálico/riscado/marca-texto/sublinhado e código perdem as marcas (o conteúdo fica).
  - Listas viram `• item`; tarefas viram `☐ item` / `☑ item`; listas numeradas ficam como estão; recuo é mantido.
  - `[[Nota]]` → `Nota`; `[[alvo|apelido]]` → `apelido`; `[[Jo 3:16]]` → `Jo 3:16`; link para entidade sem apelido
    e embutidos (`![[…]]`, imagens) somem; `[texto](url)` → `texto`. Linhas de separação (`---`) somem.
  - Fins de linha normalizados, espaços no fim das linhas e linhas em branco repetidas removidos; corte em 1.000
    caracteres com "…". O Android expande o aviso do topo sozinho; tocar abre o lembrete ou a dieta.
- *Descartada (por ora):* negrito/itálico de verdade no aviso. O expo-notifications só passa texto puro; exigiria
  patch nativo (HTML → `Spanned`) e cuidar do iOS. Pode vir depois.
- *Descartada:* estilo nativo próprio. O expo já entrega o estilo expansível.

**Fora do escopo:** avisos de evento e de leitura da Bíblia (sem descrição longa) e a central de notificações do app.
**Testes:** `noticeText` (cada marca acima, código preservado, quebras e limite) e os corpos de `agendaNotices`/`dietNotices`.
