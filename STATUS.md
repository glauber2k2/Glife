# Status: 2027-01-01
- Tarefa atual: módulo Senhas, etapa 2 (cofre) construída e testada; tabelas e sincronização já em produção
- Branch: main (commits locais, sem push)
- Feito: migração `20261231000002_cofre.sql` aplicada e `sync-streams.yaml` publicado em 01/01/2027; cofre completo (criar, abrir, kit, digital, itens, versões, lixeira, gerador, backup e página `tools/abrir-cofre`), política de segurança do site
- Falta: com ok do dono, nesta ordem: APK e site. Depois, etapa 3 (importar do Samsung Pass)
- Versão: 0.27.1 (versionCode 50); o cofre e a tela Servidores entram na próxima
- Atenção (riscos/decisões): Com as animações do Android desligadas, a navegação fica em branco (defeito antigo). O mascote da barra redesenha sem parar mesmo coberto (gasta bateria, antigo)
- Último commit: docs(senhas): migração do cofre aplicada (5e44bf0)
