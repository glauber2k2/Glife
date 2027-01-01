// Sorteio de senhas e frases, com as escolhas de quem usa. O mesmo na folha do gerador e na Nova senha.
import { GENERATOR_DEFAULTS, blankContent, generatePassword, generatePhrase, type GeneratorOptions } from '@glife/domain/vault';
import { useState } from 'react';

import { randomBytes } from '../data/services';
import { useVault } from './VaultProvider';

export type GeneratorKind = 'random' | 'phrase';
interface Choices {
  kind: GeneratorKind;
  options: GeneratorOptions;
  words: number;
  /** a frase termina com um número */
  number: boolean;
}

const draw = ({ kind, options, words, number }: Choices) => (kind === 'random' ? generatePassword(options, randomBytes) : generatePhrase(words, randomBytes, '-', number));

/** `initial`: senha já sorteada antes (rascunho que voltou). */
export function useGenerator(kind: GeneratorKind = 'random', initial?: string) {
  const { session, generated } = useVault();
  const [state, setState] = useState(() => {
    const choices: Choices = { kind, options: { ...GENERATOR_DEFAULTS, avoidSimilar: true }, words: 6, number: true };
    return { ...choices, value: initial ?? draw(choices), turns: 0 };
  });
  /** `shuffle`: as letras giram até parar; a régua troca direto, para acompanhar o dedo. */
  const change = (next: Partial<Choices>, shuffle = true) =>
    setState((now) => {
      const choices = { ...now, ...next };
      return { ...choices, value: draw(choices), turns: now.turns + (shuffle ? 1 : 0) };
    });
  /** Guarda a senha em "Geradas antes" (cifrada, 30 dias): se o formulário se perder, ela não se perde. */
  const remember = async () => {
    try {
      await generated.add(session.sealVersion(null, { ...blankContent('login', new Date().toISOString()), password: state.value }));
    } catch {
      // Sem a cópia, a senha ainda segue para onde ia.
    }
  };
  return { ...state, change, remember };
}
export type Generator = ReturnType<typeof useGenerator>;
