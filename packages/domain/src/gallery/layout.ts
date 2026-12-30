// Fotos em linhas justificadas: cada linha tem uma altura só e ocupa a largura toda, separadas por mês (protótipo
// aprovado em 29/12/2026). Função pura: recebe proporções e largura, devolve a posição de cada foto.

export interface LayoutPhoto {
  id: string;
  /** largura / altura */
  ratio: number;
  /** 'AAAA-MM' */
  month: string;
}
export interface PlacedPhoto {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface PlacedMonth {
  month: string;
  x: number;
  y: number;
  w: number;
  count: number;
}
export interface GalleryPlan {
  photos: PlacedPhoto[];
  months: PlacedMonth[];
  height: number;
}

/** Fora destes limites a foto é cortada na grade, para continuar visível e tocável. */
const MIN_RATIO = 0.4;
const MAX_RATIO = 2.5;
const MONTH_GAP = 28;
/** quanto a linha pode passar da altura desejada (a última do mês costuma sobrar) */
const COMPACT = { gap: 6, title: 38, cap: 2, stretch: 1.5 };
const REGULAR = { gap: 8, title: 36, cap: 1.5, stretch: 1.3 };
/** altura desejada da linha até cada largura */
const COMPACT_ROW = 156;
const REGULAR_ROWS = [
  [800, 212],
  [1080, 208],
  [Infinity, 226],
] as const;
/** um mês não enche a linha sozinho quando faltaria mais que isto */
const SHORT_FILL = 0.96;
/** o próximo mês só divide a linha se ela não ficar mais baixa que isto */
const SHARED_MIN = 0.72;
/** linha mais baixa que esta fração da desejada nunca é a melhor escolha (limita a busca) */
const TOO_LOW = 0.3;

export type Sizes = typeof COMPACT & { row: number; maxHeight: number };
type Month = { month: string; photos: LayoutPhoto[]; ratio: number };

export const clampRatio = (r: number) => (r > 0 && Number.isFinite(r) ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, r)) : 1);

/** Divide a lista em linhas de altura parecida com a desejada (menor soma de log(altura/alvo)²). */
export function splitRows<P extends Pick<LayoutPhoto, 'ratio'>>(photos: P[], width: number, s: Sizes): P[][] {
  const best = [0];
  const cut = [0];
  for (let end = 1; end <= photos.length; end++) {
    best[end] = Infinity;
    let ratio = 0;
    for (let start = end - 1; start >= 0; start--) {
      ratio += photos[start]!.ratio;
      const height = (width - s.gap * (end - start - 1)) / ratio;
      if (start < end - 1 && height < s.row * TOO_LOW) break;
      const cost = best[start]! + Math.log(height / s.row) ** 2;
      if (cost < best[end]!) {
        best[end] = cost;
        cut[end] = start;
      }
    }
  }
  const rows: P[][] = [];
  for (let end = photos.length; end > 0; end = cut[end]!) rows.unshift(photos.slice(cut[end]!, end));
  return rows;
}

/** Põe uma linha na largura dada; as que ficariam altas demais param no teto e esticam só um pouco. */
export function placeRow(row: Pick<LayoutPhoto, 'id' | 'ratio'>[], x: number, y: number, width: number, maxHeight: number, s: Sizes, out: PlacedPhoto[]) {
  const ratio = row.reduce((sum, p) => sum + p.ratio, 0);
  const free = width - s.gap * (row.length - 1);
  const h = Math.round(Math.min(free / ratio, maxHeight));
  const stretch = Math.min(s.stretch, free / (ratio * h));
  const full = stretch * ratio * h > free - 1;
  let left = x;
  row.forEach((p, i) => {
    const w = full && i === row.length - 1 ? x + width - left : Math.round(p.ratio * h * stretch);
    out.push({ id: p.id, x: left, y, w, h });
    left += w + s.gap;
  });
  return { h, w: left - s.gap - x };
}

/** `photos` já na ordem da tela (mais nova primeiro). */
export function planGallery(photos: LayoutPhoto[], width: number, compact: boolean): GalleryPlan {
  const placed: PlacedPhoto[] = [];
  const months: PlacedMonth[] = [];
  if (!photos.length || width <= 0) return { photos: placed, months, height: 0 };

  const base = compact ? COMPACT : REGULAR;
  const row = compact ? COMPACT_ROW : REGULAR_ROWS.find(([until]) => width < until)![1];
  const s: Sizes = { ...base, row, maxHeight: row * base.cap };

  const groups = new Map<string, Month>();
  for (const p of photos) {
    const photo = { ...p, ratio: clampRatio(p.ratio) };
    const group = groups.get(p.month) ?? { month: p.month, photos: [], ratio: 0 };
    group.photos.push(photo);
    group.ratio += photo.ratio;
    groups.set(p.month, group);
  }

  const queue = [...groups.values()];
  const isShort = (ratio: number) => ratio * s.maxHeight * s.stretch < width * SHORT_FILL;
  let y = 0;
  for (let i = 0; i < queue.length; ) {
    // Mês curto divide a linha com o próximo, em vez de deixar um vão à direita.
    const shared = [queue[i++]!];
    let ratio = shared[0]!.ratio;
    while (!compact && i < queue.length) {
      const rest = queue.slice(i).reduce((sum, m) => sum + m.ratio, 0);
      if (!(isShort(ratio) || isShort(rest)) || (ratio + queue[i]!.ratio) * s.row * SHARED_MIN >= width) break;
      ratio += queue[i]!.ratio;
      shared.push(queue[i++]!);
    }

    const top = y + s.title;
    if (shared.length === 1) {
      const [month] = shared as [Month];
      let rowTop = top;
      let w = 0;
      for (const r of splitRows(month.photos, width, s)) {
        const size = placeRow(r, 0, rowTop, width, s.maxHeight, s, placed);
        rowTop += size.h + s.gap;
        w = Math.max(w, size.w);
      }
      months.push({ month: month.month, x: 0, y, w, count: month.photos.length });
      y = rowTop - s.gap + MONTH_GAP;
    } else {
      const count = shared.reduce((sum, m) => sum + m.photos.length, 0);
      const free = width - s.gap * (count - shared.length) - MONTH_GAP * (shared.length - 1);
      const h = Math.min(free / ratio, s.maxHeight);
      let x = 0;
      shared.forEach((m, n) => {
        const last = n === shared.length - 1 && h < s.maxHeight;
        const w = last ? width - x : m.ratio * h + s.gap * (m.photos.length - 1);
        const size = placeRow(m.photos, x, top, w, h, s, placed);
        months.push({ month: m.month, x, y, w: size.w, count: m.photos.length });
        x += size.w + MONTH_GAP;
      });
      y = top + Math.round(h) + MONTH_GAP;
    }
  }
  return { photos: placed, months, height: y - MONTH_GAP };
}

/** Fotos que cruzam a janela [top, top + height] com uma margem acima e abaixo. */
export function visibleIn(plan: { photos: PlacedPhoto[] }, top: number, height: number, margin: number): PlacedPhoto[] {
  return plan.photos.filter((p) => p.y + p.h > top - margin && p.y < top + height + margin);
}

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** "Dezembro" neste ano; "Dezembro de 2025" nos outros. */
export function monthLabel(month: string, now: Date): string {
  const [year, m] = month.split('-').map(Number) as [number, number];
  return year === now.getFullYear() ? MONTHS[m - 1]! : `${MONTHS[m - 1]!} de ${year}`;
}
