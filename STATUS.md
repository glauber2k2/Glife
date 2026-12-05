# Status: 2026-12-04
- Tarefa atual: Bíblia fiel ao protótipo "Glife — Bíblia" (9 telas, folhas, menus, animações e carregamento instantâneo)
- Branch: biblia-prototipo (worktree `.worktrees/biblia-prototipo`, sobre `main` 18f93a7)
- Feito: cache síncrono + LRU de livros + pré-carregamento + aquecimento ocioso do índice; leitor no Screen padrão com Capítulos, Leitura (Aa), barra do trecho e Ligar a…; Raiz com Glife vivo, Plano de hoje e Mais na Bíblia; Livros em 5 seções; Buscar; Marcações; porta `GlifeChatPort` e folha Glife viva com 5 estados; Planos, Detalhe (com recomeçar atômico + Desfazer), Novo/Editar plano e Traduções; lint, typecheck, 2300 testes e build web verdes
- Falta: conferência visual no Chrome logado (360 e 390 px, claro/escuro), conferência no Android e APK novo (pedir ok); migração opcional de `orange` + `bible_plans.balance` (só com ok do dono); itens de PENDENCIAS.md
- Atenção (riscos/decisões): barra de abas mantida exatamente como na `main` (Início·Agenda·+·Notas·Bíblia); cor `orange` e "Dividir por tempo" mantidos escondidos até aprovação da migração no banco hospedado; sem alteração em RLS/permissões
- Último commit: ver git log -1
