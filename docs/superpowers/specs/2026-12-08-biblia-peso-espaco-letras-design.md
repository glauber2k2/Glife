# Bíblia: peso da letra e espaço entre letras na folha Aa (design curto)

- **Intenção:** quem lê ajusta a letra do texto bíblico da mais fina à mais forte e o espaço entre as letras,
  no mesmo estilo da folha "Leitura" (Aa) que já existe.
- **Escopo:** só o texto dos versículos no leitor. Número do versículo, títulos e o resto do app não mudam.
- **Peso:** `SegmentedControl` em bloco (como "Espaço entre as linhas") com Fina · Leve · Normal · Média · Forte
  = Outfit 200 · 300 · 400 · 500 · 600; cada rótulo aparece no próprio peso. Padrão Normal (400, o texto de hoje).
  Carrega a Outfit 300 (Light), que faltava. Peso via `fontFamily` (no Android `fontWeight` não serve com fonte própria).
- **Espaço entre letras:** passo a passo igual ao do tamanho (− · N% · +), faixa já existente −2% a 10%, passo 1, padrão 0.
- **Guardado:** no aparelho, com os demais ajustes (`glife.bible.reading`); valor inválido volta ao padrão; "Restaurar
  padrão" zera os dois.
- **Abordagens consideradas:** (a) escala 200–600 com uma fonte nova — escolhida: cobre fina a forte sem pesar o app;
  (b) 100–700 com três fontes novas — mais extremos, mais peso no pacote e o 100 é ilegível em tela pequena;
  (c) slider contínuo — sem pesos intermediários reais na fonte, não combina com o resto da folha.
- **Fica para quem constrói:** nomes de tokens, ordem exata das linhas (peso logo após o tamanho, letras em seguida).
