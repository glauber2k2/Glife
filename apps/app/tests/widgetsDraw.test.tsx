// Todo widget desenha em qualquer situação: sem conta, sem dados, vazio e cheio, nos dois temas e em vários tamanhos.
import { readFileSync, existsSync } from 'node:fs';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native-android-widget', () => ({ FlexWidget: 'flex', TextWidget: 'text', SvgWidget: 'svg', ImageWidget: 'image', OverlapWidget: 'overlap' }));

import { chartPath, drawWidget } from '@/shared/widgets/draw/widgets';
import { ACT, QUICK_COMPONENT, QUICK_SCHEME } from '@/shared/widgets/clicks';
import { WIDGET_NAMES, type WidgetName } from '@/shared/widgets/names';
import { SNAPSHOT_VERSION, type WidgetSnapshot } from '@/shared/widgets/snapshot';

import plugin from '../plugins/withGlifeWidgets';
import quick from '../plugins/withQuickWindow';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const NOW = { date: '2026-12-30', time: '13:45' };
const LONG = 'Um título bem comprido que não caberia em linha nenhuma do widget '.repeat(6);

const empty: WidgetSnapshot = {
  v: SNAPSHOT_VERSION,
  owner: 'eu',
  agenda: { items: [], busy: [] },
  diet: { plan: [], logs: [], goals: { kcal: null, protein: null, carbs: null, fat: null } },
  bible: { verses: [], last: null, plan: [] },
  shopping: { list: null },
  investments: { portfolio: null },
  inbox: { count: 0, last: null },
  notes: { recent: [], pinned: null },
  album: { album: null },
};
const note = (n: number) => ({ id: id(n), title: LONG, text: LONG, at: '2026-12-30T10:00:00.000Z' });
const full: WidgetSnapshot = {
  ...empty,
  agenda: {
    busy: ['2026-12-04'],
    items: Array.from({ length: 12 }, (_, i) => ({ kind: i % 2 ? 'event' : 'reminder', id: id(i), date: i < 6 ? NOW.date : '2026-12-31', time: `${14 + (i % 6)}:30`, end: null, title: LONG, place: LONG, done: false, stays: true, notice: null }) as const),
  },
  diet: { plan: [{ id: id(1), name: LONG, time: '19:30', description: LONG, weekdays: 127, kcal: 500, protein_g: 30, carbs_g: 20, fat_g: 10 }], logs: [], goals: { kcal: 2000, protein: 1, carbs: 1, fat: 1 } },
  bible: {
    verses: [{ date: NOW.date, ref: 'Isaías 40:31', text: LONG, href: '/biblia/ISA/40?v=31' }],
    last: { title: '1 Tessalonicenses 5', verse: 16, progress: 0.4, href: '/biblia/1TH/5?v=16' },
    plan: [{ date: NOW.date, planId: id(1), n: 12, total: 30, label: LONG, unread: ['PSA.23'], done: false, progress: 0.4, gain: 0.1, href: '/biblia/PSA/23' }],
  },
  shopping: { list: { id: id(1), name: LONG, items: Array.from({ length: 9 }, (_, i) => ({ id: id(i), name: LONG, on: i === 0 })) } },
  investments: { portfolio: { totalCents: 123456789, monthPct: -0.018, line: [0, 0.01, -0.02] } },
  inbox: { count: 120, last: LONG },
  notes: { recent: [1, 2, 3].map(note), pinned: note(1) },
  album: { album: { id: id(1), name: LONG, count: 24, photos: [{ uri: 'file:///a.webp', ratio: 1.5 }] } },
};
const finished: WidgetSnapshot = {
  ...full,
  bible: { ...full.bible!, plan: [{ ...full.bible!.plan[0]!, done: true, unread: [] }] },
  shopping: { list: { id: id(1), name: 'Mercado', items: [{ id: id(2), name: 'Arroz', on: true }] } },
  album: { album: { id: id(1), name: 'Serra', count: 1, photos: [] } },
};

type Props = { children?: unknown; text?: string; clickAction?: string; accessibilityLabel?: string; clickActionData?: { uri?: string; action?: { type: string } }; style?: { flex?: number; justifyContent?: string; backgroundColor?: string; color?: string; borderRadius?: number } };
function nodes(el: unknown): Props[] {
  if (Array.isArray(el)) return el.flatMap(nodes);
  if (!el || typeof el !== 'object') return [];
  const { props } = el as ReactElement<Props>;
  return [props, ...nodes(props.children)];
}
const draw = (name: WidgetName, snapshot: WidgetSnapshot | null, w = 0, h = 0, scheme: 'light' | 'dark' = 'light', money = false) =>
  nodes(drawWidget(name, { snapshot, money, voiceKey: 'chave', scheme, now: NOW, w, h }));
const words = (n: Props[]) => n.flatMap((p) => p.text ?? []).join(' | ');

const STATES = { 'sem conta': null, 'sem leitura': { v: SNAPSHOT_VERSION, owner: 'eu' } as WidgetSnapshot, vazio: empty, cheio: full, concluído: finished };

describe.each(WIDGET_NAMES)('widget %s', (name) => {
  it.each(Object.entries(STATES))('%s: desenha, tem texto e os toques abrem só telas do Glife', (_, snapshot) => {
    for (const scheme of ['light', 'dark'] as const)
      for (const [w, h] of [[0, 0], [150, 60], [200, 230], [420, 420]] as const) {
        const all = draw(name, snapshot, w, h, scheme);
        expect(words(all)).not.toMatch(/undefined|NaN|null|\[object/);
        expect(words(all).length).toBeGreaterThan(0);
        for (const p of all) {
          if (p.clickAction === 'OPEN_URI') expect(p.clickActionData!.uri).toMatch(/^(glife:\/\/[^/]?|glife-rapido:\/\/(compra|captura)$)/);
          // o Android lê o peso como inteiro e só entende #hex e rgba()
          if (p.style?.flex !== undefined) expect(Number.isInteger(p.style.flex)).toBe(true);
          // o espaçador do space-between tiraria metade da altura de quem ocupa a sobra
          if (p.style?.justifyContent === 'space-between') for (const kid of [p.children].flat() as (ReactElement<Props> | null)[]) expect(kid?.props.style?.flex).toBeUndefined();
          for (const color of [p.style?.backgroundColor, p.style?.color]) if (color) expect(color).toMatch(/^(#[0-9a-f]{6}|rgba\()/i);
        }
        expect(all.find((p) => p.clickAction)!.clickAction).toBe('OPEN_URI');
      }
  });
});

describe('o que não pode aparecer', () => {
  it('sem conta, só o convite para entrar', () => {
    expect(words(draw('SeuDia', null))).toContain('Entre no Glife');
    expect(words(draw('Capturar', null))).toContain('Anote');
  });
  it('valor em reais só com o olho aberto', () => {
    for (const name of ['Investimentos', 'InvestimentosLinha'] as const) {
      expect(words(draw(name, full))).not.toContain('1.234.567');
      expect(words(draw(name, full, 0, 0, 'light', true))).toContain('1.234.567');
    }
  });
});

describe('ajustes do protótipo de 30/12/2026', () => {
  const acts = (n: Props[]) => n.filter((p) => p.clickAction === ACT).map((p) => p.clickActionData!.action!.type);
  const uris = (n: Props[]) => n.flatMap((p) => p.clickActionData?.uri ?? []);
  it('cantos padronizados: cartão 20 e botão de atalho 12', () => {
    const all = draw('Atalhos', full, 372, 82);
    expect(all.find((p) => p.style?.borderRadius)!.style!.borderRadius).toBe(20);
    expect(all.filter((p) => p.style?.borderRadius === 12)).toHaveLength(4);
  });
  it('o cartão preenche a célula inteira em qualquer grade, com o mesmo canto', () => {
    for (const name of WIDGET_NAMES)
      for (const [w, h] of [[164, 192], [336, 192], [336, 92], [300, 260]] as const) {
        const [card] = draw(name, full, w, h);
        expect(card!.style, name).toMatchObject({ width: 'match_parent', height: 'match_parent', borderRadius: 20 });
      }
  });
  it('o quadrado de concluir vem antes do texto, no lembrete e na refeição', () => {
    const only = { ...empty, agenda: { busy: [], items: [full.agenda!.items[0]!] }, diet: full.diet! };
    const all = draw('SeuDiaGrande', only, 372, 274);
    expect(acts(all).sort()).toEqual(['meal', 'reminder']);
    expect(all.findIndex((p) => p.clickAction === ACT)).toBeLessThan(all.findIndex((p) => p.text === LONG));
  });
  it('dia com evento leva ponto; hoje é o único quadrado cheio', () => {
    for (const name of ['Mes', 'MesLargo'] as const) {
      const all = draw(name, full);
      expect(all.filter((p) => (p as { svg?: string }).svg?.includes('<circle cx="11"'))).toHaveLength(1);
    }
  });
  it('o que é rápido não abre o app', () => {
    expect(acts(draw('Proximo', full))).toEqual(['reminder']);
    expect(acts(draw('ProximoLinha', full))).toEqual(['reminder']);
    expect(acts(draw('PlanoLinha', full))).toEqual(['plan']);
    expect(uris(draw('Compras', full))).toContain('glife-rapido://compra');
    expect(uris(draw('ComprasLinha', full))).toContain('glife-rapido://compra');
    expect(uris(draw('Atalhos', full))).toContain('glife-rapido://compra');
    expect(uris(draw('Capturar', full))).toContain('glife-rapido://captura');
    // sem conta não há onde guardar: abre o app para entrar
    expect(uris(draw('Capturar', null)).join()).not.toContain('glife-rapido');
    expect(uris(draw('Atalhos', empty)).join()).not.toContain('glife-rapido');
  });
  it('a opacidade vale só para o fundo do cartão', () => {
    const at = (opacity: number) => nodes(drawWidget('SeuDia', { snapshot: full, money: false, voiceKey: 'k', scheme: 'light', now: NOW, w: 372, h: 178, opacity }));
    const colors = (n: Props[]) => n.map((p) => p.style?.backgroundColor).filter(Boolean);
    expect(colors(at(0.4))[0]).toBe('rgba(255, 255, 255, 0.4)');
    expect(colors(at(0.4)).slice(1)).toEqual(colors(at(1)).slice(1));
    expect(colors(at(1))[0]).toMatch(/^#/);
    // os textos de apoio escurecem para continuar legíveis
    expect(new Set(at(0.4).filter((p) => p.text).map((p) => p.style?.color)).size).toBe(1);
  });
});

it('a janela de escrita tem o mesmo endereço no app e no Android', () => {
  const { SCHEME, COMPONENT } = quick as unknown as Record<string, string>;
  expect([SCHEME, COMPONENT]).toEqual([QUICK_SCHEME, QUICK_COMPONENT]);
  expect(readFileSync('app.json', 'utf8')).toContain('./plugins/withQuickWindow');
});

it('a janela de escrita é só do app e não se empilha', () => {
  const { activity } = quick as unknown as { activity: { $: Record<string, string> } };
  expect(activity.$).toMatchObject({ 'android:exported': 'false', 'android:noHistory': 'true', 'android:excludeFromRecents': 'true' });
});

it('a linha do mês cabe na faixa, também sem variação', () => {
  for (const line of [[], [0.1], [0, 0, 0], [-0.5, 0.5]]) {
    const ys = [...chartPath(line, 178, 72).matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(72);
  }
});

it('app.json, plugin e código falam dos mesmos widgets, com prévia e fontes no lugar', () => {
  const { widgets, fonts } = plugin as unknown as { widgets: { name: string; previewImage: string }[]; fonts: string[] };
  expect(widgets.map((w) => w.name).sort()).toEqual([...WIDGET_NAMES].sort());
  expect(readFileSync('app.json', 'utf8')).toContain('./plugins/withGlifeWidgets');
  for (const f of [...fonts, ...widgets.map((w) => w.previewImage)]) expect(existsSync(f), f).toBe(true);
});

it('a imagem preenche a moldura do lançador nos dois temas', () => {
  const { layouts, fillFrame } = plugin as unknown as { layouts: string[]; fillFrame: (dir: string) => string };
  expect(layouts).toEqual(['layout', 'layout-night']);
  for (const dir of layouts) expect(fillFrame(dir).match(/scaleType="[^"]*"/g)).toEqual(['scaleType="fitXY"', 'scaleType="fitXY"']);
});
