import { describe, expect, it } from 'vitest';

import { setClearance, toastBottom } from '../src/shared/ui/toastPlacement';

const spacing = { gap: 16, fallback: 32 };

describe('posição do aviso acima das barras do rodapé', () => {
  it('sem barra visível, fica junto ao fundo (acima da área segura)', () => {
    expect(toastBottom(new Map(), 24, spacing)).toBe(24 + 32);
  });

  it('com barra de abas, flutua acima do topo dela', () => {
    const bars = setClearance(new Map(), 'tabs', 112);
    expect(toastBottom(bars, 24, spacing)).toBe(112 + 16);
  });

  it('com várias barras, fica acima da mais alta', () => {
    let bars = setClearance(new Map(), 'tabs', 112);
    bars = setClearance(bars, 'cta', 140);
    expect(toastBottom(bars, 24, spacing)).toBe(140 + 16);
  });

  it('barra que some deixa de empurrar o aviso', () => {
    const bars = setClearance(setClearance(new Map(), 'tabs', 112), 'tabs', null);
    expect(toastBottom(bars, 24, spacing)).toBe(24 + 32);
  });

  it('não troca o mapa quando nada muda (sem renderização à toa)', () => {
    const bars = setClearance(new Map(), 'tabs', 112);
    expect(setClearance(bars, 'tabs', 112)).toBe(bars);
    const empty = new Map<string, number>();
    expect(setClearance(empty, 'cta', null)).toBe(empty);
  });

  it('barra ainda sem medida não conta', () => {
    expect(toastBottom(setClearance(new Map(), 'cta', 0), 24, spacing)).toBe(24 + 32);
  });
});
