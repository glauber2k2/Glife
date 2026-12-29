import { describe, expect, it, vi } from 'vitest';
import type { ScreenInterpolationProps } from 'react-native-screen-transitions';

import { createScreenTransitions } from '../src/shared/navigation/screenTransitions';
import * as tokens from '../src/shared/ui/theme/tokens';
import type { Theme } from '../src/shared/ui/theme';

// Easing carrega módulos nativos; a geometria e a seleção de opções abaixo são as de produção.
vi.mock('react-native-reanimated', () => ({ Easing: { bezier: () => (value: number) => value }, ReduceMotion: { Never: 'never' } }));

const theme: Theme = {
  ...tokens, scheme: 'light', scale: 1, colors: tokens.palettes.light, type: tokens.typeScale, hairline: tokens.hairlineWidth,
};

function input(meta: Record<string, unknown>, progress = 0.5, sourceWidth: number | null = null): ScreenInterpolationProps {
  return {
    active: { meta }, progress, layouts: { screen: { width: 360, height: 800 } },
    bounds: () => ({
      link: () => sourceWidth === null ? null : { source: { bounds: { width: sourceWidth, height: 100 } } },
      navigation: { zoom: () => ({ clip: { x: 0, y: 0, width: 180, height: 400 } }) },
    }),
  } as unknown as ScreenInterpolationProps;
}

describe('opções entregues ao motor de transições', () => {
  it('preserva estado no web e Android e impede descartar formulários por gesto', () => {
    const resolve = createScreenTransitions(theme, false);
    const form = resolve({ route: { name: 'agenda/evento/novo' } });
    expect(form.inactiveBehavior).toBe('keep');
    expect(form.gestureEnabled).toBe(false);
    const detail = resolve({ route: { name: 'financas/conta/[id]' } });
    expect(detail.gestureEnabled).toBe(true);
    expect(detail.gestureDirection).toEqual({ gesture: 'horizontal', area: 'edge' });
  });

  it.each([false, true])('permite interação com a rota ativa de tela cheia com reduzir movimento = %s', (reduceMotion) => {
    const resolve = createScreenTransitions(theme, reduceMotion);
    for (const name of ['financas/conta/[id]', 'agenda/evento/novo', 'biblia/[livro]/[cap]', 'nota/[id]']) {
      const options = resolve({ route: { name } });
      expect(options.backdropBehavior).toBe('passthrough');
      expect(options.inactiveBehavior).toBe('keep');
    }
  });

  it('editor e lista de compras mantêm rascunhos: gesto só em telas de consulta conhecidas', () => {
    const resolve = createScreenTransitions(theme, false);
    for (const name of ['nota/[id]', 'financas/compra/[id]', 'modulo-futuro/detalhe']) {
      const options = resolve({ route: { name, params: { id: 'n1', entrada: 'expandir', origem: 'today:note:n1' } } });
      expect(options.gestureEnabled).toBe(false);
    }
  });

  it('anima replace na única posição da pilha sem repetir a entrada inicial após mudar o tema', () => {
    const lifecycle = {};
    const resolve = createScreenTransitions(theme, false, lifecycle);
    expect(resolve({ route: { name: 'biblia/[livro]/[cap]', key: 'inicial' } }).experimental_animateOnInitialMount).toBe(false);
    expect(resolve({ route: { name: 'biblia/[livro]/[cap]', key: 'anterior', params: { volta: '1' } } }).experimental_animateOnInitialMount).toBe(true);
    const afterTheme = createScreenTransitions({ ...theme, colors: tokens.palettes.dark }, false, lifecycle);
    expect(afterTheme({ route: { name: 'biblia/[livro]/[cap]', key: 'seguinte' } }).experimental_animateOnInitialMount).toBe(true);
  });

  it('detalhe do ativo e rotas da Bíblia empurram em 420 ms; novo plano sobe em 400 ms', () => {
    const resolve = createScreenTransitions(theme, false);
    const options = resolve({ route: { name: 'financas/investimento/[id]' } });
    expect(options.transitionSpec?.open).toMatchObject({ duration: 420 });
    expect(options.transitionSpec?.close).toMatchObject({ duration: 420 });
    expect(options.screenStyleInterpolator!(input(options.meta!, 2))?.content).toMatchObject({ style: { borderRadius: 0 } });
    const reader = resolve({ route: { name: 'biblia/[livro]/[cap]' } });
    expect(reader.transitionSpec?.open).toMatchObject({ duration: 420 });
    const plan = resolve({ route: { name: 'biblia/planos/novo' } });
    expect(plan.transitionSpec?.open).toMatchObject({ duration: 400 });
    expect(plan.transitionSpec?.close).toMatchObject({ duration: 240 });
  });

  it('zoom solicita a origem antes de consultar o link para não esperar por uma medição que nunca iniciou', () => {
    const options = createScreenTransitions(theme, false)({ route: { name: 'nota/[id]', params: { id: 'n1', entrada: 'expandir', origem: 'today:note:n1' } } });
    let measured = false;
    const args = input(options.meta!);
    args.bounds = (() => ({
      link: () => measured ? { source: { bounds: { width: 100, height: 100 } } } : null,
      navigation: { zoom: () => { measured = true; return { clip: { x: 0, y: 0, width: 180, height: 400 } }; } },
    })) as unknown as ScreenInterpolationProps['bounds'];
    expect(options.screenStyleInterpolator!(args)?.clip).toEqual({ x: 0, y: 0, width: 180, height: 400 });
  });

  it('reduzir movimento usa fade de 160 ms em ambos os sentidos e desativa gestos', () => {
    const resolve = createScreenTransitions(theme, true);
    for (const name of ['busca', 'nota/[id]', 'financas/conta/[id]', 'agenda/evento/novo', 'biblia/[livro]/[cap]', 'ia']) {
      const options = resolve({ route: { name, params: { id: 'n1', entrada: 'expandir', origem: 'today:note:n1' } } });
      expect(options.gestureEnabled).toBe(false);
      expect(options.transitionSpec?.open).toMatchObject({ duration: 160 });
      expect(options.transitionSpec?.close).toMatchObject({ duration: 160 });
      const output = options.screenStyleInterpolator!(input(options.meta!, 0.5, 100));
      expect(output?.clip).toBeUndefined();
      expect(output?.content).toMatchObject({ style: { opacity: 0.5, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] } });
    }
  });

  it('a tela de saída segue os metadados do destino, inclusive o replace para trás', () => {
    const resolve = createScreenTransitions(theme, false);
    const previous = resolve({ route: { name: 'ajustes' } });
    const next = resolve({ route: { name: 'financas/conta/[id]', params: { volta: '1' } } });
    expect(previous.screenStyleInterpolator!(input(next.meta!))?.content).toMatchObject({ style: { transform: [{ translateX: -180 }, { translateY: 0 }, { scale: 1 }] } });
  });

  it('voltar no histórico não reutiliza o sentido invertido de um replace anterior', () => {
    const options = createScreenTransitions(theme, false)({ route: { name: 'financas/conta/[id]', params: { volta: '1' } } });
    const args = input(options.meta!);
    args.active.closing = 1;
    expect(options.screenStyleInterpolator!(args)?.content).toMatchObject({ style: { transform: [{ translateX: 180 }, { translateY: 0 }, { scale: 1 }] } });
  });

  it.each([null, 0])('origem sem dimensão (%s) usa fallback visível, sem clipping de zoom', (width) => {
    const options = createScreenTransitions(theme, false)({ route: { name: 'nota/[id]', params: { id: 'n1', entrada: 'expandir', origem: 'today:note:n1' } } });
    const output = options.screenStyleInterpolator!(input(options.meta!, 0.5, width));
    expect(output?.clip).toBeUndefined();
    expect(output?.content).toMatchObject({ style: { transform: [{ translateX: 180 }, { translateY: 0 }, { scale: 1 }] } });
  });

  it('origem medida habilita o clipping produzido pela biblioteca', () => {
    const options = createScreenTransitions(theme, false)({ route: { name: 'nota/[id]', params: { id: 'n1', entrada: 'expandir', origem: 'today:note:n1' } } });
    expect(options.screenStyleInterpolator!(input(options.meta!, 0.5, 100))?.clip).toEqual({ x: 0, y: 0, width: 180, height: 400 });
  });

  it('fundo da transição acompanha o tema escuro e a tela ativa termina sem raio residual', () => {
    const dark = { ...theme, scheme: 'dark' as const, colors: tokens.palettes.dark };
    const options = createScreenTransitions(dark, false)({ route: { name: 'ajustes' } });
    expect(options.screenStyleInterpolator!(input(options.meta!, 1))?.content).toMatchObject({ style: { backgroundColor: dark.colors.bg, opacity: 1, borderRadius: 0 } });
  });
});
