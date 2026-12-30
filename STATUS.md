# Status: 2026-12-30
- Tarefa atual: Fase 5, etapa 2 da galeria: publicada no site; APK 0.25.0 gerado
- Branch: main
- Feito: álbuns, seleção, busca, legenda, foto inteira, enviar/baixar (módulo `photo-export`), lixeira de 30 dias; revisão independente corrigida; suíte 2955 verde
- Falta: (usuário) instalar o APK 0.25.0 e testar no Android (roteiro no `PENDENCIAS.md`)
- Versão: 0.25.0 (versionCode 46), APK na pasta Glauber
- Atenção (riscos/decisões): nada da etapa 2 foi testado no Android; a limpeza de 30 dias das NOTAS ainda roda antes da sincronização e pode apagar nota restaurada em outro aparelho (`NotesData.tsx`; a galeria já usa `syncedAfter`)
- Último commit: docs(status): 0.25.0 publicada (este)
