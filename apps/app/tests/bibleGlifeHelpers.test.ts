import { describe, expect, it } from 'vitest';

import {
  buildGlifeNoteDraft,
  deriveGlifePhase,
  extractBibleRefs,
  glifeMascotActivity,
  glifeStatusText,
  glifeSuggestions,
} from '../src/features/bible/components/glifeBibleHelpers';

describe('regras da folha Glife da Bíblia', () => {
  it('extrai referências bíblicas únicas e navegáveis da resposta', () => {
    const refs = extractBibleRefs('Veja Romanos 8:28, Gênesis 50:20 e também Romanos 8:28 de novo, além de Filipenses 1:6.');
    expect(refs.map((r) => r.label)).toEqual(['Romanos 8:28', 'Gênesis 50:20', 'Filipenses 1:6']);
    expect(refs[0]?.href).toBe('/biblia/ROM/8?v=28');
  });

  it('deriva os 5 estados do Glife e o texto de status correspondente', () => {
    expect(deriveGlifePhase({ status: 'submitted', streamingHasText: false, focused: false, hasDraft: false, listening: false, justFinished: false })).toBe('think');
    expect(deriveGlifePhase({ status: 'streaming', streamingHasText: false, focused: false, hasDraft: false, listening: false, justFinished: false })).toBe('think');
    expect(deriveGlifePhase({ status: 'streaming', streamingHasText: true, focused: false, hasDraft: false, listening: false, justFinished: false })).toBe('type');
    expect(deriveGlifePhase({ status: 'ready', streamingHasText: false, focused: true, hasDraft: false, listening: false, justFinished: false })).toBe('listen');
    expect(deriveGlifePhase({ status: 'ready', streamingHasText: false, focused: false, hasDraft: false, listening: false, justFinished: true })).toBe('happy');
    expect(deriveGlifePhase({ status: 'ready', streamingHasText: false, focused: false, hasDraft: false, listening: false, justFinished: false })).toBe('idle');

    expect(glifeMascotActivity('happy')).toBe('happy');
    expect(glifeMascotActivity('think')).toBe('thinking');
    expect(glifeStatusText('idle', 'Romanos 8:28')).toBe('Lendo Romanos 8:28 com você');
    expect(glifeStatusText('idle', null)).toBe('Pronto para ajudar');
    expect(glifeStatusText('happy', null)).toBe('Prontinho!');
  });

  it('muda as sugestões conforme há trecho aberto e monta nota ligada ao trecho', () => {
    expect(glifeSuggestions(true)[0]?.label).toBe('Explique em palavras simples');
    expect(glifeSuggestions(false, 'Salmos 23')[1]?.label).toBe('Resumo de Salmos 23');
    const draft = buildGlifeNoteDraft('Deus cuida de tudo.', 'Romanos 8:28');
    expect(draft.title).toBe('Estudo: Romanos 8:28');
    expect(draft.body).toContain('[[Romanos 8:28]]');
  });
});
