'use strict';
/* Open Finance (MeuPluggy): aviso no celular, entrada em Finanças, fila "Para revisar", lançamento já preenchido,
   pagos automaticamente e Ajustes → Open Finance (conectar, ligar contas, renovar). Dados de exemplo. */
(function () {
const { ic, mascot, esc, $, $$, motion, E, DB, brl } = G;
const GRP = 'Open Finance';
const NU = 290; // tom do Nubank nos blocos de ícone

/* ---------- dados de exemplo ---------- */
const CONTAS = { nucard: 'Cartão Nubank', nubank: 'Conta Nubank' };
const FILA = [
  { id: 'c1', raw: 'PAG*JOSEDASILVA', chave: 'PAG*JOSEDASILVA', nome: 'Padaria do José', c: 'mercado', origem: 'aprendido', v: -4390, conta: 'nucard', quando: 'Hoje · 07:48', dia: 'hoje', data: '28/11' },
  { id: 'c2', raw: 'UBER *TRIP HELP.UBER.COM', chave: 'UBER', nome: 'Uber', c: 'transporte', origem: 'aprendido', v: -2730, conta: 'nucard', quando: 'Hoje · 07:12', dia: 'hoje', data: '28/11' },
  { id: 'c3', raw: 'MAGALU*LOJA 0042 PARC 01/10', chave: 'MAGALU', nome: 'Magalu', c: 'casa', origem: 'banco', v: -8990, parc: 10, conta: 'nucard', quando: 'Ontem · 21:15', dia: 'ontem', data: '27/11' },
  { id: 'c4', raw: 'PIX ENVIADO MARIA S OLIVEIRA', chave: 'MARIA S OLIVEIRA', nome: 'Pix para Maria S. Oliveira', c: null, origem: null, v: -15000, conta: 'nubank', quando: 'Ontem · 12:02', dia: 'ontem', data: '27/11' }
];
const SUG = { id: 's1', raw: 'VIVO FIBRA DEB AUTOMATICO', v: -12290, conta: 'nubank', quando: 'Ontem · 06:40', prev: 'Internet Vivo Fibra', prevV: -11990, venc: '24/11' };
const AUTO = [
  { id: 'a1', t: 'Freela · site da Clínica Sorriso', m: 'Conta Nubank · 27/11 · igual ao previsto', v: 120000, i: 'laptop', h: 205 },
  { id: 'a2', t: 'Fatura de novembro · Nubank', m: 'Pago da Conta Nubank · 27/11 · fatura quitada', v: -178110, i: 'credit-card', h: NU },
  { id: 'a3', t: 'Spotify Família', m: 'Cartão Nubank · 28/11 · igual ao previsto', v: -2190, i: 'repeat', h: 260 }
];
const byId = id => FILA.find(x => x.id === id) || FILA[0];
const ORIGEM = { aprendido: ['brain', 'Lembrado de compras anteriores'], banco: ['landmark', 'Sugerida pelo banco'] };

/* ---------- peças ---------- */
const auto = (txt = 'do banco', icon = 'sparkles') => `<span class="of-auto" data-badge>${ic(icon, 12)}<span>${txt}</span></span>`;
const fl = (label, badge = '') => `<span class="fl of-fl"><span>${label}</span>${badge}</span>`;
const bankMi = (conta, cls = '') => G.mi(conta === 'nucard' ? 'credit-card' : 'landmark', NU, cls);

const qRow = x => {
  const cat = x.c ? G.cat(x.c) : null;
  const lead = cat ? G.mi(cat.i, cat.h) : `<span class="mi neutral">${ic('circle-help', 19)}</span>`;
  const meta = `${CONTAS[x.conta]} · ${x.quando.split(' · ')[1]}${x.parc ? ` · 1 de ${x.parc}` : ''}`;
  return `<div class="of-q rv" data-pend data-id="${x.id}">
    <button class="of-qmain" data-sheet="ofLanc" data-p="id=${x.id}">${lead}<span class="col grow g2" style="min-width:0"><span class="tt ell">${esc(x.nome)}</span><span class="of-raw ell">${esc(x.raw)}</span><span class="mm ell">${meta}</span></span><span class="col ai-e g4"><span class="amt ${x.v > 0 ? 'in' : ''}">${brl(x.v, 'auto')}</span>${cat ? `<span class="t-c c3 row g4 ai-c">${ic(ORIGEM[x.origem][0], 12)}${cat.n}</span>` : '<span class="tag warn">Sem categoria</span>'}</span></button>
    <div class="of-acts"><button class="btn t sm" data-act="ofQuick" data-p="id=${x.id}">${ic(cat ? 'check' : 'pencil', 16)}${cat ? 'Lançar' : 'Completar'}</button><button class="btn sm of-ghost" data-act="ofDiscard" data-p="id=${x.id}">Descartar</button></div>
  </div>`;
};
const sugRow = s => `<div class="of-q of-sug rv" data-pend data-id="${s.id}">
    <div class="of-qmain" style="cursor:default">${G.mi('house', 80)}<span class="col grow g2" style="min-width:0"><span class="tt ell">${s.prev}?</span><span class="of-raw ell">${s.raw}</span><span class="mm ell">${CONTAS[s.conta]} · ${s.quando.split(' · ')[1]}</span></span><span class="col ai-e g4"><span class="amt">${brl(s.v, 'auto')}</span><span class="t-c c3 tn"><s>${brl(s.prevV, 'abs')}</s> previsto</span></span></div>
    ${G.ai(`Parece a <b>${s.prev}</b>, prevista para ${s.venc} por ${brl(s.prevV, 'abs')}. Veio <b>${brl(s.prevV - s.v, 'abs')} a mais</b>, então não marquei sozinho.`, '', { mood: 'pensando' })}
    <div class="of-acts"><button class="btn p sm" data-act="ofSugYes">${ic('check', 16)}É essa, marcar paga</button><button class="btn sm of-ghost" data-sheet="ofLanc" data-p="id=c4;from=s1">Não é</button></div>
  </div>`;
const autoRow = a => `<div class="li hi of-autorow" data-id="${a.id}" style="min-height:64px">${G.mi(a.i, a.h)}<span class="col grow g2" style="min-width:0"><span class="tt ell">${a.t}</span><span class="mm ell">${a.m}</span></span><span class="col ai-e g4"><span class="amt ${a.v > 0 ? 'in' : ''}">${brl(a.v, 'auto')}</span><button class="link" data-act="ofUndoAuto" data-p="id=${a.id}">Desfazer</button></span></div>`;

/* ---------- 1. Aviso no celular ---------- */
const anot = (title, text, acts, extra = '') => `<div class="anot pv"><div class="row g8 ai-c t-c c3">${mascot(16, 'var(--accent)', 'var(--card)')}<span>Glife · Finanças · agora</span></div><div class="row g12 ai-s"><div class="col g2 grow"><span class="t-e" style="font-size:15px">${title}</span><span class="t-s c2">${text}</span></div>${extra}</div><div class="row g16">${acts.map(([l, a]) => `<button class="link" ${a}>${l}</button>`).join('')}</div></div>`;
G.screen('of-aviso', {
  group: GRP, name: 'Aviso no celular', route: 'aviso local · conferência em segundo plano', hue: 160, tab: 'inicio', full: true,
  desc: 'O Glife confere sozinho, de tempos em tempos, se o banco trouxe movimentações novas e avisa no celular. Não precisa de Firebase: é um aviso local, como os lembretes.',
  feats: ['Uma compra: mostra o que o Glife entendeu ("parece Padaria do José · Mercado") e dá para lançar como sugerido sem abrir o app.', 'Várias: um aviso só, agrupado, para não lotar a barra.', 'Pago automaticamente: avisa o que foi marcado como pago, com "Desfazer".', 'Tocar no corpo abre "Para revisar"; "Revisar" na compra única abre o lançamento já preenchido.', 'Com "ocultar conteúdo sensível" no Android, os valores não aparecem com a tela bloqueada.'],
  motion: ['Os avisos descem de cima com mola, em cascata.', 'Resolver um aviso faz ele recolher.'],
  render: () => `<div class="lock" style="background:var(--inverse);color:var(--inverse-fg);padding-top:calc(var(--sb) + 40px);gap:6px"><span style="font-size:72px;line-height:72px;font-weight:300;letter-spacing:-3px" class="tn">7:52</span><span class="t-s" style="color:var(--inverse-3)">sábado, 28 de novembro</span>
    <div class="col g10" style="width:100%;margin-top:28px">
      ${anot('Compra de R$ 43,90 no Cartão Nubank', 'Parece <b>Padaria do José</b> · Mercado', [['Lançar como sugerido', 'data-act="anotDone" data-msg="Padaria do José lançado · − R$ 43,90"'], ['Revisar', 'data-go="of-revisar" data-p="open=c1"']], bankMi('nucard', 'sm'))}
      ${anot('Marcado como pago: Spotify Família', 'R$ 21,90 no Cartão Nubank, igual ao previsto', [['Ver', 'data-go="of-revisar"'], ['Desfazer', 'data-act="anotDone" data-msg="Spotify voltou a previsto"']], `<span class="mi sm" style="--h:150">${ic('check', 17)}</span>`)}
      ${anot('5 movimentações do Nubank para revisar', 'Uber R$ 27,30, Magalu R$ 89,90 e mais 3', [['Revisar', 'data-go="of-revisar"']], `<span class="of-stack">${bankMi('nucard', 'sm')}${bankMi('nubank', 'sm')}</span>`)}
    </div><button class="btn q" data-back style="margin-top:auto;color:var(--inverse-2)">Voltar ao protótipo</button></div>`
});

/* ---------- 2. Onde aparece em Finanças ---------- */
G.screen('of-entrada', {
  group: GRP, name: 'Entrada em Finanças', route: '/financas (bloco novo no topo)', hue: 160, tab: 'inicio', pad: 'g24',
  desc: 'Quando há movimentações do banco esperando, o Início de Finanças ganha um bloco acima de "A confirmar". Some sozinho quando a fila zera.',
  states: [['fila', 'Com fila'], ['sopagos', 'Só pagos automáticos']],
  feats: ['Mostra quantas esperam, quantas já vêm com sugestão e se alguma parece um previsto.', 'Quando só houve pagos automáticos, vira uma linha discreta com "Ver" (some em 24 h).', 'O mesmo bloco aparece no Hoje.'],
  motion: ['O bloco entra subindo; os ícones empilhados entram em cascata.', 'Tocar no bloco: ele cresce até virar a tela "Para revisar".'],
  render: (p, st) => `${G.topbar({ title: 'Finanças', left: '<span style="width:42px"></span>', right: G.cbtn('ellipsis', { label: 'Mais' }) })}
    <div class="card col g6 rv"><span class="t-c c3">Saldo hoje</span><span style="font-size:32px;line-height:38px;font-weight:700;letter-spacing:-1.2px">${G.count(1452887)}</span><span class="t-c c3">Esperado em 30/11: ${brl(1498917)}</span></div>
    ${st === 'fila' ? `<button class="card of-entry col g14 rv" data-go="of-revisar" data-expand style="text-align:left">
      <div class="row between ai-c g10"><span class="row g12 ai-c"><span class="of-stack lg">${G.mi('shopping-cart', 160, 'sm')}${G.mi('car', 205, 'sm')}${G.mi('house', 80, 'sm')}</span><span class="col"><span class="t-e">5 do Nubank para revisar</span><span class="t-c c3">Atualizado hoje, 06:12</span></span></span><span class="c4 row">${ic('chevron-right', 20)}</span></div>
      <div class="row g8" style="flex-wrap:wrap"><span class="tag ton">${ic('sparkles', 12)}3 com sugestão</span><span class="tag warn">${ic('house', 12)}1 parece a Internet</span><span class="tag ok">${ic('check', 12)}3 pagos sozinhos</span></div>
    </button>` : `<div class="grp rv">${G.li({ icon: 'circle-check', h: 150, t: '3 marcados como pagos pelo banco', m: 'Freela, fatura de novembro e Spotify', end: '<span class="link">Ver</span>', go: 'of-revisar', p: 'st=vazio' })}</div>`}
    <section class="col g10 rv">${G.sec('A confirmar', 'Ver todos')}<div class="grp">${G.li({ icon: 'house', h: 80, t: 'Internet Vivo Fibra', m: 'Venceu em 24/11 · Nubank', end: `<span class="amt fc">${brl(-11990, 'auto')}</span>`, tag: 'div' })}</div></section>`
});

/* ---------- 3. Para revisar ---------- */
G.screen('of-revisar', {
  group: GRP, name: 'Para revisar', route: '/financas/revisar', hue: 160, tab: 'inicio', parent: 'financas', pad: 'g24',
  desc: 'A fila do que veio do banco e ainda não virou lançamento. Nada aqui mexe em saldo, fatura ou orçamento até você confirmar.',
  states: [['fila', 'Com movimentações'], ['vazio', 'Tudo revisado']],
  feats: ['Cada linha mostra o nome que o Glife entendeu, o texto original do banco (em fonte técnica), a conta e a categoria sugerida, com a origem da sugestão.', '"Lançar" grava direto com a sugestão; sem categoria, o botão vira "Completar" e abre o formulário.', 'Tocar na linha abre o Novo lançamento já preenchido para ajustar.', '"Parece um previsto": quando bate quase, mas não exatamente, o Glife pergunta em vez de marcar sozinho.', '"Pagos automaticamente": últimos 7 dias, cada um com "Desfazer".', '"Lançar as 3 com sugestão" resolve de uma vez só as que já têm categoria.', 'Descartar serve para o que não deve virar lançamento (ex.: transferência entre suas contas).'],
  motion: ['Lançar: o valor pulsa, a linha recolhe e o contador do topo conta para baixo; a barra avança.', 'Lançar várias: as linhas recolhem em cascata de 120 ms.', 'Fila zerada: o mascote aparece flutuando com a mensagem de tudo revisado.', 'Desfazer: a linha volta descendo com esmaecer.'],
  render: (p, st) => {
    const top = G.topbar({ title: 'Para revisar', sub: 'Nubank · atualizado hoje, 06:12', right: G.cbtn('info', { sheet: 'ofComo', label: 'Como funciona' }) });
    const autos = `<section class="col g10 rv"><div class="row between ai-b"><span class="lbl">Pagos automaticamente · 7 dias</span><span class="t-c c3">${AUTO.length}</span></div><div class="grp" id="ofAutos">${AUTO.map(autoRow).join('')}</div><span class="t-c c3 pretty">Marco como pago só quando o valor é exatamente o previsto e existe um único previsto compatível na mesma conta.</span></section>`;
    if (st === 'vazio') return `${top}<div class="card rv">${G.empty('Tudo revisado', 'O que veio do Nubank já está em Finanças. A próxima atualização do banco chega amanhã, por volta das 6h.', 'Ver lançamentos', { go: 'financas', mood: 'feliz', btnCls: 't' })}</div>${autos}`;
    const total = FILA.reduce((s, x) => s + x.v, 0) + SUG.v;
    const n = FILA.length + 1, comSug = FILA.filter(x => x.c).length;
    return `${top}
      <div class="card inkc col g14 rv" id="ofHero">
        <div class="row between ai-s"><div class="col g2"><span class="t-c" style="color:var(--inverse-3)">Esperando você</span><span class="row g8 ai-b"><b id="ofLeft" class="tn" style="font-size:40px;line-height:44px;font-weight:700;letter-spacing:-1.6px;color:var(--inverse-2)">${n}</b><span class="t-s" style="color:var(--inverse-3)">movimentações</span></span></div><span class="tag" style="background:rgba(255,255,255,.12);color:var(--inverse-fg)">${ic('landmark', 12)}Nubank</span></div>
        <div class="col g6"><div class="bar thin" style="background:rgba(255,255,255,.14)"><i id="ofBar" style="width:0%;background:var(--inverse-2)"></i></div><span class="t-c" style="color:var(--inverse-3)"><span id="ofDone">0</span> de ${n} revisadas · ${G.count(total, 'auto')} no total</span></div>
        <button class="btn sm self-s" id="ofBulk" data-act="ofBulk" style="background:var(--inverse-fg);color:var(--inverse)">${ic('sparkles', 16)}Lançar as <span id="ofBulkN">${comSug}</span> com sugestão</button>
      </div>
      <section class="col g10 rv" id="ofSugSec"><span class="lbl">Parece um previsto</span><div class="card of-list">${sugRow(SUG)}</div></section>
      <section class="col g10 rv"><span class="lbl">Hoje</span><div class="card of-list">${FILA.filter(x => x.dia === 'hoje').map(qRow).join('')}</div></section>
      <section class="col g10 rv"><span class="lbl">Ontem</span><div class="card of-list">${FILA.filter(x => x.dia === 'ontem').map(qRow).join('')}</div></section>
      ${autos}`;
  },
  mount: (el, p) => { if (p.open) setTimeout(() => G.openSheet('ofLanc', { id: p.open }), G.D(520)); }
});

/* contador, barra e fila zerada */
function ofSync(delta) {
  const scr = G.cur() && G.cur().el; if (!scr) return;
  const all = $$('.of-q[data-pend]', scr), left = all.filter(r => !r.classList.contains('gone')).length;
  const l = $('#ofLeft', scr), d = $('#ofDone', scr), b = $('#ofBar', scr);
  if (l) { l.textContent = left; motion(l, [{ transform: 'translateY(-6px)', opacity: .3 }, { transform: 'none', opacity: 1 }], 320, E.spring); }
  if (d) d.textContent = all.length - left;
  if (b) b.style.width = ((all.length - left) / all.length * 100) + '%';
  const bulkN = all.filter(r => !r.classList.contains('gone') && FILA.some(x => x.id === r.dataset.id && x.c)).length;
  const bn = $('#ofBulkN', scr), bb = $('#ofBulk', scr);
  if (bn) bn.textContent = bulkN;
  if (bb) { bb.disabled = !bulkN; bb.style.opacity = bulkN ? '' : '.4'; }
  // seção sem nada pendente recolhe junto; volta se o "Desfazer" trouxer uma linha
  $$('section', scr).filter(s => $('.of-q', s)).forEach(sec => {
    const gone = $$('.of-q', sec).every(r => r.classList.contains('gone'));
    if (gone && !sec.dataset.c) { sec.dataset.c = 1; setTimeout(() => { if (sec.dataset.c) G.collapse(sec, 300); }, G.D(560)); }
    else if (!gone && sec.dataset.c) { delete sec.dataset.c; G.uncollapse(sec); }
  });
  if (left === 0) setTimeout(() => { if (G.cur().id === 'of-revisar') G.setState('vazio'); }, G.D(700));
}
const rowOf = id => { const scr = G.cur() && G.cur().el; return scr ? $(`.of-q[data-id="${id}"]`, scr) : null; };
function resolveRow(row, msg, icon = 'check') {
  if (!row) { G.toast(msg, { icon }); return; }
  const a = $('.amt', row); if (a) motion(a, [{ transform: 'scale(1)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }], 360, E.spring);
  row.classList.add('gone'); ofSync();
  setTimeout(() => G.collapse(row, 320), G.D(260));
  G.toast(msg, { icon, undo: () => { if (!row.isConnected) { G.setState('fila'); return; } row.classList.remove('gone'); G.uncollapse(row); ofSync(); } });
}
G.act('ofQuick', (t, p) => {
  const x = byId(p.id);
  if (!x.c) { G.openSheet('ofLanc', { id: x.id }); return; }
  resolveRow(rowOf(x.id), `${esc(x.nome)} lançado · ${brl(x.v, 'auto')}`);
});
G.act('ofDiscard', (t, p) => { const x = byId(p.id); resolveRow(rowOf(x.id), `${esc(x.nome)} descartado`, 'archive-x'); });
G.act('ofSugYes', () => resolveRow(rowOf('s1'), `${SUG.prev} paga · ${brl(SUG.v, 'auto')} (valor do banco)`, 'circle-check'));
G.act('ofBulk', () => {
  const rows = FILA.filter(x => x.c).map(x => rowOf(x.id)).filter(r => r && !r.classList.contains('gone'));
  rows.forEach((r, i) => setTimeout(() => { r.classList.add('gone'); ofSync(); G.collapse(r, 300); }, G.D(i * 120)));
  if (rows.length) G.toast(`${rows.length} lançamentos criados com a sugestão`, { icon: 'sparkles', undo: () => { rows.forEach(r => { r.classList.remove('gone'); G.uncollapse(r); }); ofSync(); } });
});
G.act('ofUndoAuto', (t, p) => {
  const row = t.closest('.of-autorow'); const a = AUTO.find(x => x.id === p.id);
  G.collapse(row, 300);
  G.toast(`${esc(a.t)} voltou a previsto`, { icon: 'undo-2', undo: () => G.uncollapse(row) });
});
G.sheet('ofComo', {
  title: 'Como funciona',
  render: () => `<div class="col g14">${[
    ['landmark', NU, 'O banco manda pelo Open Finance', 'Pelo MeuPluggy, com a sua autorização oficial. O banco atualiza uma vez por dia, normalmente de madrugada.'],
    ['inbox', 160, 'Chega aqui, sem mexer no saldo', 'Nada entra em saldo, fatura ou orçamento até você confirmar. A mesma compra nunca entra duas vezes.'],
    ['brain', 260, 'Aprendo com você', 'Trocou a categoria de um estabelecimento? Da próxima vez ele já vem certo.'],
    ['circle-check', 150, 'Previstos se pagam sozinhos', 'Valor exato e um único previsto compatível: marco como pago e aviso. Fora disso, eu pergunto.'],
    ['shield-check', 205, 'Seus dados', 'A chave da Pluggy fica só no servidor do Glife. O app nunca vê sua senha do banco.']
  ].map(([i, h, t, m]) => `<div class="row g12 ai-s">${G.mi(i, h, 'sm')}<div class="col g2"><span class="t-e" style="font-size:15px">${t}</span><span class="t-s c3 pretty">${m}</span></div></div>`).join('')}</div>`,
  foot: () => `<button class="btn t" data-go="of-config">${ic('settings-2', 18)}Ajustes do Open Finance</button>`
});

/* ---------- 4. Novo lançamento já preenchido ---------- */
G.sheet('ofLanc', {
  title: 'Novo lançamento', cls: 'full',
  render: p => {
    const x = byId(p.id), cat = x.c ? G.cat(x.c) : null, isCard = x.conta === 'nucard';
    const catBadge = x.c ? auto(ORIGEM[x.origem][1], ORIGEM[x.origem][0]) : `<span class="of-auto warn">${ic('circle-alert', 12)}<span>Escolha uma</span></span>`;
    return `<div class="of-src rv">${bankMi(x.conta)}<div class="col g2 grow" style="min-width:0"><span class="t-e" style="font-size:15px">Veio do Nubank</span><span class="of-raw ell">${esc(x.raw)}</span><span class="t-c c3">${CONTAS[x.conta]} · ${x.quando.replace(' · ', ', ')}</span></div></div>
      ${G.seg([['gasto', 'Gasto'], ['receita', 'Receita'], ['transf', 'Transferência']], x.v > 0 ? 1 : 0)}
      <div class="col g6 ai-c" data-auto style="padding:4px 0 0">${G.moneyIn('ofVal', Math.abs(x.v), { label: 'Valor', cls: x.v > 0 ? 'pos' : '' })}${auto('Valor do banco')}</div>
      <div data-auto>${G.field(`<span class="of-fl"><span>Descrição</span>${auto('Entendido do banco', 'wand-sparkles')}</span>`, { id: 'ofDesc', v: x.nome, hint: `${ic('receipt-text', 16)}<span>No banco: <span class="of-raw">${esc(x.raw)}</span></span>` })}</div>
      <div class="field" data-auto id="ofCatF">${fl('Categoria', catBadge)}${G.catChips(x.c || '')}</div>
      <div class="field" data-auto>${fl('Conta ou cartão', auto())}${G.contaChips(x.conta)}</div>
      ${x.parc ? `<div class="col g10 of-box" data-auto><div class="row between ai-c"><span class="t-e" style="font-size:15px">Parcelado no banco</span>${auto(`${x.parc}× informado`)}</div><span class="t-b"><b class="tn">${x.parc}× de ${brl(Math.abs(x.v))}</b> <span class="c3 tn">· total ${brl(Math.abs(x.v) * x.parc)}</span></span><span class="hint">${ic('calendar-clock', 16)}<span>Esta é a parcela 1. As outras ${x.parc - 1} entram como previstas nas próximas faturas e o banco confirma cada uma no mês dela.</span></span></div>` : ''}
      <div class="field" data-auto>${fl('Data', auto('Dia da compra', 'calendar-check'))}${G.chips([['real', `${x.data} · ${x.dia === 'hoje' ? 'hoje' : 'ontem'}`], ['outra', `${ic('calendar', 15)}Outra`]], ['real'])}</div>
      ${isCard ? `<span class="hint">${ic('credit-card', 16)}<span>Entra na fatura de dezembro (fecha 03/12) e conta no orçamento de dezembro.</span></span>` : ''}
      <div class="li" style="min-height:60px"><span class="col grow g2"><span class="tt">Lembrar a categoria</span><span class="mm" style="white-space:normal">Próximas de <span class="of-raw">${esc(x.chave)}</span> já vêm assim</span></span>${G.sw(true, { label: 'Lembrar a categoria' })}</div>
      ${cat && cat.orc ? `<div class="alert neutral" style="background:var(--bg)">${ic('chart-pie', 18)}<span>${cat.n}: ${brl(cat.gasto)} de ${brl(cat.orc)} → <b>${brl(cat.gasto + Math.abs(x.v))}</b> depois deste</span></div>` : ''}`;
  },
  foot: p => `<button class="btn g" data-act="ofLancDiscard" data-p="id=${p.id}" style="background:var(--bg)">Descartar</button><button class="btn p" data-act="ofLancSave" data-p="id=${p.from || p.id}">Salvar lançamento</button>`,
  mount: sh => {
    $$('.chips.scroll-x', sh).forEach(box => { const on = $('.chip.on', box); if (on) box.scrollLeft = Math.max(0, on.offsetLeft - 20); });
    const mark = f => { const b = $('[data-badge]', f); if (!b || b.classList.contains('ed')) return; b.classList.add('ed'); b.innerHTML = `${ic('pencil', 12)}<span>Editado</span>`; G.paint(); motion(b, [{ transform: 'scale(.8)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 280, E.spring); };
    sh.addEventListener('input', e => { const f = e.target.closest('[data-auto]'); if (f) mark(f); });
    sh.addEventListener('click', e => { if (!e.target.closest('.chip')) return; const f = e.target.closest('[data-auto]'); if (f) mark(f); const cf = e.target.closest('#ofCatF'); if (cf) { const w = $('.of-auto.warn', cf); if (w) { w.classList.remove('warn'); w.classList.add('ok'); w.innerHTML = `${ic('check', 12)}<span>Escolhida</span>`; G.paint(); } } });
  }
});
G.act('ofLancSave', (t, p) => {
  const sh = t.closest('.sheet');
  if (!$('#ofCatF .chip.on', sh)) { const c = $('#ofCatF', sh); G.shake(c); const b = $('.sh-b', sh); if (b) b.scrollTo({ top: Math.max(0, c.offsetTop - 120), behavior: G.rm() ? 'auto' : 'smooth' }); return; }
  const d = ($('#ofDesc', sh) || {}).value || 'Lançamento';
  const v = +($('#ofVal', sh) || { dataset: { cents: 0 } }).dataset.cents;
  if (!v) { G.shake($('#ofVal', sh)); return; }
  const x = byId(p.id);
  G.closeSheet().then(() => resolveRow(rowOf(p.id), `${esc(d)} lançado · ${brl(x.v > 0 ? v : -v, 'auto')}`));
});
G.act('ofLancDiscard', (t, p) => G.closeSheet().then(() => resolveRow(rowOf(p.id), `${esc(byId(p.id).nome)} descartado`, 'archive-x')));

/* ---------- 5. Ajustes → Open Finance ---------- */
const stepper = (on) => {
  const steps = [['Conectar o banco no Meu Pluggy', 'No app ou site meu.pluggy.ai, com a autorização oficial do banco.'], ['Colar o código da conexão', 'Fica no painel da Pluggy, em Demo → Connected Items.'], ['Ligar às contas do Glife', 'Digo qual conta do Glife é cada conta do banco.']];
  return `<div class="col g16">${steps.map(([t, m], i) => `<div class="row g12 ai-s"><span class="of-n ${i < on ? 'done' : i === on ? 'on' : ''}">${i < on ? ic('check', 15) : i + 1}</span><div class="col g2 grow"><span class="t-e" style="font-size:15px">${t}</span><span class="t-s c3 pretty">${m}</span></div></div>`).join('')}</div>`;
};
G.screen('of-config', {
  group: GRP, name: 'Ajustes → Open Finance', route: '/ajustes/open-finance', hue: 205, tab: 'inicio', parent: 'ajustes', pad: 'nb g24',
  desc: 'Onde o banco é conectado e as contas são ligadas ao Glife. Também guarda as escolhas do que o Glife pode fazer sozinho.',
  states: [['conectado', 'Nubank conectado'], ['primeira', 'Primeira conexão'], ['vencendo', 'Autorização vencendo']],
  feats: ['Primeira conexão em 3 passos, com "Colar" para o código da conexão (a Pluggy não deixa listar as conexões do MeuPluggy).', 'Cada banco mostra a quais contas do Glife está ligado e até quando vale a autorização (1 ano).', 'Limite de uso pessoal: até 5 conexões, com barra de uso.', 'Escolhas: avisar movimentações novas, marcar previstos como pagos sozinho e lembrar categoria por estabelecimento.', 'Autorização vencendo: aviso 15 dias antes, com o caminho para renovar.', 'Desconectar é secundário e pede confirmação; os lançamentos já feitos ficam.'],
  motion: ['"Buscar contas": o botão gira enquanto procura e as contas encontradas entram em cascata.', 'Ponto "ao vivo" pulsa ao lado de "Ligado".'],
  render: (p, st) => {
    const top = G.topbar({ title: 'Open Finance' });
    if (st === 'primeira') return `${top}
      <div class="row g14 ai-c rv"><span class="mi lg" style="--h:205;border-radius:20px">${ic('landmark', 26)}</span><div class="col g2"><h1 class="t-2" style="margin:0">Traga suas compras do banco</h1><span class="t-s c3 pretty">Grátis para uso pessoal, pelo MeuPluggy.</span></div></div>
      <div class="card rv">${stepper(1)}</div>
      <section class="col g10 rv">${G.field('Código da conexão (itemId)', { id: 'ofItem', ph: 'Ex.: 3f2a…-…-…', hint: `${ic('info', 16)}<span>Um código por banco. Ele não dá acesso a nada sozinho: a chave fica só no servidor do Glife.</span>`, html: `<div class="inp" style="gap:8px"><input id="ofItem" placeholder="Ex.: 3f2a…-…-…" autocomplete="off" style="border:0;background:transparent;outline:0;flex:1;min-width:0" aria-label="Código da conexão"><button class="btn t sm" data-act="ofPaste">${ic('clipboard-paste', 16)}Colar</button></div>` })}</section>
      <button class="btn p rv" data-act="ofFind">${ic('search', 18)}Buscar contas</button>
      <div id="ofFound"></div>`;
    const warn = st === 'vencendo' ? `<div class="alert warn rv">${ic('clock-alert', 18)}<span><b>A autorização do Nubank vence em 12 dias.</b> Renove no Meu Pluggy para continuar recebendo as compras. Leva 1 minuto.</span></div>` : '';
    return `${top}${warn}
      <div class="card col g14 rv"><div class="row between ai-c"><span class="row g10 ai-c"><span class="of-live"></span><span class="t-e">Ligado</span></span><span class="t-c c3">1 de 5 conexões</span></div>${G.bar(20, { cls: 'thin', fill: 'acc' })}<span class="t-s c3">Última atualização hoje, 06:12. A próxima vem amanhã de madrugada: o banco atualiza uma vez por dia.</span></div>
      <section class="col g10 rv"><span class="lbl">Bancos</span><div class="grp">
        <button class="li hi" data-sheet="ofBanco" style="min-height:72px">${G.mi('landmark', NU)}<span class="col grow g2"><span class="tt">Nubank</span><span class="mm ell">Conta → Nubank · Cartão → Nubank Ultravioleta</span><span class="t-c ${st === 'vencendo' ? 'cbad' : 'c3'}">Autorização até ${st === 'vencendo' ? '10/12/2026' : '28/11/2027'}</span></span>${st === 'vencendo' ? `<span class="tag warn">Renovar</span>` : `<span class="tag ok">${ic('check', 12)}Ativo</span>`}</button>
        ${G.li({ icon: 'plus', h: 205, t: 'Mercado Pago', m: 'Conecte primeiro no Meu Pluggy', end: '<span class="link">Adicionar</span>', go: 'of-config', p: 'st=primeira' })}
        ${G.li({ icon: 'plus', h: 25, t: 'Inter', m: 'Conecte primeiro no Meu Pluggy', end: '<span class="link">Adicionar</span>', go: 'of-config', p: 'st=primeira' })}
      </div></section>
      <section class="col g10 rv"><span class="lbl">O que o Glife faz sozinho</span><div class="grp">
        ${[['bell-ring', 'Avisar movimentações novas', 'Confere algumas vezes ao dia', true], ['circle-check', 'Marcar previstos como pagos', 'Só com valor exato e um único previsto compatível', true], ['brain', 'Lembrar categoria por estabelecimento', 'Aprende com o que você corrige', true]].map(([i, t, m, on]) => `<div class="li hi" style="min-height:64px"><span class="mi neutral sm">${ic(i, 17)}</span><span class="col grow g2"><span class="tt">${t}</span><span class="mm" style="white-space:normal">${m}</span></span>${G.sw(on, { label: t })}</div>`).join('')}
      </div></section>
      <section class="col g10 rv"><span class="lbl">Importar</span><div class="grp">${G.li({ lead: `<span class="mi neutral sm">${ic('calendar-range', 17)}</span>`, t: 'A partir de', m: '28/11/2026 · nada antes disso entra na fila', act: 'toast', msg: 'Escolher data (exemplo)' })}${G.li({ lead: `<span class="mi neutral sm">${ic('archive-x', 17)}</span>`, t: 'Descartados', m: '2 nos últimos 30 dias', act: 'toast', msg: 'Lista de descartados (exemplo)' })}</div></section>
      <button class="btn g self-s rv" data-sheet="ofDesconectar">${ic('unplug', 18)}Desconectar Nubank</button>`;
  }
});
G.act('ofPaste', () => { const i = $('#ofItem'); if (i) { i.value = '3f2a9c71-8d4e-4b6a-9f10-2c7e5b18a4d3'; motion(i, [{ opacity: .3 }, { opacity: 1 }], 240, E.std); } });
G.act('ofFind', t => {
  const i = $('#ofItem'); if (i && !i.value) { G.shake(i.closest('.inp')); i.focus(); return; }
  t.innerHTML = ic('loader-circle', 18, 'spin') + 'Buscando contas…'; G.paint();
  setTimeout(() => {
    t.style.display = 'none';
    const box = $('#ofFound');
    box.innerHTML = `<section class="col g10"><span class="lbl">Encontrei no Nubank · ligue cada uma</span><div class="card col g16">
      ${[['nubank', 'Conta corrente', '•• 1234', ['nubank', 'itau', 'novo']], ['nucard', 'Cartão de crédito', 'final 4821', ['nucard', 'itaucard', 'novo']]].map(([k, t, m, opts]) => `<div class="col g10 pv"><div class="row g12 ai-c">${bankMi(k, 'sm')}<span class="col grow"><span class="tt">${t}</span><span class="of-raw">${m}</span></span><span class="c4 row">${ic('arrow-down', 18)}</span></div>${G.chips(opts.map(o => o === 'novo' ? ['novo', 'Criar nova', 'plus'] : [o, (DB.contas.find(c => c.id === o) || DB.cartoes.find(c => c.id === o)).n, k === 'nucard' ? 'credit-card' : 'landmark']), [opts[0]], { cls: 'scroll-x' })}</div>`).join('')}
      <div class="field pv"><span class="fl">Importar a partir de</span>${G.chips([['hoje', 'Hoje'], ['mes', '1º de novembro'], ['outra', `${ic('calendar', 15)}Outra`]], ['hoje'])}<span class="hint">${ic('info', 16)}<span>Começar de hoje evita uma fila enorme de compras antigas.</span></span></div>
    </div></section><button class="btn p pv" data-act="ofConnect" style="width:100%;margin-top:16px">Conectar Nubank</button>`;
    G.paint(); $$('.pv', box).forEach((n, k) => { n.style.animationDelay = G.D(k * 90) + 'ms'; });
    const sc = box.closest('.scroll');
    if (sc) sc.scrollTo({ top: sc.scrollTop + box.getBoundingClientRect().top - sc.getBoundingClientRect().top - 90, behavior: G.rm() ? 'auto' : 'smooth' });
  }, G.D(1300));
});
G.act('ofConnect', () => { G.setState('conectado'); setTimeout(() => G.toast('Nubank conectado · 2 contas ligadas', { icon: 'plug-zap' }), G.D(300)); });
G.sheet('ofBanco', {
  title: 'Nubank',
  render: () => `<div class="col">${G.li({ icon: 'landmark', h: NU, t: 'Conta corrente •• 1234', m: 'Ligada a: Nubank', end: '<span class="link">Trocar</span>', tag: 'div' })}${G.li({ icon: 'credit-card', h: NU, t: 'Cartão final 4821', m: 'Ligado a: Nubank Ultravioleta', end: '<span class="link">Trocar</span>', tag: 'div' })}${G.li({ lead: `<span class="mi neutral sm">${ic('shield-check', 17)}</span>`, t: 'Autorização', m: 'Vale até 28/11/2027 · renova no Meu Pluggy', tag: 'div', end: '' })}${G.li({ lead: `<span class="mi neutral sm">${ic('hash', 17)}</span>`, t: 'Código da conexão', m: '3f2a…a4d3', tag: 'div', end: '' })}</div>`,
  foot: () => `<button class="btn t" data-act="closeThen" data-p="msg=Abrindo o Meu Pluggy (exemplo);icon=external-link">${ic('external-link', 18)}Abrir o Meu Pluggy</button>`
});
G.sheet('ofDesconectar', {
  title: 'Desconectar o Nubank?',
  render: () => `<p class="t-b c2" style="margin:0">Paro de receber as movimentações. Os lançamentos que você já fez ficam como estão. Para cancelar de vez a autorização no banco, faça também no Meu Pluggy.</p>`,
  foot: () => `<button class="btn g" data-close style="background:var(--bg)">Cancelar</button><button class="btn ink" data-act="ofDisc">Desconectar</button>`
});
G.act('ofDisc', () => G.closeSheet().then(() => { G.setState('primeira'); G.toast('Nubank desconectado', { icon: 'unplug' }); }));
})();
