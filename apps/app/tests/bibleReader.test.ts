import type { Link } from '@glife/domain/links';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react-native', () => ({}));

import { passageActions, registerPassageAction, type PassageAction } from '../src/features/bible/components/actions';
import { linksByVerse } from '../src/features/bible/components/chapterLinks';
import { bibleHref, neighborChapter } from '../src/features/bible/components/navigation';

const link = (id: string, ref: string, source = 'a'): Link =>
  ({ id, target_type: 'bible', target_ref: ref, source_type: 'note', source_id: source, relation: 'ref', origin: 'markdown', deleted_at: null }) as Link;

describe('vínculos de um capítulo', () => {
  it('separa por versículo e guarda os do capítulo inteiro à parte', () => {
    const r = linksByVerse([link('1', 'JHN.3.16'), link('2', 'JHN.3.16-18'), link('3', 'JHN.3'), link('4', 'JHN.2.1'), link('5', 'JHN.2.25-3.2')], 'JHN', 3, 36);
    expect(r.byVerse.get(16)?.map((l) => l.id)).toEqual(['1', '2']);
    expect(r.byVerse.get(18)?.map((l) => l.id)).toEqual(['2']);
    expect(r.byVerse.get(2)?.map((l) => l.id)).toEqual(['5']);
    expect(r.byVerse.has(3)).toBe(false);
    expect(r.chapter.map((l) => l.id)).toEqual(['3']);
  });

  it('ignora ref inválida e versículo além do fim do capítulo', () => {
    const r = linksByVerse([link('1', 'lixo'), link('2', 'JHN.3.99')], 'JHN', 3, 36);
    expect(r.byVerse.size).toBe(0);
  });

  it('todas as notas do capítulo, sem repetir a mesma nota', () => {
    const r = linksByVerse([link('1', 'JHN.3.16', 'n1'), link('2', 'JHN.3.17', 'n1'), link('3', 'JHN.3', 'n2')], 'JHN', 3, 36);
    expect(r.sourceIds).toEqual(['n1', 'n2']);
  });
});

describe('navegação', () => {
  it('rota do leitor a partir da referência', () => {
    expect(bibleHref('JHN.3.16')).toBe('/biblia/JHN/3?v=16');
    expect(bibleHref('JHN.3.16-18')).toBe('/biblia/JHN/3?v=16');
    expect(bibleHref('PSA.23')).toBe('/biblia/PSA/23');
    expect(bibleHref('lixo')).toBeNull();
  });

  it('capítulo anterior e próximo atravessam livros e param nas pontas', () => {
    expect(neighborChapter('JHN', 3, 1)).toEqual({ book: 'JHN', chapter: 4 });
    expect(neighborChapter('MAL', 4, 1)).toEqual({ book: 'MAT', chapter: 1 });
    expect(neighborChapter('MAT', 1, -1)).toEqual({ book: 'MAL', chapter: 4 });
    expect(neighborChapter('GEN', 1, -1)).toBeNull();
    expect(neighborChapter('REV', 22, 1)).toBeNull();
  });
});

describe('ações do trecho', () => {
  it('registra e filtra por onde a ação vale', () => {
    const a: PassageAction = { id: 'teste-v', label: 'V', icon: (() => null) as never, appliesTo: 'verse', run: () => {} };
    const b: PassageAction = { id: 'teste-b', label: 'B', icon: (() => null) as never, appliesTo: 'both', run: () => {} };
    registerPassageAction(a);
    registerPassageAction(b);
    registerPassageAction(a);
    expect(passageActions('verse').filter((x) => x.id.startsWith('teste')).map((x) => x.id)).toEqual(['teste-v', 'teste-b']);
    expect(passageActions('chapter').filter((x) => x.id.startsWith('teste')).map((x) => x.id)).toEqual(['teste-b']);
  });
});

import { letterSpacingPx, lineHeightPreset, readMinutes, verseTypography } from '../src/features/bible/components/readerChrome';

describe('leitor: medidas do texto', () => {
  it('espaço entre letras em % do tamanho vira px', () => {
    expect(letterSpacingPx(19, 6)).toBeCloseTo(1.14, 5);
    expect(letterSpacingPx(20, -2)).toBeCloseTo(-0.4, 5);
    expect(letterSpacingPx(19, 0)).toBe(0);
  });

  it('minutos de leitura a 190 palavras por minuto, no mínimo 1', () => {
    expect(readMinutes(['palavra '.repeat(380)])).toBe(2);
    expect(readMinutes(['curto'])).toBe(1);
  });
});

import { rangeLabel } from '../src/features/bible/components/passageLabel';

describe('barra de seleção: referência dos versículos escolhidos', () => {
  it('junta versículos seguidos com traço e separa os soltos com vírgula', () => {
    expect(rangeLabel('PSA', 23, [2, 3, 4, 6])).toBe('Salmos 23:2–4, 6');
    expect(rangeLabel('PSA', 23, [5])).toBe('Salmos 23:5');
    expect(rangeLabel('JHN', 3, [17, 16])).toBe('João 3:16–17');
  });
});

describe('leitor: espaço entre as linhas', () => {
  it('mostra o mais perto do valor guardado', () => {
    const presets = [{ label: 'Compacto', value: 1.55 }, { label: 'Normal', value: 1.75 }, { label: 'Amplo', value: 2 }];
    expect(lineHeightPreset(1.75, presets)).toBe('Normal');
    expect(lineHeightPreset(1.6, presets)).toBe('Compacto');
    expect(lineHeightPreset(2.4, presets)).toBe('Amplo');
  });
});

describe('leitor: tipografia do versículo e spans aninhados', () => {
  it('no padrão do protótipo (18 px / 1,75) mantém -0,1 px e iguala a altura de linha no número e nos filhos', () => {
    const t = verseTypography({ fontSize: 18, lineHeight: 1.75, letterSpacing: 0, fontWeight: 400 }, -0.1);
    expect(t.fontSize).toBe(18);
    expect(t.lineHeight).toBe(32);
    expect(t.letterSpacing).toBe(-0.1);
    expect(t.numberLineHeight).toBe(32);
    expect(t.nested).toEqual({ fontSize: 18, lineHeight: 32, letterSpacing: -0.1, fontFamily: 'Literata_400Regular' });
  });

  it('acompanha os três níveis de entrelinhas e ajustes de tamanho e letras', () => {
    const compacto = verseTypography({ fontSize: 18, lineHeight: 1.55, letterSpacing: 0, fontWeight: 400 }, -0.1);
    const amplo = verseTypography({ fontSize: 22, lineHeight: 2, letterSpacing: 4, fontWeight: 400 }, -0.1);
    expect(compacto.lineHeight).toBe(28);
    expect(compacto.numberLineHeight).toBe(28);
    expect(amplo.lineHeight).toBe(44);
    expect(amplo.numberLineHeight).toBe(44);
    expect(amplo.letterSpacing).toBeCloseTo(0.88, 5);
    expect(amplo.nested).toEqual({ fontSize: 22, lineHeight: 44, letterSpacing: amplo.letterSpacing, fontFamily: 'Literata_400Regular' });
  });

  it('o peso escolhido vira a família da Literata, também nos spans aninhados', () => {
    const fina = verseTypography({ fontSize: 18, lineHeight: 1.75, letterSpacing: 0, fontWeight: 200 }, -0.1);
    const forte = verseTypography({ fontSize: 18, lineHeight: 1.75, letterSpacing: 0, fontWeight: 600 }, -0.1);
    expect(fina.fontFamily).toBe('Literata_200ExtraLight');
    expect(fina.nested.fontFamily).toBe('Literata_200ExtraLight');
    expect(verseTypography({ fontSize: 18, lineHeight: 1.75, letterSpacing: 0, fontWeight: 300 }, 0).fontFamily).toBe('Literata_300Light');
    expect(forte.fontFamily).toBe('Literata_600SemiBold');
  });
});
