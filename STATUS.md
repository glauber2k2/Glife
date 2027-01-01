# Status: 2027-01-01
- Tarefa atual: módulo Senhas, etapa 2 (cofre) construída e testada; esperando o ok do dono para ir ao ar
- Branch: main (commits locais, sem push)
- Feito: cofre completo (criar, abrir, kit, digital, itens, versões, lixeira, gerador, backup e página `tools/abrir-cofre`), política de segurança do site
- Falta: com ok do dono, nesta ordem: migração `20261231000002_cofre.sql`, `sync-streams.yaml`, APK e site. Depois, etapa 3 (importar do Samsung Pass)
- Versão: 0.27.1 (versionCode 50); o cofre e a tela Servidores entram na próxima
- Atenção (riscos/decisões): publicar o app antes da migração deixaria o cofre sem servidor. Com as animações do Android desligadas, a navegação fica em branco (defeito antigo). O mascote da barra redesenha sem parar mesmo coberto (gasta bateria, antigo)
- Último commit: fix(senhas): backup sozinho nunca grava vazio, troca de kit com resposta perdida e força mais honesta (aa68522)
