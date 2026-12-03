import { describe, expect, it } from 'vitest';

import { NOTICE_TEXT_MAX, noticeText } from '../index.ts';

const UUID = '41aa0000-0000-4000-8000-000000000001';

describe('noticeText: descrição do aviso em texto limpo', () => {
  it('mantém todas as linhas', () => {
    expect(noticeText('Depois do jantar\nCom água\nAntes de dormir')).toBe('Depois do jantar\nCom água\nAntes de dormir');
  });

  it('tira as marcas de ênfase e deixa o conteúdo', () => {
    expect(noticeText('**Forte** e *leve*, __outro__ e _mais_, ~~riscado~~, ==marca== e ++sublinhado++')).toBe(
      'Forte e leve, outro e mais, riscado, marca e sublinhado',
    );
  });

  it('não come caracteres que não são ênfase', () => {
    expect(noticeText('arquivo_novo_final e 2 * 3 = 6')).toBe('arquivo_novo_final e 2 * 3 = 6');
  });

  it('títulos e citações perdem a marca', () => {
    expect(noticeText('# Compras\n## Feira\n> lembrar do pão')).toBe('Compras\nFeira\nlembrar do pão');
  });

  it('listas viram marcadores; tarefas viram caixinhas; numeradas ficam', () => {
    expect(noticeText('- arroz\n* feijão\n  + alho\n- [ ] leite\n- [x] café\n1. primeiro\n2. segundo')).toBe(
      '• arroz\n• feijão\n  • alho\n☐ leite\n☑ café\n1. primeiro\n2. segundo',
    );
  });

  it('links mostram o texto; links de entidade sem apelido e embutidos somem', () => {
    const md = `Ler [[Reunião com pastor]] e [[Jo 3:16]], ver [[tx:${UUID}|Mercado]] e [[tx:${UUID}]]\n![[media:${UUID}]]\n[site](https://x.dev) ![foto](https://x.dev/a.png)`;
    expect(noticeText(md)).toBe('Ler Reunião com pastor e Jo 3:16, ver Mercado e\nsite');
  });

  it('bloco de código perde só as cercas; código em linha perde as crases', () => {
    expect(noticeText('Rodar `pnpm test`\n```\n- *não* mexe\n```')).toBe('Rodar pnpm test\n- *não* mexe');
  });

  it('linhas de separação somem e espaços sobrando também', () => {
    expect(noticeText('Antes   \r\n\r\n\r\n---\r\n\r\nDepois\t')).toBe('Antes\n\nDepois');
  });

  it('vazio ou só espaços vira vazio', () => {
    expect(noticeText('  \n \n')).toBe('');
  });

  it(`corta em ${NOTICE_TEXT_MAX} caracteres com reticências, sem espaço antes`, () => {
    const out = noticeText(`${'a'.repeat(NOTICE_TEXT_MAX - 1)} ${'b'.repeat(50)}`);
    expect(out).toBe(`${'a'.repeat(NOTICE_TEXT_MAX - 1)}…`);
    expect(noticeText('abcdef', 3)).toBe('abc…');
  });
});
