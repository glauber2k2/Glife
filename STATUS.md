# Status: 2026-12-01
- Tarefa atual: BKJ/NVI instaláveis para leitura e busca offline; reabertura sem rede corrigida; APK 0.14.3 entregue
- Branch: biblia-nativa, integração local em telas-guiadas por fast-forward, sem push; worktree .worktrees/biblia-nativa preservada
- Feito: download localOnly com pausa/retomada e publicação completa; sessão MFA persistida preservada em falha de rede; cache inconclusivo bloqueia sem apagar; saída real aguarda limpeza; bloqueio e reconexão reiniciam com a sessão; revisão sem bloqueios; lint/tipos, 1934 testes, export web e assembleRelease passaram
- Falta: conferir visualmente e concluir download inicial de cada tradução no celular; nenhum aparelho ADB conectado; pendências antigas de telas guiadas/webhook permanecem
- Atenção (riscos/decisões): internet apenas para baixar inicialmente; nenhum texto integral no APK/build ou sync; políticas remotas intactas; logout limpa dados locais; barreira de troca no processo ativo, sem novo protocolo de proprietário persistente entre reinícios
- Último commit: fix(auth): preserva sessão e dados na reabertura offline (commit desta entrega; consultar git log -1); base 1a402b4
