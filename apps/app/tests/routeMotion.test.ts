import { describe, expect, it } from 'vitest';

import { getNavigationSource, getRouteMotion, navigationFrame, type RouteMotion } from '../src/shared/navigation/routeMotion';

const profiles: RouteMotion[] = ['fade', 'detail', 'form', 'overlay', 'reader', 'conversation', 'zoom', 'push', 'rise'];

describe('movimento escolhido pelo contexto', () => {
  it.each([
    ['(tabs)', 'fade'], ['entrar', 'fade'], ['verificacao', 'fade'], ['nao-encontrado', 'fade'],
    ['busca', 'overlay'], ['caixa-de-entrada', 'overlay'], ['ia/index', 'conversation'], ['ia/conversas', 'push'], ['ia/ajustes', 'push'],
    ['biblia/[livro]/[cap]', 'push'], ['biblia/busca', 'push'], ['biblia/livros', 'push'],
    ['nota/nova', 'form'], ['financas/nova-conta', 'form'], ['financas/investimento/novo', 'form'],
    ['financas/investimento/editar/[id]', 'form'], ['financas/caixinhas/formulario', 'form'],
    ['agenda/evento/novo', 'form'], ['agenda/lembrete/novo', 'form'],
    ['dieta/refeicao/novo', 'form'], ['dieta/registro/novo', 'form'], ['biblia/planos/novo', 'rise'],
    ['biblia/planos/[id]/editar', 'rise'],
    ['ajustes', 'detail'], ['ajustes/sincronizacao', 'detail'], ['ajustes/servidores', 'detail'], ['ajustes/open-finance', 'detail'],
    ['financas/conta/[id]', 'detail'], ['financas/investimento/[id]', 'push'], ['financas/investimentos', 'fade'],
    ['financas/fatura/[id]', 'detail'], ['financas/caixinhas/index', 'detail'],
    ['agenda/mes', 'detail'], ['agenda/evento/[id]', 'form'], ['agenda/lembrete/[id]', 'form'],
    ['dieta/refeicao/[id]', 'form'], ['dieta/registro/[id]', 'form'], ['dieta/historico', 'detail'],
    ['financas/categoria/[id]', 'form'], ['trocar-senha', 'form'],
    ['galeria/index', 'detail'], ['galeria/foto/[id]', 'fade'],
    ['pasta/[id]', 'detail'], ['tags/[id]', 'detail'], ['biblia/traducoes', 'push'],
    ['biblia/planos/[id]/index', 'push'], ['modulo-futuro/detalhe', 'detail'],
  ])('%s recebe perfil %s', (route, want) => {
    expect(getRouteMotion(route)).toBe(want);
  });

  it('nota nova entra como formulário e nota existente como detalhe', () => {
    expect(getRouteMotion('nota/[id]', { id: 'n1', nova: '1' })).toBe('form');
    expect(getRouteMotion('nota/[id]', { id: 'n1' })).toBe('detail');
  });

  it('expansão exige origem ligada à mesma nota; links sem origem continuam navegáveis', () => {
    const params = { id: 'n1', entrada: 'expandir', origem: 'today:note:n1' };
    expect(getRouteMotion('nota/[id]', params)).toBe('zoom');
    expect(getNavigationSource(params)).toBe('today-note-n1');
    expect(getNavigationSource({ ...params, origem: 'today-note-n1' })).toBe('today-note-n1');
    expect(getRouteMotion('nota/[id]', { ...params, origem: 'today:note:outra' })).toBe('detail');
    expect(getRouteMotion('nota/[id]', { id: 'n1', entrada: 'expandir' })).toBe('detail');
    expect(getNavigationSource({ id: ['n1'], origem: ['today:note:n1'] })).toBeUndefined();
  });
});

describe('geometria da transição', () => {
  it.each(profiles)('%s termina em identidade, sem texto apagado ou escala residual', (profile) => {
    expect(navigationFrame(profile, 1, 360, 800, 1, false)).toEqual({ opacity: 1, translateX: 0, translateY: 0, scale: 1 });
  });

  it('detalhes entram pela direita e recuam em paralaxe, proporcionalmente à janela', () => {
    expect(navigationFrame('detail', 0, 360, 800, 1, false).translateX).toBe(360);
    expect(navigationFrame('detail', 0.5, 360, 800, 1, false).translateX).toBe(180);
    expect(navigationFrame('detail', 1.5, 360, 800, 1, false).translateX).toBeLessThan(0);
    expect(navigationFrame('detail', 0.5, 1440, 800, 1, false).translateX).toBe(720);
  });

  it('detalhe do ativo: entra inteiro pela direita e a carteira fica a 30% da largura, meio apagada e sem encolher', () => {
    expect(navigationFrame('push', 0, 360, 800, 1, false)).toEqual({ opacity: 1, translateX: 360, translateY: 0, scale: 1 });
    expect(navigationFrame('push', 2, 360, 800, 1, false)).toEqual({ opacity: 0.5, translateX: -108, translateY: 0, scale: 1 });
  });

  it('novo plano sobe inteiro de baixo em 400 ms, sem encolher', () => {
    expect(navigationFrame('rise', 0, 360, 800, 1, false)).toEqual({ opacity: 1, translateX: 0, translateY: 800, scale: 1 });
    expect(navigationFrame('rise', 0.5, 360, 800, 1, false)).toEqual({ opacity: 1, translateX: 0, translateY: 400, scale: 1 });
  });

  it('replace para trás espelha o movimento de ambas as telas', () => {
    for (const progress of [0, 0.5, 1.5, 2]) {
      const forward = navigationFrame('detail', progress, 360, 800, 1, false);
      const back = navigationFrame('detail', progress, 360, 800, -1, false);
      expect(back.translateX).toBe(-forward.translateX);
    }
  });

  it('formulário sobe uma distância curta e não atravessa toda a altura', () => {
    const start = navigationFrame('form', 0, 360, 800, 1, false);
    expect(start.translateY).toBeGreaterThan(0);
    expect(start.translateY).toBeLessThan(100);
    expect(start.opacity).toBe(0);
  });

  it('leitura preserva escala e não move o texto verticalmente', () => {
    const frame = navigationFrame('reader', 0.5, 360, 800, 1, false);
    expect(frame.scale).toBe(1);
    expect(frame.translateY).toBe(0);
    expect(frame.translateX).toBeGreaterThan(0);
    expect(frame.translateX).toBeLessThan(30);
  });

  it.each(profiles)('reduzir movimento elimina deslocamento e zoom de %s', (profile) => {
    for (const progress of [0, 0.5, 1, 1.5, 2]) {
      const frame = navigationFrame(profile, progress, 360, 800, -1, true);
      expect(frame.translateX).toBe(0);
      expect(frame.translateY).toBe(0);
      expect(frame.scale).toBe(1);
      expect(frame.opacity).toBeGreaterThanOrEqual(0);
      expect(frame.opacity).toBeLessThanOrEqual(1);
    }
  });

  it('mola que extrapola o progresso não inverte a tela nem produz opacidade inválida', () => {
    for (const profile of profiles) {
      expect(navigationFrame(profile, -0.1, 360, 800, 1, false)).toEqual(navigationFrame(profile, 0, 360, 800, 1, false));
      expect(navigationFrame(profile, 2.1, 360, 800, 1, false)).toEqual(navigationFrame(profile, 2, 360, 800, 1, false));
    }
  });
});
