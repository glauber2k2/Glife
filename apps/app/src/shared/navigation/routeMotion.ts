import { screenMotion } from '../ui/theme/tokens';

/** Telas abertas direto pelo menu lateral: não têm voltar quando ele está à vista. */
const ROOTS = ['financas/index', 'financas/investimentos', 'financas/compras', 'dieta', 'galeria/index', 'senhas/index', 'ia/index', 'ajustes'];
export const isRootRoute = (name: string) => name.startsWith('(tabs)') || ROOTS.includes(name);

/** Criação e edição: do tablet em diante, janela centrada sobre a tela de onde se veio. */
export function isWindowRoute(name: string): boolean {
  if (name.startsWith('nota/')) return false;
  const motion = getRouteMotion(name);
  return motion === 'form' || motion === 'rise';
}

/** Telas sem menu: acesso, autorização do conector e os passos que criam ou recuperam o cofre. */
export const isFocusRoute = (name: string) => ['entrar', 'verificacao', 'oauth/consent', 'senhas/criar-cofre', 'senhas/recuperar', 'senhas/novo-kit'].includes(name);

export type RouteMotion = 'fade' | 'detail' | 'form' | 'overlay' | 'reader' | 'conversation' | 'zoom' | 'push' | 'rise' | 'pane' | 'window';

/** ':' é separador de grupo na biblioteca; o identificador visual precisa ser inequívoco. */
export function noteTransitionSource(id: string): string {
  return `today-note-${encodeURIComponent(id)}`;
}

/** Só uma origem medida da mesma nota pode iniciar a expansão. URLs antigas têm fallback normal. */
export function getNavigationSource(params?: object): string | undefined {
  const p = params as Record<string, unknown> | undefined;
  if (typeof p?.id !== 'string' || p.entrada !== 'expandir') return undefined;
  const source = noteTransitionSource(p.id);
  return p.origem === source || p.origem === `today:note:${p.id}` ? source : undefined;
}

/** Movimento e permissão de descartar são independentes; rotas novas começam sem gesto destrutivo. */
export function allowsBackGesture(name: string): boolean {
  return [
    'ajustes', 'ajustes/sincronizacao', 'ajustes/servidores', 'notificacoes',
    'financas/contas', 'financas/conta/[id]', 'financas/investimentos',
    'financas/graficos', 'financas/grafico/[categoria]',
    'biblia', 'biblia/livros', 'biblia/busca', 'biblia/registros', 'biblia/traducoes',
    'biblia/planos/index', 'biblia/planos/[id]/index',
    'agenda/mes', 'dieta/historico', 'galeria/index', 'galeria/album/[id]', 'galeria/lixeira', 'financas/index',
    'senhas/index', 'senhas/[id]/index', 'senhas/importar', 'senhas/lixeira', 'senhas/preenchimento', 'senhas/seguranca',
  ].includes(name);
}

/** Política única, também usada pelas rotas que o Expo Router descobre automaticamente. */
export function getRouteMotion(name: string, params?: object): RouteMotion {
  // A foto cresce da miniatura (animação da própria tela); a rota só esmaece.
  if (name === 'galeria/foto/[id]') return 'fade';
  if (['(tabs)', 'entrar', 'verificacao', 'nao-encontrado', 'financas/investimentos'].includes(name)) return 'fade';
  if (name === 'biblia/planos/novo' || name === 'biblia/planos/[id]/editar') return 'rise';
  if (name.startsWith('biblia/')) return 'push';
  if (name === 'financas/investimento/[id]') return 'push';
  if (name === 'busca' || name === 'caixa-de-entrada') return 'overlay';
  if (name === 'ia/index') return 'conversation';
  if (name === 'ia/conversas' || name === 'ia/ajustes') return 'push';
  if (name === 'nota/[id]') {
    if (getNavigationSource(params)) return 'zoom';
    return (params as { nova?: unknown } | undefined)?.nova === '1' ? 'form' : 'detail';
  }
  if (
    /(^|\/)(novo|nova|editar|formulario|nova-conta)(\/|$)/.test(name) ||
    /^(agenda\/(evento|lembrete)|dieta\/(refeicao|registro)|financas\/categoria)\/\[id\]$/.test(name) ||
    name === 'trocar-senha'
  ) return 'form';
  return 'detail';
}

/** Geometria pura executada na UI; 0 = entrando, 1 = ativa, 2 = coberta pela próxima tela. */
export function navigationFrame(
  profile: RouteMotion,
  progress: number,
  width: number,
  height: number,
  direction: 1 | -1,
  reduceMotion: boolean,
) {
  'worklet';
  const p = Math.max(0, Math.min(2, progress));
  const entering = 1 - Math.min(p, 1);
  const covered = Math.max(p - 1, 0);
  const frame = { opacity: 1, translateX: 0, translateY: 0, scale: 1 };
  // Folhas e janelas são opacas por cima do que cobrem: a de baixo nunca esmaece.
  if (reduceMotion && (profile === 'window' || profile === 'pane')) {
    frame.opacity = 1 - entering;
    return frame;
  }
  if (reduceMotion || profile === 'fade') {
    frame.opacity = 1 - Math.abs(p - 1);
    return frame;
  }
  if (profile === 'window') {
    frame.opacity = 1 - entering;
    return frame;
  }
  if (profile === 'pane') {
    // Folhas trocam no mesmo lugar: sobem 14 px enquanto aparecem; a de baixo fica parada.
    frame.opacity = 1 - entering;
    frame.translateY = screenMotion.paneTravel * entering;
    return frame;
  }
  if (profile === 'reader') {
    frame.opacity = 1 - Math.abs(p - 1);
    frame.translateX = width * screenMotion.readerTravel * (entering - covered) * direction;
    return frame;
  }
  if (profile === 'form' || profile === 'overlay' || profile === 'conversation') {
    const fraction = profile === 'form' ? screenMotion.formTravel
      : profile === 'overlay' ? screenMotion.overlayTravel : screenMotion.conversationTravel;
    frame.opacity = 1 - entering;
    frame.translateY = height * fraction * entering;
    if (profile !== 'conversation') {
      frame.scale = 1 - (1 - screenMotion.enterScale) * entering - (1 - screenMotion.backgroundScale) * covered;
    }
    return frame;
  }
  if (profile === 'rise') {
    frame.translateY = height * entering;
    return frame;
  }
  if (profile === 'push') {
    frame.translateX = width * (entering - covered * screenMotion.pushParallax) * direction;
    frame.opacity = 1 - covered * (1 - screenMotion.pushDim);
    return frame;
  }
  // Inclui o fallback de zoom sem origem medida.
  frame.translateX = width * (entering - covered * screenMotion.detailParallax) * direction;
  frame.scale = 1 - (1 - screenMotion.backgroundScale) * covered;
  return frame;
}
