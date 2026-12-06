# Status: 2026-12-06
- Tarefa atual: Bíblia no protótipo de 06/12 + /ia com contexto; versão 0.17.0
- Branch: main (telas-guiadas juntada com a main de 04/12; na Bíblia ficou a versão de 06/12)
- Feito: Bíblia, /ia, grifo laranja, Glife no centro da barra (Início · Agenda · Glife · Notas · Bíblia); lint, tipos e testes aprovados
- Falta: aplicar a migração `20261209000001_biblia_grifo_laranja.sql` no hospedado (`pnpm sb db push --remote --yes`); instalar o APK 0.17.0 e conferir no aparelho e no web (Chrome com sessão)
- Atenção (riscos/decisões): sem a migração o banco recusa o grifo laranja; "Dividir por tempo" e lembretes de leitura reais não existem no domínio; título de perícope não há na fonte; web mantém o + Criar ao lado do Glife no topo
- Último commit: ver git log -1
