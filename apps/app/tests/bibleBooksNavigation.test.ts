import { expect, it } from 'vitest';
import { chapterRoutes } from '../src/features/bible/components/booksNavigation';

it('fecha as duas etapas do seletor conservando a origem e sua identidade', () => {
  const origin = { name: 'biblia', key: 'home' };
  expect(chapterRoutes([origin, { name: 'biblia/livros' }, { name: 'biblia/livros', params: { selecionado: 'GEN' } }], 'GEN', 1)).toEqual([origin, { name: 'biblia/[livro]/[cap]', params: { livro: 'GEN', cap: '1' } }]);
});
it('volta ao leitor anterior sem guardar seletores e admite entrada direta', () => {
  const reader = { name: 'biblia/[livro]/[cap]', key: 'old', params: { livro: 'PSA', cap: '23' } };
  expect(chapterRoutes([reader, { name: 'biblia/livros' }], 'JHN', 3)[0]).toBe(reader);
  expect(chapterRoutes([{ name: 'biblia/livros' }], 'JUD', 1)).toEqual([{ name: 'biblia/[livro]/[cap]', params: { livro: 'JUD', cap: '1' } }]);
});
