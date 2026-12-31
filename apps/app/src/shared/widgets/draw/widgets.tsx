'use no memo';
// Os widgets do protótipo aprovado em 30/12/2026. Cada um recebe a moldura (tema, hora, espaço e retrato) e devolve o
// desenho; sem dados, convida a entrar ou a criar. Nada aqui lê o banco.
import type { ReactElement } from 'react';
import { ImageWidget } from 'react-native-android-widget';

import { radius, type ModuleKey } from '@/shared/ui/theme/tokens';

import type { WidgetName } from '../names';
import type { WidgetAction } from '../actions';
import type { WidgetPlanDay } from '../snapshot';
import { dayView, dayName, dietView, editedOn, investmentsView, longDay, mealView, monthView, nextItems, photoView, planView, shoppingView, shortDay, shortItem, verseView, type DayRow } from '../views';
import { ART, ART_VIEW, landscape } from './art';
import type { WidgetIcon } from './icons';
import { kit, type El, type Frame, type Kit, type Tap } from './kit';

const S22 = { w: 178, h: 178 };
const S42 = { w: 372, h: 178 };
const S43 = { w: 372, h: 274 };
const S41 = { w: 372, h: 82 };

type Draw = (u: Kit) => ReactElement;

const AGENDA = '/agenda';
const NEW_EVENT: Tap = { href: '/agenda/evento/novo' };
const voice = (u: Kit): Tap => ({ href: `/ia?voz=${u.f.voiceKey}` });

// ---------- Avisos (vazio, concluído, sem sessão) ----------

interface Notice {
  visual: (size: number) => El;
  title: string;
  text: string;
  button: { label: string; tap: Tap; icon?: 'plus' | 'check' };
  href: string;
  corner?: El;
  /** cores do módulo; sem elas, cartão branco com botão tonal */
  tone?: { bg: string; ink: string; button: string };
  strong?: boolean;
}

/** O mesmo aviso nas três formas: quadrado, linha e largo. */
function notice(u: Kit, n: Notice): ReactElement {
  const { c } = u;
  const ink = n.tone?.ink;
  const b = { bg: n.tone?.button ?? (n.strong ? c.accent : c.tonal), c: ink ?? (n.strong ? c.onAccent : c.tonalInk), ...n.button };
  const base = { href: n.href, label: n.title, ...(n.tone ? { bg: n.tone.bg } : {}) };
  const words = (big: number, small: number, lines: number) => [u.text(n.title, big, { w: 600, c: ink }), u.text(n.text, small, { c: ink ?? c.textTertiary, lines })];
  if (u.h < 130)
    return u.card([u.row([n.visual(42), u.side(words(16, 13, 1), { gap: 1 }), u.button(n.button.label, { ...b, h: 44, full: false, pad: 18 })], { w: 'full', gap: 12 })], { ...base, pad: [0, 16, 0, 16], justify: 'center' });
  if (u.w < 280) return u.card([u.ends(n.visual(56), n.corner ?? null, { align: 'flex-start' }), u.col(words(17, 13, 2), { w: 'full', gap: 1 }), u.button(n.button.label, b)], { ...base, pad: [14, 15, 15, 15] });
  return u.card([u.row([n.visual(u.h > 230 ? 96 : 72), u.side(words(20, 14.5, 2), { gap: 3 }), n.corner ?? null], { w: 'full', gap: 16, grow: true }), u.button(n.button.label, { ...b, h: 42 })], { ...base, pad: [14, 18, 16, 18], justify: 'flex-start' });
}

const face = (u: Kit, happy = false) => (s: number) => u.mascot(s, u.c.accent, u.c.card, happy);

const signedOut = (u: Kit) => notice(u, { visual: face(u), title: 'Entre no Glife', text: 'para ver seu dia aqui.', href: '/', strong: true, button: { label: 'Entrar', tap: { href: '/' } } });
const opening = (u: Kit) => notice(u, { visual: face(u), title: 'Abra o Glife', text: 'para trazer seus dados.', href: '/', button: { label: 'Abrir', tap: { href: '/' } } });

const start = (u: Kit, title: string, text: string, label: string, href: string, tap: Tap = { href }) =>
  notice(u, { visual: face(u), title, text, href, button: { label, icon: 'plus', tap } });

// ---------- Dia ----------

const freeDay = (u: Kit, done: boolean) =>
  notice(u, {
    visual: face(u, true),
    title: done ? 'Tudo feito' : 'Dia livre',
    text: done ? 'Nada mais por hoje.' : 'Nada marcado hoje.',
    href: AGENDA,
    corner: u.text(shortDay(u.f.now.date), 12.5, { c: u.c.textTertiary }),
    button: { label: 'Adicionar', icon: 'plus', tap: NEW_EVENT },
  });

/** Linhas que cabem: as de hoje e, sobrando espaço, as dos próximos dias. */
function dayRows(u: Kit, room: number): { rows: DayRow[]; done: number; total: number } {
  const s = u.f.snapshot!;
  const v = dayView(s, u.f.now);
  const max = Math.max(1, Math.min(7, Math.floor(room / 45)));
  const later = nextItems(s.agenda, u.f.now, 40)
    .filter((i) => i.date > u.f.now.date)
    .map((i): DayRow => ({ key: i.href, icon: i.icon, hue: i.icon === 'calendar-check' ? 'agenda' : 'reminders', title: i.title, meta: i.time, time: dayName(i.date, u.f.now.date), href: i.href, check: null, sort: '' }));
  return { rows: v.rows.length ? [...v.rows, ...later].slice(0, max) : [], done: v.done, total: v.total };
}

const seuDia: Draw = (u) => {
  const { c, f } = u;
  if (!f.snapshot!.agenda) return opening(u);
  const tall = u.h > 230;
  const { rows, done, total } = dayRows(u, u.h - 28 - (tall ? 38 : 36));
  if (!rows.length) return freeDay(u, total > 0);
  const head = u.col(
    [
      u.ends(u.text(tall ? longDay(f.now.date) : 'Seu dia', 16, { w: 600 }), u.text(total ? `${done} de ${total} ${done === 1 ? 'feito' : 'feitos'}` : shortDay(f.now.date), 13, { c: c.textTertiary })),
      u.bar(total ? done / total : 0, c.accent),
    ],
    { w: 'full', gap: 8 },
  );
  const lines = rows.map((r, i) =>
    u.row(
      [
        r.check ? u.tick(r.check, r.title, 36, 44) : u.block(r.icon, r.hue, 36),
        u.side([u.text(r.title, 15, { w: 500, lh: 19 }), u.text(r.meta, 12.5, { c: c.textTertiary, lh: 16 })]),
        u.text(r.time, 15, { w: 600 }),
      ],
      { w: 'full', h: 0, grow: true, gap: 12, line: i > 0, tap: { href: r.href }, label: `${r.title}, ${r.time}` },
    ),
  );
  return u.card([head, u.col(lines, { w: 'full', h: 0, grow: true, pad: [4, 0, 0, 0] })], { href: AGENDA, label: 'Seu dia', pad: tall ? [17, 16, 8, 16] : [15, 16, 6, 16], justify: 'flex-start' });
};

const proximo: Draw = (u) => {
  const { c, f } = u;
  if (!f.snapshot!.agenda) return opening(u);
  const [a, b] = nextItems(f.snapshot!.agenda, f.now, 2);
  if (!a) return freeDay(u, false);
  const chip = u.row([u.text(a.until, 12, { w: 600, c: c.tonalInk })], { h: 24, r: 12, bg: c.tonal, pad: [0, 9, 0, 9] });
  return u.card(
    [
      u.ends(a.check ? u.tick(a.check, a.title, 36, 36, 28) : u.block(a.icon, 'agenda', 36), chip),
      u.col([u.text(a.time, a.time.length > 5 ? 28 : 38, { w: 600, lh: 42 }), u.text(a.title, 15.5, { w: 600, full: true })], { w: 'full' }),
      u.col([u.text(b ? `Depois, ${shortItem(b, f.now)}` : (a.place ?? 'Nada depois disso'), 12, { c: c.textTertiary, full: true })], { w: 'full', line: true, pad: [8, 0, 0, 0] }),
    ],
    { href: a.href, label: `Próximo: ${a.title}, ${a.until}`, pad: [16, 16, 14, 16] },
  );
};

const proximoLinha: Draw = (u) => {
  const { c, f } = u;
  if (!f.snapshot!.agenda) return opening(u);
  const [a] = nextItems(f.snapshot!.agenda, f.now, 1);
  if (!a) return freeDay(u, false);
  const until = a.until.charAt(0).toUpperCase() + a.until.slice(1);
  return u.card(
    [u.row([a.check ? u.tick(a.check, a.title, 46, 58, 28) : u.block(a.icon, 'agenda', 46), u.side([u.text(a.title, 16, { w: 600 }), u.text(a.place ? `${until} · ${a.place}` : until, 13, { c: c.textTertiary })], { gap: 1 }), u.text(a.time, a.time.length > 5 ? 18 : 26, { w: 600 })], { w: 'full', gap: 12 })],
    { href: a.href, label: `Próximo: ${a.title}`, pad: [0, 18, 0, 18], justify: 'center' },
  );
};

const MONTH_WIDTH = 189;

/** Nome do mês com o ano ao lado, alinhado às letras da grade. */
const monthName = (u: Kit, name: string, year: string, inset: number) =>
  u.row([u.text(name, 15, { w: 600, lh: 19 }), u.text(year, 12.5, { c: u.c.textTertiary, lh: 17.5 })], { gap: 6, align: 'flex-end', pad: [0, inset, 0, inset] });

/** Grade do mês; de 4 a 6 semanas na mesma altura. Hoje é um quadrado; dia com evento leva um ponto. */
function monthGridOf(u: Kit, height: number, tapDays: boolean): El {
  const { c } = u;
  const v = monthView(u.f.snapshot!.agenda, u.f.now);
  const line = (height - 17) / v.weeks.length;
  const cell = Math.min(22, line);
  const size = line >= 28 ? 13 : 11.5;
  const letters = u.row(['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d) => u.side([u.text(d, 11, { w: 500, c: c.textTertiary, lh: 17 })], { align: 'center' })), { w: 'full', h: 17 });
  const weeks = v.weeks.map((week) =>
    u.row(
      week.map((d) => {
        if (!d.inMonth) return u.side([]);
        const ink = d.today ? c.onAccent : d.busy ? c.text : c.textSecondary;
        const number = u.col([u.text(String(d.day), size, { w: d.today ? 600 : d.busy ? 500 : 400, c: ink, lh: 15 })], { w: cell, h: cell, r: 7, align: 'center', justify: 'center', ...(d.today ? { bg: c.accent } : {}) });
        const dot = u.svg(`<circle cx="11" cy="19.5" r="1.6" fill="${c.accentInk}"/>`, cell, cell, [22, 22]);
        const day = d.busy && !d.today ? u.overlap([dot, number], cell, cell) : number;
        return u.side([day], { h: 'full', align: 'center', justify: 'center', ...(tapDays ? { tap: { href: `/agenda?data=${d.date}` }, label: `Dia ${d.day}${d.busy ? ', com evento' : ''}` } : {}) });
      }),
      { w: 'full', h: 0, grow: true },
    ),
  );
  return u.col([letters, ...weeks], { w: 'full', h: 0, grow: true });
}

const mes: Draw = (u) => {
  if (!u.f.snapshot!.agenda) return opening(u);
  const v = monthView(undefined, u.f.now);
  return u.card([monthName(u, v.name, v.year, 7), monthGridOf(u, u.h - 13 - 8 - 19, false)], {
    href: AGENDA,
    label: `Calendário de ${v.name}`,
    pad: [13, 10, 8, 10],
    justify: 'flex-start',
  });
};

const mesLargo: Draw = (u) => {
  const { c, f } = u;
  if (!f.snapshot!.agenda) return opening(u);
  const v = monthView(undefined, f.now);
  const today = shortDay(f.now.date).split(',')[0]!.toLowerCase();
  const items = nextItems(f.snapshot!.agenda, f.now, Math.max(2, Math.floor((u.h - 21 - 57) / 26))).map((i) =>
    u.row([u.text(i.date === f.now.date ? i.time : dayName(i.date, f.now.date), 12.5, { c: c.textTertiary, lh: 16 }), u.side([u.text(i.title, 13.5, { w: 500, lh: 18, full: true })])], {
      w: 'full',
      h: 26,
      gap: 8,
      tap: { href: i.href },
      label: `${i.title}, ${i.until}`,
    }),
  );
  const none = u.text('Nada marcado pela frente.', 13, { c: c.textTertiary, lh: 18, lines: 2, full: true });
  const plus = u.round('plus', 32, { bg: c.tonal, c: c.tonalInk, size: 18, tap: { href: `/agenda/evento/novo?data=${f.now.date}` }, label: 'Novo compromisso' });
  return u.card(
    [
      u.row(
        [
          u.col([monthName(u, v.name, v.year, 9), monthGridOf(u, u.h - 13 - 8 - 19, true)], { w: MONTH_WIDTH, h: 'full' }),
          u.side(
            [
              u.ends(u.col([u.text(`Hoje, ${today}`, 12.5, { c: c.textTertiary, lh: 17 }), u.text(String(Number(f.now.date.slice(8, 10))), 32, { w: 600, lh: 36 })]), plus, { align: 'flex-start' }),
              u.col(items.length ? items : [none], { w: 'full', pad: [4, 0, 0, 0] }),
            ],
            { h: 'full' },
          ),
        ],
        { w: 'full', h: 'full', gap: 28, align: 'flex-start' },
      ),
    ],
    { href: AGENDA, label: `Calendário de ${v.name}`, pad: [13, 18, 8, 10] },
  );
};

// ---------- Registrar ----------

/** Escrever numa janela sobre a tela inicial; sem conta, o app abre para entrar. */
const write = (u: Kit): Tap => (u.f.snapshot ? { quick: 'captura' } : { href: '/caixa-de-entrada' });

const capturar: Draw = (u) => {
  const { c } = u;
  const h = Math.min(66, u.h - 24);
  return u.card(
    [
      u.row(
        [
          u.row([u.mascot(36, c.accent, c.card), u.text('Anote, lembre ou registre…', 15, { c: c.textTertiary })], { w: 0, grow: true, h, r: h / 2, bg: c.bg, gap: 10, pad: [0, 12, 0, 12], tap: write(u), label: 'Escrever para o Glife' }),
          u.round('mic', h, { bg: c.accent, c: c.onAccent, size: 23, stroke: 1.5, tap: voice(u), label: 'Falar com o Glife' }),
        ],
        { w: 'full', gap: 8 },
      ),
    ],
    { href: '/caixa-de-entrada', label: 'Capturar', pad: [0, 12, 0, 12], justify: 'center' },
  );
};

const atalhos: Draw = (u) => {
  const list = u.f.snapshot?.shopping?.list?.id;
  const all = [
    ['sticky-note', 'notes', 'Nota', { href: '/nota/nova' }],
    ['alarm-clock', 'reminders', 'Lembrete', { href: '/agenda/lembrete/novo' }],
    ['shopping-basket', 'shopping', 'Compra', list ? { quick: 'compra' } : { href: '/financas/compras' }],
    ['camera', 'gallery', 'Foto', { href: '/galeria?adicionar=1' }],
  ] as const satisfies readonly (readonly [WidgetIcon, ModuleKey, string, Tap])[];
  const h = Math.min(74, u.h - 24);
  return u.card(
    [
      u.row(
        all.map(([i, m, l, tap]) => {
          const t = u.mod(m);
          return u.col([u.icon(i, 22, t.strong), u.text(l, 12.5, { w: 600, c: t.strong, lh: 16 })], { w: 0, grow: true, h, r: radius.icon, bg: t.soft, gap: 3, align: 'center', justify: 'center', tap, label: `Criar: ${l}` });
        }),
        { w: 'full', gap: 8 },
      ),
    ],
    { href: '/', label: 'Atalhos para criar', pad: [0, 12, 0, 12], justify: 'center' },
  );
};

const falar: Draw = (u) => {
  const { c } = u;
  const tap = voice(u);
  return u.card(
    [
      u.ends(u.mascot(60, c.onAccent, c.accent), u.round('mic', 48, { bg: c.onAccent, c: c.accent, size: 23, stroke: 1.5, tap, label: 'Falar com o Glife' })),
      u.col([u.text('Fale com o Glife', 17, { w: 600, c: c.onAccent, lh: 22 }), u.text('“Me lembre de regar as plantas”', 13.5, { c: c.onAccent, lh: 18, lines: 2 })], { w: 'full', gap: 4 }),
    ],
    { href: (tap as { href: string }).href, label: 'Falar com o Glife', bg: c.accent, pad: [16, 16, 16, 16] },
  );
};

const entrada: Draw = (u) => {
  const s = u.f.snapshot!.inbox;
  if (!s) return opening(u);
  if (!s.count) return start(u, 'Tudo em ordem', 'Nada para organizar.', 'Capturar', '/caixa-de-entrada', write(u));
  const m = u.mod('inbox');
  return u.card(
    [
      u.ends(u.text(s.count > 99 ? '99+' : String(s.count), 44, { w: 600, c: m.strong, lh: 46 }), u.svg(ART.inbox(m), 74, 53, ART_VIEW)),
      u.col([u.text('para organizar', 15.5, { w: 600, c: m.strong }), u.text(s.last ? `Última: ${s.last}` : 'Toque para abrir', 12.5, { c: m.strong, lh: 17, lines: 2 })], { w: 'full', gap: 4 }),
    ],
    { href: '/caixa-de-entrada', label: `${s.count} para organizar`, bg: m.soft, pad: [16, 16, 16, 16] },
  );
};

// ---------- Bíblia ----------

const versiculo: Draw = (u) => {
  const { c, f } = u;
  if (!f.snapshot!.bible) return opening(u);
  const v = verseView(f.snapshot!.bible, f.now);
  if (!v) return notice(u, { visual: face(u), title: 'Versículo do dia', text: 'Abra o Glife para trazer os próximos.', href: '/biblia', button: { label: 'Abrir a Bíblia', tap: { href: '/biblia' } } });
  const room = { w: u.w - 32, h: u.h - 16 - 13 - 32 - 8 };
  const t = u.fit(v.text, room, 22, 12.5);
  return u.card(
    [
      u.col([u.text(`“${v.text}”`, t.size, { serif: true, lh: t.lh, lines: t.lines, full: true })], { w: 'full', h: 0, grow: true, justify: 'center' }),
      u.row([u.block('book-open', 'bible', 30), u.side([u.text(v.ref, 13, { c: c.textTertiary })]), u.button('Ler capítulo', { bg: c.tonal, c: c.tonalInk, h: 32, full: false, tap: { href: v.href } })], { w: 'full', gap: 9 }),
    ],
    { href: v.href, label: `Versículo do dia, ${v.ref}`, pad: [14, 16, 13, 16] },
  );
};

const continuar: Draw = (u) => {
  const { c } = u;
  const b = u.f.snapshot!.bible;
  if (!b) return opening(u);
  const last = b.last ?? { title: 'Gênesis 1', verse: null, progress: 0, href: '/biblia/GEN/1' };
  return u.card(
    [
      u.text(b.last ? 'Continuar lendo' : 'Começar a leitura', 13, { w: 500, c: c.onAccent }),
      u.col(
        [
          u.text(last.title, last.title.length > 16 ? 20 : last.title.length > 9 ? 25 : 32, { w: 600, c: c.onAccent, lh: last.title.length > 9 ? 29 : 38, lines: 2 }),
          u.text(last.verse ? `Você parou no versículo\u00A0${last.verse}` : 'Do começo do capítulo', 13, { c: c.onAccent, lh: 18, lines: 2 }),
        ],
        { w: 'full', gap: 2 },
      ),
      u.row([u.side([u.bar(last.progress, c.onAccent, 5, c.onPhotoTrack)]), u.icon('arrow-right', 22, c.onAccent)], { w: 'full', gap: 12 }),
    ],
    { href: last.href, label: `Continuar lendo ${last.title}`, bg: c.accent, pad: [16, 16, 16, 16] },
  );
};

const PLANS = '/biblia/planos';
const noPlan = (u: Kit) => start(u, 'Leia a Bíblia', 'Um pouco por dia.', 'Escolher plano', PLANS);

const markRead = (p: WidgetPlanDay, date: string): WidgetAction => ({ type: 'plan', planId: p.planId, n: p.n, refs: p.unread, date });

const plano: Draw = (u) => {
  const { f } = u;
  if (!f.snapshot!.bible) return opening(u);
  const p = planView(f.snapshot!.bible, f.now);
  if (!p) return noPlan(u);
  const m = u.mod('bible');
  const right = u.col([u.text('Dia', 12.5, { c: m.strong, lh: 15 }), u.text(String(p.n), 26, { w: 600, c: m.strong, lh: 28 }), u.text(`de ${p.total}`, 12.5, { c: m.strong, lh: 15 })], { align: 'flex-end' });
  const pct = Math.round(p.progress * 100);
  return u.card(
    [
      u.ends(u.ring(p.progress, 62, 7, m.strong, m.mid, p.done ? u.icon('check', 26, m.strong, 2) : u.text(`${pct}%`, 14, { w: 600, c: m.strong })), right),
      u.text(p.done ? 'Leitura de hoje feita' : p.label, p.done ? 14.5 : 15.5, { w: 600, c: m.strong, lines: 2, full: true }),
      p.done
        ? u.button('Ler de novo', { bg: m.wash, c: m.strong, tap: { href: p.href } })
        : u.button('Marcar lido', { bg: m.strong, c: u.c.card, icon: 'check', h: 40, tap: { act: markRead(p, f.now.date) } }),
    ],
    { href: p.href, label: `Plano de leitura: ${p.label}`, bg: m.soft, pad: [15, 15, 15, 15] },
  );
};

const planoLinha: Draw = (u) => {
  const { c, f } = u;
  if (!f.snapshot!.bible) return opening(u);
  const p = planView(f.snapshot!.bible, f.now);
  if (!p) return noPlan(u);
  const m = u.mod('bible');
  return u.card(
    [
      u.row(
        [
          u.ring(p.progress, 48, 5, m.strong, m.mid, p.done ? u.icon('check', 20, m.strong, 2) : u.text(String(p.n), 15, { w: 600 })),
          u.side([u.text(p.label, 16, { w: 600 }), u.text(p.done ? `Feito · dia ${p.n} de ${p.total}` : `Plano · dia ${p.n} de ${p.total}`, 13, { c: c.textTertiary })], { gap: 1 }),
          p.done
            ? u.button('Ler de novo', { bg: c.tonal, c: c.tonalInk, h: 46, full: false, pad: 16, tap: { href: p.href } })
            : u.button('Marcar lido', { bg: c.accent, c: c.onAccent, icon: 'check', h: 46, full: false, pad: 16, tap: { act: markRead(p, f.now.date) } }),
        ],
        { w: 'full', gap: 12 },
      ),
    ],
    { href: p.href, label: `Plano de leitura: ${p.label}`, pad: [0, 16, 0, 18], justify: 'center' },
  );
};

// ---------- Compras e dieta ----------

const SHOPPING = '/financas/compras';

const compras: Draw = (u) => {
  const { c, f } = u;
  if (!f.snapshot!.shopping) return opening(u);
  const v = shoppingView(f.snapshot!.shopping);
  if (!v) return start(u, 'Lista de compras', 'Crie a primeira lista.', 'Criar lista', SHOPPING);
  const href = `/financas/compra/${v.id}`;
  const m = u.mod('shopping');
  if (!v.total) return start(u, v.name, 'A lista está vazia.', 'Adicionar item', href, { quick: 'compra' });
  if (v.complete)
    return notice(u, {
      visual: (s) => u.svg(ART.shopping(m), s * 1.3, s * 0.93, ART_VIEW),
      title: 'Tudo comprado',
      text: `${v.name} · ${v.total} de ${v.total}`,
      href,
      tone: { bg: m.soft, ink: m.strong, button: m.wash },
      corner: u.row([u.icon('check', 20, c.success, 2)], { w: 36, h: 36, r: 18, bg: c.successSoft, justify: 'center' }),
      button: { label: 'Desmarcar tudo', tap: { act: { type: 'uncheck', listId: v.id } } },
    });
  const item = (i?: (typeof v.visible)[number]) =>
    u.row(i ? [u.check(i.on), u.side([u.text(i.name, 14.5, { c: i.on ? c.textTertiary : c.text })])] : [], {
      w: 0,
      grow: true,
      h: 'full',
      gap: 10,
      ...(i ? { tap: { act: { type: 'item', id: i.id, on: !i.on } }, label: `${i.on ? 'Desmarcar' : 'Marcar'} ${i.name}` } : {}),
    });
  const two = v.visible.length > 3;
  const lines = two ? [0, 2, 4].filter((i) => v.visible[i]).map((i) => [v.visible[i], v.visible[i + 1]]) : v.visible.map((i) => [i]);
  return u.card(
    [
      u.row([u.block('shopping-basket', 'shopping', 32), u.side([u.text(v.name, 15.5, { w: 600 })]), u.text(`${v.done} de ${v.total}`, 13, { c: c.textTertiary }), u.round('plus', 36, { bg: c.tonal, c: c.tonalInk, size: 19, tap: { quick: 'compra' }, label: 'Adicionar item' })], { w: 'full', gap: 10 }),
      u.col(lines.map((l) => u.row(l.map(item), { w: 'full', h: 0, grow: true, gap: 14 })), { w: 'full', h: 0, grow: true, pad: [2, 0, 0, 0] }),
    ],
    { href, label: v.name, pad: [12, 14, 6, 16], justify: 'flex-start' },
  );
};

const comprasLinha: Draw = (u) => {
  const { c, f } = u;
  if (!f.snapshot!.shopping) return opening(u);
  const v = shoppingView(f.snapshot!.shopping);
  if (!v) return start(u, 'Lista de compras', 'Crie a primeira lista.', 'Criar', SHOPPING);
  const href = `/financas/compra/${v.id}`;
  const left = v.total - v.done;
  const sub = !v.total ? 'Lista vazia' : v.complete ? `Tudo comprado · ${v.total} de ${v.total}` : `${left === 1 ? 'Falta' : 'Faltam'} ${left} de ${v.total} ${v.total === 1 ? 'item' : 'itens'}`;
  return u.card(
    [u.row([u.block('shopping-basket', 'shopping', 46), u.side([u.text(v.name, 16, { w: 600 }), u.text(sub, 13, { c: c.textTertiary })], { gap: 1 }), u.round('plus', 46, { bg: c.tonal, c: c.tonalInk, size: 21, tap: { quick: 'compra' }, label: 'Adicionar item' })], { w: 'full', gap: 12 })],
    { href, label: `${v.name}: ${sub}`, pad: [0, 16, 0, 18], justify: 'center' },
  );
};

const refeicao: Draw = (u) => {
  const { f } = u;
  const d = f.snapshot!.diet;
  if (!d) return opening(u);
  const v = mealView(d, f.now);
  if (!v) return start(u, 'Sua dieta', 'Monte as refeições do dia.', 'Montar plano', '/dieta');
  const m = u.mod('diet');
  return u.card(
    [
      u.ends(u.col([u.text(v.today ? v.name : v.day, 13, { w: 500, c: m.strong, lh: 17 }), u.text(v.time, 30, { w: 600, c: m.strong, lh: 34 })]), u.svg(ART.diet(m), 64, 46, ART_VIEW), { align: 'flex-start' }),
      u.text(v.today ? v.text || 'Refeição do plano' : `${v.name}${v.text ? `: ${v.text}` : ''}`, 14, { w: 500, c: m.strong, lh: 18, lines: 2, full: true }),
      v.today
        ? u.button('Já comi', { bg: m.strong, c: u.c.card, icon: 'check', h: 40, tap: { act: v.eat } })
        : u.button('Ver a dieta', { bg: m.wash, c: m.strong, h: 40, tap: { href: '/dieta' } }),
    ],
    { href: '/dieta', label: `Próxima refeição: ${v.name}, ${v.time}`, bg: m.soft, pad: [16, 16, 15, 16] },
  );
};

const dieta: Draw = (u) => {
  const { c, f } = u;
  const d = f.snapshot!.diet;
  if (!d) return opening(u);
  const v = dietView(d, f.now);
  const m = u.mod('diet');
  const side = v.goal
    ? [u.text(v.goal.label, 12, { c: c.textTertiary, lh: 15 }), u.text(v.goal.value, 18, { w: 600, lh: 22 }), u.text(v.goal.of, 11.5, { c: c.textTertiary, lh: 15 })]
    : [u.text('Hoje', 12, { c: c.textTertiary, lh: 15 }), u.text('Sem meta', 13, { w: 600, lh: 18 })];
  return u.card(
    [
      u.row([u.ring(v.progress, 86, 9, m.chart, c.track, u.col([u.text(v.kcal, 19, { w: 600, lh: 22 }), u.text('kcal', 11.5, { c: c.textTertiary, lh: 14 })], { align: 'center' })), u.side(side)], { w: 'full', gap: 9 }),
      u.row(v.macros.map((x) => u.side([u.text(x.name, 11.5, { c: c.textTertiary, lh: 14 }), u.text(x.value, 12.5, { w: 600, lh: 16 }), u.bar(x.progress, u.mod(x.hue).chart, 4)], { gap: 2 })), { w: 'full', gap: 9 }),
    ],
    { href: '/dieta', label: `Dieta de hoje: ${v.kcal} calorias`, pad: [15, 13, 15, 13] },
  );
};

// ---------- Investimentos ----------

const INVESTMENTS = '/financas/investimentos';
const noAssets = (u: Kit) => start(u, 'Investimentos', 'Adicione o primeiro ativo.', 'Adicionar', INVESTMENTS);

/** Pontos da linha do mês dentro da faixa do rodapé. */
export function chartPath(line: readonly number[], w: number, h: number): string {
  const points = line.length > 1 ? line : [0, 0];
  const min = Math.min(...points);
  const span = Math.max(...points) - min;
  const y = (v: number) => (span > 0 ? h * 0.88 - ((v - min) / span) * h * 0.78 : h * 0.5);
  return points.map((v, i) => `${i ? 'L' : 'M'}${((i / (points.length - 1)) * w).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
}

const investimentos: Draw = (u) => {
  const { f } = u;
  if (!f.snapshot!.investments) return opening(u);
  const v = investmentsView(f.snapshot!.investments, f.money);
  if (!v) return noAssets(u);
  const m = u.mod('investments');
  const h = 72;
  const path = chartPath(v.line, u.w, h);
  const chart = u.col([u.svg(`<path d="${path} V${h} H0Z" fill="${m.mid}" fill-opacity="${u.opacity}"/><path d="${path}" fill="none" stroke="${m.strong}" stroke-width="2.5" stroke-linejoin="round"/>`, u.w, h)], { w: 'full', h: 'full', justify: 'flex-end' });
  return u.card(
    [
      u.ends(u.text('Investimentos', 14, { w: 600, c: m.strong }), u.round(f.money ? 'eye' : 'eye-off', 36, { bg: m.wash, c: m.strong, size: 19, stroke: 1.5, tap: { money: true }, label: f.money ? 'Esconder valores' : 'Mostrar valores' })),
      u.text(v.pct, 30, { w: 600, c: m.strong, lh: 32 }),
      u.text(f.money ? v.value : 'no mês · R$ ••••', f.money ? 14 : 12.5, { c: m.strong, lh: 17 }),
    ],
    { href: INVESTMENTS, label: `Investimentos: ${v.pct} no mês`, bg: m.soft, pad: [14, 14, 14, 16], justify: 'flex-start', behind: chart },
  );
};

const investimentosLinha: Draw = (u) => {
  const { c, f } = u;
  if (!f.snapshot!.investments) return opening(u);
  const v = investmentsView(f.snapshot!.investments, f.money);
  if (!v) return noAssets(u);
  return u.card(
    [
      u.row(
        [
          u.block('trending-up', 'investments', 46),
          u.side([u.text('Investimentos', 16, { w: 600 }), u.text(`No mês · ${v.value}`, 13, { c: c.textTertiary })], { gap: 1 }),
          u.text(v.pct, 22, { w: 600, c: u.mod('investments').strong }),
          u.round(f.money ? 'eye' : 'eye-off', 46, { bg: c.bg, c: c.textSecondary, size: 20, stroke: 1.5, tap: { money: true }, label: f.money ? 'Esconder valores' : 'Mostrar valores' }),
        ],
        { w: 'full', gap: 12 },
      ),
    ],
    { href: INVESTMENTS, label: `Investimentos: ${v.pct} no mês`, pad: [0, 16, 0, 18], justify: 'center' },
  );
};

// ---------- Memória ----------

const notasRecentes: Draw = (u) => {
  const { c, f } = u;
  const s = f.snapshot!.notes;
  if (!s) return opening(u);
  if (!s.recent.length) return start(u, 'Suas notas', 'Guarde a primeira ideia.', 'Nova nota', '/nota/nova');
  const rows = s.recent.slice(0, Math.max(1, Math.floor((u.h - 58) / 50)));
  return u.card(
    [
      u.row([u.block('sticky-note', 'notes', 32), u.side([u.text('Notas recentes', 15.5, { w: 600 })]), u.button('Nova', { bg: c.tonal, c: c.tonalInk, icon: 'plus', h: 36, full: false, pad: 13, tap: { href: '/nota/nova' } })], { w: 'full', gap: 10 }),
      u.col(
        rows.map((n, i) =>
          u.row([u.side([u.text(n.title, 14.5, { w: 500, lh: 19 }), u.text(n.text || 'Sem texto', 12.5, { c: c.textTertiary, lh: 17 })]), u.text(editedOn(n.at, f.now), 12.5, { c: c.textTertiary })], { w: 'full', h: 0, grow: true, gap: 12, line: i > 0, tap: { href: `/nota/${n.id}` }, label: n.title }),
        ),
        { w: 'full', h: 0, grow: true, pad: [3, 0, 0, 0] },
      ),
    ],
    { href: '/notas', label: 'Notas recentes', pad: [14, 16, 6, 16], justify: 'flex-start' },
  );
};

const notaFixada: Draw = (u) => {
  const { c, f } = u;
  const s = f.snapshot!.notes;
  if (!s) return opening(u);
  const n = s.pinned;
  if (!n) return start(u, 'Fixe uma nota', 'Ela aparece aqui.', 'Ver notas', '/notas');
  const m = u.mod('notes');
  const lines = Math.max(1, Math.floor((u.h - 29 - 20 - 16 - 14) / 18.5));
  return u.card(
    [
      u.row([u.icon('pin', 18, m.strong), u.side([u.text(n.title, 15.5, { w: 600 })])], { w: 'full', gap: 7 }),
      u.col([u.text(n.text || 'Sem texto', 13.5, { c: c.textSecondary, lh: 18.5, lines, full: true })], { w: 'full', h: 0, grow: true, pad: [6, 0, 0, 0] }),
      u.text(`Editada: ${editedOn(n.at, f.now).toLowerCase()}`, 12, { c: f.scheme === 'dark' ? c.textSecondary : c.textTertiary, lh: 16 }),
    ],
    { href: `/nota/${n.id}`, label: n.title, bg: m.soft, pad: [15, 15, 14, 15], justify: 'flex-start' },
  );
};

const album: Draw = (u) => {
  const { c, f } = u;
  if (!f.snapshot!.album) return opening(u);
  const v = photoView(f.snapshot!.album, f.now);
  if (!v) return start(u, 'Seu álbum', 'Junte fotos num álbum.', 'Abrir galeria', '/galeria?aba=albuns');
  const g = u.mod('gallery');
  const n = u.mod('notes');
  const dark = f.scheme === 'dark';
  // A biblioteca estica a imagem para as medidas pedidas: pedimos na proporção da foto, cobrindo o widget, e ela corta.
  const wide = v.photo ? v.photo.ratio > f.w / f.h : false;
  const picture = v.photo ? (
    <ImageWidget
      image={v.photo.uri as `data:image${string}`}
      imageWidth={Math.round(wide ? f.h * v.photo.ratio : f.w)}
      imageHeight={Math.round(wide ? f.h : f.w / v.photo.ratio)}
      resizeMode="cover"
      style={{ width: 'match_parent', height: 'match_parent' }}
    />
  ) : (
    u.svg(landscape(g, dark ? n.strong : n.soft, dark ? g.soft : g.strong), Math.max(u.w, u.h), Math.max(u.w, u.h), [178, 178])
  );
  return u.card(
    [u.col([u.text(v.name, 14.5, { w: 600, c: c.onPhoto, lh: 19 }), u.text(v.count === 1 ? '1 foto' : `${v.count} fotos`, 12.5, { c: c.onPhoto, lh: 16 })], { w: 'full', bg: c.photoVeil, pad: [9, 14, 11, 14] })],
    { href: `/galeria/album/${v.id}`, label: `Álbum ${v.name}`, bg: g.mid, pad: [0, 0, 0, 0], justify: 'flex-end', behind: picture },
  );
};

// ---------- Registro ----------

const WIDGETS: Record<WidgetName, { size: { w: number; h: number }; draw: Draw; /** funciona sem conta aberta */ open?: true; /** folga na largura para crescer em célula alta */ grow?: number }> = {
  SeuDiaGrande: { size: S43, draw: seuDia },
  SeuDia: { size: S42, draw: seuDia },
  Proximo: { size: S22, draw: proximo, grow: 1.15 },
  ProximoLinha: { size: S41, draw: proximoLinha, grow: 1.15 },
  Mes: { size: S22, draw: mes },
  MesLargo: { size: S42, draw: mesLargo },
  Capturar: { size: S41, draw: capturar, open: true, grow: 1.04 },
  Atalhos: { size: S41, draw: atalhos, open: true, grow: 1.1 },
  Falar: { size: S22, draw: falar, open: true, grow: 1.15 },
  Entrada: { size: S22, draw: entrada, grow: 1.12 },
  Versiculo: { size: S42, draw: versiculo, grow: 1.1 },
  ContinuarLendo: { size: S22, draw: continuar, grow: 1.15 },
  Plano: { size: S22, draw: plano, grow: 1.12 },
  PlanoLinha: { size: S41, draw: planoLinha, grow: 1.08 },
  Compras: { size: S42, draw: compras, grow: 1.1 },
  ComprasLinha: { size: S41, draw: comprasLinha, grow: 1.15 },
  Refeicao: { size: S22, draw: refeicao, grow: 1.04 },
  Dieta: { size: S22, draw: dieta, grow: 1.06 },
  Investimentos: { size: S22, draw: investimentos, grow: 1.06 },
  InvestimentosLinha: { size: S41, draw: investimentosLinha, grow: 1.06 },
  NotasRecentes: { size: S42, draw: notasRecentes, grow: 1.1 },
  NotaFixada: { size: S22, draw: notaFixada },
  Album: { size: S22, draw: album, grow: 1.1 },
};

/** O cartão ocupa o espaço inteiro que a tela inicial deu, como os outros widgets do aparelho: os vizinhos ficam alinhados. */
export function drawWidget(name: WidgetName, frame: Frame): ReactElement {
  const { size, draw, open, grow } = WIDGETS[name];
  const u = kit({ ...frame, w: frame.w || size.w, h: frame.h || size.h }, size, grow);
  return !frame.snapshot && !open ? signedOut(u) : draw(u);
}
