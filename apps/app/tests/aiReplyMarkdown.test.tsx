import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// Desenha a resposta do Glife sem o runtime do React Native: cada Text vira <span> com variante e estilo marcados.
vi.mock('react-native', () => ({
  Linking: { openURL: vi.fn() },
  View: ({ children }: { children?: ReactNode }) => createElement('div', null, children),
}));
vi.mock('@/shared/ui', () => ({
  Text: ({ children, variant, style }: { children?: ReactNode; variant?: string; style?: unknown }) =>
    createElement('span', { 'data-variant': variant, 'data-style': JSON.stringify(style ?? null) }, children),
  makeStyles: (fn: (theme: unknown) => unknown) => () =>
    fn({
      type: { aiReply: { fontSize: 16, lineHeight: 23 }, button: { font: 'bold-font' }, mono: { font: 'mono-font' } },
      space: { 0.5: 2, 1: 4, 1.5: 6, 2: 8, 3: 12, 4: 16 },
      hairline: 1,
      colors: { textSecondary: 'gray', accentInk: 'blue', accentSoft: 'lightblue', highlight: { yellow: 'yellow' }, surfaceSunken: 'beige' },
    }),
}));

import { ReplyMarkdown } from '../src/features/ai/components/ReplyMarkdown';

const html = (markdown: string) => renderToStaticMarkup(createElement(ReplyMarkdown, { markdown }));

describe('resposta do Glife em Markdown', () => {
  it('não mostra os asteriscos e desenha o negrito', () => {
    const out = html('Você gastou **R$ 120** no mês.');
    expect(out).not.toContain('**');
    expect(out).toContain('bold-font');
    expect(out).toContain('R$ 120');
  });

  it('desenha listas com marcador em vez de hífen', () => {
    const out = html('Resumo:\n\n- mercado\n- farmácia');
    expect(out).toContain('•');
    expect(out).not.toMatch(/>- /);
    expect(out).toContain('mercado');
    expect(out).toContain('farmácia');
  });

  it('numera listas ordenadas e tira o # dos títulos', () => {
    const out = html('### Plano\n\n1. Acordar\n2. Orar');
    expect(out).not.toContain('#');
    expect(out).toContain('Plano');
    expect(out).toContain('1.');
    expect(out).toContain('2.');
  });

  it('usa a variante aiReply em todo texto da resposta', () => {
    const out = html('Oi *você*');
    expect(out).toContain('data-variant="aiReply"');
    expect(out).not.toContain('*você*');
  });

  it('mostra texto simples sem mudança', () => {
    expect(html('Tudo certo por aqui.')).toContain('Tudo certo por aqui.');
  });
});
