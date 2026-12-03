# Status: 2026-12-03
- Tarefa atual: avisos de lembrete e refeição com a descrição completa, em texto limpo (sem markdown) e expansível
- Branch: telas-guiadas; sem push
- Feito: `noticeText` em `@glife/domain/notifications` (listas •, tarefas ☐/☑, links pelo nome, corte em 1.000 com "…"); usado em `agendaNotices` e `dietNotices`; lint/tipos e 2196 testes aprovados
- Falta: gerar APK novo e conferir no Android físico (aviso do topo expandido, demais expansíveis); itens de PENDENCIAS.md
- Atenção (riscos/decisões): negrito/itálico de verdade no aviso exigiria patch nativo do expo-notifications (descartado por ora); spec em docs/superpowers/specs/2026-12-03-avisos-descricao-completa-design.md
- Último commit: ver git log -1
