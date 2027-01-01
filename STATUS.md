# Status: 2027-01-01
- Tarefa atual: módulo Senhas, etapa 3 (importar e exportar) e nova tela de criar senha, prontas no código e fora do APK 0.28.0
- Branch: main (commits locais, sem push)
- Feito: migração `20261231000002_cofre.sql` aplicada e `sync-streams.yaml` publicado em 01/01/2027; cofre completo (criar, abrir, kit, digital, itens, versões, lixeira, gerador, backup e página `tools/abrir-cofre`), política de segurança do site
- Falta: dono criar o cofre no 0.28.0 (o servidor recusava até 01/01/2027; `20270101000001` aplicada, sem APK novo); com ok dele, publicar o site. Gerar o próximo APK (com ok) e testar no celular: importar o `.spass` real e exportar para um arquivo. Depois, etapa 4 (preenchimento)
- Versão: 0.28.0 (versionCode 51), APK na pasta Glauber e no Drive do dono em 01/01/2027; site ainda na versão anterior
- Atenção (riscos/decisões): Com as animações do Android desligadas, a navegação fica em branco (defeito antigo). O mascote da barra redesenha sem parar mesmo coberto (gasta bateria, antigo)
- Último commit: feat(senhas): importar e exportar senhas
