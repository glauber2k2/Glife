# Status: 2026-12-31
- Tarefa atual: módulo Senhas, etapa 1 (provas no aparelho): app de teste entregue, esperando o resultado do dono
- Branch: main
- Feito: antipausa no ar e ligada (migração `20261231000001_antipausa.sql`, Worker `apps/vigia`, Ajustes › Servidores); app descartável em `../glife-provas`, testado no emulador
- Falta: resultado das três provas no aparelho do dono; depois plano da etapa 2 (cofre); conferir a primeira rodada agendada do vigia. (usuário) testar o APK 0.27.1
- Versão: 0.27.1 (versionCode 50); a tela Servidores entra na próxima versão
- Atenção (riscos/decisões): backup do banco em `../backups`; falta provar que a conexão curta do vigia conta como uso no PowerSync (o painel mostra em alguns dias). O Android pode pedir preenchimento mesmo em campo marcado como "não preencher": o serviço tem que recusar as telas do próprio cofre
- Último commit: docs(antipausa): vigia ligado (a8dd63b)
