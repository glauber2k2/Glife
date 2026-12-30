# Status: 2026-12-30
- Tarefa atual: Fase 5, etapa 2 da galeria: código pronto na `main` local, sem publicar
- Branch: main
- Feito: álbuns, seleção, busca, legenda, foto inteira, enviar/baixar (módulo `photo-export`), lixeira de 30 dias; revisão independente corrigida; suíte 2955 verde
- Falta: ok do dono para subir (publica o site) e, à parte, para gerar o APK (módulo nativo novo); testar no Android
- Versão: 0.24.0 (versionCode 45) publicada; a próxima leva a etapa 2
- Atenção (riscos/decisões): nada da etapa 2 foi testado no Android; a limpeza de 30 dias das NOTAS ainda roda antes da sincronização e pode apagar nota restaurada em outro aparelho (`NotesData.tsx`; a galeria já usa `syncedAfter`)
- Último commit: docs(galeria): etapa 2 pronta (este)
