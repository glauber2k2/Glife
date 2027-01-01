# Status: 2027-01-01
- Tarefa atual: módulo Senhas, etapa 3 (importar e exportar) e nova tela de criar senha, no APK 0.29.0
- Branch: main (commits locais, sem push)
- Feito: migração `20261231000002_cofre.sql` aplicada e `sync-streams.yaml` publicado em 01/01/2027; cofre completo (criar, abrir, kit, digital, itens, versões, lixeira, gerador, backup e página `tools/abrir-cofre`), política de segurança do site
- Falta: dono criar o cofre (o servidor recusava até 01/01/2027; `20270101000001` aplicada, sem APK novo); com ok dele, publicar o site. Dono testar o 0.29.0 no celular: importar o `.spass` real e exportar para um arquivo. Depois, etapa 4 (preenchimento)
- Versão: 0.29.0 (versionCode 52), APK na pasta Glauber e no Drive do dono em 01/01/2027; site ainda na versão anterior
- Atenção (riscos/decisões): Com as animações do Android desligadas, a navegação fica em branco (defeito antigo). O mascote da barra redesenha sem parar mesmo coberto (gasta bateria, antigo)
- Último commit: docs(release): 0.29.0 no APK
