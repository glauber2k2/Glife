// Nome de cada widget no Android (vira a classe do receptor). Os mesmos nomes estão em `app.json`: um widget já posto na
// tela inicial some se o nome dele mudar.
export const WIDGET_NAMES = [
  'SeuDiaGrande',
  'SeuDia',
  'Proximo',
  'ProximoLinha',
  'Mes',
  'MesLargo',
  'Capturar',
  'Atalhos',
  'Falar',
  'Entrada',
  'Versiculo',
  'ContinuarLendo',
  'Plano',
  'PlanoLinha',
  'Compras',
  'ComprasLinha',
  'Refeicao',
  'Dieta',
  'Investimentos',
  'InvestimentosLinha',
  'NotasRecentes',
  'NotaFixada',
  'Album',
] as const;
export type WidgetName = (typeof WIDGET_NAMES)[number];
export const isWidgetName = (n: string): n is WidgetName => (WIDGET_NAMES as readonly string[]).includes(n);
