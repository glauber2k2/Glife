# Status: 2026-12-01
- Tarefa atual: BKJ Fiel 1611 e NVI em português no leitor nativo, APK 0.14.2 concluído
- Branch: biblia-nativa integrada localmente em telas-guiadas, sem push; worktree mantido em .worktrees/biblia-nativa
- Feito: seleção e leitura por capítulo, busca online sem indexação integral, numeração preservada, cancelamento e retry; prévias não misturam traduções nem baixam todos os registros; revisão independente corrigida; lint/tipos e 1898 testes verdes no checkout integrado; web e Android passaram
- Falta: instalar e conferir visualmente em Android claro/escuro e 360 dp; nenhum aparelho conectado; pendências antigas das telas guiadas e webhook permanecem
- Atenção (riscos/decisões): BKJ/NVI dependem de internet e fontes externas, sem texto integral embutido; nenhuma alteração de servidor; APK/ZIP 0.14.2 (código 26) em Desktop/Glauber, assinatura igual à 0.14.1 e hashes conferidos; cache local de tipos Expo regenerado
- Último commit: baa95df
