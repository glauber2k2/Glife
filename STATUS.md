# Status: 2026-12-19
- Tarefa atual: editor de notas em texto rico (TipTap) no lugar do CodeMirror — concluída (design docs/superpowers/specs/2026-12-19-editor-notas-rich-text-design.md)
- Branch: main
- Feito: corpo da nota em TipTap (cursor sem marcações escondidas); markdown continua em body_md (conversão em @glife/domain/notes, testada com textos aleatórios); "Markdown integral" virou campo de texto; @codemirror removido
- Falta: (usuário) testar no aparelho no próximo APK: digitar, formatar, listas, links [[ e apagar o chip com o teclado do Android
- Atenção (riscos/decisões): sem escape de markdown (texto `**x**` colado de uma vez vira negrito ao reabrir); citação normaliza `>x` → `> x` ao editar
- Último commit: ec87d81 feat(notas): editor de texto rico (TipTap)
