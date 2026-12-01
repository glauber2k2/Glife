import { describe, expect, it } from 'vitest';

import { friendlyName, merchantKey } from '../merchant.ts';

describe('merchantKey', () => {
  it.each([
    ['PAG*JOSEDASILVA', 'PAG*JOSEDASILVA'],
    ['UBER *TRIP HELP.UBER.COM', 'UBER'],
    ['MAGALU*LOJA 0042 PARC 01/10', 'MAGALU'],
    ['Pão de Açúcar 1234', 'PAO DE ACUCAR'],
    ['  NETFLIX.COM   ', 'NETFLIX'],
    ['IFD*RESTAURANTE BOM SABOR', 'RESTAURANTE BOM SABOR'],
  ])('chave de %s', (raw, key) => expect(merchantKey(raw)).toBe(key));

  it('Pix usa o recebedor', () => expect(merchantKey('PIX ENVIADO MARIA S OLIVEIRA', 'Maria S. Oliveira')).toBe('MARIA S OLIVEIRA'));
  it('nunca passa de 80 caracteres', () => expect(merchantKey('X'.repeat(200)).length).toBe(80));
  it('texto só com números ainda gera chave', () => expect(merchantKey('123456')).toBe('123456'));
});

describe('friendlyName', () => {
  it('nome legível', () => {
    expect(friendlyName('UBER *TRIP HELP.UBER.COM')).toBe('Uber');
    expect(friendlyName('PAO DE ACUCAR 1234')).toBe('Pao De Acucar');
  });
  it('Pix enviado e recebido', () => {
    expect(friendlyName('PIX ENVIADO X', 'Maria S. Oliveira')).toBe('Pix para Maria S. Oliveira');
    expect(friendlyName('PIX RECEBIDO Y', null, 'Clínica Sorriso')).toBe('Pix de Clínica Sorriso');
  });
  it('limita a 200 caracteres', () => expect(friendlyName('A B '.repeat(100)).length).toBeLessThanOrEqual(200));
});
