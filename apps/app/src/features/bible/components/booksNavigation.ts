interface BookRoute { name: string; key?: string; params?: object }

/** Fecha o fluxo do seletor em uma única atualização, preservando a rota de origem. */
export function chapterRoutes(routes: readonly BookRoute[], book: string, chapter: number): BookRoute[] {
  let first = routes.length;
  while (first > 0 && routes[first - 1]?.name === 'biblia/livros') first--;
  return [...routes.slice(0, first), { name: 'biblia/[livro]/[cap]', params: { livro: book, cap: String(chapter) } }];
}
