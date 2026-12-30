// Artes dos atalhos do Início em versão de widget.
import type { ModuleColors } from '@/shared/ui/theme/moduleColors';

export const ART_VIEW: [number, number] = [56, 40];

export const ART = {
  inbox: (c: ModuleColors) =>
    `<rect x="12" y="2" width="28" height="19" rx="3" fill="${c.mid}" transform="rotate(-8 26 11)"/><rect x="18" y="7" width="28" height="18" rx="3" fill="${c.wash}"/><path d="M18 9 L32 17 L46 9" fill="none" stroke="${c.strong}" stroke-width="1.5" opacity=".45"/><path d="M2 21 H17 L21 27 H35 L39 21 H54 V34 A4 4 0 0 1 50 38 H6 A4 4 0 0 1 2 34Z" fill="${c.strong}"/>`,
  diet: (c: ModuleColors) =>
    `<ellipse cx="19" cy="13" rx="10" ry="5" fill="${c.mid}" transform="rotate(-28 19 13)"/><ellipse cx="36" cy="12" rx="10" ry="5" fill="${c.mid}" transform="rotate(24 36 12)"/><circle cx="27" cy="14" r="5" fill="${c.wash}"/><path d="M2 18 H54 A26 20 0 0 1 2 18Z" fill="${c.strong}"/>`,
  shopping: (c: ModuleColors) =>
    `<path d="M16 18 C16 4 40 4 40 18" fill="none" stroke="${c.strong}" stroke-width="3" stroke-linecap="round"/><rect x="18" y="9" width="9" height="13" rx="2" fill="${c.wash}"/><circle cx="35" cy="14" r="6" fill="${c.mid}"/><path d="M5 18 H51 L46 38 H10Z" fill="${c.strong}"/><path d="M20 23 V33 M28 23 V33 M36 23 V33" stroke="${c.soft}" stroke-width="1.5" stroke-linecap="round" opacity=".35"/>`,
} as const;

/** Paisagem do álbum sem foto no aparelho. */
export const landscape = (g: ModuleColors, sun: string, front: string) =>
  `<rect width="178" height="178" fill="${g.mid}"/><circle cx="128" cy="46" r="20" fill="${sun}"/><path d="M0 112 L46 62 L82 98 L112 72 L178 128 V178 H0Z" fill="${g.chart}"/><path d="M0 142 L40 112 L88 146 L132 114 L178 146 V178 H0Z" fill="${front}"/>`;
