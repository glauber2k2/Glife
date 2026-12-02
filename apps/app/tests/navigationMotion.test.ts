import { describe, expect, it } from 'vitest';
import type { Href } from 'expo-router';

import {
  asBackHref,
  isTabBarHidden,
  getTabIndicatorX,
  getTabLineInsets,
  getTabLineMotion,
  isBackParams,
} from '../src/shared/navigation/navigationMotion';

describe('voltar por troca de tela', () => {
  it('marca o endereço com volta=1 (texto, com ou sem consulta, e objeto)', () => {
    expect(asBackHref('/biblia/GEN/2' as Href)).toBe('/biblia/GEN/2?volta=1');
    expect(asBackHref('/biblia/GEN/2?plano=x' as Href)).toBe('/biblia/GEN/2?plano=x&volta=1');
    expect(asBackHref({ pathname: '/pasta/[id]', params: { id: 'a' } })).toEqual({ pathname: '/pasta/[id]', params: { id: 'a', volta: '1' } });
  });

  it('identifica somente a marca explícita de voltar', () => {
    expect(isBackParams({ volta: '1' })).toBe(true);
    expect(isBackParams({})).toBe(false);
    expect(isBackParams(undefined)).toBe(false);
  });
});

describe('pílula da aba ativa', () => {
  it('a pílula da aba ativa fica centrada na casa (o + ocupa o meio)', () => {
    expect(getTabIndicatorX(0, 4, 500, 52)).toBe(24);
    expect(getTabIndicatorX(2, 4, 500, 52)).toBe(324);
    expect(getTabIndicatorX(0, 4, 0, 52)).toBeNull();
  });
});

describe('linha da aba ativa', () => {
  it('fica sobre as quatro abas, recuada da borda de cada espaço, e pula a caixa de entrada', () => {
    // 500 px em 5 espaços de 100; recuo 22
    expect([0, 1, 2, 3].map((index) => getTabLineInsets(index, 4, 500, 22))).toEqual([
      { left: 22, right: 422 },
      { left: 122, right: 322 },
      { left: 322, right: 122 },
      { left: 422, right: 22 },
    ]);
  });

  it('acompanha o redimensionamento da barra', () => {
    expect(getTabLineInsets(2, 4, 1000, 22)).toEqual({ left: 622, right: 222 });
  });

  it('também reserva a caixa de entrada com quantidade ímpar de abas', () => {
    expect([0, 1, 2].map((index) => getTabLineInsets(index, 3, 400, 22))).toEqual([
      { left: 22, right: 322 },
      { left: 122, right: 222 },
      { left: 322, right: 22 },
    ]);
  });

  it('some antes de medir a barra ou quando não há aba ativa', () => {
    expect(getTabLineInsets(0, 4, 0, 22)).toBeNull();
    expect(getTabLineInsets(0, 0, 500, 22)).toBeNull();
    expect(getTabLineInsets(-1, 4, 500, 22)).toBeNull();
    expect(getTabLineInsets(4, 4, 500, 22)).toBeNull();
  });

  it('estica: a borda da frente vai na mola de toque e a de trás segue na de ênfase', () => {
    expect(getTabLineMotion(1)).toEqual({ left: 'trail', right: 'lead' });
    expect(getTabLineMotion(-1)).toEqual({ left: 'lead', right: 'trail' });
  });
});

describe('isTabBarHidden', () => {
  it('só esconde com tabBarStyle display none', () => {
    expect(isTabBarHidden(undefined)).toBe(false);
    expect(isTabBarHidden({})).toBe(false);
    expect(isTabBarHidden({ tabBarStyle: { display: 'flex' } })).toBe(false);
    expect(isTabBarHidden({ tabBarStyle: { display: 'none' } })).toBe(true);
  });
});
