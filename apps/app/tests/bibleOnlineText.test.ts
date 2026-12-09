import { afterEach, describe, expect, it, vi } from 'vitest';

import { createOnlineText } from '../src/features/bible/data/onlineText';

const json = (value: unknown, headers?: Record<string, string>) => new Response(JSON.stringify(value), { headers });
const nvi = (overrides = {}) => ({
  book: { abbrev: { pt: 'jo' }, version: 'nvi' },
  chapter: { number: 3, verses: 3 },
  verses: [{ number: 1, text: 'Primeiro texto de teste.' }, { number: 3, text: 'Terceiro texto.' }, { number: 4, text: 'Último texto.' }],
  ...overrides,
});
const bkj = (slug: string, verse: number, text = `Texto de teste ${verse}`) => ({ slug: `${slug}-${verse}`, verse_number: String(verse), content: { rendered: `<p>${text}</p>`, protected: false } });

afterEach(() => vi.useRealTimers());

describe('BKJ e NVI no leitor nativo', () => {
  it('oferece as três traduções em português sem abrir navegador ou buscar texto antecipadamente', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const list = await createOnlineText(fetcher).translations();
    expect(list.map((t) => [t.id, t.abbr, t.source])).toEqual([['online-bkj', 'BKJ', 'online'], ['online-nvi', 'NVI', 'online'], ['online-ntlh', 'NTLH', 'online']]);
    expect(list.every((t) => t.credit && t.name)).toBe(true);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('mantém os números originais da NVI, inclusive lacunas, e reutiliza um capítulo já aberto', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json(nvi()));
    const source = createOnlineText(fetcher);
    const first = await source.chapter('online-nvi', 'JHN', 3);
    expect(first).toEqual(['Primeiro texto de teste.', '', 'Terceiro texto.', 'Último texto.']);
    expect(await source.chapter('online-nvi', 'JHN', 3)).toEqual(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String(fetcher.mock.calls[0]![0])).toBe('https://abibliadigital.api.br/api/verses/nvi/jo/3');
  });

  it('distingue Jó e João e não faz requisição para livro, capítulo ou tradução inválidos', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json(nvi({ book: { abbrev: { pt: 'job' }, version: 'nvi' } })));
    const source = createOnlineText(fetcher);
    await source.chapter('online-nvi', 'JOB', 3);
    expect(String(fetcher.mock.calls[0]![0])).toContain('/nvi/job/3');
    expect(await source.chapter('online-nvi', 'JHN', 22)).toBeNull();
    expect(await source.chapter('online-nvi', 'XXX', 1)).toBeNull();
    expect(await source.chapter('online-nvi', 'JHN', 1.5)).toBeNull();
    expect(await source.chapter('blivre', 'JHN', 3)).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each([
    nvi({ book: { abbrev: { pt: 'gn' }, version: 'nvi' } }),
    nvi({ chapter: { number: 2, verses: 4 } }),
    nvi({ verses: [{ number: 1, text: 'a' }, { number: 1, text: 'b' }, { number: 3, text: 'c' }] }),
    nvi({ verses: [{ number: 177, text: 'fora da numeração válida' }] }),
  ])('recusa resposta de outro capítulo ou numeração inválida sem envenenar o cache', async (bad) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json(bad)).mockResolvedValueOnce(json(nvi()));
    const source = createOnlineText(fetcher);
    await expect(source.chapter('online-nvi', 'JHN', 3)).rejects.toThrow();
    await expect(source.chapter('online-nvi', 'JHN', 3)).resolves.toHaveLength(4);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('recebe a BKJ como dados, ordena versículos e transforma HTML e entidades em texto', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json([
      bkj('joao-3', 2, 'Texto <em>com</em> &amp; &#8220;aspas&#8221; &nbsp; e acento.'),
      bkj('joao-3', 1, 'Texto <strong>inicial</strong>.'),
    ], { 'X-WP-TotalPages': '1', 'X-WP-Total': '2' }));
    const source = createOnlineText(fetcher);
    expect(await source.chapter('online-bkj', 'JHN', 3)).toEqual(['Texto inicial.', 'Texto com & “aspas” e acento.']);
    const url = new URL(String(fetcher.mock.calls[0]![0]));
    expect(url.origin).toBe('https://bkjfiel.com.br');
    expect(url.pathname).toBe('/wp-json/wp/v2/versiculos');
    expect(url.searchParams.get('slug')?.split(',')[0]).toBe('joao-3-1');
  });

  it('lê as duas páginas de Salmos 119 sem truncar seus 176 versículos', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json(Array.from({ length: 100 }, (_, i) => bkj('salmos-119', i + 1)), { 'X-WP-TotalPages': '2', 'X-WP-Total': '176' }))
      .mockResolvedValueOnce(json(Array.from({ length: 76 }, (_, i) => bkj('salmos-119', i + 101)), { 'X-WP-TotalPages': '2', 'X-WP-Total': '176' }));
    const source = createOnlineText(fetcher);
    const verses = await source.chapter('online-bkj', 'PSA', 119);
    expect(verses).toHaveLength(176);
    expect(verses?.at(-1)).toBe('Texto de teste 176');
    expect(new URL(String(fetcher.mock.calls[1]![0])).searchParams.get('page')).toBe('2');
  });

  it('recusa capítulos BKJ com versículos faltantes, protegidos ou de outra referência', async () => {
    for (const rows of [[bkj('joao-3', 2)], [bkj('joao-4', 1)], [{ ...bkj('joao-3', 1), content: { rendered: '', protected: true } }]]) {
      const source = createOnlineText(vi.fn<typeof fetch>().mockResolvedValue(json(rows)));
      await expect(source.chapter('online-bkj', 'JHN', 3)).rejects.toThrow();
    }
  });

  it('permite tentar de novo após falha HTTP', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(json(nvi()));
    const source = createOnlineText(fetcher);
    await expect(source.chapter('online-nvi', 'JHN', 3)).rejects.toThrow();
    await expect(source.chapter('online-nvi', 'JHN', 3)).resolves.toHaveLength(4);
  });

  it('pesquisa na NVI sem baixar capítulos e mantém a referência original no resultado', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json({ version: 'nvi', occurrence: 1, verses: [{ book: { abbrev: { pt: 'job' } }, chapter: 3, number: 2, text: 'Texto de teste com acento.' }] }));
    const source = createOnlineText(fetcher);
    expect((await source.search!('online-nvi', 'acento'))?.[0]).toMatchObject({ ref: 'JOB.3.2', text: 'Texto de teste com acento.' });
    expect(String(fetcher.mock.calls[0]![0])).toBe('https://abibliadigital.api.br/api/verses/search');
    expect(fetcher.mock.calls[0]![1]?.method).toBe('POST');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('pesquisa na BKJ e não confunde números de capítulo/versículo com parte do nome do livro', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json([bkj('1-joao-2', 3, 'Texto pesquisado.')], { 'X-WP-TotalPages': '1' }));
    const source = createOnlineText(fetcher);
    expect((await source.search!('online-bkj', 'pesquisado'))?.[0]?.ref).toBe('1JN.2.3');
    expect(new URL(String(fetcher.mock.calls[0]![0])).searchParams.get('search')).toBe('pesquisado');
  });

  it('uma busca BKJ sem resultado é vazia, não um erro de paginação', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json([], { 'X-WP-TotalPages': '0', 'X-WP-Total': '0' }));
    expect(await createOnlineText(fetcher).search!('online-bkj', 'palavraausente')).toEqual([]);
  });

  it('limita os capítulos guardados em memória e compartilha leituras simultâneas', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (url) => {
      const chapter = Number(String(url).split('/').at(-1));
      return json(nvi({ chapter: { number: chapter, verses: 3 } }));
    });
    const source = createOnlineText(fetcher);
    await Promise.all([source.chapter('online-nvi', 'JHN', 1), source.chapter('online-nvi', 'JHN', 1)]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    for (let chapter = 2; chapter <= 9; chapter++) await source.chapter('online-nvi', 'JHN', chapter);
    await source.chapter('online-nvi', 'JHN', 1);
    expect(fetcher).toHaveBeenCalledTimes(10);
  });

  it('busca no testamento escolhido mesmo quando as primeiras 200 correspondências são do outro', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(json(Array.from({ length: 100 }, (_, i) => bkj('salmos-119', i + 1)), { 'X-WP-TotalPages': '3' }))
      .mockResolvedValueOnce(json([...Array.from({ length: 76 }, (_, i) => bkj('salmos-119', i + 101)), ...Array.from({ length: 24 }, (_, i) => bkj('salmos-78', i + 1))], { 'X-WP-TotalPages': '3' }))
      .mockResolvedValueOnce(json([bkj('joao-3', 1)], { 'X-WP-TotalPages': '3' }));
    const found = await createOnlineText(fetcher).search!('online-bkj', 'teste', { scope: 'NT' });
    expect(found?.map((v) => v.ref)).toEqual(['JHN.3.1']);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('não envia curingas SQL ou consultas sem palavras para a busca da NVI', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const source = createOnlineText(fetcher);
    expect(await source.search!('online-nvi', '%%')).toEqual([]);
    expect(await source.search!('online-nvi', '%_')).toEqual([]);
    expect(await source.search!('online-nvi', '* -')).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('interrompe paginação de uma busca que já foi cancelada', async () => {
    const controller = new AbortController();
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => {
      controller.abort();
      return json([bkj('salmos-119', 1)], { 'X-WP-TotalPages': '3' });
    });
    await expect(createOnlineText(fetcher).search!('online-bkj', 'teste', { signal: controller.signal })).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe('NTLH no leitor nativo (bolls.life)', () => {
  const ntlh = (verses: number[], text = (v: number) => `Texto ${v}`) => verses.map((v, i) => ({ pk: 100 + i, verse: v, text: text(v) }));

  it('lê o capítulo pelo número do livro, limpa <br> e guarda as lacunas', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => json(ntlh([1, 2, 4], (v) => (v === 2 ? 'Uma noite<br/>ele foi' : `Texto ${v}`))));
    const source = createOnlineText(fetcher);
    expect(await source.chapter('online-ntlh', 'JHN', 3)).toEqual(['Texto 1', 'Uma noite ele foi', '', 'Texto 4']);
    expect(String(fetcher.mock.calls[0]![0])).toBe('https://bolls.life/get-text/NTLH/43/3/');
    await source.chapter('online-ntlh', 'GEN', 1);
    await source.chapter('online-ntlh', 'REV', 22);
    expect(fetcher.mock.calls.map((c) => String(c[0]))).toEqual(['https://bolls.life/get-text/NTLH/43/3/', 'https://bolls.life/get-text/NTLH/1/1/', 'https://bolls.life/get-text/NTLH/66/22/']);
  });

  it.each([[ntlh([1, 1])], [[]], [ntlh([177])], [{ verses: [] }], [ntlh([1, 2], () => '<br/>')]])('recusa capítulo com versículo repetido, vazio ou fora da numeração', async (bad) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json(bad)).mockResolvedValueOnce(json(ntlh([1])));
    const source = createOnlineText(fetcher);
    await expect(source.chapter('online-ntlh', 'JHN', 3)).rejects.toThrow();
    await expect(source.chapter('online-ntlh', 'JHN', 3)).resolves.toEqual(['Texto 1']);
  });

  it('pesquisa e devolve a referência certa sem a marcação <mark>', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => json({ exact_matches: 1, total: 2, results: [
      { pk: 1, translation: 'NTLH', book: 43, chapter: 3, verse: 1, text: 'um fariseu chamado <mark>Nicodemos</mark>' },
      { pk: 2, translation: 'NTLH', book: 1, chapter: 1, verse: 1, text: 'No começo <mark>Deus</mark>' },
    ] }));
    const source = createOnlineText(fetcher);
    const found = await source.search!('online-ntlh', 'Nicodemos%');
    expect(found?.map((v) => [v.ref, v.text])).toEqual([['JHN.3.1', 'um fariseu chamado Nicodemos'], ['GEN.1.1', 'No começo Deus']]);
    const url = new URL(String(fetcher.mock.calls[0]![0]));
    expect(url.origin + url.pathname).toBe('https://bolls.life/v2/find/NTLH');
    expect(url.searchParams.get('search')).toBe('Nicodemos');
    expect((await source.search!('online-ntlh', 'Nicodemos', { scope: 'NT' }))?.map((v) => v.ref)).toEqual(['JHN.3.1']);
  });

  it('recusa resultado de busca com livro fora da Bíblia', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(json({ results: [{ book: 67, chapter: 1, verse: 1, text: 'x' }] }));
    await expect(createOnlineText(fetcher).search!('online-ntlh', 'xx')).rejects.toThrow();
  });
});
