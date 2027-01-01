# Status: 2027-01-01
- Tarefa atual: módulo Senhas, etapa 2 (cofre) no APK 0.28.0; tabelas e sincronização já em produção
- Branch: main (commits locais, sem push)
- Feito: migração `20261231000002_cofre.sql` aplicada e `sync-streams.yaml` publicado em 01/01/2027; cofre completo (criar, abrir, kit, digital, itens, versões, lixeira, gerador, backup e página `tools/abrir-cofre`), política de segurança do site
- Falta: dono criar o cofre no 0.28.0 (o servidor recusava até 01/01/2027; `20270101000001` aplicada, sem APK novo); com ok dele, publicar o site. Depois, etapa 3 (importar do Samsung Pass)
- Versão: 0.28.0 (versionCode 51), APK na pasta Glauber e no Drive do dono em 01/01/2027; site ainda na versão anterior
- Atenção (riscos/decisões): Com as animações do Android desligadas, a navegação fica em branco (defeito antigo). O mascote da barra redesenha sem parar mesmo coberto (gasta bateria, antigo)
- Último commit: fix(senhas): aviso de recusa do servidor
