// Widgets da tela inicial do Android: nome, rótulo, tamanho e prévia de cada um. O nome vira a classe do receptor e é o
// mesmo de `src/shared/widgets/names.ts` (há teste): mudar um nome tira da tela inicial o widget já colocado.
const { default: withAndroidWidgets } = require('react-native-android-widget/app.plugin');

const FONTS = [
  '../../node_modules/@expo-google-fonts/outfit/400Regular/Outfit_400Regular.ttf',
  '../../node_modules/@expo-google-fonts/outfit/500Medium/Outfit_500Medium.ttf',
  '../../node_modules/@expo-google-fonts/outfit/600SemiBold/Outfit_600SemiBold.ttf',
  '../../node_modules/@expo-google-fonts/literata/400Regular/Literata_400Regular.ttf',
];

/** [nome, colunas, linhas, rótulo, descrição] */
const WIDGETS = [
  ['SeuDiaGrande', 4, 3, 'Seu dia', 'O que ainda vem hoje. Conclua lembretes sem abrir o app.'],
  ['SeuDia', 4, 2, 'Seu dia, compacto', 'Os próximos dois itens do dia.'],
  ['Proximo', 2, 2, 'Próximo', 'O próximo compromisso ou lembrete.'],
  ['ProximoLinha', 4, 1, 'Próximo em uma linha', 'O próximo compromisso ou lembrete.'],
  ['MesLargo', 4, 2, 'Calendário e próximos', 'O mês e o que vem a seguir. Toque num dia para abrir.'],
  ['Mes', 2, 2, 'Calendário', 'O mês, com os dias que têm evento.'],
  ['Capturar', 4, 1, 'Capturar', 'Escreva ou fale o que não pode esquecer.'],
  ['Atalhos', 4, 1, 'Atalhos', 'Nota, lembrete, compra e foto em um toque.'],
  ['Falar', 2, 2, 'Falar com o Glife', 'Abre a Glife IA já ouvindo.'],
  ['Entrada', 2, 2, 'Caixa de entrada', 'Quantas capturas esperam organização.'],
  ['Versiculo', 4, 2, 'Versículo do dia', 'Um versículo novo a cada dia.'],
  ['ContinuarLendo', 2, 2, 'Continuar lendo', 'Volta ao versículo onde você parou.'],
  ['Plano', 2, 2, 'Plano de leitura', 'A leitura de hoje. Marque sem abrir o app.'],
  ['PlanoLinha', 4, 1, 'Plano em uma linha', 'A leitura de hoje do plano.'],
  ['Compras', 4, 2, 'Lista de compras', 'Marque os itens sem abrir o app.'],
  ['ComprasLinha', 4, 1, 'Compras em uma linha', 'Quantos itens faltam na lista.'],
  ['Refeicao', 2, 2, 'Próxima refeição', 'A próxima refeição do plano, com "Já comi".'],
  ['Dieta', 2, 2, 'Dieta de hoje', 'Calorias e macros do dia.'],
  ['Investimentos', 2, 2, 'Investimentos', 'O rendimento do mês, com o valor escondido.'],
  ['InvestimentosLinha', 4, 1, 'Investimentos em uma linha', 'O rendimento do mês, com o valor escondido.'],
  ['NotasRecentes', 4, 2, 'Notas recentes', 'As últimas notas e um botão para criar.'],
  ['NotaFixada', 2, 2, 'Nota fixada', 'A nota que você quer manter à vista.'],
  ['Album', 2, 2, 'Álbum', 'As fotos de um álbum, em rodízio.'],
];

/** Menor intervalo que o Android aceita. */
const HALF_HOUR = 30 * 60 * 1000;
const cells = (n) => `${70 * n - 30}dp`;

const widgets = WIDGETS.map(([name, columns, rows, label, description]) => ({
  name,
  label,
  description,
  minWidth: cells(columns),
  minHeight: cells(rows),
  targetCellWidth: columns,
  targetCellHeight: rows,
  resizeMode: 'horizontal|vertical',
  updatePeriodMillis: HALF_HOUR,
  previewImage: `./assets/widgets/${name}.png`,
}));

module.exports = (config) => withAndroidWidgets(config, { widgets, fonts: FONTS });
module.exports.widgets = widgets;
module.exports.fonts = FONTS;
