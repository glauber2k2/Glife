// Widgets da tela inicial do Android: nome, rótulo, tamanho e prévia de cada um. O nome vira a classe do receptor e é o
// mesmo de `src/shared/widgets/names.ts` (há teste): mudar um nome tira da tela inicial o widget já colocado.
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');
const { default: withAndroidWidgets } = require('react-native-android-widget/app.plugin');

const FONTS = [
  '../../node_modules/@expo-google-fonts/outfit/400Regular/Outfit_400Regular.ttf',
  '../../node_modules/@expo-google-fonts/outfit/500Medium/Outfit_500Medium.ttf',
  '../../node_modules/@expo-google-fonts/outfit/600SemiBold/Outfit_600SemiBold.ttf',
  '../../node_modules/@expo-google-fonts/literata/400Regular/Literata_400Regular.ttf',
];

/** [nome, colunas, linhas, rótulo, descrição] */
const WIDGETS = [
  ['SeuDiaGrande', 4, 3, 'Seu dia', 'O que ainda vem hoje. Conclua sem abrir o app.'],
  ['SeuDia', 4, 2, 'Seu dia, compacto', 'Os próximos dois itens do dia. Conclua sem abrir o app.'],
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
  ['PlanoLinha', 4, 1, 'Plano em uma linha', 'A leitura de hoje. Marque sem abrir o app.'],
  ['Compras', 4, 2, 'Lista de compras', 'Marque e adicione itens sem abrir o app.'],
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
  // Opacidade do fundo ao segurar o widget; `optional` não abre a tela ao colocar. No Álbum a foto cobre o fundo.
  ...(name === 'Album' ? {} : { widgetFeatures: 'reconfigurable|configuration_optional' }),
}));

/**
 * O lançador informa um tamanho aproximado, e o pacote só o corrige no primeiro toque. Com o `fitCenter` dele, a imagem
 * encolhia e sobrava um vão, diferente em cada widget. O mesmo layout com `fitXY`, no app, substitui o do pacote.
 */
const LAYOUTS = ['layout', 'layout-night'];
function fillFrame(dir) {
  const file = path.join(path.dirname(require.resolve('react-native-android-widget/package.json')), 'android/src/main/res', dir, 'rn_widget.xml');
  const xml = fs.readFileSync(file, 'utf8');
  const filled = xml.replaceAll('android:scaleType="fitCenter"', 'android:scaleType="fitXY"');
  if (filled === xml) throw new Error(`${dir}/rn_widget.xml mudou no react-native-android-widget: reveja o preenchimento da célula.`);
  return filled;
}
const withFilledFrame = (config) =>
  withDangerousMod(config, [
    'android',
    (c) => {
      for (const dir of LAYOUTS) {
        const out = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res', dir);
        fs.mkdirSync(out, { recursive: true });
        fs.writeFileSync(path.join(out, 'rn_widget.xml'), fillFrame(dir));
      }
      return c;
    },
  ]);

module.exports = (config) => withFilledFrame(withAndroidWidgets(config, { widgets, fonts: FONTS }));
module.exports.fillFrame = fillFrame;
module.exports.layouts = LAYOUTS;
module.exports.widgets = widgets;
module.exports.fonts = FONTS;
