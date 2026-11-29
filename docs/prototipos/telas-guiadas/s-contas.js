'use strict';
/* Finanças · nova conta ou cartão, em etapas guiadas com prévia ao vivo.
   Base: spec glife/docs/superpowers/specs/2026-11-24-financas-modelo-design.md (contas, cartão com fatura, cartão já em uso).
   Reaproveita os estilos .ca-* definidos em s-investimentos.js (barra de etapas, opções, revisão, sucesso): carregar depois dele. */
(function () {
const { ic, esc, $, $$, motion, E, DB, brl } = G;
const GRP = 'Finanças';

const css = `
@property --nch{syntax:'<number>';inherits:true;initial-value:160}
.nc-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.nc-tile{position:relative;background:var(--card);border-radius:22px;padding:16px;display:flex;flex-direction:column;align-items:flex-start;gap:10px;text-align:left;min-height:150px;box-shadow:inset 0 0 0 1.5px transparent}
.nc-tile .tt{font-size:15px;line-height:20px;font-weight:600}
.nc-tile .mm{font-size:12.5px;line-height:17px;color:var(--fg-3);text-wrap:pretty}
.nc-tile.on{background:var(--hl);box-shadow:inset 0 0 0 2px var(--accent)}
.nc-tile .ckb{position:absolute;top:12px;right:12px;width:24px;height:24px;border-radius:50%;background:var(--accent);color:var(--on-accent);display:flex;align-items:center;justify-content:center;transform:scale(0);transition:transform calc(340ms*var(--slow)) var(--spring)}
.nc-tile.on .ckb{transform:none}
.nc-card{position:relative;aspect-ratio:2;border-radius:24px;padding:18px 20px;color:var(--on-accent);display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;isolation:isolate;
  background:linear-gradient(135deg,oklch(.6 .16 var(--nch)) 0%,oklch(.4 .13 calc(var(--nch) + 35)) 100%);box-shadow:0 18px 36px -20px oklch(.35 .14 var(--nch));transition:--nch calc(520ms*var(--slow)) var(--std)}
.nc-card::before{content:"";position:absolute;width:220px;height:220px;right:-70px;top:-90px;border-radius:50%;background:color-mix(in srgb,var(--on-accent) 12%,transparent);z-index:-1}
.nc-card::after{content:"";position:absolute;width:160px;height:160px;right:30px;bottom:-110px;border-radius:50%;background:color-mix(in srgb,var(--on-accent) 8%,transparent);z-index:-1}
.nc-card.big{aspect-ratio:1.62}
.nc-ic{width:36px;height:36px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--on-accent) 18%,transparent)}
.nc-kind{font-size:12.5px;font-weight:500;opacity:.85}
.nc-chipg{width:38px;height:28px;border-radius:7px;background:linear-gradient(135deg,color-mix(in srgb,var(--on-accent) 70%,transparent),color-mix(in srgb,var(--on-accent) 35%,transparent));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--on-accent) 40%,transparent)}
.nc-name{font-size:22px;line-height:26px;font-weight:600;letter-spacing:-.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nc-name.ph{opacity:.55}
.nc-sub{font-size:13.5px;line-height:18px;opacity:.88;font-variant-numeric:tabular-nums}
.nc-banks{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.nc-bank{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 4px;border-radius:16px;background:var(--card);box-shadow:inset 0 0 0 1.5px transparent;min-width:0}
.nc-bank .mg{width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:var(--on-accent);background:oklch(.6 .16 var(--h))}
.nc-bank span:last-child{font-size:12px;line-height:15px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--fg-2)}
.nc-bank.on{background:var(--hl);box-shadow:inset 0 0 0 2px var(--accent)}
.nc-sws{display:flex;gap:10px;flex-wrap:wrap}
.nc-sw{width:32px;height:32px;border-radius:50%;background:oklch(.6 .16 var(--h));box-shadow:0 0 0 0 var(--fg);transition:box-shadow calc(240ms*var(--slow)) var(--std),transform calc(340ms*var(--slow)) var(--spring)}
.nc-sw.on{box-shadow:0 0 0 3px var(--bg),0 0 0 5px var(--fg);transform:scale(1.06)}
.nc-days{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.nc-day{background:var(--card);border-radius:20px;padding:14px 12px;display:flex;flex-direction:column;align-items:center;gap:8px}
.nc-day .row{gap:14px}
.nc-day .v{font-size:32px;line-height:36px;font-weight:700;letter-spacing:-1px;min-width:44px;text-align:center;font-variant-numeric:tabular-nums}
.nc-day button{width:40px;height:40px;border-radius:50%;background:var(--bg);display:flex;align-items:center;justify-content:center;color:var(--fg)}
.nc-tl{display:flex;flex-direction:column;gap:14px}
.nc-bar{position:relative;height:6px;border-radius:9px;background:var(--track);margin:8px 7px 4px}
.nc-bar>i{position:absolute;left:0;top:0;bottom:0;border-radius:9px;background:var(--accent);transform-origin:left;animation:grow calc(700ms*var(--slow)) var(--std) backwards}
.nc-dot{position:absolute;top:50%;width:16px;height:16px;margin:-8px;border-radius:50%;border:3px solid var(--card);animation:pop calc(380ms*var(--slow)) var(--spring) backwards}
.nc-leg{display:flex;flex-direction:column;gap:8px}
.nc-leg>div{display:flex;align-items:center;gap:10px;font-size:14px}
.nc-leg b{font-weight:600;margin-left:auto;font-variant-numeric:tabular-nums}
.nc-pre{display:inline-flex;align-items:center;gap:6px;color:var(--fg-3)}
.nc-parc .li .end{flex-direction:row}
.app .big-amt.cbad{color:var(--bad)}
.scr.still :is(.nc-bar>i,.nc-dot){animation:none !important}
html.rm .nc-card{transition:none}
`;
const st = document.createElement('style'); st.id = 'nc-css'; st.textContent = css; document.head.appendChild(st);

/* ---------- dados ---------- */
const TIPOS = [
  { k: 'corrente', n: 'Conta corrente', s: 'Onde o salário cai e as contas saem', i: 'landmark', h: 290, ph: 'Ex.: Nubank' },
  { k: 'poup', n: 'Poupança', s: 'Dinheiro guardado que rende', i: 'piggy-bank', h: 205, ph: 'Ex.: Poupança Caixa' },
  { k: 'carteira', n: 'Carteira', s: 'Dinheiro vivo, no bolso ou em casa', i: 'wallet', h: 130, ph: 'Ex.: Carteira' },
  { k: 'cartao', n: 'Cartão de crédito', s: 'Com fechamento, vencimento e fatura', i: 'credit-card', h: 260, ph: 'Ex.: Nubank Ultravioleta' }
];
const tipoDe = k => TIPOS.find(t => t.k === k) || TIPOS[0];
/* bancos para escolha rápida: só nome e uma cor aproximada (sem logotipo) */
const BANCOS = [['Nubank', 290], ['Itaú', 45], ['Inter', 60], ['Mercado Pago', 220], ['Bradesco', 15], ['Caixa', 245], ['Banco do Brasil', 95], ['Santander', 25]];
const CARTEIRAS = [['Carteira', 130], ['Cofrinho', 350], ['Dinheiro em casa', 80]];
const CORES = [290, 260, 220, 160, 130, 95, 45, 15, 350];
const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const HOJE = new Date(2026, 10, 26); /* data fixa do protótipo: quinta, 26/11 */

/* ---------- regras (espelham a spec de Finanças) ---------- */
const ehCartao = d => d.tipo === 'cartao';
const fluxo = d => ehCartao(d) ? ['tipo', 'nome', 'datas', 'uso', 'revisar'] : ['tipo', 'nome', 'saldo', 'revisar'];
const dataDia = (y, m, dd) => new Date(y, m, Math.min(dd, new Date(y, m + 1, 0).getDate()));
const dm = dt => `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
/* compra com data < fechamento cai na fatura que fecha naquele dia; vencimento = 1º dia de vencimento depois do fechamento */
function ciclo(f, v) {
  let fech = dataDia(HOJE.getFullYear(), HOJE.getMonth(), f);
  if (HOJE >= fech) fech = dataDia(HOJE.getFullYear(), HOJE.getMonth() + 1, f);
  let venc = dataDia(fech.getFullYear(), fech.getMonth(), v);
  if (venc <= fech) venc = dataDia(fech.getFullYear(), fech.getMonth() + 1, v);
  const ultimo = new Date(fech); ultimo.setDate(ultimo.getDate() - 1);
  return { fech, venc, ultimo };
}
const saldo = d => (d.neg ? -1 : 1) * (+d.saldo || 0);
const contaPaga = d => DB.contas.find(c => c.id === d.paga) || DB.contas[0];
function valido(s, d) {
  if (s === 'nome') return (d.nome || '').trim().length >= 2;
  return true;
}
const AVISO = { nome: 'Dê um nome com pelo menos 2 letras' };
function dados(p, s) {
  const d = Object.assign({ tipo: 'corrente', nome: '', saldo: 0, neg: false, fecha: 3, vence: 10, limite: '', paga: 'nubank', uso: 'trazer', fatura: 0, parcs: null }, p);
  if (['datas', 'uso'].includes(s)) d.tipo = 'cartao';
  if (s === 'saldo' && ehCartao(d)) d.tipo = 'corrente';
  if (d.h === undefined) d.h = tipoDe(d.tipo).h;
  if (['saldo', 'datas', 'uso', 'revisar', 'pronto'].includes(s) && !d.nome) { d.nome = ehCartao(d) ? 'Nubank Ultravioleta' : d.tipo === 'carteira' ? 'Carteira' : 'Inter'; if (d.h === tipoDe(d.tipo).h && !ehCartao(d) && d.tipo !== 'carteira') d.h = 60; }
  if (['revisar', 'pronto'].includes(s) && !ehCartao(d) && !d.saldo) d.saldo = 250000;
  if (!d.parcs) d.parcs = ['uso', 'revisar', 'pronto'].includes(s) && ehCartao(d) && d.uso === 'trazer' ? [{ t: 'Geladeira Brastemp', v: 38990, a: 4, n: 10 }] : [];
  return d;
}

/* ---------- peças ---------- */
const subDe = d => {
  if (ehCartao(d)) return `Fecha dia ${d.fecha} · vence dia ${d.vence}${d.limite ? ` · limite ${esc(d.limite.startsWith('R$') ? d.limite : 'R$ ' + d.limite)}` : ''}`;
  return `Saldo de hoje ${brl(saldo(d))}`;
};
const previa = (d, cls = '') => {
  const t = tipoDe(d.tipo), nome = (d.nome || '').trim();
  return `<div class="nc-card ${cls}" id="ncCard" style="--nch:${d.h}" aria-label="Prévia: ${esc(nome || t.n)}">
    <div class="row between"><span class="nc-ic">${ic(t.i, 18)}</span><span class="nc-kind">${t.n}</span></div>
    ${ehCartao(d) ? '<span class="nc-chipg"></span>' : ''}
    <div class="col g2"><span class="nc-name ${nome ? '' : 'ph'}" id="ncName">${esc(nome || t.ph.replace('Ex.: ', ''))}</span><span class="nc-sub" id="ncSub">${subDe(d)}</span></div></div>`;
};
const topo = (s, d) => {
  const f = fluxo(d), n = f.indexOf(s) + 1, tot = f.length, fechar = s === 'tipo' || s === 'pronto';
  const titulo = ehCartao(d) ? 'Novo cartão' : s === 'tipo' ? 'Nova conta ou cartão' : 'Nova conta';
  return `<div class="topbar"><button class="cbtn" data-act="ncPrev" aria-label="${fechar ? 'Fechar' : 'Voltar'}">${ic(fechar ? 'x' : 'chevron-left')}</button><div class="tb-t">${titulo}${n ? `<small>Etapa ${n} de ${tot}</small>` : ''}</div><span style="width:42px"></span></div>
  ${n ? `<div class="ca-prog" style="grid-template-columns:repeat(${tot},minmax(0,1fr))" role="progressbar" aria-valuemin="1" aria-valuemax="${tot}" aria-valuenow="${n}" aria-label="Etapa ${n} de ${tot}">${f.map((x, i) => `<i class="${i + 1 < n ? 'done' : i + 1 === n ? 'cur' : ''}"></i>`).join('')}</div>` : ''}`;
};
const titulo = (t, sub) => `<div class="col g6"><h1 class="t-2">${t}</h1>${sub ? `<span class="t-s c3 pretty">${sub}</span>` : ''}</div>`;

const vTipo = d => `${titulo('O que você quer adicionar?', 'Contas guardam saldo. O cartão tem fatura e é pago por uma conta.')}
  <div class="nc-tiles" role="radiogroup" aria-label="Tipo">${TIPOS.map((t, i) => `<button class="nc-tile pv ${d.tipo === t.k ? 'on' : ''}" role="radio" aria-checked="${d.tipo === t.k}" data-act="ncTipo" data-v="${t.k}" style="animation-delay:${i * 60}ms">${G.mi(t.i, t.h)}<span class="col g2"><span class="tt">${t.n}</span><span class="mm">${t.s}</span></span><span class="ckb">${ic('check', 14)}</span></button>`).join('')}</div>
  <div class="ca-tip rv">${ic('lightbulb', 16)}<span><b>Dica:</b> comece pela conta onde o salário cai. Depois adicione o cartão e diga que ela paga a fatura.</span></div>`;

const vNome = d => {
  const lista = d.tipo === 'carteira' ? CARTEIRAS : BANCOS;
  return `${titulo(ehCartao(d) ? 'Qual é o cartão?' : 'Como você chama essa conta?', 'Escolha um banco ou escreva o nome. A prévia mostra como vai aparecer.')}
  ${previa(d)}
  <div class="field"><label for="ncNome">Nome</label><input id="ncNome" class="inp" data-nc="nome" value="${esc(d.nome || '')}" placeholder="${esc(tipoDe(d.tipo).ph)}" autocomplete="off" maxlength="40"></div>
  <div class="col g8"><span class="t-c c3 w5">Escolha rápida</span><div class="nc-banks">${lista.map(([n, h]) => `<button class="nc-bank ${d.nome === n || (ehCartao(d) && d.banco === n) ? 'on' : ''}" data-act="ncBanco" data-v="${esc(n)}" data-h="${h}" style="--h:${h}"><span class="mg">${esc(n.split(' ').map(x => x[0]).join('').slice(0, 2))}</span><span>${esc(n)}</span></button>`).join('')}</div></div>
  <div class="col g8"><span class="t-c c3 w5">Cor</span><div class="nc-sws" role="radiogroup" aria-label="Cor">${CORES.map(h => `<button class="nc-sw ${+d.h === h ? 'on' : ''}" role="radio" aria-checked="${+d.h === h}" aria-label="Cor ${h}" data-act="ncCor" data-v="${h}" style="--h:${h}"></button>`).join('')}</div></div>`;
};

const vSaldo = d => `${titulo(d.tipo === 'carteira' ? 'Quanto tem na carteira?' : 'Quanto tem nela hoje?', d.tipo === 'carteira' ? 'Conte o dinheiro e informe o total.' : 'Use o saldo que o app do banco mostra agora. Dá para corrigir depois.')}
  ${previa(d)}
  ${d.tipo === 'corrente' ? G.seg([['pos', 'Saldo positivo'], ['neg', 'Está negativo']], d.neg ? 1 : 0, { on: 'ncSinal' }) : ''}
  <div class="card col g6 ai-c">${G.moneyIn('ncSaldo', +d.saldo || 0, { label: 'Saldo de hoje', cls: d.neg ? 'cbad' : '' })}<span class="t-c c3">${d.neg ? 'Valor no cheque especial (fica negativo)' : 'Saldo de hoje'}</span></div>
  <div class="chips">${[[0, 'Começar com R$ 0'], [10000, 'R$ 100'], [50000, 'R$ 500'], [100000, 'R$ 1.000']].map(([v, l]) => `<button class="chip" data-act="ncRapido" data-v="${v}">${l}</button>`).join('')}</div>
  <span class="hint">${ic('info', 16)}<span>O saldo inicial não é entrada nem gasto: não mexe no orçamento do mês.</span></span>`;

function timeline(d) {
  const { fech, venc, ultimo } = ciclo(d.fecha, d.vence);
  const span = (venc - HOJE) || 1, pos = dt => Math.max(0, Math.min(100, (dt - HOJE) / span * 100));
  return `<div class="card nc-tl rv" id="ncTl"><div class="row between ai-c"><span class="t-e">Próxima fatura</span><span class="tag ok">${ic('sparkles', 12)}Melhor dia de compra: ${d.fecha}</span></div>
    <div class="nc-bar"><i style="width:${pos(fech)}%"></i><span class="nc-dot" style="left:0;background:var(--fg-3)"></span><span class="nc-dot" style="left:${pos(fech)}%;background:var(--accent);animation-delay:180ms"></span><span class="nc-dot" style="left:100%;background:var(--warn);animation-delay:320ms"></span></div>
    <div class="nc-leg"><div><span class="dotc" style="background:var(--fg-3)"></span>Hoje<b>${dm(HOJE)}</b></div><div><span class="dotc" style="background:var(--accent)"></span>Fecha<b>${dm(fech)}</b></div><div><span class="dotc" style="background:var(--warn)"></span>Vence (fatura de ${MES[venc.getMonth()]})<b>${dm(venc)}</b></div></div>
    <span class="t-s c2 pretty">Compras até <b>${dm(ultimo)}</b> entram nesta fatura. A partir do dia ${d.fecha}, vão para a seguinte.</span></div>`;
}
const vDatas = d => `${titulo('Como é a fatura?', 'Os dias estão no app do banco, na tela da fatura.')}
  ${previa(d)}
  <div class="nc-days">${[['fecha', 'Fecha no dia'], ['vence', 'Vence no dia']].map(([k, l]) => `<div class="nc-day"><span class="t-c c3 w5">${l}</span><div class="row"><button data-act="ncDia" data-k="${k}" data-d="-1" aria-label="Diminuir ${l.toLowerCase()}">${ic('minus', 18)}</button><span class="v" id="nc-${k}">${d[k]}</span><button data-act="ncDia" data-k="${k}" data-d="1" aria-label="Aumentar ${l.toLowerCase()}">${ic('plus', 18)}</button></div></div>`).join('')}</div>
  ${timeline(d)}
  <div class="field"><label for="ncLim">Limite <span class="c4">(opcional, só para mostrar)</span></label><div class="inp"><span class="c3">R$</span><input id="ncLim" data-nc="limite" inputmode="decimal" value="${esc(d.limite || '')}" placeholder="0,00" autocomplete="off"></div></div>
  <div class="field"><span class="fl">Conta que paga a fatura</span>${G.chips(DB.contas.map(c => [c.id, c.n, c.i]), [d.paga], { cls: 'scroll-x', on: 'ncPaga' })}<span class="hint">${ic('info', 16)}<span>No vencimento, a fatura aparece como previsto nessa conta. A compra no cartão conta no orçamento do mês em que a fatura vence.</span></span></div>`;

const parcLista = d => d.parcs.length ? `<div class="grp nc-parc">${d.parcs.map((x, i) => G.li({ tag: 'div', icon: 'shopping-bag', h: 260, t: esc(x.t), m: `${brl(x.v)} · parcela ${x.a} de ${x.n} · faltam ${x.n - x.a + 1}`, end: G.cbtn('x', { cls: 'sm', act: 'ncParcRm', p: `i=${i}`, label: 'Remover' }) })).join('')}</div>`
  : `<div class="mini-empty">${ic('package-open', 18)}Nenhum parcelamento. Se não tiver, pode seguir.</div>`;
const vUso = d => {
  const { venc } = ciclo(d.fecha, d.vence);
  return `${titulo('Este cartão já está em uso?', 'Assim a primeira fatura já nasce com o valor certo.')}
  <div class="col g8" role="radiogroup" aria-label="Cartão em uso">${[['trazer', 'Trazer o que já existe', 'Fatura em aberto e parcelamentos em andamento', 'history'], ['zero', 'Começar do zero', 'Só o que você lançar daqui para frente', 'sparkles']].map(([k, t, m, i]) => `<button class="ca-opt rv ${d.uso === k ? 'on' : ''}" role="radio" aria-checked="${d.uso === k}" data-act="ncUso" data-v="${k}">${G.mi(i, 260)}<span class="col grow g2"><span class="tt">${t}</span><span class="mm">${m}</span></span><span class="radio"></span></button>`).join('')}</div>
  <div id="ncUsoBox">${d.uso === 'trazer' ? `<div class="col g14">
    <div class="field"><span class="fl">Quanto já tem na fatura aberta</span><div class="card tight">${G.moneyIn('ncFat', +d.fatura || 0, { label: 'Fatura em aberto' })}</div><span class="hint">${ic('info', 16)}<span>Entra como "Saldo anterior" na fatura de ${MES[venc.getMonth()]}, sem categoria.</span></span></div>
    <div class="col g10"><div class="sec-h"><span class="lbl">Parcelamentos em andamento</span></div><div id="ncParcs">${parcLista(d)}</div>
    <button class="btn t b" data-sheet="ncParc">${ic('plus', 18)}Adicionar parcelamento</button><span class="hint">${ic('info', 16)}<span>Informe o valor da parcela, não o total. A Glife cria só as parcelas que faltam, cada uma na fatura certa.</span></span></div></div>`
    : `<div class="ca-tip">${ic('circle-check', 16)}<span>A primeira fatura será a de <b>${MES[venc.getMonth()]}</b>, com o que você lançar a partir de hoje.</span></div>`}</div>`;
};

const vRevisar = d => {
  const t = tipoDe(d.tipo), cart = ehCartao(d), { fech, venc } = cart ? ciclo(d.fecha, d.vence) : {};
  const linhas = [
    ['Tipo', t.n, 'tipo'],
    ['Nome', d.nome, 'nome'],
    !cart && ['Saldo de hoje', brl(saldo(d)), 'saldo'],
    cart && ['Fecha / vence', `Dia ${d.fecha} / dia ${d.vence}`, 'datas'],
    cart && ['Próxima fatura', `Fecha ${dm(fech)} · vence ${dm(venc)}`, 'datas'],
    cart && d.limite && ['Limite', d.limite.startsWith('R$') ? d.limite : 'R$ ' + d.limite, 'datas'],
    cart && ['Paga pela', contaPaga(d).n, 'datas'],
    cart && ['Em uso', d.uso === 'zero' ? 'Começar do zero' : `Fatura ${brl(+d.fatura || 0)} · ${d.parcs.length ? `${d.parcs.length} ${d.parcs.length === 1 ? 'parcelamento' : 'parcelamentos'}` : 'sem parcelamentos'}`, 'uso']
  ].filter(Boolean);
  return `${titulo('Tudo certo?', 'Toque no lápis para corrigir qualquer item.')}
  ${previa(d)}
  <div class="card ca-sum rv">${linhas.map(([k, v, s]) => `<div class="ca-row"><span class="k">${k}</span><span class="v">${esc(v)}</span><button class="e" data-act="ncIr" data-v="${s}" aria-label="Corrigir ${k.toLowerCase()}">${ic('pencil', 15)}</button></div>`).join('')}</div>`;
};
const vPronto = d => {
  const cart = ehCartao(d);
  const dots = [0, 60, 120, 180, 240, 300].map((a, i) => `<span class="dt" style="--a:${a}deg;background:oklch(var(--chart-l) var(--chart-c) ${[205, 305, 55, 160, 260, 25][i]})"></span>`).join('');
  return `<div class="ca-done"><div class="ca-burst"><span class="w"></span><span class="w"></span>${dots}<span class="ca-badge">${ic('check', 38)}</span></div>
    <h1 class="t-2 rv">${esc(d.nome)} está em Finanças</h1>
    <span class="t-s c3 pretty rv" style="max-width:300px">${cart ? `As compras vão para a fatura certa e ela aparece como previsto no ${esc(contaPaga(d).n)}.` : 'O saldo já entra no total de Finanças e na tela Hoje.'}</span></div>
  <div class="pv" style="animation-delay:300ms">${previa(d, 'big')}</div>
  ${G.ai(cart ? 'Quer lançar uma compra neste cartão agora? Ela já cai na fatura certa.' : 'Tem salário ou contas fixas nesta conta? Cadastre como recorrente e a Glife avisa no dia.', cart ? 'Lançar compra' : 'Criar recorrente', { act: 'toast', msg: 'Abre o novo lançamento já com esta conta' })}`;
};
const VIEWS = { tipo: vTipo, nome: vNome, saldo: vSaldo, datas: vDatas, uso: vUso, revisar: vRevisar, pronto: vPronto };

/* ---------- tela ---------- */
G.screen('conta-nova', {
  group: GRP, name: 'Nova conta ou cartão (guiado)', route: '/financas/nova-conta', hue: 160, tab: 'inicio', parent: 'financas', pad: 'cta g20',
  desc: 'Cadastro guiado de conta (corrente, poupança, carteira) ou cartão de crédito, com prévia do cartão que muda ao vivo. Conta: 4 etapas; cartão: 5.',
  states: [['tipo', '1 · Tipo'], ['nome', '2 · Nome e cor'], ['saldo', '3 · Saldo (conta)'], ['datas', '3 · Fatura (cartão)'], ['uso', '4 · Cartão em uso'], ['revisar', 'Revisar'], ['pronto', 'Pronto']],
  feats: ['Tipo em 4 cartões grandes; a dica sugere começar pela conta do salário.', 'Nome com escolha rápida de banco (só nome e cor, sem logotipo) e 9 cores. A prévia muda ao vivo. Atenção: a cor é um campo novo, que hoje não existe em accounts.', 'Saldo: positivo ou negativo (cheque especial, na conta corrente), atalhos de valor; o saldo inicial não mexe no orçamento.', 'Cartão: dias de fechamento e vencimento com − e +, linha do tempo da próxima fatura (hoje, fecha, vence), "melhor dia de compra", limite opcional e conta que paga (obrigatória).', 'Cartão em uso: trazer a fatura aberta (vira "Saldo anterior") e parcelamentos (valor da parcela, "4 de 10"; cria só as que faltam), ou começar do zero.', 'Revisão com lápis em cada linha; o botão Continuar só libera com o nome preenchido.'],
  motion: ['A cor da prévia desliza de um tom para o outro; nome e saldo se atualizam a cada tecla.', 'Mudar um dia redesenha a linha do tempo: a barra cresce até o fechamento e os pontos entram com mola.', 'Etapas deslizam para os lados; no fim, ondas, confetes e o cartão entram juntos.'],
  render: (p, s) => { const d = Object.assign(p, dados(p, s)); return `${topo(s, d)}${(VIEWS[s] || vTipo)(d)}`; },
  fixed: (p, s) => {
    if (s === 'pronto') return `<div class="cta-bar"><button class="btn g" data-act="ncOutra">Adicionar outra</button><button class="btn p" data-act="ncFin">Ver Finanças</button></div>`;
    if (s === 'revisar') return `<div class="cta-bar"><button class="btn p" data-act="ncSalvar">${ic('check', 20)}${ehCartao(p) ? 'Criar cartão' : 'Criar conta'}</button></div>`;
    return `<div class="cta-bar"><button class="btn p ${valido(s, p) ? '' : 'ca-wait'}" id="ncNext" data-act="ncNext">Continuar${ic('arrow-right', 20)}</button></div>`;
  },
  mount: (el, p, s) => { if (s === 'nome' && !p.nome && !G.still) setTimeout(() => { const i = $('#ncNome', el); if (i && G.cur() && G.cur().el === el) i.focus({ preventScroll: true }); }, G.D(420)); }
});

/* ---------- ações ---------- */
const aqui = () => { const c = G.cur(); return c && c.id === 'conta-nova' ? c : null; };
function passo(s, dir = 1, extra = {}) {
  const c = aqui(); if (!c) return;
  G.rerender(Object.assign(c.p, extra, { st: s }), 'none');
  const el = G.cur().el;
  motion($('.pad', el), [{ opacity: 0, transform: `translateX(${dir * 36}px)` }, { opacity: 1, transform: 'none' }], 340, E.enter);
  const sc = $('.scroll', el); if (sc) sc.scrollTop = 0;
}
const atualizaCta = c => { const b = $('#ncNext', c.el); if (b) b.classList.toggle('ca-wait', !valido(c.p.st || 'tipo', c.p)); };
function atualizaPrevia(c) {
  const card = $('#ncCard', c.el); if (!card) return;
  card.style.setProperty('--nch', c.p.h);
  const n = $('#ncName', card), nome = (c.p.nome || '').trim();
  n.textContent = nome || tipoDe(c.p.tipo).ph.replace('Ex.: ', ''); n.classList.toggle('ph', !nome);
  $('#ncSub', card).innerHTML = subDe(c.p);
}
document.addEventListener('input', e => {
  const el = e.target; if (!el.dataset || !el.dataset.nc) return;
  const c = aqui(); if (!c || !c.el.contains(el)) return;
  c.p[el.dataset.nc] = el.value;
  if (el.dataset.nc === 'nome') $$('.nc-bank', c.el).forEach(b => b.classList.toggle('on', b.dataset.v === el.value.trim()));
  atualizaPrevia(c); atualizaCta(c);
});
document.addEventListener('money', e => {
  const c = aqui(); if (!c) return;
  if (e.target.id === 'ncSaldo') { c.p.saldo = e.detail; atualizaPrevia(c); }
  if (e.target.id === 'ncFat') c.p.fatura = e.detail;
});

G.act('ncTipo', t => {
  const c = aqui(); if (!c) return;
  const v = t.dataset.v;
  if (c.p.tipo !== v) Object.assign(c.p, { tipo: v, nome: '', banco: undefined, h: tipoDe(v).h, parcs: null });
  $$('.nc-tile', c.el).forEach(b => { const on = b === t; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  /* conta tem 4 etapas e cartão 5: atualiza título e barra sem redesenhar a tela */
  const tmp = document.createElement('div'); tmp.innerHTML = topo('tipo', c.p);
  $('.topbar .tb-t', c.el).innerHTML = $('.tb-t', tmp).innerHTML;
  const prog = $('.ca-prog', c.el); prog.replaceWith($('.ca-prog', tmp)); $$('.ca-prog i', c.el).forEach(i => { i.style.animation = 'none'; });
});
G.act('ncNext', () => {
  const c = aqui(); if (!c) return;
  const s = c.p.st || 'tipo';
  if (!valido(s, c.p)) { const f = $('#ncNome', c.el); if (f) { G.shake(f); f.focus({ preventScroll: true }); } G.toast(AVISO[s], { icon: 'info' }); return; }
  const f = fluxo(c.p); passo(f[f.indexOf(s) + 1], 1);
});
G.act('ncPrev', () => {
  const c = aqui(); if (!c) return;
  const s = c.p.st || 'tipo';
  if (s === 'tipo' || s === 'pronto') { G.back(); G.onBackMount(); return; }
  const f = fluxo(c.p); passo(f[Math.max(0, f.indexOf(s) - 1)], -1);
});
G.act('ncIr', t => passo(t.dataset.v, -1));
G.act('ncBanco', t => {
  const c = aqui(); if (!c) return;
  const n = t.dataset.v;
  Object.assign(c.p, { nome: n, banco: n, h: +t.dataset.h });
  const i = $('#ncNome', c.el); if (i) i.value = n;
  $$('.nc-bank', c.el).forEach(b => b.classList.toggle('on', b === t));
  $$('.nc-sw', c.el).forEach(b => { const on = +b.dataset.v === c.p.h; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  atualizaPrevia(c); atualizaCta(c);
  motion($('#ncCard', c.el), [{ transform: 'scale(.97)' }, { transform: 'none' }], 420, E.spring);
});
G.act('ncCor', t => {
  const c = aqui(); if (!c) return;
  c.p.h = +t.dataset.v;
  $$('.nc-sw', c.el).forEach(b => { const on = b === t; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  atualizaPrevia(c);
});
G.act('ncSinal', (t, v) => { const c = aqui(); if (!c) return; c.p.neg = v === 'neg'; setTimeout(() => { if (aqui() === c) G.rerender(c.p, 'fade'); }, G.D(180)); });
G.act('ncRapido', t => {
  const c = aqui(); if (!c) return;
  c.p.saldo = +t.dataset.v;
  const i = $('#ncSaldo', c.el); if (i) { i.value = brl(c.p.saldo, 'abs'); i.dataset.cents = c.p.saldo; motion(i, [{ transform: 'scale(.94)' }, { transform: 'none' }], 380, E.spring); }
  atualizaPrevia(c);
});
G.act('ncDia', t => {
  const c = aqui(); if (!c) return;
  const k = t.dataset.k; c.p[k] = ((+c.p[k] - 1 + +t.dataset.d + 31) % 31) + 1;
  const v = $('#nc-' + k, c.el); v.textContent = c.p[k];
  motion(v, [{ transform: `translateY(${t.dataset.d > 0 ? 8 : -8}px)`, opacity: .3 }, { transform: 'none', opacity: 1 }], 240, E.enter);
  const tl = $('#ncTl', c.el); if (tl) { tl.outerHTML = timeline(c.p); const n = $('#ncTl', c.el); n.classList.remove('rv'); G.paint(); }
  atualizaPrevia(c);
});
G.act('ncPaga', (t, v) => { const c = aqui(); if (c) c.p.paga = v; });
G.act('ncUso', t => {
  const c = aqui(); if (!c || c.p.uso === t.dataset.v) return;
  c.p.uso = t.dataset.v;
  $$('.ca-opt', c.el).forEach(b => { const on = b === t; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  const tmp = document.createElement('div'); tmp.innerHTML = vUso(c.p);
  const box = $('#ncUsoBox', c.el); box.replaceWith($('#ncUsoBox', tmp)); G.paint();
  motion($('#ncUsoBox', c.el), [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], 300, E.enter);
});
G.act('ncParcRm', (t, p) => {
  const c = aqui(); if (!c) return;
  const i = +p.i, item = c.p.parcs[i], row = t.closest('.li');
  G.collapse(row).then(() => {
    c.p.parcs.splice(i, 1); const box = $('#ncParcs', c.el); if (box) { box.innerHTML = parcLista(c.p); G.paint(); }
    G.toast('Parcelamento removido', { icon: 'trash-2', undo: () => { c.p.parcs.splice(i, 0, item); const b = $('#ncParcs', c.el); if (b) { b.innerHTML = parcLista(c.p); G.paint(); } } });
  });
});
G.sheet('ncParc', {
  title: 'Parcelamento em andamento',
  render: () => `<div class="field"><label for="npDesc">O que foi comprado</label><input id="npDesc" class="inp" placeholder="Ex.: Notebook" autocomplete="off"></div>
    <div class="field"><span class="fl">Valor da parcela</span><div class="card tight in-card">${G.moneyIn('npVal', 0, { label: 'Valor da parcela' })}</div></div>
    <div class="f2"><div class="field"><label for="npA">Parcela atual</label><input id="npA" class="inp" inputmode="numeric" value="1"></div><div class="field"><label for="npN">Total de parcelas</label><input id="npN" class="inp" inputmode="numeric" value="10"></div></div>
    <span class="hint">${ic('info', 16)}<span>A parcela atual é a que está na fatura aberta. As seguintes entram uma por fatura.</span></span>`,
  foot: () => `<button class="btn p" data-act="ncParcAdd">Adicionar</button>`
});
G.act('ncParcAdd', () => {
  const c = aqui(); const sh = $('.sheet'); if (!c || !sh) return;
  const t = $('#npDesc', sh).value.trim(), v = +$('#npVal', sh).dataset.cents || 0, a = parseInt($('#npA', sh).value, 10), n = parseInt($('#npN', sh).value, 10);
  const erro = !t ? ['#npDesc', 'Diga o que foi comprado'] : !v ? ['#npVal', 'Informe o valor da parcela'] : !(n >= 2 && a >= 1 && a <= n) ? ['#npA', 'A parcela atual precisa estar entre 1 e o total'] : null;
  if (erro) { G.shake($(erro[0], sh)); G.toast(erro[1], { icon: 'info' }); return; }
  c.p.parcs.push({ t, v, a, n });
  G.closeSheet().then(() => {
    const box = $('#ncParcs', c.el); if (!box) return;
    box.innerHTML = parcLista(c.p); G.paint();
    const rows = $$('.li', box); const last = rows[rows.length - 1];
    if (last) motion(last, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], 320, E.enter);
    G.toast('Parcelamento adicionado', { icon: 'plus' });
  });
});
G.act('ncSalvar', t => {
  t.innerHTML = `<span class="spin row">${ic('loader-circle', 20)}</span>Criando…`; G.paint();
  t.style.pointerEvents = 'none';
  setTimeout(() => passo('pronto', 1), G.D(650));
});
G.act('ncOutra', () => passo('tipo', -1, { tipo: 'corrente', nome: '', banco: undefined, h: undefined, saldo: 0, neg: false, fecha: 3, vence: 10, limite: '', paga: 'nubank', uso: 'trazer', fatura: 0, parcs: null }));
G.act('ncFin', () => { G.jump('financas'); G.toast('Conta criada', { icon: 'check' }); });
})();
