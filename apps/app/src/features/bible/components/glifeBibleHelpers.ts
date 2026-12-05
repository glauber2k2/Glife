// Regras puras da folha Glife na Bíblia: extração de versículos tocáveis, sugestões contextuais, fases do mascote
// (repouso · ouvindo · pensando · escrevendo · pronto) e rascunho de nota ligada ao trecho.
import { findBibleRefs, formatRef, toOsis } from '@glife/domain/bible';

import type { MascotActivity } from '@/shared/ui';

import { bibleHref } from './navigation';

export type GlifePhase = 'idle' | 'listen' | 'think' | 'type' | 'happy';

export interface GlifeRefChip {
  label: string;
  osis: string;
  href: string;
}

const MAX_REF_CHIPS = 6;

/** Encontra referências bíblicas citadas na resposta do Glife (únicas e navegáveis). */
export function extractBibleRefs(text: string): GlifeRefChip[] {
  const seen = new Set<string>();
  const out: GlifeRefChip[] = [];
  for (const found of findBibleRefs(text)) {
    const osis = toOsis(found.ref);
    if (seen.has(osis)) continue;
    const href = bibleHref(osis);
    if (!href) continue;
    seen.add(osis);
    out.push({ label: formatRef(found.ref, 'name'), osis, href });
    if (out.length >= MAX_REF_CHIPS) break;
  }
  return out;
}

export function deriveGlifePhase(input: {
  status: 'ready' | 'submitted' | 'streaming' | 'error';
  streamingHasText: boolean;
  focused: boolean;
  hasDraft: boolean;
  listening: boolean;
  justFinished: boolean;
}): GlifePhase {
  if (input.status === 'submitted') return 'think';
  if (input.status === 'streaming') return input.streamingHasText ? 'type' : 'think';
  if (input.listening || input.focused || input.hasDraft) return 'listen';
  if (input.justFinished) return 'happy';
  return 'idle';
}

export function glifeMascotActivity(phase: GlifePhase): MascotActivity {
  switch (phase) {
    case 'listen':
      return 'listening';
    case 'think':
      return 'thinking';
    case 'type':
      return 'typing';
    case 'happy':
      return 'happy';
    default:
      return 'peek';
  }
}

export function glifeStatusText(phase: GlifePhase, contextLabel: string | null): string {
  switch (phase) {
    case 'listen':
      return 'Ouvindo você…';
    case 'think':
      return 'Pensando…';
    case 'type':
      return 'Escrevendo…';
    case 'happy':
      return 'Prontinho!';
    default:
      return contextLabel ? `Lendo ${contextLabel} com você` : 'Pronto para ajudar';
  }
}

export interface GlifeSuggestion {
  key: string;
  label: string;
  icon: 'bulb' | 'compass' | 'heart' | 'link' | 'scroll' | 'target';
}

export function glifeSuggestions(hasContext: boolean, resumeLabel?: string): readonly GlifeSuggestion[] {
  if (hasContext) {
    return [
      { key: 'explicar', label: 'Explique em palavras simples', icon: 'bulb' },
      { key: 'contexto', label: 'Qual é o contexto?', icon: 'compass' },
      { key: 'aplicar', label: 'Como aplicar hoje?', icon: 'heart' },
      { key: 'ligados', label: 'Onde mais a Bíblia fala disso?', icon: 'link' },
    ];
  }
  return [
    { key: 'graca', label: 'O que é graça?', icon: 'bulb' },
    { key: 'resumo', label: resumeLabel ? `Resumo de ${resumeLabel}` : 'Resumo de Romanos 8', icon: 'scroll' },
    { key: 'ansiedade', label: 'Versículos para ansiedade', icon: 'heart' },
    { key: 'plano', label: 'Monte um plano para mim', icon: 'target' },
  ];
}

export function glifeFollowUps(hasContext: boolean): readonly string[] {
  return hasContext ? ['Dê um exemplo prático', 'Resuma em 3 pontos'] : ['Aprofunde um pouco mais', 'Mostre mais versículos'];
}

export function buildGlifeNoteDraft(answerText: string, contextLabel: string | null): { title: string; body: string } {
  const title = contextLabel ? `Estudo: ${contextLabel}` : 'Nota do Glife · Bíblia';
  const refLine = contextLabel ? `[[${contextLabel}]]\n\n` : '';
  return { title, body: `${refLine}${answerText.trim()}` };
}
