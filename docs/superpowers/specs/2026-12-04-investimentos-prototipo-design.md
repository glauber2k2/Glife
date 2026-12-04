# Investimentos pelo protótipo "Glife — Investimentos"

**Por quê:** a tela demorava a mostrar o gráfico (o histórico era baixado a cada abertura) e misturava muita coisa.

**Telas:** Investimentos (saldo, Aportar/Resgatar, rentabilidade × CDI, distribuição, ativos, vencimentos) e detalhe do ativo em uma rolagem só. Metas, ranking, leitura dos números, estatísticas e notas continuam, a um toque.

**Carregamento:** histórico, CDI e ranking ficam no aparelho (`market_cache`, tabela local apagada ao sair). A tela abre com o que está guardado; o que venceu é buscado por trás, ao abrir o app, ao reconectar e ao focar a tela.

**Abordagens:** (1) cache só em memória: continua lento a cada abertura; (2) cache no banco local: escolhida; (3) guardar no servidor: mais partes para manter, sem ganho para um usuário.

**Dados novos (opcionais, só ativos manuais):** vencimento, taxa e liquidez. Datas futuras de proventos não existem nas fontes gratuitas; "Próximos vencimentos" mostra só vencimentos.

**CDI:** Banco Central (SGS, série 12), direto do app, no máximo 10 anos por consulta.

**Antes de usar esta versão:** aplicar a migração `20261208000001_investimentos_prazos.sql` no banco hospedado. Sem ela, o envio de um ativo com esses campos é recusado e descartado.
