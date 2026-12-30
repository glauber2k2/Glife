// Colagem do álbum (protótipo aprovado em 29/12/2026): divide a área entre as fotos cortando o mínimo de cada uma.
// Com muitas fotos vira linhas justificadas, como na galeria.
import { clampRatio, placeRow, splitRows, type PlacedPhoto, type Sizes } from './layout.ts';

type Tile = { id: string; ratio: number };
/** folha = uma foto; `row` = lado a lado; `column` = uma sobre a outra */
type Split = { ratio: number } & ({ kind: 'photo'; id: string } | { kind: 'row' | 'column'; a: Split; b: Split });

const COLLAGE_MAX = 6;
/** até aqui também se testa a ordem das fotos (são poucas combinações) */
const REORDER_MAX = 4;
/** quanto a colagem pode esticar para encher a área */
const STRETCH = 1.35;
/** peso de "uma foto muito maior que a outra" na escolha */
const UNEVEN = 0.12;
/** peso de "passa da altura da tela" na escolha */
const TALL = 0.4;
const COMPACT_ROWS: Sizes = { gap: 6, title: 0, cap: 2, stretch: 1.5, row: 150, maxHeight: 300 };
const REGULAR_ROWS: Sizes = { gap: 8, title: 0, cap: 2, stretch: 1.3, row: 190, maxHeight: 300 };

function splits(photos: Tile[]): Split[] {
  if (photos.length === 1) return [{ kind: 'photo', ...photos[0]! }];
  const out: Split[] = [];
  for (let i = 1; i < photos.length; i++) {
    const [left, right] = [splits(photos.slice(0, i)), splits(photos.slice(i))];
    for (const a of left) {
      for (const b of right) {
        out.push({ kind: 'row', ratio: a.ratio + b.ratio, a, b }, { kind: 'column', ratio: 1 / (1 / a.ratio + 1 / b.ratio), a, b });
      }
    }
  }
  return out;
}

const orders = (list: Tile[]): Tile[][] =>
  list.length < 2 ? [list] : list.flatMap((first, i) => orders(list.filter((_, at) => at !== i)).map((rest) => [first, ...rest]));

/** Fração da área que cabe a cada foto. */
function shares(node: Split, area = 1): number[] {
  if (node.kind === 'photo') return [area];
  const { a, b } = node;
  return node.kind === 'row'
    ? [...shares(a, (area * a.ratio) / node.ratio), ...shares(b, (area * b.ratio) / node.ratio)]
    : [...shares(a, (area * node.ratio) / a.ratio), ...shares(b, (area * node.ratio) / b.ratio)];
}

function place(node: Split, x: number, y: number, w: number, h: number, gap: number, out: PlacedPhoto[]): void {
  if (node.kind === 'photo') {
    out.push({ id: node.id, x, y, w, h });
  } else if (node.kind === 'row') {
    const first = Math.round(((w - gap) * node.a.ratio) / node.ratio);
    place(node.a, x, y, first, h, gap, out);
    place(node.b, x + first + gap, y, w - first - gap, h, gap, out);
  } else {
    const first = Math.round(((h - gap) * node.ratio) / node.a.ratio);
    place(node.a, x, y, w, first, gap, out);
    place(node.b, x, y + first + gap, w, h - first - gap, gap, out);
  }
}

export function planAlbum(photos: Tile[], width: number, height: number, compact: boolean): { photos: PlacedPhoto[]; height: number } {
  const placed: PlacedPhoto[] = [];
  if (!photos.length || width <= 0 || height <= 0) return { photos: placed, height: 0 };
  const tiles = photos.map((p) => ({ id: p.id, ratio: clampRatio(p.ratio) }));
  const sizes = compact ? COMPACT_ROWS : REGULAR_ROWS;

  if (tiles.length > COLLAGE_MAX) {
    let y = 0;
    for (const row of splitRows(tiles, width, sizes)) y += placeRow(row, 0, y, width, sizes.maxHeight, sizes, placed).h + sizes.gap;
    return { photos: placed, height: y - sizes.gap };
  }

  let best: Split | null = null;
  let lowest = Infinity;
  for (const order of tiles.length <= REORDER_MAX ? orders(tiles) : [tiles]) {
    for (const node of splits(order)) {
      const parts = shares(node);
      const over = Math.max(0, Math.log(width / node.ratio / (height * STRETCH)));
      const cost = Math.abs(Math.log(node.ratio / (width / height))) + UNEVEN * Math.log(Math.max(...parts) / Math.min(...parts)) + TALL * over;
      if (cost < lowest - 1e-6) {
        lowest = cost;
        best = node;
      }
    }
  }
  const { ratio } = best!;
  const natural = width / ratio;
  // Sempre a largura toda. Se nem cortando até o limite couber na altura pedida, a colagem passa dela em vez de deixar uma faixa vazia ao lado.
  const h = Math.round(natural > height ? Math.max(height, natural / STRETCH) : Math.min(height, natural * STRETCH));
  place(best!, 0, 0, width, h, sizes.gap, placed);
  return { photos: placed, height: h };
}
