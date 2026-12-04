# Status: 2026-12-04
- Tarefa atual: redesign "layout padrão" (protótipo do artifact Main/Anatomia): cabeçalhos, abas, Criar, Início, Agenda, Notas, Bíblia
- Branch: claude/asset-investment-ui-prototype-lzitmp (PR 10), já com a main (investimentos) incorporada
- Feito: Screen com cabeçalho fixo (raiz/detalhe/criação), faixa de ferramentas, esmaecido no fim; abas Início·Agenda·+·Notas·Bíblia; folha Criar; menu (…); Início novo; Agenda com dias na faixa; Notas em grade com Recentes/Fixadas/Pastas; Bíblia com Continuar lendo e versículo do dia; Finanças como detalhe; formulários com CreateHeader
- Falta: conferir no Android físico; levar o mesmo cabeçalho às telas internas restantes (Dieta, Caixa de entrada, IA, Ajustes); "Ordenar" das notas (hoje é o menu …); dica da IA na Agenda; gerar APK novo (pedir ok; o 0.15.0 é anterior); itens de PENDENCIAS.md
- Atenção (riscos/decisões): esmaecido em gradiente (o protótipo pede, apesar do "sem gradientes"); Galeria fora (módulo não existe); Lixeira/Ajustes no bloco Sistema do Início; troca de semana da Agenda por arrasto na faixa; blocos antigos do Today e GlifeAiButton seguem exportados sem uso; investimentos usam a moldura fixa do Screen; migração `20261208000001_investimentos_prazos.sql` já aplicada no banco hospedado
- Último commit: ver git log -1
