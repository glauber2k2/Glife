// Tokens do design system Glife Cobalto v1.0 (docs/design-system-cobalto/tokens.css), claro e escuro.
// ÚNICO lugar com cores, tamanhos e espaçamentos literais. Nenhuma tela ou componente deve usar valores "soltos".
//
// Nomes semânticos mantidos da versão anterior (mapa para o CSS do Cobalto):
//   text = --fg · textSecondary = --fg-2 · textTertiary = --fg-3 · textQuaternary = --fg-4 · hairline = --line
//   accentInk = --accent-text · success/warning/danger = --ok/--warn/--bad · soft = preenchimento de toque

export type ColorScheme = 'light' | 'dark';

export interface Shadows {
  /** dia ou segmento ativo */
  level1: string;
  /** aviso, botão flutuante */
  level2: string;
  /** folha, diálogo */
  level3: string;
  segment: string;
  nav: string;
  /** CTA cobalto e botão + (sombra azulada) */
  fab: string;
  knob: string;
}

export interface Palette {
  /** fundo do app */
  bg: string;
  /** cartões, grupos de lista, folhas, barra de abas */
  card: string;
  /** menus flutuantes: um tom acima da folha no escuro */
  menu: string;
  /** cartão dentro de cartão, indicador do segmentado no escuro */
  card2: string;
  /** preenchimento de toque e de controles discretos sobre o fundo */
  soft: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  /** desabilitado, chevrons, placeholders */
  textQuaternary: string;
  /** divisória de 1 px */
  hairline: string;
  hairline2: string;
  /** contorno de controles (interruptor desligado, rádio, check) */
  border: string;
  /** trilho de barras e do segmentado */
  track: string;
  /** fundo da ação principal e do item ativo */
  accent: string;
  accentPressed: string;
  /** link e ícone de destaque sobre superfícies */
  accentInk: string;
  onAccent: string;
  /** texto e ícone sobre um botão branco no cobalto, igual nos dois temas */
  onWhite: string;
  /** ação secundária, aba ativa, bloco da IA */
  tonal: string;
  tonalInk: string;
  /** fundo muito leve de destaque (linha selecionada) */
  highlightSoft: string;
  accentSoft: string;
  /** momentos de destaque (cartão da fatura, toast) */
  inverse: string;
  inverseInk: string;
  /** números sobre o inverso */
  inverseAccent: string;
  inverseMuted: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  /** vermelho de anéis e barras estouradas */
  dangerStrong: string;
  dangerSoft: string;
  /** marca-textos, só na leitura */
  highlight: { yellow: string; green: string; blue: string; pink: string; orange: string };
  /** traço do sublinhado do leitor (mais forte que o marca-texto, para aparecer sobre o papel) */
  highlightLine: { yellow: string; green: string; blue: string; pink: string; orange: string };
  /** bolinhas da barra do trecho (protótipo: oklch(.86 .1 h)) e o traço delas no modo sublinhar */
  highlightSwatch: { yellow: string; green: string; blue: string; pink: string; orange: string };
  highlightSwatchLine: { yellow: string; green: string; blue: string; pink: string; orange: string };
  /** sobretom do versículo selecionado (camada translúcida por cima do texto e do grifo) */
  selectionTone: string;
  /** fundo do leitor da Bíblia e tinta do texto bíblico */
  paper: string;
  ink: string;
  scrim: string;
  /** véu atrás do balão da Glife IA (mais leve que o das folhas) */
  aiScrim: string;
  /** véu quase transparente (folha com prévia ao vivo atrás) */
  scrimLight: string;
  /** véu claro sobre cartão inverso (botão circular) */
  onInverseSoft: string;
  /** véu claro sobre o cobalto (círculo do mascote no botão do Glife) */
  onAccentSoft: string;
  /** botão sobre cartão inverso (ações da barra do trecho) */
  onInverseFaint: string;
  /** sobre fotos, igual nos dois temas: fundo da foto inteira, selo, botões de passar, círculo de marcar, texto e trilho do anel de envio */
  photoFull: string;
  photoMark: string;
  photoVeil: string;
  photoButton: string;
  onPhoto: string;
  onPhotoTrack: string;
  /** valor previsto nas barras: listrado com esta cor */
  planned: string;
  /** fundo do QR code: claro nos dois temas, para qualquer leitor conseguir ler */
  qrPaper: string;
  qrInk: string;
  /** bolinha do interruptor */
  knob: string;
  /** gráficos de Investimentos: um tom por grupo, no mesmo matiz do ícone do ativo (`assetHue`) */
  chart: { fixed_income: string; crypto: string; stocks: string; reits: string; funds: string; other: string };
  /** fatias sem cor própria (liquidez, instituição): da mais forte à mais leve */
  slices: readonly string[];
  shadow: Shadows;
}

const light: Palette = {
  bg: '#F1F3F6',
  card: '#FFFFFF',
  menu: '#FFFFFF',
  card2: '#F7F8FA',
  soft: '#E9ECF1',
  text: '#0E1116',
  textSecondary: '#4B5260',
  textTertiary: '#636A77',
  textQuaternary: '#9AA0AB',
  hairline: '#ECEEF2',
  hairline2: '#E3E7EC',
  border: '#C9CED8',
  track: '#E6E9EE',
  accent: '#2D5BFF',
  accentPressed: '#2349DB',
  accentInk: '#2D5BFF',
  onAccent: '#FFFFFF',
  onWhite: '#2349DB',
  tonal: '#E2E8FF',
  tonalInk: '#1F3FB8',
  highlightSoft: '#F3F5FF',
  accentSoft: '#C9D4FF',
  inverse: '#0E1116',
  inverseInk: '#FFFFFF',
  inverseAccent: '#9DB2FF',
  inverseMuted: '#9AA0AB',
  success: '#15803D',
  successSoft: '#DCF2E4',
  warning: '#7A5000',
  warningSoft: '#FCEFD6',
  danger: '#A3322A',
  dangerStrong: '#C2453D',
  dangerSoft: '#FBE3E1',
  highlight: { yellow: '#F3E5B0', green: '#C4F2CC', blue: '#C2E9FF', pink: '#FFD2EB', orange: '#FFD9B9' },
  highlightLine: { yellow: '#A38300', green: '#2E9E52', blue: '#2F8ADC', pink: '#C65B93', orange: '#C9690C' },
  highlightSwatch: { yellow: '#E5D183', green: '#A1E4AE', blue: '#9ED6FF', pink: '#FFB6DA', orange: '#FFC091' },
  highlightSwatchLine: { yellow: '#D3B63B', green: '#6FD087', blue: '#6DBDFF', pink: '#F990C4', orange: '#FB9D59' },
  selectionTone: 'rgba(45,91,255,0.12)',
  paper: '#FFFFFF',
  ink: '#171B22',
  scrim: 'rgba(14,17,22,0.36)',
  aiScrim: 'rgba(14,17,22,0.24)',
  scrimLight: 'rgba(14,17,22,0.08)',
  onInverseSoft: 'rgba(255,255,255,0.12)',
  onAccentSoft: 'rgba(255,255,255,0.16)',
  onInverseFaint: 'rgba(255,255,255,0.08)',
  photoFull: '#06080C',
  photoMark: 'rgba(14,17,22,0.28)',
  photoVeil: 'rgba(14,17,22,0.62)',
  photoButton: 'rgba(14,17,22,0.42)',
  onPhoto: '#FFFFFF',
  onPhotoTrack: 'rgba(255,255,255,0.3)',
  planned: '#C9CED8',
  qrPaper: '#FFFFFF',
  qrInk: '#0E1116',
  knob: '#FFFFFF',
  chart: { fixed_income: '#009AA8', crypto: '#AC7D1B', stocks: '#C46761', reits: '#9772C0', funds: '#339C6D', other: '#C9CED8' },
  slices: ['#1F3FB8', '#2D5BFF', '#9DB2FF', '#C9D4FF', '#636A77', '#C9CED8'],
  shadow: {
    level1: '0px 1px 2px rgba(14,17,22,0.04), 0px 6px 16px -8px rgba(14,17,22,0.16)',
    level2: '0px 14px 32px -12px rgba(14,17,22,0.32)',
    level3: '0px -12px 40px -14px rgba(14,17,22,0.34), 0px 18px 40px -16px rgba(14,17,22,0.3)',
    segment: '0px 1px 3px rgba(14,17,22,0.12)',
    nav: '0px 12px 32px -12px rgba(14,17,22,0.3), 0px 0px 0px 1px rgba(14,17,22,0.04)',
    fab: '0px 10px 22px -8px rgba(45,91,255,0.7)',
    knob: '0px 2px 6px rgba(14,17,22,0.2)',
  },
};

const dark: Palette = {
  bg: '#0C0F15',
  card: '#161B24',
  menu: '#262B33',
  card2: '#1D2330',
  soft: '#1D2330',
  text: '#EEF1F6',
  textSecondary: '#C3C9D4',
  textTertiary: '#98A1B0',
  textQuaternary: '#646D7D',
  hairline: '#232A37',
  hairline2: '#232A37',
  border: '#3A4252',
  track: '#262D3A',
  accent: '#3F68FF',
  accentPressed: '#2F57EE',
  accentInk: '#8FA7FF',
  onAccent: '#FFFFFF',
  onWhite: '#2349DB',
  tonal: '#1B2650',
  tonalInk: '#B7C5FF',
  highlightSoft: '#131A31',
  accentSoft: '#2C3B78',
  inverse: '#131F57',
  inverseInk: '#FFFFFF',
  inverseAccent: '#9DB2FF',
  inverseMuted: '#AEB8DA',
  success: '#62D394',
  successSoft: '#10301F',
  warning: '#F1C46B',
  warningSoft: '#33270F',
  danger: '#FF948A',
  dangerStrong: '#FF948A',
  dangerSoft: '#3B1917',
  highlight: { yellow: '#554704', green: '#235430', blue: '#224A71', pink: '#67344E', orange: '#683B18' },
  highlightLine: { yellow: '#A38300', green: '#2E9E52', blue: '#2F8ADC', pink: '#C65B93', orange: '#C9690C' },
  highlightSwatch: { yellow: '#E5D183', green: '#A1E4AE', blue: '#9ED6FF', pink: '#FFB6DA', orange: '#FFC091' },
  highlightSwatchLine: { yellow: '#D3B63B', green: '#6FD087', blue: '#6DBDFF', pink: '#F990C4', orange: '#FB9D59' },
  selectionTone: 'rgba(143,167,255,0.20)',
  paper: '#0F1219',
  ink: '#E6E9F0',
  scrim: 'rgba(0,0,0,0.58)',
  aiScrim: 'rgba(0,0,0,0.5)',
  scrimLight: 'rgba(0,0,0,0.2)',
  onInverseSoft: 'rgba(255,255,255,0.12)',
  onAccentSoft: 'rgba(255,255,255,0.16)',
  onInverseFaint: 'rgba(255,255,255,0.08)',
  photoFull: '#06080C',
  photoMark: 'rgba(14,17,22,0.28)',
  photoVeil: 'rgba(14,17,22,0.62)',
  photoButton: 'rgba(14,17,22,0.42)',
  onPhoto: '#FFFFFF',
  onPhotoTrack: 'rgba(255,255,255,0.3)',
  planned: '#3A4252',
  qrPaper: '#FFFFFF',
  qrInk: '#0E1116',
  knob: '#FFFFFF',
  chart: { fixed_income: '#17BAC8', crypto: '#CC9C42', stocks: '#E6857E', reits: '#B691E1', funds: '#57BC8A', other: '#3A4252' },
  slices: ['#B7C5FF', '#5A7DFF', '#2F57EE', '#2C3B78', '#98A1B0', '#3A4252'],
  shadow: {
    level1: '0px 1px 2px rgba(0,0,0,0.3), 0px 6px 16px -8px rgba(0,0,0,0.6)',
    level2: '0px 14px 32px -12px rgba(0,0,0,0.7)',
    level3: '0px -12px 40px -14px rgba(0,0,0,0.7), 0px 18px 40px -16px rgba(0,0,0,0.6)',
    segment: '0px 1px 3px rgba(0,0,0,0.5)',
    nav: '0px 12px 32px -12px rgba(0,0,0,0.8), 0px 0px 0px 1px rgba(255,255,255,0.06)',
    fab: '0px 10px 22px -8px rgba(63,104,255,0.6)',
    knob: '0px 2px 6px rgba(0,0,0,0.5)',
  },
};

export const palettes: Record<ColorScheme, Palette> = { light, dark };

/**
 * Cor por módulo: um matiz (oklch) usado só em ícones e blocos suaves. A IA usa o tonal cobalto.
 * Fundo L .95 · C .035 e ícone L .47 · C .13 no claro; fundo L .31 · C .05 e ícone L .85 · C .10 no escuro.
 */
export const moduleHue = {
  notes: 80,
  agenda: 25,
  reminders: 25,
  finance: 160,
  investments: 205,
  bible: 350,
  diet: 130,
  annotations: 305,
  shopping: 55,
  gallery: 240,
  vault: 285,
  inbox: 305,
  ai: 268,
  neutral: 260,
} as const;
export type ModuleKey = keyof typeof moduleHue;

/** Matizes dos planos de leitura da Bíblia, em rodízio ao criar (mesma fórmula oklch dos módulos). */
export const planHues = [350, 25, 130, 205, 260, 305] as const;

/** Matiz dos blocos de ícone de estado do sistema (sincronização): em dia (verde) e atenção (âmbar). */
export const statusHue = { ok: 150, attention: 45 } as const;
/** Bíblia: atalhos de "Mais na Bíblia" (planos no rosa da Bíblia, marcações no amarelo do grifo, traduções no azul). */
export const bibleHue = { plans: 350, marks: 95, translations: 205 } as const;

/** Matiz do bloco de ícone de cada tipo de investimento (assistente "Novo ativo"; mesma fórmula oklch dos módulos). */
export const assetHue = { treasury: 205, fixed_income: 205, stocks: 25, reits: 305, crypto: 80, funds: 160, savings: 205, other: 240 } as const;

/** Matiz do bloco de ícone de cada tipo de conta (assistente "Nova conta ou cartão"; mesma fórmula oklch dos módulos). */
export const accountHue = { checking: 290, savings: 205, cash: 130, credit_card: 260 } as const;

/** mid e wash: tons intermediário e quase branco das artes dos atalhos do Início (layout padrão). */
export const moduleTone = {
  light: { soft: { l: 0.95, c: 0.035 }, strong: { l: 0.47, c: 0.13 }, chart: { l: 0.62, c: 0.12 }, mid: { l: 0.85, c: 0.08 }, paper: { l: 0.995, c: 0.008 }, wash: { l: 0.995, c: 0.008 } },
  dark: { soft: { l: 0.31, c: 0.05 }, strong: { l: 0.85, c: 0.1 }, chart: { l: 0.72, c: 0.12 }, mid: { l: 0.48, c: 0.09 }, paper: { l: 0.42, c: 0.05 }, wash: { l: 0.42, c: 0.05 } },
} as const;

/** Grade de 4 px (0.5 = meio passo, só para respiros mínimos entre linhas de texto) */
export const space = { 0: 0, 0.5: 2, 1: 4, 1.5: 6, 2: 8, 2.5: 10, 3: 12, 3.5: 14, 4: 16, 4.5: 18, 5: 20, 6: 24, 7: 28, 8: 32, 10: 40, 12: 48 } as const;
export type SpaceKey = keyof typeof space;

/** check 7 · segmento 10 · bloco de ícone 13 · campo 16 · campo grande 18 · atalho 20 · cartão 24 · diálogo 26 · folha 28. */
export const radius = {
  checkbox: 7,
  /** cantos da faixa do marca-texto no leitor */
  bandWeb: 5,
  segment: 10,
  iconSmall: 10,
  /** dia na grade do plano */
  cell: 8,
  bar: 6,
  heroIcon: 12,
  icon: 12,
  segmentTrack: 14,
  /** linha de dia na faixa da Agenda (layout padrão) */
  day: 16,
  field: 16,
  fieldLarge: 18,
  tile: 20,
  /** miniatura da galeria e foto aberta */
  photo: 16,
  photoOpen: 24,
  photoStage: 20,
  /** atalho em arte do Início */
  artTile: 22,
  /** células da grade de planos, chips de capítulo, avatar do Glife e rabo de balão */
  planCell: 8,
  chapterCell: 14,
  glifeAvatar: 18,
  bubbleTail: 6,
  card: 24,
  dialog: 26,
  sheet: 28,
  full: 999,
} as const;

export const fonts = {
  sans: {
    /** só o número grande do capítulo no leitor */
    extraLight: 'Outfit_200ExtraLight',
    /** só o peso "Leve" do texto bíblico */
    light: 'Outfit_300Light',
    regular: 'Outfit_400Regular',
    medium: 'Outfit_500Medium',
    semibold: 'Outfit_600SemiBold',
    bold: 'Outfit_700Bold',
  },
  mono: { regular: 'DMMono_400Regular', medium: 'DMMono_500Medium' },
  /** só o texto bíblico do leitor (usuário, 08/12/2026) */
  serif: {
    extraLight: 'Literata_200ExtraLight',
    light: 'Literata_300Light',
    regular: 'Literata_400Regular',
    medium: 'Literata_500Medium',
    semibold: 'Literata_600SemiBold',
  },
} as const;

export interface TypeStyle {
  fontSize: number;
  lineHeight: number;
  font: string;
  letterSpacing: number;
  textTransform?: 'uppercase';
}

/** Escala Cobalto: Outfit em tudo, tracking negativo nos tamanhos grandes (também na leitura bíblica). */
export const typeScale = {
  /** marca na tela de entrar */
  wordmark: { fontSize: 40, lineHeight: 44, font: fonts.sans.bold, letterSpacing: -1.6 },
  /** marca na barra do topo */
  wordmarkSmall: { fontSize: 22, lineHeight: 28, font: fonts.sans.semibold, letterSpacing: -0.8 },
  /** dígito do código de verificação e do bloqueio */
  digit: { fontSize: 24, lineHeight: 30, font: fonts.sans.semibold, letterSpacing: 0 },
  /** número grande (saldo, patrimônio) */
  display: { fontSize: 44, lineHeight: 46, font: fonts.sans.semibold, letterSpacing: -2 },
  /** número no topo das telas */
  big: { fontSize: 40, lineHeight: 44, font: fonts.sans.semibold, letterSpacing: -1.6 },
  /** patrimônio e saldo do ativo em Investimentos */
  balance: { fontSize: 40, lineHeight: 44, font: fonts.sans.semibold, letterSpacing: -2 },
  /** número do cabeçalho dos gráficos de Investimentos */
  chartValue: { fontSize: 24, lineHeight: 30, font: fonts.sans.semibold, letterSpacing: -0.6 },
  stat: { fontSize: 17, lineHeight: 22, font: fonts.sans.semibold, letterSpacing: 0 },
  /** número do cartão da Glife IA (gasto do mês) */
  aiStat: { fontSize: 28, lineHeight: 32, font: fonts.sans.semibold, letterSpacing: -1 },
  /** o que o Glife está ouvindo, no balão */
  aiHeard: { fontSize: 19, lineHeight: 26, font: fonts.sans.medium, letterSpacing: -0.2 },
  /** resposta do Glife no balão */
  aiReply: { fontSize: 16, lineHeight: 23, font: fonts.sans.medium, letterSpacing: 0 },
  /** "Oi! Eu sou o Glife." na conversa vazia */
  aiEmptyTitle: { fontSize: 24, lineHeight: 30, font: fonts.sans.semibold, letterSpacing: -0.6 },
  /** "Glife AI" no cabeçalho da conversa ("AI" em negrito cobalto) */
  aiWordmark: { fontSize: 16, lineHeight: 20, font: fonts.sans.semibold, letterSpacing: -0.3 },
  /** título do cartão de jeito nos Ajustes do Glife */
  aiOption: { fontSize: 15, lineHeight: 20, font: fonts.sans.semibold, letterSpacing: 0 },
  aiWordmarkStrong: { fontSize: 16, lineHeight: 20, font: fonts.sans.bold, letterSpacing: -0.3 },
  /** saudação do mascote acima do botão */
  aiHello: { fontSize: 14, lineHeight: 20, font: fonts.sans.medium, letterSpacing: 0 },
  /** "Dia 8 de 16" no detalhe do plano da Bíblia */
  planDay: { fontSize: 36, lineHeight: 40, font: fonts.sans.semibold, letterSpacing: -1.6 },
  /** números do resumo do plano (Lidos, Sequência, Faltam) */
  planStat: { fontSize: 20, lineHeight: 26, font: fonts.sans.semibold, letterSpacing: -0.4 },
  title: { fontSize: 32, lineHeight: 36, font: fonts.sans.semibold, letterSpacing: -1.2 },
  title2: { fontSize: 24, lineHeight: 30, font: fonts.sans.semibold, letterSpacing: -0.6 },
  /** título de seção */
  heading: { fontSize: 20, lineHeight: 26, font: fonts.sans.semibold, letterSpacing: -0.4 },
  emphasis: { fontSize: 16, lineHeight: 22, font: fonts.sans.semibold, letterSpacing: 0 },
  /** título de linha de lista */
  item: { fontSize: 15, lineHeight: 20, font: fonts.sans.medium, letterSpacing: 0 },
  body: { fontSize: 16, lineHeight: 24, font: fonts.sans.regular, letterSpacing: 0 },
  button: { fontSize: 16, lineHeight: 20, font: fonts.sans.semibold, letterSpacing: 0 },
  chip: { fontSize: 14, lineHeight: 18, font: fonts.sans.medium, letterSpacing: 0 },
  small: { fontSize: 14, lineHeight: 20, font: fonts.sans.regular, letterSpacing: 0 },
  /** apoio sob o nome do ativo, cotação e notas de rodapé */
  note: { fontSize: 12.5, lineHeight: 16, font: fonts.sans.regular, letterSpacing: 0 },
  /** metadados da linha de lista */
  caption: { fontSize: 13, lineHeight: 18, font: fonts.sans.regular, letterSpacing: 0 },
  /** texto acima do título (data de hoje) */
  eyebrow: { fontSize: 14, lineHeight: 20, font: fonts.sans.regular, letterSpacing: 0 },
  /** layout padrão: título da tela raiz (26/600) e o contexto acima dele (13/500) */
  /** folha (tablet em diante): título da página e título de seção */
  paneTitle: { fontSize: 22, lineHeight: 28, font: fonts.sans.semibold, letterSpacing: -0.6 },
  paneSection: { fontSize: 15, lineHeight: 22, font: fonts.sans.semibold, letterSpacing: -0.1 },
  screenTitle: { fontSize: 26, lineHeight: 31, font: fonts.sans.semibold, letterSpacing: -0.8 },
  overline: { fontSize: 13, lineHeight: 16, font: fonts.sans.medium, letterSpacing: 0 },
  /** origem sob o título do cabeçalho de detalhe e números pequenos dos resumos */
  headerCaption: { fontSize: 12.5, lineHeight: 16, font: fonts.sans.regular, letterSpacing: 0 },
  /** valor dos resumos do Início (Seu dia) */
  dayStat: { fontSize: 20, lineHeight: 26, font: fonts.sans.semibold, letterSpacing: -0.4 },
  /** atalhos em arte do Início: nome (grande e pequeno) e valor do atalho grande */
  tileTitle: { fontSize: 14, lineHeight: 18, font: fonts.sans.semibold, letterSpacing: 0 },
  tileTitleSmall: { fontSize: 13, lineHeight: 17, font: fonts.sans.semibold, letterSpacing: 0 },
  tileValue: { fontSize: 18, lineHeight: 22, font: fonts.sans.semibold, letterSpacing: -0.4 },
  /** linha de lista do layout padrão (título 15,5/500) */
  rowTitle: { fontSize: 15.5, lineHeight: 21, font: fonts.sans.medium, letterSpacing: 0 },
  /** Versículo do dia (layout padrão) */
  verse: { fontSize: 18, lineHeight: 28, font: fonts.sans.medium, letterSpacing: -0.2 },
  /** rótulo de grupo em caixa alta */
  label: { fontSize: 12, lineHeight: 16, font: fonts.sans.semibold, letterSpacing: 0.5, textTransform: 'uppercase' },
  micro: { fontSize: 12, lineHeight: 16, font: fonts.sans.regular, letterSpacing: 0 },
  tag: { fontSize: 12, lineHeight: 16, font: fonts.sans.semibold, letterSpacing: 0 },
  /** etiqueta pequena (20 px) dentro de uma linha de lista: "Previsto", "3/10" */
  rowTag: { fontSize: 11.5, lineHeight: 14, font: fonts.sans.semibold, letterSpacing: 0 },
  /** Finanças: número de cartão de fatura e totais de bloco (28/32) */
  cardValue: { fontSize: 28, lineHeight: 32, font: fonts.sans.semibold, letterSpacing: -1 },
  /** Finanças: título do dia na linha do tempo (14/20, 600) */
  dayTitle: { fontSize: 14, lineHeight: 20, font: fonts.sans.semibold, letterSpacing: 0 },
  /** Finanças: rótulo do seletor de mês em pílula (15/20, 600) */
  pillLabel: { fontSize: 15, lineHeight: 20, font: fonts.sans.semibold, letterSpacing: 0 },
  /** Finanças: par de números (Entradas · Saídas) */
  statValue: { fontSize: 18, lineHeight: 24, font: fonts.sans.semibold, letterSpacing: -0.4 },
  tab: { fontSize: 11, lineHeight: 14, font: fonts.sans.medium, letterSpacing: 0 },
  /** valor em linha de lista */
  amount: { fontSize: 15, lineHeight: 20, font: fonts.sans.semibold, letterSpacing: 0 },
  readingTitle: { fontSize: 24, lineHeight: 30, font: fonts.sans.medium, letterSpacing: -0.4 },
  /** texto bíblico no padrão (o leitor aplica tamanho, entrelinhas e letras das preferências) */
  scripture: { fontSize: 18, lineHeight: 32, font: fonts.serif.regular, letterSpacing: -0.1 },
  /** número grande do capítulo no leitor */
  chapterNumber: { fontSize: 104, lineHeight: 104, font: fonts.sans.extraLight, letterSpacing: -5 },
  /** "Romanos · Capítulo" acima do número do capítulo (DM Mono) */
  chapterBook: { fontSize: 11.5, lineHeight: 16, font: fonts.mono.medium, letterSpacing: 2.4, textTransform: 'uppercase' },
  /** título da raiz de um módulo com cabeçalho próprio (Bíblia) */
  rootTitle: { fontSize: 26, lineHeight: 31, font: fonts.sans.semibold, letterSpacing: -0.8 },
  /** título do cartão Continuar lendo */
  continueTitle: { fontSize: 28, lineHeight: 34, font: fonts.sans.semibold, letterSpacing: -1 },
  /** texto bíblico em cartões (continuar lendo, versículo do dia) */
  scriptureCard: { fontSize: 17, lineHeight: 27, font: fonts.serif.regular, letterSpacing: 0 },
  /** versículo do dia */
  quote: { fontSize: 18, lineHeight: 28, font: fonts.sans.medium, letterSpacing: -0.2 },
  /** número de versículo no leitor (DM Mono) */
  verseNumber: { fontSize: 11, lineHeight: 14, font: fonts.mono.medium, letterSpacing: 0 },
  /** sigla comprida (BLIVRE) no bloco da tradução */
  abbrLong: { fontSize: 9, lineHeight: 12, font: fonts.mono.medium, letterSpacing: 0 },
  /** "39 versículos · cerca de 6 min" sob o número do capítulo */
  chapterMeta: { fontSize: 13.5, lineHeight: 18, font: fonts.sans.regular, letterSpacing: 0 },
  /** Bíblia: "Continuar lendo" e "lendo com você" (13/17, 500) */
  eyebrowMedium: { fontSize: 13, lineHeight: 17, font: fonts.sans.medium, letterSpacing: 0 },
  /** Bíblia: "Glife" no cartão vivo (13/16, 600) */
  nameSmall: { fontSize: 13, lineHeight: 16, font: fonts.sans.semibold, letterSpacing: 0 },
  /** Bíblia: dica do cartão do Glife e campo "Pergunte sobre a Bíblia…" (15/21) */
  tip: { fontSize: 15, lineHeight: 21, font: fonts.sans.regular, letterSpacing: 0 },
  /** Bíblia: título dos atalhos "Mais na Bíblia" (14,5/19, 600) */
  shortcutTitle: { fontSize: 14.5, lineHeight: 19, font: fonts.sans.semibold, letterSpacing: 0 },
  /** Bíblia: porcentagem do Continuar lendo e etiquetas dos planos (12,5, 600) */
  tagSmall: { fontSize: 12.5, lineHeight: 16, font: fonts.sans.semibold, letterSpacing: 0 },
  /** Bíblia: capítulos na grade de livros (12,5, 500) */
  noteMedium: { fontSize: 12.5, lineHeight: 16, font: fonts.sans.medium, letterSpacing: 0 },
  /** apoio das linhas de lista da Bíblia */
  rowMeta: { fontSize: 13, lineHeight: 17, font: fonts.sans.regular, letterSpacing: 0 },
  /** citação e leitura longa em notas */
  reading: { fontSize: 17, lineHeight: 28, font: fonts.sans.regular, letterSpacing: 0 },
  /** valor digitado em destaque (MoneyField: novo lançamento, confirmar, pagar) */
  amountField: { fontSize: 40, lineHeight: 46, font: fonts.sans.semibold, letterSpacing: -1.6 },
  subtitle: { fontSize: 16, lineHeight: 22, font: fonts.sans.regular, letterSpacing: 0 },
  mono: { fontSize: 13, lineHeight: 18, font: fonts.mono.regular, letterSpacing: 0 },
  /** senha à mostra: letras que não se confundem (l, I, 1, O, 0) */
  secret: { fontSize: 17, lineHeight: 26, font: fonts.mono.regular, letterSpacing: 0 },
} as const satisfies Record<string, TypeStyle>;
export type TypeVariant = keyof typeof typeScale;

/** Lucide, só contorno, traço 1,5: 20 nas ações, 16 em linhas, 19 dentro de blocos de 40, 17 nos de 32. */
export const icon = { size: 20, large: 24, tile: 24, block: 19, blockSmall: 17, small: 16, tiny: 13, strokeWidth: 1.5 } as const;

export const touch = { minTarget: 44, hitSlop: 6 } as const;

/** Margem de 20 px (24 no web); 24 px entre blocos. Web: coluna de 720 px, folhas de 560 px. */
export const layout = {
  gutter: 20,
  gutterWeb: 24,
  blockGap: 24,
  contentMaxWidth: 720,
  sheetMaxWidth: 560,
  /** Seletores em folhas: área rolável; flexShrink permite telas ainda menores. */
  pickerListMaxHeight: 360,
  /** Data/hora com ícone e ação de limpar: não comprimir o valor em pares estreitos. */
  calendarFieldMinWidth: 220,
  authMaxWidth: 420,
  /** largura máxima de uma mensagem na conversa com o Glife IA */
  chatBubbleMaxWidth: 560,
  /** respiro acima da marca na tela Entrar */
  authTop: 72,
  /** cabeçalho das etapas de acesso (marca + Sair) */
  headerHeight: 56,
  /** espaço que a barra de abas flutuante ocupa no rodapé (68 + 20 + folga) */
  tabBarSpace: 120,
  /** barra flutuante: distância das laterais e do rodapé */
  tabBarInset: 14,
  tabBarBottom: 20,
  /** abaixo disto a tela é estreita (360 dp): rótulos curtos */
  narrowScreen: 380,
  /** abaixo disto os seletores apertam o respiro das opções */
  smallScreen: 340,
  /** largura máxima da frase de estado vazio */
  emptyTextMax: 280,
  /** coluna de botões do estado vazio e das telas de sistema (item não encontrado, abertura) */
  emptyActionsMax: 300,
  /** colunas da grade de capítulos da folha de livros da Bíblia */
  chapterGridColumns: 6,
  /** Bíblia: dias por linha na grade do plano */
  planGridColumns: 8,
  /** Bíblia: espaço no fim da rolagem acima do rodapé fixo (CTA ou navegação do leitor) */
  footerSpace: 104,
  /** Bíblia: balão do Glife a 96 do rodapé no leitor */
  readerBubbleBottom: 96,
  /** saudação do Glife no leitor */
  helloMaxWidth: 270,
  /** deslocamento das folhas no web largo (7% do topo) */
  sheetTopWeb: 56,
  /** Layout padrão: cabeçalho 16 abaixo da borda; raiz 64, detalhe e criação 56; laterais de 92 (2 × 42 + 8) */
  headerTop: 16,
  headerRoot: 64,
  headerDetail: 56,
  headerSide: 92,
  /** o conteúdo começa 16 abaixo da moldura; termina 120 acima (raiz) ou 104 (com CTA no rodapé) */
  contentTop: 16,
  contentEndCta: 104,
  /** esmaecido que protege o fim do conteúdo atrás da barra de abas e do CTA */
  fadeTabBar: 120,
  fadeCta: 112,
  /** onde o esmaecido chega à cor cheia */
  fadeSolidAt: 0.55,
  /** menu (…): 2 px abaixo do cabeçalho */
  menuGap: 2,
  /** grade dos atalhos do Início: 4 colunas de 84 de altura */
  artTileColumns: 4,
} as const;

/**
 * Layout responsivo ("folha", protótipo aprovado em 29/12/2026). Larguras da janela onde cada arranjo começa e as
 * medidas do menu e das folhas. Os limites não crescem com a escala; as medidas ficam em `pane`.
 */
export const frame = {
  /** trilho à esquerda e páginas em folha */
  rail: 600,
  /** lista ao lado do item aberto */
  split: 760,
  listMedium: 960,
  /** ferramentas dentro do cabeçalho, respiros maiores em volta das folhas */
  roomy: 1024,
  /** menu com nomes */
  sidebar: 1360,
  shortHeight: 760,
  /** telas de acesso: painel com a frase ao lado do formulário */
  focusArt: 960,
  /** daqui em diante tudo cresce por igual, na proporção de 1500 × 740 */
  scaleFrom: 1500,
  scaleHeight: 740,
  scaleStep: 0.05,
  /** largura da lista: 760, 960 (e 1360), 1024, 1500 */
  listPane: [270, 312, 300, 372],
  /** largura da folha em que o conteúdo vira duas listas, principal + lateral e lateral larga */
  twoLists: 620,
  columns: 860,
  columnsWide: 1200,
} as const;

/** Medidas do menu lateral, das folhas e das janelas de criação (crescem com a escala). */
export const pane = {
  gap: 14,
  gapRoomy: 16,
  rail: 76,
  sidebar: 244,
  radius: 26,
  headerHeight: 48,
  headerTop: 12,
  headerRight: 16,
  /** título alinhado ao conteúdo; com botão de voltar, o botão ocupa o recuo */
  gutter: 28,
  gutterList: 20,
  headerListRight: 12,
  toolbar: 320,
  toolbarSplit: 230,
  blockGap: 28,
  blockGapShort: 24,
  /** respiro de cada lado da linha entre as colunas */
  columnPad: 32,
  columnPadWide: 40,
  side: 332,
  sideWide: 392,
  /** altura que uma coluna preenche no máximo: em telas muito altas a sobra fica no fim da página */
  columnFillMax: 820,
  listColumnGap: 48,
  row: 58,
  rowShort: 54,
  /** sobra de altura dividida entre as linhas, até este tamanho */
  rowMax: 84,
  rowInset: 12,
  rowRadius: 14,
  rowIcon: 38,
  rowIconRadius: 12,
  rowDivider: 62,
  cta: 42,
  window: 600,
  windowWide: 640,
  /** janela em duas partes (Nova senha): largura, altura, respiro em volta e a parte colorida */
  windowSplit: 920,
  windowSplitHeight: 690,
  windowSplitMargin: 16,
  windowSide: 336,
  windowMargin: 24,
  windowHeader: 56,
  focusWidth: 460,
  focusPad: 36,
  focusMascot: 520,
  focusPhrase: 420,
  themePreview: 104,
  themePreviewMax: 150,
  themePreviewLine: 18,
  navItem: 42,
  navItemShort: 38,
  railItem: 54,
  railItemShort: 46,
  navPill: 14,
  navSearch: 42,
  navCreate: 44,
  statusDot: 6,
  /** coluna do texto bíblico e a barra flutuante do leitor */
  reading: 660,
  readingBar: 536,
} as const;

/** Estados sem mudar cor: pressionado (sem movimento) e desabilitado. */
/** Camadas (zIndex) do que precisa ficar por cima do conteúdo no web, onde a ordem do DOM decide. */
export const layer = { float: 10 } as const;

export const opacity = { caption: 0.8, hidden: 0, full: 1, pressed: 0.6, disabled: 0.5, fieldDisabled: 0.55, faint: 0.35, muted: 0.45, area: 0.07, soft: 0.8, dot: 0.7, meta: 0.75, veil: 0.95, watermark: 0.2, flash: 0.16 } as const;

/** Medidas fixas de componentes. */
export const size = {
  button: 52,
  buttonMedium: 44,
  buttonSmall: 36,
  iconButton: 42,
  iconButtonSmall: 36,
  field: 52,
  search: 48,
  chipHeight: 36,
  chipSmall: 32,
  chipInverse: 30,
  linkChip: 26,
  tag: 24,
  /** etiqueta dentro de uma linha de lista */
  tagSmall: 20,
  tagMedium: 26,
  tagLarge: 28,
  /** barra de abas flutuante */
  tabBar: 68,
  tabIndicatorWidth: 52,
  tabIndicatorHeight: 30,
  fab: 52,
  /** navegação no topo (web largo): marca, abas, busca e o + */
  topNav: 64,
  toast: 48,
  pill: 32,
  pillSmall: 26,
  navRow: 56,
  navRowTall: 60,
  listRowSmall: 48,
  /** linha da lista no cartão da Glife IA (agenda): 52, hora em 44 */
  aiListRow: 52,
  aiListTime: 44,
  /** linha de Conversas antigas (ícone, título, prévia e hora) */
  aiConversationRow: 72,
  editorBar: 56,
  formatBar: 48,
  /** bolinha de cor do marca-texto na barra de seleção do leitor (protótipo: 36) */
  colorDot: 36,
  /** traço do sublinhado no leitor (protótipo: 2 px) */
  underline: 2,
  grabberWidth: 38,
  grabberHeight: 5,
  captureFieldMinHeight: 160,
  textAreaMinHeight: 96,
  qrCode: 128,
  qrBox: 152,
  spinner: 16,
  caretWidth: 1.5,
  caretHeight: 22,
  strike: 1.5,
  track: 8,
  trackThin: 4,
  trackThick: 10,
  /** barra de orçamento e de limite do cartão (Finanças) */
  trackBudget: 6,
  /** linha de lista de Finanças (ícone 40, título, meta e valor): 68 */
  financeRow: 68,
  /** ponto da legenda dos números (Entradas · Saídas) */
  legendDot: 8,
  /** bloco de ícone do módulo: 40 (lista), 32 (pequeno), 56 (destaque), 60 de altura no atalho */
  /** grade da semana (tablet em diante): hora mínima, coluna das horas e o que a folha já ocupa em volta */
  weekHour: 34,
  weekGutter: 54,
  weekDay: 32,
  weekEventMin: 22,
  weekTwoLines: 40,
  weekAllDay: 30,
  weekChrome: 164,
  /** calendário do mês: célula da lateral, mínima da página, número do dia e o que a folha já ocupa em volta */
  monthMini: 38,
  monthLarge: 76,
  monthLargeHead: 38,
  monthBadge: 24,
  monthChrome: 136,
  moduleIcon: 38,
  moduleIconSmall: 32,
  moduleIconLarge: 56,
  moduleIconChip: 22,
  tileHeight: 60,
  /** recuo da divisória quando a linha tem ícone */
  rowInsetIcon: 50,
  /** círculo de 34 px com o ícone da categoria (legado: blocos de 40 no Cobalto) */
  disc: 40,
  /** coluna da data (dia e mês) em Próximos */
  dateColumn: 30,
  /** rótulo do seletor de mês entre as setas */
  monthLabel: 96,
  /** o mesmo, enxuto (cabe ao lado do olhinho em 360 dp; mês longo vira reticências) */
  monthLabelCompact: 72,
  /** campo do valor em destaque (confirmar, pagar) */
  fieldLarge: 72,
  /** campo de orçamento editável na linha */
  budgetInputWidth: 116,
  budgetInputHeight: 36,
  /** menu flutuante de ações de uma linha */
  menuWidth: 232,
  menuItem: 48,
  /** menu de opções (…) do cabeçalho */
  overflowMenu: 248,
  /** atalho em arte do Início: altura de cada linha da grade */
  artTileRow: 84,
  /** Início em duas colunas: fileira no máximo, e o que a folha já ocupa em volta delas */
  artTileRowMax: 156,
  homeChrome: 210,
  /** cartão de nota da grade (altura mínima) */
  noteCard: 168,
  /** progresso do Seu dia */
  dayProgress: 8,
  /** barra do Continuar lendo da Bíblia */
  readProgress: 6,
  /** Continuar lendo da Bíblia: altura (148) e largura da arte (112) */
  continueTile: 148,
  continueArt: 112,
  /** Módulo Bíblia: cartões, botões do leitor, anel dos planos e folha Glife */
  glifeAvatar: 52,
  glifeAvatarSm: 38,
  glifeMascotCard: 40,
  glifeMascotInline: 32,
  glifeMascotMini: 28,
  glifeInput: 48,
  glifeSend: 48,
  glifeSuggestionMin: 92,
  glifeContextChip: 32,
  bookCard: 56,
  chapterCell: 48,
  shortcutIcon: 36,
  planRing: 44,
  planRingLarge: 96,
  planRingStroke: 4,
  readerAction: 60,
  readerNavBtn: 52,
  underlineToggle: 44,
  statusDot: 6,
  chapterDot: 4,
  readingStepBtn: 40,
  planChip: 32,
  searchField: 48,
  /** botão de mês da faixa do cabeçalho */
  stepButton: 36,
  /** marca do limite na barra do orçamento */
  limitTick: 12,
  /** rádio 22 com ponto de 10 */
  radio: 22,
  radioDot: 10,
  radioBorder: 1.5,
  /** check 24 (redondo nas tarefas, cantos de 7 nos itens de compras) */
  checkbox: 24,
  /** interruptor 50 × 30, bolinha de 26 a 2 px da borda */
  switchWidth: 50,
  switchHeight: 30,
  switchKnob: 26,
  /** controle deslizante: trilho de 6 e botão de 26 */
  sliderTrack: 6,
  sliderKnob: 26,
  /** indicador do segmentado (altura de cada opção) */
  segment: 34,
  segmentPill: 32,
  /** linha de ativo ou movimento de investimento (nome que quebra em duas linhas) */
  listRow: 64,
  /** dia na faixa de dias da agenda */
  dayWidth: 44,
  dayHeight: 64,
  dayDot: 4,
  /** célula do dia no calendário do mês (7 colunas cabem em 360 dp) */
  monthCell: 48,
  /** linha do agora na linha do tempo */
  nowLine: 2,
  nowDot: 10,
  timelineHour: 48,
  /** mascote: estados vazios, cabeçalho de Ajustes, bloco da IA */
  mascot: 72,
  mascotSmall: 30,
  mascotHeader: 36,
  /** anel de progresso */
  ring: 112,
  ringStroke: 10,
  ringSmall: 56,
  ringSmallStroke: 6,
  /** gráfico de evolução do valor do ativo */
  chart: 72,
  chartDot: 3.5,
  /** espessura de linhas e contornos dos gráficos (não é o diâmetro do anel) */
  chartStroke: 2,
  /** Gráficos de Finanças: faixa acima do gráfico (linha de referência ou etiqueta do toque) */
  chartTop: 36,
  /** altura das barras de Entradas e saídas, das barras da categoria e da miniatura */
  chartBars: 120,
  /** na folha, os gráficos partem daqui e crescem até o máximo */
  chartPaneMin: 180,
  chartPaneMax: 520,
  chartLinePaneMin: 120,
  chartLinePaneMax: 300,
  chartBarsCategory: 100,
  chartBarsMini: 56,
  /** área da linha (saldo, patrimônio) */
  chartLine: 80,
  chartLinePad: 8,
  /** largura das barras: Mês, 6 meses, 12 meses; da categoria (6 e 12 meses) */
  barWide: 16,
  bar: 12,
  barThin: 8,
  barCategory: 22,
  barCategoryThin: 14,
  barRadius: 5,
  barOutline: 1.5,
  /** mês sem dados: traço na base */
  barEmpty: 3,
  /** barra horizontal de "Para onde foi" */
  categoryBar: 8,
  /** marcador do ponto tocado na linha */
  scrubDot: 7,
  /** Investimentos: rosca, mini gráfico da lista, barras do ranking e gráfico de linha */
  donut: 120,
  donutStroke: 18,
  donutGap: 2.5,
  rankTrack: 10,
  rankName: 86,
  rankValue: 64,
  investLine: 140,
  investStroke: 2.25,
  investDot: 5,
  investDotBorder: 2.5,
  /** espaço reservado do cartão do gráfico enquanto a primeira conta termina */
  investChartCard: 348,
  /** coluna da escala à direita do gráfico de linha */
  chartScale: 46,
  /** a mesma coluna com valores longos ("R$ 17,5 mil") */
  chartScaleWide: 60,
  /** barras de proventos por mês */
  dividendBars: 88,
  /** coluna do percentual ao lado da barra de participação do ativo */
  shareColumn: 34,
  /** barra das partes do retorno */
  returnBar: 12,
  /** linha de ativo em Investimentos e recuo da divisória até o texto */
  holdingRow: 72,
  holdingInset: 68,
  /** bloco de ícone ao lado do saldo do ativo */
  heroIcon: 36,
  /** quadradinho da legenda (entradas, saídas, previsto) */
  legendSwatch: 10,
  /** coluna do percentual em "Para onde foi" */
  pctColumn: 38,
  /** traço e intervalo do trecho esperado da linha */
  dashOn: 2,
  dashOff: 4,
  /** listras do previsto (padrão 135°, 3 px cheio, 3 px vazio) */
  stripe: 3,
  /** ponto de não lido / sino */
  badge: 8,
  dot: 8,
  /** assistentes em etapas: contorno da opção escolhida (reservado também sem seleção), coluna do rótulo na revisão */
  selectedRing: 2,
  reviewLabel: 112,
  /** confirmação do assistente: área das ondas, selo do visto e alcance dos confetes */
  burst: 136,
  burstBadge: 76,
  burstCheck: 38,
  burstReach: 60,
  /** prévia da conta/cartão no assistente: proporção (largura / altura) normal e grande (Pronto) */
  previewRatio: 2,
  previewRatioLarge: 1.62,
  /** linha do tempo da fatura: pontos Hoje · Fecha · Vence e o anel da cor do cartão em volta */
  timelineDot: 16,
  timelineDotRing: 3,
  /** começo de Investimentos: anel de alocação do topo (diâmetro e traço) e conector entre os passos */
  investOrb: 132,
  investOrbStroke: 9,
  investStepConnector: 2,
  /** Bíblia: cartão Continuar lendo e o desenho do livro aberto dentro dele */
  continueArtWidth: 112,
  continueArtHeight: 80,
  continueTrack: 6,
  /** Bíblia: bloco do mascote no cartão do Glife e o mascote dentro dele */
  glifeBlock: 52,
  glifeBlockMascot: 40,
  /** Bíblia: botões redondos e pílula do Glife no rodapé do leitor */
  readerNav: 52,
  readerPill: 56,
  readerPillMascot: 40,
  /** Bíblia: capítulo na folha de capítulos e livro na grade de livros */
  bookCell: 56,
  /** Bíblia: enfeite sob o título do capítulo (traços e ponto) */
  ornamentLine: 40,
  ornamentDot: 5,
  /** Bíblia: botão de cor e de sublinhar na barra de trecho, ações dela */
  markSwatch: 36,
  markLine: 18,
  markLineHeight: 3,
  passageAction: 60,
  /** Importar senhas: passo do caminho, com até duas linhas */
  importStep: 44,
  /** Galeria: selo sobre a miniatura e o anel de envio, altura mínima da foto aberta, área de arrastar, desfoque do fundo */
  photoBadge: 24,
  photoRing: 16,
  photoRingStroke: 2.5,
  photoStageMin: 260,
  photoDrop: 232,
  photoBlur: 28,
  /** capa de álbum (largura ÷ altura), foto no seletor do álbum novo e altura máxima dele */
  albumCover: 1.12,
  photoPick: 344,
  /** ampliar a foto inteira com dois dedos */
  photoZoom: 4,
  /** quanto o dedo anda para passar de foto */
  photoSwipe: 36,
  /** quanto a foto desliza ao entrar e sair */
  photoSlide: 120,
  /** Senhas: cartão vivo, letra do item, ponto da senha, cadeado do cartão, da janela e da confirmação, ondas */
  vaultCard: 132,
  vaultLetter: 48,
  vaultDot: 8,
  vaultLock: 148,
  vaultLockLarge: 292,
  vaultLockDone: 112,
  vaultWave: 260,
  /** Senhas: trecho de força, rótulo da força, número da régua e altura do gerador (trocar de modo não move o resto) */
  strengthTrack: 5,
  strengthLabel: 78,
  generatorValue: 28,
  generator: 220,
  generatorTight: 188,
  /** menu do "…": 248 de largura (itens em menuItem) */
  popMenu: 248,
} as const;

/** Campo com rótulo flutuante (52 px, cantos de 16). Foco: anel de 2 px cobalto + halo tonal de 6 px. */
export const field = {
  paddingX: 16,
  paddingTop: 20,
  paddingBottom: 6,
  /** topo do rótulo recolhido; em repouso ele fica no meio do campo */
  labelRaised: 3,
  labelScale: 0.8,
  ring: 2,
  halo: 6,
} as const;

/** Curvas do Cobalto (cubic-bezier). */
export const easing = {
  standard: [0.2, 0, 0, 1],
  enter: [0.05, 0.7, 0.1, 1],
  exit: [0.3, 0, 0.8, 0.15],
  spring: [0.34, 1.56, 0.64, 1],
  loop: [0.45, 0, 0.55, 1],
  /** surgir sem deslocar */
  ease: [0.25, 0.1, 0.25, 1],
  linear: [0, 0, 1, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/** Durações (ms): "curto e gentil", 90 · 160 · 240 · 400 · 500. Saída ≈ 60% da entrada. */
export const motion = {
  /** toque: afunda em 90 ms */
  press: 90,
  /** volta do toque com mola */
  release: 380,
  tap: 160,
  standard: 240,
  emphasis: 400,
  /** cartão que vira tela */
  expand: 500,
  /** Investimentos: a linha se desenha, a área surge depois, a rosca se revela junto com os números, barras em sequência */
  draw: 1000,
  areaIn: 600,
  areaDelay: 350,
  sweep: 900,
  barDelay: 200,
  barStagger: 40,
  /** ponto de hoje do gráfico de Investimentos */
  pulse: 1800,
  gentle: 300,
  /** troca de tema, cores */
  fade: 300,
  /** indicador do segmentado e da aba */
  indicator: 340,
  /** folha: sobe em 400 e desce em 240 */
  sheetIn: 400,
  sheetOut: 240,
  /** empurrar tela */
  push: 420,
  /** folha (tablet em diante) */
  pane: 320,
  /** aviso sobe com mola */
  toastIn: 480,
  /** Bíblia: troca de marcação no verso, entrada de mensagem do Glife, esqueleto atrasado e dicas */
  verseMark: 200,
  msgIn: 360,
  skeletonDelay: 300,
  tipRotate: 6500,
  pokeHappy: 1400,
  glifeHappy: 2200,
  caret: 800,
  /** barras e anéis crescem */
  grow: 800,
  /** listas: +70 ms por item, no máximo 6 */
  stagger: 70,
  staggerMax: 6,
  /** pontos de não lido somem em cascata (+50 ms cada) */
  dotStagger: 50,
  /** a borda de trás do indicador da aba parte depois da da frente */
  tabLineDelay: 50,
  enterOffset: 18,
  collapseDelay: 650,
  toast: 2600,
  /** toast com ação ("Desfazer") fica mais tempo */
  toastLong: 4000,
  spin: 800,
  /** reduzir movimento: tudo vira esmaecer de 160 ms */
  reduced: 160,
  /** a entrada da etapa seguinte começa depois da saída */
  stepDelay: 90,
  /** confirmação do assistente: ondas se abrem e somem */
  burst: 1100,
  /** senha sorteada: as letras giram e param da esquerda para a direita; a linha nova da lista acende e apaga */
  shuffle: 460,
  flash: 1800,
  /** senha errada: um tremor só */
  shake: 320,
  /** etiqueta do toque nos gráficos some depois de soltar */
  scrubHide: 2500,
  /** mascote: pisca a cada 4 s, flutua em 1,4 s */
  blink: 4000,
  float: 1400,
} as const;

/** Navegação Cobalto: profundidade discreta, distância curta para leitura e criação. */
export const screenMotion = {
  detailParallax: 0.22,
  /** detalhe do ativo: a carteira recua 30% e fica meio apagada */
  pushParallax: 0.3,
  pushDim: 0.5,
  backgroundScale: 0.975,
  /** tablet em diante: a folha sobe 14 px ao aparecer */
  paneTravel: 14,
  formTravel: 0.075,
  overlayTravel: 0.16,
  conversationTravel: 0.045,
  readerTravel: 0.08,
  enterScale: 0.985,
  zoomBackdrop: 0.14,
} as const;

/** Deslocamentos (px) do tremor do campo de senha errada: 0 → −6 → 5 → −3 → 0. */
export const shakeSteps = [-6, 5, -3, 0] as const;

/**
 * Molas (Reanimated withSpring com duração): a curva de mola do Cobalto ultrapassa de leve o destino.
 * tap — volta do toque, check, chip · standard — indicadores, entradas de lista ·
 * emphasis — folha, cartão que vira tela, pop · gentle — recolher, reordenar.
 */
export const spring = {
  tap: { duration: 380, dampingRatio: 0.72 },
  standard: { duration: 340, dampingRatio: 0.9 },
  emphasis: { duration: 400, dampingRatio: 0.82 },
  gentle: { duration: 300, dampingRatio: 0.95 },
} as const;

export const pressScale = { rest: 1, pressed: 0.96, pressedSmall: 0.96, pop: 0.92, /** foto sob o mouse */ hover: 1.03, /** seleção de fotos: marcada, sem marcar e círculo escondido */ photoOn: 0.9, photoOff: 0.98, photoMark: 0.4 } as const;

/**
 * Botão da Glife IA no centro da barra e o balão (protótipo "Glife IA" de 04/12/2026, que substitui o "Glife IA
 * Central" de 28/11). Medidas em px, tempos em ms, escalas sem unidade.
 */
export const glife = {
  /** botão do mascote: 60, sobe 14 acima do centro da barra; cantos 22 em repouso, círculo ouvindo */
  button: 60,
  buttonRadius: 22,
  lift: 14,
  mascot: 38,
  /** ouvindo: cresce 8%; o arraste sobe o botão no máximo 8 (o dedo anda 52 para travar) */
  holdScale: 1.08,
  travel: 8,
  /** efeito gelatina no arraste: afina 5% e alonga 6% */
  stretchX: 0.05,
  stretchY: 0.06,
  /** ondas ao ouvir: crescem até 1,42 e somem */
  pulseScale: 1.42,
  pulseOpacity: 0.3,
  /** selo do cadeado (cartão com cadeado cobalto) no canto do botão */
  badge: 24,
  badgeOffset: 7,
  /** trilho dentro do balão: cápsula 36, cadeado 26 que cresce 15% e fica cobalto passando de 85% */
  track: 36,
  trackKnob: 26,
  trackKnobGrow: 0.15,
  near: 0.85,
  /** dica muda para "Continue subindo" depois de 5% do caminho */
  hintAt: 0.05,
  /** faíscas: três estrelas de 4 pontas que se abrem do botão em 900, uma a cada 90 */
  sparkTime: 900,
  sparkStagger: 90,
  sparkReach: 1.7,
  sparkOpenAt: 0.3,
  /** giram 45° ao abrir e chegam a 120°, terminando com 40% do tamanho */
  sparkTurn: 45,
  sparkSpin: 120,
  sparkEnd: 0.4,
  /** onde nascem (a partir do canto do botão 60 e do avatar 36 do cabeçalho da conversa) e para onde vão */
  sparkSpots: [
    { left: -10, top: 8, dx: -12, dy: -10, size: 14 },
    { left: 23, top: -16, dx: 0, dy: -14, size: 16 },
    { left: 56, top: 8, dx: 12, dy: -10, size: 14 },
  ],
  sparkSpotsHeader: [
    { left: -8, top: 4, dx: -8, dy: -8, size: 11 },
    { left: 14, top: -12, dx: 0, dy: -10, size: 13 },
    { left: 37, top: 4, dx: 8, dy: -8, size: 11 },
  ],
  /** balão: 22 acima do botão, margem 20 da tela, até 360 de largura; mascote 28 num bloco 40 */
  bubbleGap: 22,
  bubbleMaxWidth: 360,
  bubbleAvatar: 40,
  bubbleMascot: 28,
  bubbleTail: 16,
  /** avatar do Glife nas mensagens da conversa: 32 com mascote 22, cantos 11 */
  chatAvatar: 32,
  chatMascot: 22,
  chatAvatarRadius: 11,
  bubbleAvatarRadius: 14,
  /** o que foi ouvido: pelo menos duas linhas */
  heardMin: 52,
  /** resposta em até 5 linhas */
  replyLines: 5,
  /** pergunta do usuário no balão (bolha cobalto): até 86% da largura */
  askedWidth: '86%',
  /** barrinhas do "ouvindo": 28 no balão (3 × 24), 5 nos lugares pequenos */
  waveBars: 5,
  waveBarsBubble: 28,
  waveBar: 3,
  waveMin: 5,
  waveMax: 20,
  waveBubble: 24,
  waveFrom: 0.18,
  /** cada barra no seu ritmo (fração do tempo da onda), em rodízio */
  waveSpread: [0.78, 1.04, 0.66, 0.92, 1.12, 0.7, 0.98, 0.84, 1.08],
  /** bolinha "ao vivo" e cursor piscando */
  liveDot: 8,
  caret: 2,
  blink: 1000,
  /** saudação "Oi! Toque para conversar…": aparece aos 0,9 s e some aos 5,4 s, uma vez por abertura do app */
  hello: 900,
  helloHide: 5400,
  helloMaxWidth: 270,
  helloRadius: 18,
  /** apertar o botão: afunda para 0,96 */
  pressed: 0.96,
  /** sorriso do mascote quando a resposta chega (com faíscas) */
  smile: 1400,
  pulse: 1600,
  wave: 900,
  chevron: 1100,
  peek: 7000,
  breathe: 3200,
  breatheScale: 1.04,
  bob: 700,
  think: 1100,
  read: 1400,
  hop: 600,
  hopLift: 4,
  hopScale: 1.06,
  dots: 1000,
  flyPopAt: 0.3,
  knobFrom: 0.92,
  climb: 1200,
  halo: 900,
  /** cabeçalho da conversa: avatar 36 com mascote 26, ponto de presença 11 (anel 2,5 que pulsa até 6 em 2,4 s) */
  headerAvatar: 36,
  headerMascot: 26,
  presence: 11,
  presenceRing: 2.5,
  presenceHalo: 6,
  presencePulse: 2400,
  /** estrelinha do "Glife AI": 12, pisca a cada 3,6 s (cresce até 1,45 e gira 110°) */
  star: 12,
  twinkle: 3600,
  twinkleDelay: 900,
  twinkleScale: 1.45,
  twinkleTurn: 110,
  twinkleShrink: 0.85,
  wordmarkIn: 520,
  wordmarkStagger: 90,
  busyDot: 4,
  /** conversa vazia: mascote 68 num bloco tonal 96 (cantos 32) que flutua 4 */
  emptyBox: 96,
  emptyRadius: 32,
  emptyMascot: 68,
  emptyTextMax: 300,
  floatLift: 4,
  float: 1400,
  /** bolhas: cantos 22 e o do lado de quem fala 8; até 80% da largura */
  bubbleRadius: 22,
  bubbleCorner: 8,
  bubbleMax: '80%',
  /** etiqueta de data no topo da conversa */
  dateTag: 24,
  /** compositor flutuante: cápsula 56 com 6 de respiro, botões 44; gravando, 14 barrinhas de 20 e trilho 58 × 30 */
  composer: 56,
  composerPad: 6,
  composerButton: 44,
  composerTop: 28,
  composerWaves: 14,
  composerWave: 20,
  composerTrackW: 58,
  composerTrackH: 30,
  composerGrow: 1.15,
  /** Ajustes do Glife: cartão de jeito (76), anel do escolhido (2), check nasce em 0,6 e campo de texto (112) */
  styleCard: 76,
  styleRing: 2,
  styleCheckFrom: 0.6,
  settingsArea: 112,
  /** avisos curtos (não ouvi, erro) somem sozinhos; a resposta fica até fechar */
  shortHide: 2600,
} as const;

export const hairlineWidth = 1;

/**
 * Leitura bíblica: limites dos ajustes (Aa) e o respiro entre as faixas do marca-texto, que nunca encostam na linha
 * vizinha: sobra max(0,42 em, 4 px) entre uma faixa e a seguinte.
 */
export const reading = {
  fontSize: { min: 14, max: 26, step: 1, default: 18 },
  lineHeight: { min: 1.55, max: 2, step: 0.05, default: 1.75 },
  /** "Espaço entre as linhas" na folha Aa (protótipo, 06/12/2026): entrelinhas e espaço entre versículos (px) */
  lineHeightPresets: [
    { label: 'Compacto', value: 1.55, verseGap: 2 },
    { label: 'Normal', value: 1.75, verseGap: 4 },
    { label: 'Amplo', value: 2, verseGap: 8 },
  ],
  /** respiro de cada versículo (em cima e embaixo), além do espaço do preset */
  versePad: 4,
  /** em % do tamanho da letra */
  letterSpacing: { min: -2, max: 10, step: 1, default: 0 },
  /** "Peso da letra" na folha Aa: da mais fina à mais forte (Literata) */
  fontWeights: [
    { label: 'Fina', value: 200, font: fonts.serif.extraLight },
    { label: 'Leve', value: 300, font: fonts.serif.light },
    { label: 'Normal', value: 400, font: fonts.serif.regular },
    { label: 'Média', value: 500, font: fonts.serif.medium },
    { label: 'Forte', value: 600, font: fonts.serif.semibold },
  ],
  fontWeightDefault: 400,
  highlightGapEm: 0.42,
  highlightGapMin: 4,
  /** sobra lateral da faixa, em em */
  bandOverhangEm: 0.14,
  /** coluna do número do versículo, em em */
  numberColumnEm: 1.5,
  /** caixa do texto da Literata (ascendente 1,177 + descendente 0,308), em em: base do grifo no web */
  contentBoxEm: 1.485,
  /** distância do sublinhado até a linha de base, em em (web) */
  underlineOffsetEm: 0.3,
  /** linha de base da Literata abaixo do meio da linha, em em: (1,177 − 0,308) / 2 (traço do sublinhado no Android) */
  baselineBelowMidEm: 0.435,
  /** respiro entre a linha de base e o traço do sublinhado, em em (Android) */
  underlineDropEm: 0.16,
} as const;
