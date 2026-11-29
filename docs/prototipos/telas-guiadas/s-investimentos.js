'use strict';
/* Investimentos · começo (sem nenhum ativo) e cadastro guiado de ativo em 4 etapas.
   Design: 2026-11-28-investimentos-inicio-e-cadastro-design.md · base: spec Investimentos v2 (27/11/2026). */
(function () {
const { ic, esc, $, $$, motion, E, DB, brl } = G;
const GRP = 'Compras e investimentos';
const hue = h => `oklch(var(--chart-l) var(--chart-c) ${h})`;

/* ---------- estilos próprios (só tokens do Glife Cobalto; claro e escuro vêm deles) ---------- */
const css = `
.inv-hero{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;padding:26px 20px 22px;border-radius:28px;background:radial-gradient(120% 90% at 50% 0%,var(--tonal) 0%,var(--card) 64%);overflow:hidden}
.inv-hero p{margin:0;font-size:15px;line-height:22px;color:var(--fg-2);max-width:300px;text-wrap:pretty}
.inv-orb{position:relative;width:132px;height:132px;display:flex;align-items:center;justify-content:center;margin:4px 0 6px}
.inv-orb>svg{position:absolute;inset:0;transform:rotate(-90deg)}
.inv-orb circle{fill:none;stroke-width:9;stroke-linecap:round}
.inv-orb .trk{stroke:var(--track)}
.inv-orb .arc{animation:invArc calc(900ms*var(--slow)) var(--std) backwards}
.inv-orb .halo{position:absolute;inset:20px;border-radius:50%;background:var(--card);box-shadow:var(--sh-1)}
.inv-orb .mascot{position:relative}
.inv-bub{position:absolute;animation:pop calc(420ms*var(--slow)) var(--spring) backwards}
.inv-bub .fl{width:34px;height:34px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:var(--card);box-shadow:var(--sh-1);color:oklch(var(--strong-l) var(--strong-c) var(--h));animation:float calc(1.8s*var(--slow)) var(--loop) infinite alternate}
.inv-bub.b1{left:-40px;top:14px;--h:205;animation-delay:calc(800ms*var(--slow))}
.inv-bub.b2{right:-42px;top:34px;--h:305;animation-delay:calc(950ms*var(--slow))}.inv-bub.b2 .fl{animation-delay:-.6s}
.inv-bub.b3{left:-22px;bottom:-4px;--h:55;animation-delay:calc(1100ms*var(--slow))}.inv-bub.b3 .fl{animation-delay:-1.1s}
.inv-steps{display:flex;flex-direction:column;gap:16px;padding:18px}
.inv-step{position:relative;display:flex;align-items:center;gap:14px}
.inv-step .n{width:32px;height:32px;border-radius:50%;background:var(--accent);color:var(--on-accent);display:flex;align-items:center;justify-content:center;font-weight:600;font-size:14px;flex:none;animation:pop calc(420ms*var(--slow)) var(--spring) backwards;animation-delay:calc((260ms + var(--d)*170ms)*var(--slow))}
.inv-step:not(:last-child)::after{content:"";position:absolute;left:15px;top:38px;height:calc(100% - 22px);width:2px;border-radius:2px;background:var(--c200);transform-origin:top;animation:growY calc(420ms*var(--slow)) var(--std) backwards;animation-delay:calc((380ms + var(--d)*170ms)*var(--slow))}
.inv-step .tt{font-size:15px;line-height:20px;font-weight:600}
.inv-step .mm{font-size:13px;line-height:18px;color:var(--fg-3);text-wrap:pretty}
.inv-types{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.inv-type{background:var(--card);border-radius:20px;padding:14px;display:flex;flex-direction:column;align-items:flex-start;gap:10px;text-align:left;min-height:140px}
.inv-type .tt{font-size:15px;line-height:20px;font-weight:600}
.inv-type .mm{font-size:12.5px;line-height:17px;color:var(--fg-3)}
.inv-type .tag{margin-top:auto}
.inv-type:hover{box-shadow:var(--sh-1)}
.inv-ghost{position:relative;display:flex;flex-direction:column;gap:16px;overflow:hidden}
.inv-ghost>.gx{display:flex;flex-direction:column;gap:16px;opacity:.5;filter:saturate(.55)}
.inv-ghost::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 25%,color-mix(in srgb,var(--card) 75%,transparent));pointer-events:none;z-index:1}
.inv-ghost .cap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:2}
.inv-ghost .cap span{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 14px;border-radius:999px;background:var(--inverse);color:var(--inverse-fg);font-size:13px;font-weight:600;box-shadow:var(--sh-2)}
.inv-sk{display:block;border-radius:10px;background:linear-gradient(90deg,var(--track) 0%,var(--card-2) 50%,var(--track) 100%);background-size:200% 100%;animation:invShim calc(1.6s*var(--slow)) linear infinite}
.ca-prog{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:-10px}
.ca-prog i{display:block;height:5px;border-radius:9px;background:var(--track);position:relative;overflow:hidden}
.ca-prog i::after{content:"";position:absolute;inset:0;border-radius:9px;background:var(--accent);transform:scaleX(0);transform-origin:left}
.ca-prog i.done::after{transform:none}
.ca-prog i.cur::after{transform:none;animation:grow calc(560ms*var(--slow)) var(--std) backwards;animation-delay:calc(140ms*var(--slow))}
.ca-opt{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:20px;background:var(--card);width:100%;text-align:left;box-shadow:inset 0 0 0 1.5px transparent}
.ca-opt .tt{font-size:15px;line-height:20px;font-weight:600}
.ca-opt .mm{font-size:13px;line-height:18px;color:var(--fg-3)}
.ca-opt.on{background:var(--hl);box-shadow:inset 0 0 0 2px var(--accent)}
.ca-opt.on .mi{animation:pop calc(380ms*var(--slow)) var(--spring)}
.ca-tip{display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:19px;color:var(--fg-2);background:var(--card);border-radius:16px;padding:12px 14px;text-wrap:pretty}
.ca-tip>svg{flex:none;margin-top:1px;color:var(--accent-text)}
.ca-tip b{font-weight:600;color:var(--fg)}
.ca-clr{width:28px;height:28px;border-radius:50%;background:var(--track);display:flex;align-items:center;justify-content:center;flex:none;color:var(--fg-2)}
.ca-spin{display:inline-flex;color:var(--accent-text)}
.ca-tk{width:40px;height:40px;border-radius:12px;flex:none;display:flex;align-items:center;justify-content:center;font-family:var(--mono);font-size:11px;font-weight:500;background:oklch(var(--soft-l) var(--soft-c) var(--h));color:oklch(var(--strong-l) var(--strong-c) var(--h))}
.ca-tk.lg{width:48px;height:48px;border-radius:15px;font-size:12.5px}
.li.ca-s{--inset:52px}
.ca-s.act{background:var(--hl);box-shadow:-16px 0 0 var(--hl),16px 0 0 var(--hl)}
.ca-res mark{background:var(--tonal);color:var(--tonal-fg);border-radius:4px;padding:0 1px}
.ca-none{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:22px 12px}
.ca-pick{display:flex;flex-direction:column;gap:12px;box-shadow:inset 0 0 0 2px var(--accent)}
.ca-ok{width:28px;height:28px;border-radius:50%;background:var(--ok);color:var(--card);display:flex;align-items:center;justify-content:center;flex:none;animation:pop calc(420ms*var(--slow)) var(--spring) backwards;animation-delay:calc(160ms*var(--slow))}
.ca-total{display:flex;flex-direction:column;align-items:center;gap:4px;padding:20px;border-radius:24px;background:var(--tonal);text-align:center}
.ca-sum{padding:16px 18px 6px}
.ca-head{display:flex;align-items:center;gap:14px;padding-bottom:14px;border-bottom:1px solid var(--line)}
.ca-row{display:flex;align-items:center;gap:12px;padding:10px 0;min-height:50px;position:relative}
.ca-row + .ca-row::before{content:"";position:absolute;top:0;left:0;right:0;height:1px;background:var(--line)}
.ca-row .k{font-size:13.5px;color:var(--fg-3);flex:none;width:112px}
.ca-row .v{flex:1;min-width:0;font-size:15px;font-weight:500;text-align:right;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.ca-row .e{width:32px;height:32px;border-radius:50%;background:var(--bg);display:flex;align-items:center;justify-content:center;color:var(--fg-2);flex:none}
.ca-row .e.ph{visibility:hidden}
.app .btn.p.ca-wait{background:var(--track);color:var(--fg-4);box-shadow:none}
.ca-done{display:flex;flex-direction:column;align-items:center;gap:10px;padding-top:24px;text-align:center}
.ca-burst{position:relative;width:128px;height:128px;display:flex;align-items:center;justify-content:center;margin-bottom:6px}
.ca-burst .w{position:absolute;inset:14px;border-radius:50%;background:var(--accent);opacity:0;animation:pulse calc(1.2s*var(--slow)) var(--std) both}
.ca-burst .w + .w{animation-delay:calc(280ms*var(--slow))}
.ca-burst .dt{position:absolute;left:50%;top:50%;width:9px;height:9px;margin:-4.5px;border-radius:50%;opacity:0;animation:invFly calc(900ms*var(--slow)) var(--enter) both;animation-delay:calc(200ms*var(--slow))}
.ca-badge{position:relative;width:84px;height:84px;border-radius:50%;background:var(--accent);color:var(--on-accent);display:flex;align-items:center;justify-content:center;box-shadow:var(--sh-fab);animation:pop calc(520ms*var(--slow)) var(--spring) backwards}
.ca-badge svg{stroke-dasharray:30;animation:invDraw calc(480ms*var(--slow)) var(--std) backwards;animation-delay:calc(300ms*var(--slow))}
@keyframes invArc{from{stroke-dasharray:0 100}}
@keyframes invShim{from{background-position:200% 0}to{background-position:-200% 0}}
@keyframes invDraw{from{stroke-dashoffset:30}}
@keyframes invFly{0%{opacity:1;transform:rotate(var(--a)) translateY(0) scale(.4)}100%{opacity:0;transform:rotate(var(--a)) translateY(-74px) scale(1)}}
.scr.still :is(.inv-orb .arc,.inv-bub,.inv-step .n,.ca-ok,.ca-badge,.ca-badge svg){animation:none !important}
.scr.still .inv-step::after,.scr.still .ca-prog i::after{animation:none !important}
html.rm :is(.inv-sk,.inv-bub .fl){animation:none !important}
html.rm .ca-burst :is(.w,.dt){display:none}
`;
const st = document.createElement('style'); st.id = 'inv-css'; st.textContent = css; document.head.appendChild(st);

/* ---------- dados de exemplo ---------- */
const TIPOS = [
  { k: 'tesouro', n: 'Tesouro Direto', s: 'Títulos públicos do governo', i: 'landmark', h: 205, auto: false, ph: 'Ex.: Tesouro Selic 2029', sug: ['Tesouro Selic 2029', 'Tesouro IPCA+ 2035', 'Tesouro Prefixado 2027'], rent: 'Ex.: Selic + 0,1%' },
  { k: 'cdb', n: 'CDB, LCI ou LCA', s: 'Renda fixa de banco', i: 'piggy-bank', h: 160, auto: false, ph: 'Ex.: CDB Nubank', sug: ['CDB Nubank', 'LCI Inter', 'LCA Itaú'], rent: 'Ex.: 120% do CDI' },
  { k: 'acao', n: 'Ação', s: 'Empresas da bolsa (B3)', i: 'chart-candlestick', h: 260, auto: true, fonte: 'B3 (via brapi)', alvo: 'ação', ph: 'Ex.: ITSA4 ou Itaúsa' },
  { k: 'fii', n: 'Fundo imobiliário', s: 'FIIs da bolsa (B3)', i: 'building-2', h: 305, auto: true, fonte: 'B3 (via brapi)', alvo: 'fundo imobiliário', ph: 'Ex.: HGLG11 ou logística' },
  { k: 'cripto', n: 'Cripto', s: 'Bitcoin, Ethereum e outras', i: 'bitcoin', h: 55, auto: true, fonte: 'CoinGecko', alvo: 'moeda', ph: 'Ex.: bitcoin ou BTC' },
  { k: 'prev', n: 'Previdência', s: 'PGBL ou VGBL', i: 'shield', h: 130, auto: false, ph: 'Ex.: Previdência XP', sug: ['Previdência XP', 'PGBL Itaú', 'VGBL Bradesco'] }
];
const OUTRO = { k: 'outro', n: 'Outro investimento', s: 'Fundos, poupança, debêntures…', i: 'shapes', h: 240, auto: false, ph: 'Ex.: Fundo multimercado', sug: ['Fundo multimercado', 'Poupança', 'Debênture'] };
const TODOS = TIPOS.concat(OUTRO);
const tipoDe = k => TODOS.find(t => t.k === k) || TIPOS[3];
/* [código, nome, preço em centavos, variação do dia em %] — valores fictícios do protótipo */
const MERCADO = {
  acao: [['ITSA4', 'Itaúsa PN', 1085, 1.21], ['PETR4', 'Petrobras PN', 3742, -0.64], ['VALE3', 'Vale ON', 5810, 0.42], ['WEGE3', 'WEG ON', 4196, 2.08], ['ITUB4', 'Itaú Unibanco PN', 3588, 0.83], ['BBAS3', 'Banco do Brasil ON', 2730, -0.29]],
  fii: [['HGLG11', 'CSHG Logística', 15840, 0.31], ['MXRF11', 'Maxi Renda', 962, -0.1], ['KNRI11', 'Kinea Renda Imobiliária', 13510, 0.52], ['XPML11', 'XP Malls', 10890, 0.18], ['VISC11', 'Vinci Shopping Centers', 10420, -0.41]],
  cripto: [['BTC', 'Bitcoin', 48991300, -2.31], ['ETH', 'Ethereum', 1742000, 1.1], ['SOL', 'Solana', 102000, 3.4], ['USDT', 'Tether', 536, 0]]
};
const INST = ['Nubank', 'Itaú', 'XP', 'Inter', 'BTG', 'Outra'];
const DATAS = { hoje: 'Hoje, 26/11', ontem: 'Ontem, 25/11', outra: 'Outra data' };

/* ---------- utilidades ---------- */
const semAcento = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const num = s => { const v = parseFloat(String(s == null ? '' : s).replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.')); return isFinite(v) ? v : 0; };
const fmtQ = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 8 });
const fmtP = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const marca = (txt, q) => {
  const i = q ? semAcento(txt).indexOf(semAcento(q)) : -1;
  if (i < 0) return esc(txt);
  return esc(txt.slice(0, i)) + '<mark>' + esc(txt.slice(i, i + q.length)) + '</mark>' + esc(txt.slice(i + q.length));
};
const selo = t => t.auto ? `<span class="tag ton">${ic('radio', 12)}Automático</span>` : `<span class="tag out">${ic('pencil', 12)}Manual</span>`;
const varTag = v => v == null ? '' : `<span class="t-c tn w6 ${v > 0 ? 'cok' : v < 0 ? 'cbad' : 'c3'}">${v > 0 ? '+' : v < 0 ? '−' : ''}${G.pct(Math.abs(v))} hoje</span>`;
const ativoSel = d => {
  if (!d.sel) return null;
  return (MERCADO[d.tipo] || []).find(a => a[0] === d.sel) || [d.sel, 'Código digitado por você', 0, null];
};
const total = d => tipoDe(d.tipo).auto ? Math.round(num(d.cotas) * num(d.preco) * 100) : (+d.valor || 0);
const nomeDe = d => { const a = ativoSel(d); return tipoDe(d.tipo).auto ? (a ? a[0] : '') : (d.nome || '').trim(); };
const conta = d => DB.contas.find(c => c.id === d.conta) || DB.contas[0];

/* ---------- fluxo do cadastro ---------- */
const etapa = s => s === 'manual' ? 2 : s === 'pronto' ? 5 : Math.max(1, ['tipo', 'ativo', 'quanto', 'revisar'].indexOf(s) + 1);
const prox = (s, d) => s === 'tipo' ? (tipoDe(d.tipo).auto ? 'ativo' : 'manual') : s === 'quanto' ? 'revisar' : 'quanto';
const ant = (s, d) => s === 'revisar' ? 'quanto' : s === 'quanto' ? (tipoDe(d.tipo).auto ? 'ativo' : 'manual') : 'tipo';
function valido(s, d) {
  if (s === 'ativo') return !!d.sel;
  if (s === 'manual') return (d.nome || '').trim().length >= 2;
  if (s === 'quanto') return total(d) > 0;
  return true;
}
const AVISO = { ativo: 'Escolha um ativo da lista para continuar', manual: 'Dê um nome com pelo menos 2 letras', quanto: 'Informe a quantidade e o preço' };

/* completa o que falta (útil ao abrir um estado direto pela ficha da tela) */
function dados(p, s) {
  const d = Object.assign({ tipo: 'fii', modo: 'novo', conta: 'nubank', data: 'hoje', q: '' }, p);
  if (s === 'manual' && tipoDe(d.tipo).auto) d.tipo = 'tesouro';
  if (s === 'ativo' && !tipoDe(d.tipo).auto) d.tipo = 'fii';
  const t = tipoDe(d.tipo);
  const tarde = ['quanto', 'revisar', 'pronto'].includes(s);
  if (tarde && t.auto && !d.sel) d.sel = MERCADO[d.tipo][0][0];
  if (tarde && !t.auto && !d.nome) d.nome = t.sug[0];
  if (!t.auto && !d.inst) d.inst = 'Nubank';
  if (t.auto && d.sel && d.preco === undefined) { const a = ativoSel(d); d.preco = a && a[2] ? fmtP(a[2]) : ''; }
  if (tarde && t.auto && d.cotas === undefined) d.cotas = d.tipo === 'cripto' ? '0,0123' : '30';
  if (tarde && !t.auto && d.valor === undefined) d.valor = 500000;
  return d;
}

/* ---------- peças do cadastro ---------- */
const topo = s => {
  const n = etapa(s);
  const fechar = s === 'tipo' || s === 'pronto';
  return `<div class="topbar"><button class="cbtn" data-act="caPrev" aria-label="${fechar ? 'Fechar' : 'Voltar'}">${ic(fechar ? 'x' : 'chevron-left')}</button><div class="tb-t">Novo ativo${n <= 4 ? `<small>Etapa ${n} de 4</small>` : ''}</div><span style="width:42px"></span></div>
  ${n <= 4 ? `<div class="ca-prog" role="progressbar" aria-valuemin="1" aria-valuemax="4" aria-valuenow="${n}" aria-label="Etapa ${n} de 4">${[1, 2, 3, 4].map(i => `<i class="${i < n ? 'done' : i === n ? 'cur' : ''}"></i>`).join('')}</div>` : ''}`;
};
const titulo = (t, sub) => `<div class="col g6"><h1 class="t-2">${t}</h1>${sub ? `<span class="t-s c3 pretty">${sub}</span>` : ''}</div>`;

const vTipo = d => `${titulo('O que você quer cadastrar?', 'Escolha o tipo. Dá para mudar depois.')}
  <div class="col g8" role="radiogroup" aria-label="Tipo de ativo">${TODOS.map((t, i) => `<button class="ca-opt rv ${d.tipo === t.k ? 'on' : ''}" role="radio" aria-checked="${d.tipo === t.k}" data-act="caTipo" data-v="${t.k}" style="animation-delay:${i * 45}ms">${G.mi(t.i, t.h)}<span class="col grow g2"><span class="tt">${t.n}</span><span class="mm">${t.s}</span></span>${selo(t)}<span class="radio"></span></button>`).join('')}</div>
  <div class="ca-tip rv">${ic('info', 16)}<span><b>Automático:</b> a Glife busca a cotação sozinha, a cada 30 minutos. <b>Manual:</b> você atualiza o valor quando quiser.</span></div>`;

const sugLi = (a, q, t) => `<button class="li ca-s" data-act="caSel" data-v="${esc(a[0])}"><span class="ca-tk" style="--h:${t.h}">${esc(a[0].slice(0, 4))}</span><span class="col grow g2"><span class="tt">${marca(a[0], q)}</span><span class="mm ell">${marca(a[1], q)}</span></span><span class="end"><span class="amt">${brl(a[2])}</span>${varTag(a[3])}</span></button>`;
function sugHTML(d) {
  const t = tipoDe(d.tipo), lista = MERCADO[d.tipo] || [], q = (d.q || '').trim();
  if (q.length < 2) return `<div class="col g10 ca-res"><span class="lbl">Mais buscados</span><div class="grp">${lista.slice(0, 3).map(a => sugLi(a, '', t)).join('')}</div><span class="hint">${ic('keyboard', 16)}<span>Digite pelo menos 2 letras para ver sugestões.</span></span></div>`;
  const sq = semAcento(q);
  const r = lista.filter(a => semAcento(a[0]).includes(sq) || semAcento(a[1]).includes(sq)).slice(0, 8);
  const codigo = q.toUpperCase().replace(/\s/g, '');
  const pareceCodigo = d.tipo !== 'cripto' && /^[A-Z]{4}\d{1,2}$/.test(codigo) && !r.some(a => a[0] === codigo);
  if (!r.length && !pareceCodigo) return `<div class="ca-none pv">${G.mascot(48, 'var(--accent)', 'var(--bg)', 'pensando')}<span class="t-e">Nada com “${esc(q)}”</span><span class="t-s c3 pretty">Tente o código completo (ex.: ${d.tipo === 'fii' ? 'HGLG11' : d.tipo === 'cripto' ? 'BTC' : 'ITSA4'}) ou parte do nome.</span></div>`;
  return `<div class="col g10 ca-res"><span class="lbl">${r.length ? `${r.length} ${r.length === 1 ? 'resultado' : 'resultados'}` : 'Fora da lista'}</span><div class="grp">${r.map(a => sugLi(a, q, t)).join('')}${pareceCodigo ? `<button class="li hi" data-act="caSel" data-v="${esc(codigo)}">${G.mi('keyboard', 240)}<span class="col grow g2"><span class="tt">Usar ${esc(codigo)} mesmo assim</span><span class="mm">Não está na lista, mas o código parece válido</span></span><span class="c4 none">${ic('arrow-right', 18)}</span></button>` : ''}</div></div>`;
}
const pickCard = (d, a, t) => `<div class="card ca-pick pv"><div class="row g12"><span class="ca-tk lg" style="--h:${t.h}">${esc(a[0].slice(0, 4))}</span><span class="col grow g2"><span class="t-e">${esc(a[0])}</span><span class="t-s c3 ell">${esc(a[1])}</span></span><span class="ca-ok">${ic('check', 16)}</span></div>
  ${a[2] ? `<div class="row between ai-b"><span class="t-3 tn">${brl(a[2])}</span>${varTag(a[3])}</div><span class="inst">${ic('radio', 14)}Cotação de 26/11, 09:41 · ${t.fonte}</span>` : `<span class="inst">${ic('clock', 14)}A cotação chega na próxima atualização (até 30 min).</span>`}
  <button class="link self-s row g4" data-act="caTroca">${ic('repeat', 14)}Trocar ${t.alvo}</button></div>`;
const vAtivo = d => {
  const t = tipoDe(d.tipo), a = ativoSel(d);
  return `${titulo(`Qual ${t.alvo}?`, d.tipo === 'cripto' ? 'Digite o nome ou a sigla da moeda.' : 'Digite o código ou parte do nome. O preço do dia aparece na hora.')}
  <div class="inp ca-q">${ic('search', 18)}<input id="caQ" data-ca="q" value="${esc(d.q || '')}" placeholder="${esc(t.ph)}" autocomplete="off" spellcheck="false" aria-label="Buscar ${t.alvo}" aria-controls="caSug"><span class="ca-spin spin" hidden>${ic('loader-circle', 18)}</span><button class="ca-clr" data-act="caClr" aria-label="Limpar busca" ${d.q ? '' : 'hidden'}>${ic('x', 15)}</button></div>
  <div id="caPick">${a ? pickCard(d, a, t) : ''}</div>
  <div id="caSug" aria-live="polite" ${a ? 'hidden' : ''}>${sugHTML(d)}</div>`;
};
const vManual = d => {
  const t = tipoDe(d.tipo);
  return `${titulo('Como você chama esse investimento?', `Um nome que você reconheça na lista. ${t.n} não tem cotação automática.`)}
  <div class="field"><label for="caNome">Nome</label><input id="caNome" class="inp" data-ca="nome" value="${esc(d.nome || '')}" placeholder="${esc(t.ph)}" autocomplete="off"></div>
  <div class="col g8"><span class="t-c c3 w5">Sugestões</span><div class="chips">${t.sug.map(s => `<button class="chip" data-act="caNomeSug" data-v="${esc(s)}">${ic('sparkles', 14)}${esc(s)}</button>`).join('')}</div></div>
  <div class="field"><span class="fl">Onde está aplicado</span>${G.chips(INST, [d.inst], { cls: 'scroll-x', on: 'caInst' })}</div>
  ${t.rent ? `<div class="field"><label for="caRent">Rentabilidade <span class="c4">(opcional)</span></label><input id="caRent" class="inp" data-ca="rent" value="${esc(d.rent || '')}" placeholder="${esc(t.rent)}" autocomplete="off"></div>` : ''}`;
};
function saldoHint(d) {
  const c = conta(d), tot = total(d), resta = c.s - tot;
  if (resta < 0) return `<span class="hint warn" id="caSaldo">${ic('triangle-alert', 16)}<span>Saldo do ${esc(c.n)}: ${brl(c.s)}. Faltam ${brl(-resta)}; a conta fica negativa.</span></span>`;
  return `<span class="hint" id="caSaldo">${ic('info', 16)}<span>Saldo do ${esc(c.n)}: ${brl(c.s)} → fica ${brl(resta)}. Sai como "Investimento": não é gasto nem entra no orçamento.</span></span>`;
}
const vQuanto = d => {
  const t = tipoDe(d.tipo), a = ativoSel(d), tot = total(d), tinha = d.modo === 'tinha';
  const qtd = t.auto ? `<div class="f2" id="caQtd"><div class="field"><label for="caCotas">${d.tipo === 'cripto' ? 'Quantidade' : 'Cotas'}</label><input id="caCotas" class="inp" data-ca="cotas" inputmode="decimal" value="${esc(d.cotas || '')}" placeholder="0" autocomplete="off"></div><div class="field"><label for="caPreco">${tinha ? 'Preço médio' : 'Preço por cota'}</label><div class="inp"><span class="c3">R$</span><input id="caPreco" data-ca="preco" inputmode="decimal" value="${esc(d.preco || '')}" placeholder="0,00" autocomplete="off"></div></div></div>
    ${a && a[2] ? `<button class="link self-s row g4" data-act="caHoje">${ic('radio', 14)}Usar o preço de hoje (${brl(a[2])})</button>` : ''}
    <div class="ca-total rv"><span class="t-s c2">${tinha ? 'Valor na carteira' : 'Total do aporte'}</span><span class="t-num" id="caTot" data-count="${tot}" data-from="0">${brl(tot)}</span><span class="t-c c3 tn" id="caTotSub">${fmtQ(num(d.cotas))} × ${brl(Math.round(num(d.preco) * 100))}</span></div>`
    : `<div class="field"><span class="fl">${tinha ? 'Quanto vale hoje' : 'Quanto vai aplicar'}</span><div class="card tight">${G.moneyIn('caValor', d.valor || 0, { label: tinha ? 'Quanto vale hoje' : 'Quanto vai aplicar' })}</div></div>`;
  return `${titulo('Quanto você tem?', esc(t.auto ? `${a[0]} · ${a[1]}` : d.nome))}
  ${G.seg([['novo', 'Estou comprando agora'], ['tinha', 'Já tenho']], tinha ? 1 : 0, { on: 'caModo' })}
  ${qtd}
  ${tinha ? `<span class="hint">${ic('info', 16)}<span>Não mexe no saldo das suas contas: entra só na carteira${t.auto ? ', com o preço médio informado' : ''}.</span></span>`
    : `<div class="field"><span class="fl">Sai de</span>${G.chips(DB.contas.map(c => [c.id, c.n, c.i]), [d.conta], { cls: 'scroll-x', on: 'caConta' })}${saldoHint(d)}</div>`}
  <div class="field"><span class="fl">${tinha ? 'Desde quando' : 'Data da compra'}</span>${G.chips([['hoje', 'Hoje'], ['ontem', 'Ontem'], ['outra', 'Outra data']], [d.data], { on: 'caData' })}</div>`;
};
const vRevisar = d => {
  const t = tipoDe(d.tipo), a = ativoSel(d), tot = total(d), tinha = d.modo === 'tinha';
  const linhas = [
    t.auto ? ['Ativo', `${a[0]} · ${a[1]}`, 'ativo'] : ['Nome', d.nome, 'manual'],
    ['Tipo', t.n, 'tipo'],
    t.auto && ['Quantidade', `${fmtQ(num(d.cotas))} ${d.tipo === 'cripto' ? a[0] : num(d.cotas) === 1 ? 'cota' : 'cotas'}`, 'quanto'],
    t.auto && [tinha ? 'Preço médio' : 'Preço por cota', brl(Math.round(num(d.preco) * 100)), 'quanto'],
    !t.auto && ['Instituição', d.inst, 'manual'],
    !t.auto && d.rent && ['Rentabilidade', d.rent, 'manual'],
    [tinha ? 'Valor na carteira' : 'Total do aporte', brl(tot), 'quanto'],
    [tinha ? 'Origem' : 'Sai de', tinha ? 'Sem movimentar conta' : conta(d).n, 'quanto'],
    ['Data', DATAS[d.data] || DATAS.hoje, 'quanto'],
    ['Cotação', t.auto ? `Automática · ${t.fonte}` : 'Manual · você atualiza', null]
  ].filter(Boolean);
  return `${titulo('Confira antes de salvar', 'Toque no lápis para corrigir qualquer item.')}
  <div class="card ca-sum rv"><div class="ca-head">${t.auto ? `<span class="ca-tk lg" style="--h:${t.h}">${esc(a[0].slice(0, 4))}</span>` : G.mi(t.i, t.h, 'lg')}<span class="col grow g4 ai-s"><span class="t-e">${esc(nomeDe(d))}</span>${selo(t)}</span></div>
    ${linhas.map(([k, v, s]) => `<div class="ca-row"><span class="k">${k}</span><span class="v">${esc(v)}</span>${s ? `<button class="e" data-act="caIr" data-v="${s}" aria-label="Corrigir ${k.toLowerCase()}">${ic('pencil', 15)}</button>` : '<span class="e ph"></span>'}</div>`).join('')}</div>
  ${tinha ? '' : `<div class="ca-tip rv">${ic('wallet', 16)}<span><b>${brl(tot)}</b> sai do ${esc(conta(d).n)} como "Investimento". Não é gasto e não entra no orçamento.${conta(d).s < tot ? ` <b class="cwarn">O saldo não cobre: a conta fica negativa em ${brl(tot - conta(d).s)}.</b>` : ''}</span></div>`}
  <span class="hint">${ic('shield-check', 16)}<span>Os números ajudam a acompanhar. Não são recomendação de compra ou venda.</span></span>`;
};
const vPronto = d => {
  const t = tipoDe(d.tipo), tot = total(d), nome = nomeDe(d);
  const dots = [0, 60, 120, 180, 240, 300].map((a, i) => `<span class="dt" style="--a:${a}deg;background:${hue([205, 305, 55, 160, 260, 25][i])}"></span>`).join('');
  return `<div class="ca-done"><div class="ca-burst"><span class="w"></span><span class="w"></span>${dots}<span class="ca-badge">${ic('check', 38)}</span></div>
    <h1 class="t-2 rv">${esc(nome)} está na sua carteira</h1>
    <span class="t-s c3 pretty rv" style="max-width:300px">${t.auto ? 'A cotação se atualiza sozinha a cada 30 minutos.' : 'Atualize o valor quando quiser, pelo detalhe do ativo.'}</span></div>
  <div class="card row g12 rv">${t.auto ? `<span class="ca-tk" style="--h:${t.h}">${esc(nome.slice(0, 4))}</span>` : G.mi(t.i, t.h)}<span class="col grow g2"><span class="t-e ell">${esc(nome)}</span><span class="t-s c3">${t.n}</span></span><span class="t-e">${G.count(tot)}</span></div>
  ${G.ai('Seu painel já mostra patrimônio e como a carteira está dividida. Quer definir metas por tipo?', 'Definir metas', { act: 'toast', msg: 'Metas por tipo: próxima etapa do protótipo' })}`;
};
const VIEWS = { tipo: vTipo, ativo: vAtivo, manual: vManual, quanto: vQuanto, revisar: vRevisar, pronto: vPronto };

/* ---------- tela: Investimentos · começo ---------- */
const orb = () => {
  let ini = 0;
  const arcos = [[205, 38], [305, 24], [55, 20], [160, 18]].map(([h, len], i) => {
    const s = `<circle class="arc" cx="66" cy="66" r="56" pathLength="100" stroke-dasharray="${len - 4} 100" stroke-dashoffset="${-ini}" style="stroke:${hue(h)};animation-delay:${180 + i * 170}ms"/>`;
    ini += len; return s;
  }).join('');
  return `<div class="inv-orb" aria-hidden="true"><svg width="132" height="132" viewBox="0 0 132 132"><circle class="trk" cx="66" cy="66" r="56" pathLength="100"/>${arcos}</svg><span class="halo"></span>${G.mascot(58, 'var(--accent)', 'var(--card)', '', 'float')}
    <span class="inv-bub b1"><span class="fl">${ic('landmark', 17)}</span></span><span class="inv-bub b2"><span class="fl">${ic('building-2', 17)}</span></span><span class="inv-bub b3"><span class="fl">${ic('bitcoin', 17)}</span></span></div>`;
};
G.screen('investimentos-inicio', {
  group: GRP, name: 'Investimentos · começo', route: '/financas/investimentos', hue: 205, tab: 'inicio', parent: 'financas', pad: 'cta g24',
  desc: 'Primeira visita, sem nenhum ativo: explica o módulo em segundos e leva ao cadastro guiado. Tocar num tipo já abre o cadastro na etapa 2.',
  feats: ['Topo: mascote com o anel de alocação e “Comece sua carteira”.', 'Como funciona em 3 passos: tipo → ativo → quanto tem.', 'Por onde começar: 6 tipos com selo Automático (ação, FII, cripto) ou Manual; o toque pula a etapa 1 do cadastro.', 'Prévia esmaecida do painel (patrimônio, evolução, divisão), para mostrar o que vem depois.', '“?” abre Como funciona: fontes de cotação, aporte com conta e o aviso de que não é recomendação.', 'Botão fixo: Adicionar primeiro ativo.'],
  motion: ['O anel se desenha em 4 arcos, um após o outro; os ícones de tipo entram com mola e flutuam.', 'Os números dos passos entram em sequência e a linha entre eles cresce para baixo.', 'Cartões de tipo sobem em cascata; a prévia do painel tem brilho de carregamento.'],
  render: () => `${G.topbar({ title: 'Investimentos', right: G.cbtn('circle-help', { sheet: 'invComoFunciona', label: 'Como funciona' }) })}
    <section class="inv-hero rv">${orb()}<span class="tag ton">${ic('timer', 12)}Leva 1 minuto</span><h1 class="t-2">Comece sua carteira</h1><p>Cadastre o que você já tem e veja num só lugar quanto rendeu, como está dividido e o que mudou no mês.</p></section>
    <section class="col g12 rv">${G.sec('Como funciona')}<div class="card inv-steps">${[
      ['shapes', 'Escolha o tipo', 'Tesouro, CDB, ação, FII, cripto ou previdência.'],
      ['search', 'Ache o ativo', 'Digite o nome ou o código: o preço do dia aparece na hora.'],
      ['calculator', 'Diga quanto tem', 'Quantidade e preço pago. O resto a Glife calcula.']
    ].map(([i, t, m], k) => `<div class="inv-step" style="--d:${k}"><span class="n">${k + 1}</span><span class="col g2 grow"><span class="tt">${t}</span><span class="mm">${m}</span></span><span class="c4 none">${ic(i, 18)}</span></div>`).join('')}</div></section>
    <section class="col g12">${G.sec('Por onde começar?')}<div class="inv-types">${TIPOS.map((t, i) => `<button class="inv-type pv" data-go="cadastro-ativo" data-p="tipo=${t.k};st=${t.auto ? 'ativo' : 'manual'}" style="animation-delay:${200 + i * 55}ms">${G.mi(t.i, t.h)}<span class="col g2"><span class="tt">${t.n}</span><span class="mm">${t.s}</span></span>${selo(t)}</button>`).join('')}</div>
      <button class="link self-c row g4" data-go="cadastro-ativo" data-p="tipo=outro;st=manual">${ic('plus', 14)}Outro tipo de investimento</button></section>
    <section class="col g12 rv">${G.sec('Assim vai ficar seu painel')}<div class="card inv-ghost" aria-label="Prévia do painel, aparece com o primeiro ativo">
      <div class="gx"><div class="col g8"><span class="t-s c3">Patrimônio investido</span><span class="inv-sk" style="width:62%;height:34px"></span><span class="inv-sk" style="width:36%;height:22px;border-radius:999px"></span></div>
      <div class="chart" style="height:72px">${[30, 36, 34, 42, 47, 45, 53, 58, 56, 64, 70, 78].map((v, i) => `<div class="cb"><i class="${i === 11 ? 'acc' : ''}" style="height:${v}%;animation-delay:${i * 40}ms"></i></div>`).join('')}</div>
      <div class="dist">${[[205, 40], [305, 24], [55, 18], [160, 18]].map(([h, w], i) => `<span style="width:${w}%;background:${hue(h)};animation-delay:${i * 60}ms"></span>`).join('')}</div></div>
      <div class="cap"><span>${ic('sparkles', 14)}Aparece com o primeiro ativo</span></div></div></section>
    <span class="hint">${ic('shield-check', 16)}<span>Os números ajudam a acompanhar a carteira. Não são recomendação de compra ou venda.</span></span>`,
  fixed: () => `<div class="cta-bar"><button class="btn p" data-go="cadastro-ativo">${ic('plus', 20)}Adicionar primeiro ativo</button></div>`
});
G.sheet('invComoFunciona', {
  title: 'Como funciona',
  render: () => `<div class="col">${[
    ['radio', 205, 'Cotação automática', 'Ações e FIIs (B3, via brapi) e cripto (CoinGecko). Atualiza a cada 30 minutos.'],
    ['pencil', 260, 'Valor manual', 'Tesouro, CDB, previdência e outros: você atualiza quando quiser.'],
    ['wallet', 160, 'Aporte com conta', 'Sai do saldo como "Investimento": não é gasto nem entra no orçamento.'],
    ['shield-check', 130, 'Sem recomendação', 'A Glife mostra números e histórico; nunca diz o que comprar ou vender.']
  ].map(([i, h, t, m]) => G.li({ tag: 'div', icon: i, h, t, m, mCls: 'pretty' })).join('')}</div>`,
  foot: () => `<button class="btn p" data-go="cadastro-ativo">Adicionar primeiro ativo</button>`
});

/* ---------- tela: Cadastrar ativo (guiado) ---------- */
G.screen('cadastro-ativo', {
  group: GRP, name: 'Cadastrar ativo (guiado)', route: '/financas/investimento/novo', hue: 205, tab: 'inicio', parent: 'investimentos-inicio', pad: 'cta g20',
  desc: 'Cadastro em 4 etapas, uma decisão por vez: tipo, qual ativo, quanto você tem e revisão. Termina com confirmação animada.',
  states: [['tipo', '1 · Tipo'], ['ativo', '2 · Ativo (busca)'], ['manual', '2 · Ativo (manual)'], ['quanto', '3 · Quanto você tem'], ['revisar', '4 · Revisar'], ['pronto', 'Pronto']],
  feats: ['Barra de 4 etapas no topo; voltar retorna à etapa anterior sem perder o que foi digitado.', 'Busca (ação, FII, cripto): sugestões a partir de 2 letras, trecho destacado, preço e variação do dia; setas e Enter no web. Código B3 completo pode ser usado mesmo fora da lista.', 'Manual: nome com sugestões, instituição e rentabilidade opcional.', '“Estou comprando agora” tira da conta (com saldo antes/depois); “Já tenho” só entra na carteira. Total calculado ao vivo.', 'Revisão com lápis em cada linha, que leva direto à etapa certa.', 'Continuar fica apagado até a etapa estar completa; tocar mesmo assim mostra o que falta.'],
  motion: ['Etapas deslizam para a esquerda ao avançar e para a direita ao voltar; o segmento da barra se preenche.', 'Escolher um ativo: o cartão entra com mola e um visto verde aparece.', 'O total conta até o novo valor a cada dígito.', 'Pronto: duas ondas, confetes em 6 cores e o visto se desenha.'],
  render: (p, s) => { const d = Object.assign(p, dados(p, s)); return `${topo(s)}${(VIEWS[s] || vTipo)(d)}`; },
  fixed: (p, s) => {
    if (s === 'pronto') return `<div class="cta-bar"><button class="btn g" data-act="caOutro">Adicionar outro</button><button class="btn p" data-act="caPainel">Ver meu painel</button></div>`;
    if (s === 'revisar') return `<div class="cta-bar"><button class="btn p" data-act="caSalvar">${ic('check', 20)}Adicionar à carteira</button></div>`;
    return `<div class="cta-bar"><button class="btn p ${valido(s, p) ? '' : 'ca-wait'}" id="caNext" data-act="caNext">${s === 'quanto' ? 'Revisar' : 'Continuar'}${ic('arrow-right', 20)}</button></div>`;
  },
  mount: (el, p, s) => { if (s === 'ativo' && !p.sel && !G.still) setTimeout(() => { const i = $('#caQ', el); if (i && G.cur() && G.cur().el === el) i.focus({ preventScroll: true }); }, G.D(420)); }
});

/* ---------- ações do cadastro ---------- */
const aqui = () => { const c = G.cur(); return c && c.id === 'cadastro-ativo' ? c : null; };
function passo(s, dir = 1, extra = {}) {
  const c = aqui(); if (!c) return;
  const p = Object.assign(c.p, extra, { st: s });
  G.rerender(p, 'none');
  const el = G.cur().el;
  motion($('.pad', el), [{ opacity: 0, transform: `translateX(${dir * 36}px)` }, { opacity: 1, transform: 'none' }], 340, E.enter);
  const sc = $('.scroll', el); if (sc) sc.scrollTop = 0;
}
function atualizaCta(c) { const b = $('#caNext', c.el); if (b) b.classList.toggle('ca-wait', !valido(c.p.st || 'tipo', c.p)); }
function atualizaTotal(c) {
  const el = $('#caTot', c.el); if (!el) return;
  const to = total(c.p), from = +el.dataset.count || 0;
  el.dataset.count = to; G.countTo(el, from, to, '', 260);
  const sub = $('#caTotSub', c.el); if (sub) sub.textContent = `${fmtQ(num(c.p.cotas))} × ${brl(Math.round(num(c.p.preco) * 100))}`;
  const h = $('#caSaldo', c.el); if (h) { h.outerHTML = saldoHint(c.p); G.paint(); }
}
let buscaT;
function buscar(c) {
  const box = $('#caSug', c.el), pick = $('#caPick', c.el), spin = $('.ca-spin', c.el), clr = $('.ca-clr', c.el);
  if (c.p.sel) { c.p.sel = null; c.p.preco = undefined; pick.innerHTML = ''; box.hidden = false; }
  if (clr) clr.hidden = !c.p.q;
  if (spin) spin.hidden = (c.p.q || '').trim().length < 2;
  clearTimeout(buscaT);
  buscaT = setTimeout(() => {
    if (!aqui() || aqui().el !== c.el) return;
    if (spin) spin.hidden = true;
    box.innerHTML = sugHTML(c.p); G.paint();
    motion(box, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 220, E.enter);
  }, G.D(250));
}
document.addEventListener('input', e => {
  const el = e.target; if (!el.dataset || !el.dataset.ca) return;
  const c = aqui(); if (!c || !c.el.contains(el)) return;
  c.p[el.dataset.ca] = el.value;
  if (el.dataset.ca === 'q') buscar(c);
  if (el.dataset.ca === 'cotas' || el.dataset.ca === 'preco') atualizaTotal(c);
  atualizaCta(c);
});
document.addEventListener('money', e => {
  const c = aqui(); if (!c || e.target.id !== 'caValor') return;
  c.p.valor = e.detail;
  const h = $('#caSaldo', c.el); if (h) { h.outerHTML = saldoHint(c.p); G.paint(); }
  atualizaCta(c);
});
document.addEventListener('keydown', e => {
  if (!e.target || e.target.id !== 'caQ') return;
  const c = aqui(); if (!c) return;
  const itens = $$('#caSug [data-act="caSel"]', c.el); if (!itens.length) return;
  let i = itens.findIndex(b => b.classList.contains('act'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    i = e.key === 'ArrowDown' ? (i + 1) % itens.length : (i <= 0 ? itens.length - 1 : i - 1);
    itens.forEach((b, j) => b.classList.toggle('act', j === i));
    itens[i].scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') { e.preventDefault(); (itens[i] || itens[0]).click(); }
});

G.act('caTipo', t => {
  const c = aqui(); if (!c) return;
  const v = t.dataset.v;
  if (c.p.tipo !== v) Object.assign(c.p, { tipo: v, sel: null, q: '', preco: undefined, cotas: undefined, nome: '', rent: '', valor: undefined });
  $$('.ca-opt', c.el).forEach(b => { const on = b === t; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
});
G.act('caNext', () => {
  const c = aqui(); if (!c) return;
  const s = c.p.st || 'tipo';
  if (!valido(s, c.p)) {
    const alvo = s === 'ativo' ? $('.ca-q', c.el) : s === 'manual' ? $('#caNome', c.el) : $('#caQtd', c.el) || $('.big-amt', c.el);
    if (alvo) G.shake(alvo);
    G.toast(AVISO[s] || 'Complete esta etapa', { icon: 'info' });
    return;
  }
  const ir = prox(s, c.p);
  /* no fluxo real a quantidade começa vazia (os valores de exemplo servem só para abrir o estado pela ficha) */
  if (ir === 'quanto') { if (c.p.cotas === undefined) c.p.cotas = ''; if (c.p.valor === undefined) c.p.valor = 0; }
  passo(ir, 1);
});
G.act('caPrev', () => {
  const c = aqui(); if (!c) return;
  const s = c.p.st || 'tipo';
  if (s === 'tipo' || s === 'pronto') { G.back(); G.onBackMount(); return; }
  passo(ant(s, c.p), -1);
});
G.act('caIr', t => passo(t.dataset.v, -1));
G.act('caSel', t => {
  const c = aqui(); if (!c) return;
  const tp = tipoDe(c.p.tipo);
  Object.assign(c.p, { sel: t.dataset.v, preco: undefined, cotas: undefined });
  const a = ativoSel(c.p); c.p.preco = a[2] ? fmtP(a[2]) : '';
  const q = $('#caQ', c.el); if (q) { q.value = a[0]; c.p.q = a[0]; q.blur(); }
  const clr = $('.ca-clr', c.el); if (clr) clr.hidden = false;
  $('#caSug', c.el).hidden = true;
  $('#caPick', c.el).innerHTML = pickCard(c.p, a, tp); G.paint();
  atualizaCta(c);
});
G.act('caTroca', () => {
  const c = aqui(); if (!c) return;
  Object.assign(c.p, { sel: null, preco: undefined, q: '' });
  const q = $('#caQ', c.el); q.value = '';
  $('.ca-clr', c.el).hidden = true;
  $('#caPick', c.el).innerHTML = '';
  const box = $('#caSug', c.el); box.innerHTML = sugHTML(c.p); box.hidden = false; G.paint();
  q.focus({ preventScroll: true });
  atualizaCta(c);
});
G.act('caClr', () => {
  const c = aqui(); if (!c) return;
  const q = $('#caQ', c.el); q.value = ''; c.p.q = '';
  buscar(c); q.focus({ preventScroll: true }); atualizaCta(c);
});
G.act('caNomeSug', t => {
  const c = aqui(); if (!c) return;
  const i = $('#caNome', c.el); i.value = t.dataset.v; c.p.nome = t.dataset.v;
  motion(i, [{ transform: 'scale(.98)' }, { transform: 'none' }], 320, E.spring);
  atualizaCta(c);
});
G.act('caInst', (t, v) => { const c = aqui(); if (c) c.p.inst = v; });
G.act('caData', (t, v) => { const c = aqui(); if (c) c.p.data = v; });
G.act('caConta', (t, v) => { const c = aqui(); if (!c) return; c.p.conta = v; const h = $('#caSaldo', c.el); if (h) { h.outerHTML = saldoHint(c.p); G.paint(); } });
G.act('caModo', (t, v) => { const c = aqui(); if (!c || c.p.modo === v) return; c.p.modo = v; setTimeout(() => { if (aqui() === c) G.rerender(c.p, 'fade'); }, G.D(180)); });
G.act('caHoje', () => {
  const c = aqui(); if (!c) return;
  const a = ativoSel(c.p); if (!a || !a[2]) return;
  c.p.preco = fmtP(a[2]);
  const i = $('#caPreco', c.el); if (i) i.value = c.p.preco;
  atualizaTotal(c); atualizaCta(c);
});
G.act('caSalvar', t => {
  t.innerHTML = `<span class="spin row">${ic('loader-circle', 20)}</span>Salvando…`; G.paint();
  t.style.pointerEvents = 'none';
  setTimeout(() => passo('pronto', 1), G.D(650));
});
G.act('caOutro', () => passo('tipo', -1, { tipo: 'fii', sel: null, q: '', cotas: undefined, preco: undefined, nome: '', rent: '', inst: undefined, valor: undefined, modo: 'novo', conta: 'nubank', data: 'hoje' }));
G.act('caPainel', () => { G.jump('investimentos', 'cheia'); G.toast('Ativo adicionado à carteira', { icon: 'check' }); });
})();
