/* TOCB · "make it your way" builders (pizza and paratha for TOCB; dosa, coffee and sandwich kept for the Kaadu engine).
   Choices live in the item id (see KC.BUILDERS in core.js); this file draws the live picture and the option chips.
   Loaded before the page script: nothing here touches page globals until a function is called. */
// The builders the server offers, in its order, that have a drawing here.
const bKeys = () => Object.keys(KC.BUILDERS).filter(k => BSTAGE[k]);
const bsel = {};
let bCur = null, bShown = null;
const bCfg = k => KC.BUILDERS[k];
const bReduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const bName = x => (state.lang === 'kn' && x.kn) || x.n;
const bVegOk = x => !(state.veg && x.veg === false);
const SVGNS = 'http://www.w3.org/2000/svg';
function bAnim(el, frames, opts) { if (!el || bReduce() || !el.animate) return; el.animate(frames, Object.assign({ duration: 620, easing: 'cubic-bezier(.16,1,.3,1)' }, opts || {})); }
function bToggle(el, on, anim) {
  if (!el) return; const was = el.dataset.on === '1'; el.dataset.on = on ? '1' : '0';
  el.style.opacity = on ? 1 : 0; el.style.pointerEvents = 'none';
  if (on && !was && anim) bAnim(el, [{ opacity: 0, transform: 'scale(.6) translateY(-10px)' }, { opacity: 1, transform: 'none' }]);
}
function bDefault(key) { const o = {}; bCfg(key).groups.forEach(g => { o[g.k] = g.one ? (g.def || g.opts[0].k) : (g.def ? g.def.slice() : []); }); return o; }
function bClean(key, d) {
  const def = bDefault(key), out = {}; d = d || {};
  bCfg(key).groups.forEach(g => {
    if (g.one) { out[g.k] = g.opts.some(x => x.k === d[g.k] && bVegOk(x)) ? d[g.k] : (bVegOk(g.opts.find(x => x.k === def[g.k])) ? def[g.k] : g.opts.find(bVegOk).k); return; }
    const arr = Array.isArray(d[g.k]) ? d[g.k] : def[g.k], seen = [];
    arr.forEach(k => { const x = g.opts.find(y => y.k === k); if (x && bVegOk(x) && !seen.includes(k) && seen.length < g.max) seen.push(k); });
    out[g.k] = seen;
  });
  return out;
}
const bGet = key => (bsel[key] = bClean(key, bsel[key] || store.get('b_' + key, null)));
const bItem = key => KC.byId(KC.buildId(key, bGet(key)));
const bOn = (sel, g, k) => { const v = sel[g]; return Array.isArray(v) ? v.includes(k) : v === k; };

/* ───────── entry row on the menu ───────── */
const B_MINI = {
  dosa: '<svg class="tmini" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="16" fill="#E3E8E4" stroke="#B7BFB9"/><rect x="5" y="12" width="24" height="9" rx="4.5" fill="#E0A54A" transform="rotate(-8 17 17)"/><circle cx="28" cy="16" r="3" fill="#F2D56B"/></svg>',
  coffee: '<svg class="tmini" viewBox="0 0 34 34" aria-hidden="true"><ellipse cx="17" cy="28" rx="13" ry="3" fill="#E3E8E4" stroke="#B7BFB9"/><path d="M7 11h18l-2 14q-.3 2-2.5 2h-9q-2.2 0-2.5-2z" fill="#F7F4EC" stroke="#B7BFB9"/><path d="M8.2 13h15.6l-.8 6H9z" fill="#6B3F22"/><path d="M25 14q6 0 5 5t-6 4" fill="none" stroke="#B7BFB9" stroke-width="2"/></svg>',
  pizza: '<svg class="tmini" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="#D9A55B" stroke="#B9822F"/><circle cx="17" cy="17" r="12" fill="#C8453A"/><circle cx="12" cy="13" r="2.4" fill="#F8E08A"/><circle cx="21" cy="12" r="2" fill="#6FA34A"/><circle cx="20" cy="21" r="2.4" fill="#F8E08A"/><circle cx="12" cy="21" r="2" fill="#3C3A2E"/></svg>',
  paratha: '<svg class="tmini" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="16" fill="#E3E8E4" stroke="#B7BFB9"/><circle cx="16" cy="18" r="12" fill="#E7C383" stroke="#C99A55"/><circle cx="12" cy="15" r="2.2" fill="#B9822F" opacity=".6"/><circle cx="20" cy="21" r="2" fill="#B9822F" opacity=".6"/><rect x="15" y="12" width="7" height="5" rx="1.2" fill="#F7E27A"/></svg>',
  sandwich: '<svg class="tmini" viewBox="0 0 34 34" aria-hidden="true"><rect x="5" y="22" width="24" height="6" rx="3" fill="#D9B77A"/><rect x="6" y="18" width="22" height="4" rx="1" fill="#F2C94C"/><rect x="6" y="15" width="22" height="3" rx="1.5" fill="#7FB069"/><path d="M5 15q0-9 12-9t12 9z" fill="#D9B77A"/></svg>'
};
function bCard(key) {
  const B = bCfg(key), base = B.groups.find(g => g.base), from = Math.min(...base.opts.map(x => x.p));
  return `<article class="cb-card tcard bcard"><div class="cb-top">${B_MINI[key]}<h3 class="item-name">${state.lang === 'kn' ? B.titleKn : B.title}</h3></div>
    <p class="cb-inc">${state.lang === 'kn' ? B.blurbKn : B.blurb}</p>
    <div class="item-foot"><span class="item-price num">${t('From {p}', { p: inr(from) })}</span>${B.lunch && lunchLocked(B) ? `<span class="sold-tag">${t('Lunch menu')} · ${t('From {h}', { h: hourText(lunchFrom()) })}</span>` : `<button type="button" class="btn-gold press" data-action="build" data-id="${key}" aria-label="${state.lang === 'kn' ? B.titleKn : B.title}">${t('Build')}</button>`}</div></article>`;
}
// cat 'all' shows every builder; a category chip shows the builders that belong to it (TOCB's Pizza chip is only a builder).
const bKeysFor = cat => bKeys().filter(k => cat === 'all' || KC.BUILDERS[k].cat === cat);
function buildRow(cat = 'all') {
  const keys = bKeysFor(cat);
  if (!keys.length) return '';
  return `<section class="combos" aria-labelledby="mk-h"><div class="cb-head"><h2 class="sec-label" id="mk-h">${t('Make it your way')}</h2><span class="cb-note">${t('Build it and watch it come together')}</span></div><div class="cb-scroll">${keys.map(bCard).join('')}</div></section>`;
}

/* ───────── screen ───────── */
function bOpen(key) { bCur = key; go('build'); }
function renderBuild() {
  if (!bCur) { show('menu'); return; }
  bMount(bCur);
}
function bMount(key) {
  const B = bCfg(key);
  $('#screen-build [data-title]').textContent = state.lang === 'kn' ? B.titleKn : B.title;
  bShown = null; bGet(key);
  $('#build-body').innerHTML = `<div class="bhead"><div class="bstage">${BSTAGE[key].svg()}</div><p class="thint" role="status" id="b-hint"></p></div>`
    + B.groups.map(g => `<fieldset class="bgrp"><legend>${t(g.label)}${g.many ? ` <span class="bnote">· ${t('up to {n}', { n: g.max })}</span>` : ''}</legend><div class="bchips">`
      + g.opts.filter(bVegOk).map(x => `<button type="button" class="bchip press" data-action="bpick" data-g="${g.k}" data-k="${x.k}" aria-pressed="false"${bFit(x).length ? ' data-nofit="1"' : ''}>${x.veg === false ? vegHTML(x) : ''}<span>${bName(x)}</span>${bFit(x).length ? `<span class="bnofit">${bFit(x).join(', ')}</span>` : ''}${x.p ? `<span class="bp num">${g.base ? '' : '+'}${inr(x.p)}</span>` : ''}</button>`).join('') + `</div></fieldset>`).join('');
  $('#b-add').innerHTML = `<span>${t('Add to cart')}</span><span class="num" id="b-amt"></span>`;
  $('#b-add').style.gap = '10px';
  bUpdate(key, null, true);
}
function bUpdate(key, changed, first) {
  const B = bCfg(key), sel = bGet(key), it = bItem(key);
  B.groups.forEach(g => {
    const n = Array.isArray(sel[g.k]) ? sel[g.k].length : 0;
    $$(`.bchip[data-g="${g.k}"]`).forEach(c => {
      const on = bOn(sel, g.k, c.dataset.k); c.setAttribute('aria-pressed', String(on)); c.classList.toggle('on', on);
      if (g.many && !on && n >= g.max) c.setAttribute('aria-disabled', 'true'); else c.removeAttribute('aria-disabled');
    });
  });
  const svg = $('.bstage svg'); svg.setAttribute('aria-label', `${state.lang === 'kn' ? B.kn : B.name}: ${state.lang === 'kn' ? it.descKn : it.desc}`);
  BSTAGE[key].update(svg, sel, changed, first);
  const miss = bFitSummary(key), dOn = typeof dietOn === 'function' && dietOn();
  $('#b-hint').innerHTML = esc(waitText(it)) + (dOn ? (miss.length ? `<span class="bfit no">${t('Not for your diet')}: ${esc(miss.join('; '))}</span>` : `<span class="bfit yes">✓ ${t('Fits your diet')}</span>`) : '');
  bTween($('#b-amt'), it.price);
  store.set('b_' + key, sel);
}
function bTween(el, to) {
  const from = bShown == null ? to : bShown; bShown = to;
  if (from === to || bReduce()) { el.textContent = inr(to); return; }
  const t0 = performance.now(), D = 380;
  const step = now => { const p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - p, 4); el.textContent = inr(Math.round(from + (to - from) * e)); if (p < 1 && bShown === to) requestAnimationFrame(step); else el.textContent = inr(to); };
  requestAnimationFrame(step);
}
function bPick(g, k) {
  const key = bCur, G = bCfg(key).groups.find(x => x.k === g), sel = bGet(key), op = G.opts.find(x => x.k === k); if (!op) return;
  if (G.one) { if (sel[g] === k) return; sel[g] = k; }
  else {
    const i = sel[g].indexOf(k);
    if (i >= 0) sel[g].splice(i, 1);
    else { if (sel[g].length >= G.max) { say(t('Up to {n} only', { n: G.max })); return; } sel[g].push(k); }
  }
  bUpdate(key, g, false);
  say(`${bName(op)}. ${t('Total')} ${inr(bItem(key).price)}.`);
}
function bAdd(btn) { const it = bItem(bCur); flyToCart(btn); addItem(it.id); if (history.state && history.state.s === 'build') history.back(); else show('menu', true); }

/* ───────── stage helpers ───────── */
const svgEl = (tag, attrs, html) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; };
const BSTAGE = {};

/* ───────── COFFEE ───────── */
const B_DRINKS = {
  filter: { c: '#8A5A36', m: 0, f: 0 }, americano: { c: '#3A2418', m: 0, f: 0 }, cappuccino: { c: '#5A3220', m: .38, mc: '#E9D5B8', f: 1 },
  latte: { c: '#5A3220', m: .55, mc: '#EAD9BF', f: .5 }, mocha: { c: '#4A2A1E', m: .32, mc: '#C79A7B', f: .3 }, cold: { c: '#5C3720', m: .35, mc: '#E9D5B8', f: 0, glass: true }, hotchoc: { c: '#4B2E22', m: .22, mc: '#D9B79C', f: 0 }
};
const B_MILKC = { oat: '#E4D3AB', almond: '#EBDCC6' };
BSTAGE.coffee = {
  svg: () => `<svg viewBox="0 -18 320 268" role="img" aria-label="" style="overflow:visible">
  <defs><clipPath id="bcc"><path d="M95 72 H225 L213 170 Q211 190 190 190 H130 Q109 190 107 170 Z"/></clipPath>
  <clipPath id="bgc"><path d="M106 42 H214 L204 185 Q203 192 196 192 H124 Q117 192 116 185 Z"/></clipPath></defs>
  <ellipse cx="160" cy="214" rx="118" ry="13" fill="#1F3A2B" opacity=".12"/>
  <g id="b-sugar"><rect x="272" y="204" width="12" height="12" rx="2" fill="#fff" stroke="#C9CFC6"/><rect x="287" y="204" width="12" height="12" rx="2" fill="#fff" stroke="#C9CFC6"/><rect x="279" y="191" width="12" height="12" rx="2" fill="#fff" stroke="#C9CFC6"/></g>
  <g id="b-shot"><path d="M38 186h28l-3 17q-1 5-6 5H47q-5 0-6-5z" fill="#F7F4EC" stroke="#C9CFC6"/><ellipse cx="52" cy="187" rx="14" ry="3.5" fill="#3A2418"/></g>
  <g id="b-nuts"><circle cx="138" cy="230" r="6" fill="#A9743F"/><circle cx="152" cy="233" r="6" fill="#B98350"/><circle cx="145" cy="223" r="6" fill="#9A6836"/></g>
  <g id="b-vanilla"><path d="M28 168 q10 -26 24 -40" stroke="#4A2E1C" stroke-width="5" stroke-linecap="round" fill="none"/><circle cx="53" cy="126" r="4" fill="#FFF8E1" stroke="#E5DFCF"/></g>
  <g id="b-cupg" style="transform-origin:160px 206px;transition:transform .6s cubic-bezier(.16,1,.3,1)">
    <g id="b-cup">
      <ellipse cx="160" cy="205" rx="96" ry="12" fill="#F4F1E8" stroke="#C9CFC6"/>
      <path d="M222 92 q44 2 38 38 q-6 30 -46 28" fill="none" stroke="#C9CFC6" stroke-width="14" stroke-linecap="round"/><path d="M222 92 q44 2 38 38 q-6 30 -46 28" fill="none" stroke="#F7F4EC" stroke-width="10" stroke-linecap="round"/>
      <path d="M95 72 H225 L213 170 Q211 190 190 190 H130 Q109 190 107 170 Z" fill="#F7F4EC" stroke="#C9CFC6" stroke-width="2"/>
      <g clip-path="url(#bcc)"><g id="b-liq" style="transform-box:fill-box;transform-origin:50% 100%"><rect id="b-coffee" x="90" y="76" width="140" height="116" fill="#5A3220"/><rect id="b-milk" x="90" y="76" width="140" height="0" fill="#E9D5B8"/></g></g>
      <ellipse cx="160" cy="72" rx="65" ry="9" fill="none" stroke="#C9CFC6" stroke-width="2"/>
      <ellipse id="b-surf" cx="160" cy="75" rx="60" ry="7" fill="#5A3220"/>
      <ellipse id="b-foam" cx="160" cy="74" rx="56" ry="6" fill="#F8F0E2"/>
    </g>
    <g id="b-glass">
      <ellipse cx="160" cy="205" rx="84" ry="10" fill="#F4F1E8" stroke="#C9CFC6"/>
      <g clip-path="url(#bgc)"><g id="b-gliq" style="transform-box:fill-box;transform-origin:50% 100%"><rect id="b-gcoffee" x="100" y="58" width="120" height="136" fill="#5C3720"/><rect id="b-gmilk" x="100" y="58" width="120" height="0" fill="#E9D5B8"/></g>
        <g id="b-ice"><rect x="122" y="62" width="26" height="26" rx="5" fill="#fff" opacity=".42" stroke="#fff" transform="rotate(-12 135 75)"/><rect x="152" y="66" width="26" height="26" rx="5" fill="#fff" opacity=".42" stroke="#fff" transform="rotate(10 165 79)"/><rect x="178" y="60" width="26" height="26" rx="5" fill="#fff" opacity=".42" stroke="#fff" transform="rotate(-6 191 73)"/></g></g>
      <path d="M106 42 H214 L204 185 Q203 192 196 192 H124 Q117 192 116 185 Z" fill="rgba(255,255,255,.12)" stroke="#B7BFB9" stroke-width="2"/>
      <path d="M176 10 L166 120" stroke="#E3A536" stroke-width="6" stroke-linecap="round"/>
    </g>
    <g id="b-top" style="transition:transform .5s cubic-bezier(.16,1,.3,1)">
      <g id="b-cream"><path d="M112 74 q-8 -22 22 -26 q6 -20 26 -14 q22 -6 28 14 q30 4 20 26 z" fill="#FFFDF6" stroke="#E5DFCF"/></g>
      <path id="b-dz1" d="M116 66 q11 -12 22 0 t22 0 t22 0 t22 0" fill="none" stroke="#D9893A" stroke-width="4" stroke-linecap="round"/>
      <path id="b-dz2" d="M120 74 q11 -12 22 0 t22 0 t22 0 t20 0" fill="none" stroke="#3B2216" stroke-width="4" stroke-linecap="round"/>
    </g>
  </g>
  <g class="steam" id="b-steam" fill="none" stroke="#9AA59E" stroke-width="4" stroke-linecap="round"><path d="M140 52 q-8 -12 0 -22 t0 -20"/><path d="M162 50 q-8 -12 0 -22 t0 -20"/><path d="M184 52 q-8 -12 0 -22 t0 -20"/></g>
  </svg>`,
  update(svg, sel, changed, first) {
    const $s = id => svg.querySelector('#' + id), d = B_DRINKS[sel.drink], glass = !!d.glass, anim = !first;
    const mc = B_MILKC[sel.milk] && d.m ? B_MILKC[sel.milk] : d.mc;
    $s('b-cup').style.opacity = glass ? 0 : 1; $s('b-glass').style.opacity = glass ? 1 : 0; $s('b-steam').style.opacity = glass ? 0 : 1;
    $s('b-cup').style.transition = $s('b-glass').style.transition = 'opacity .35s';
    $s('b-coffee').setAttribute('fill', d.c); $s('b-gcoffee').setAttribute('fill', d.c);
    $s('b-milk').setAttribute('height', Math.round(d.m * 114)); $s('b-milk').setAttribute('fill', mc || '#fff');
    $s('b-gmilk').setAttribute('height', Math.round(d.m * 136)); $s('b-gmilk').setAttribute('fill', mc || '#fff');
    $s('b-surf').setAttribute('fill', d.m ? mc : d.c);
    const foam = $s('b-foam'); foam.setAttribute('ry', 3 + d.f * 5); foam.setAttribute('cy', 75 - d.f * 2); foam.style.opacity = d.f && !glass ? 1 : 0;
    $s('b-ice').style.opacity = glass ? 1 : 0;
    $s('b-cupg').style.transform = `scale(${{ small: .86, regular: 1, large: 1.14 }[sel.size]})`;
    const n = { none: 0, less: 1, regular: 2, extra: 3 }[sel.sugar]; [...$s('b-sugar').children].forEach((c, i) => { const on = i < n; const was = c.dataset.on === '1'; c.dataset.on = on ? '1' : '0'; c.style.opacity = on ? 1 : 0; if (on && !was && anim) bAnim(c, [{ opacity: 0, transform: 'translateY(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 480 }); });
    const ex = k => sel.extra.includes(k);
    bToggle($s('b-shot'), ex('shot'), anim); bToggle($s('b-nuts'), ex('hazelnut'), anim); bToggle($s('b-vanilla'), ex('vanilla'), anim);
    bToggle($s('b-cream'), ex('cream'), anim); bToggle($s('b-dz1'), ex('caramel'), anim); bToggle($s('b-dz2'), ex('choc'), anim);
    $s('b-top').style.transform = glass ? 'translateY(-26px)' : ex('cream') ? 'translateY(-4px)' : 'translateY(0)';
    $s('b-dz2').style.transform = ex('cream') ? 'translateY(-10px)' : 'none';
    if (anim && (changed === 'drink' || changed === 'milk')) { bAnim(glass ? $s('b-gliq') : $s('b-liq'), [{ transform: 'scaleY(.05)' }, { transform: 'scaleY(1)' }], { duration: 760 }); }
    if (first) { bAnim($s('b-liq'), [{ transform: 'scaleY(.05)' }, { transform: 'scaleY(1)' }], { duration: 900 }); }
  }
};

/* ───────── DOSA ───────── */
const B_SIDES = { coconut: { x: 100, y: 60, c: '#F1F3E4', fleck: '#8DB36B' }, sambar: { x: 160, y: 52, c: '#E0953A' }, tomato: { x: 220, y: 60, c: '#D8553E' }, podi: { x: 238, y: 206, c: '#8E2A1E', r: 15 } };
BSTAGE.dosa = {
  svg: () => `<svg viewBox="0 0 320 250" role="img" aria-label="" style="overflow:visible">
  <defs><radialGradient id="bpl" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#F6F8F5"/><stop offset=".6" stop-color="#DBE0DC"/><stop offset="1" stop-color="#C2C9C4"/></radialGradient>
  <linearGradient id="bdg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EBB85A"/><stop offset="1" stop-color="#C98F3C"/></linearGradient></defs>
  <ellipse cx="160" cy="135" rx="150" ry="102" fill="url(#bpl)" stroke="#B7BFB9" stroke-width="2"/><ellipse cx="160" cy="135" rx="132" ry="86" fill="none" stroke="rgba(31,58,43,.14)"/>
  <g id="b-sides">${Object.entries(B_SIDES).map(([k, s]) => `<g id="bs-${k}" data-k="${k}"><circle cx="${s.x}" cy="${s.y}" r="${(s.r || 22) + 3}" fill="#E8ECE8" stroke="#B7BFB9" stroke-width="1.5"/><circle class="in" cx="${s.x}" cy="${s.y}" r="${s.r || 22}" fill="${s.c}" style="transform-box:fill-box;transform-origin:center"/>${s.fleck ? `<circle cx="${s.x - 7}" cy="${s.y - 4}" r="2" fill="${s.fleck}"/><circle cx="${s.x + 6}" cy="${s.y + 5}" r="2" fill="${s.fleck}"/><circle cx="${s.x + 3}" cy="${s.y - 9}" r="1.6" fill="${s.fleck}"/>` : ''}</g>`).join('')}</g>
  <g transform="rotate(-8 160 136)"><g id="b-dosa" style="transform-box:fill-box;transform-origin:center">
    <g id="dz-roll"><rect x="48" y="108" width="224" height="56" rx="28" fill="url(#bdg)" stroke="#B9822F" stroke-width="1.5"/>
      <path d="M70 120 q60 -6 120 2 M80 138 q70 -6 150 2 M70 152 q70 -5 130 1" stroke="#B9822F" opacity=".45" fill="none" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="268" cy="136" rx="11" ry="27" fill="#C98F3C" stroke="#B9822F"/><ellipse id="dz-fillend" cx="270" cy="136" rx="7" ry="20" fill="#E5B53C"/><path id="dz-red" d="M262 124 q9 12 0 24" stroke="#B0332A" stroke-width="4" fill="none" stroke-linecap="round"/></g>
    <g id="dz-cone"><path d="M40 140 L276 80 Q292 76 292 94 L292 178 Q292 194 276 188 Z" fill="url(#bdg)" stroke="#B9822F" stroke-width="1.5" stroke-linejoin="round"/><path d="M70 138 L270 96 M80 148 L272 118 M92 156 L274 144" stroke="#B9822F" opacity=".4" stroke-width="2" fill="none" stroke-linecap="round"/></g>
    <g id="dz-disc"><circle cx="160" cy="135" r="88" fill="#DDA94E" stroke="#B9822F" stroke-width="1.5"/>${[[120,100],[160,92],[200,104],[100,135],[140,125],[182,130],[220,140],[118,165],[158,160],[198,170],[146,190],[176,188],[130,142],[204,118]].map(([x,y]) => `<circle cx="${x}" cy="${y}" r="${5 + (x + y) % 4}" fill="#F3DDB0" opacity=".8"/>`).join('')}</g>
    <g id="dz-set">${[[104,142],[160,124],[216,142]].map(([x,y]) => `<circle cx="${x}" cy="${y}" r="46" fill="#EBC47C" stroke="#C9923B" stroke-width="1.5"/>${[[-14,-10],[10,-16],[16,10],[-8,14],[0,0]].map(([a,b]) => `<circle cx="${x + a}" cy="${y + b}" r="3" fill="#C9923B" opacity=".6"/>`).join('')}`).join('')}</g>
  </g></g>
  <g id="b-tops">
    <g id="bt-cheese"><path d="M104 130 q6 -14 18 -4 q14 -6 12 10 q-8 12 -24 6z M150 138 q8 -12 22 -2 q12 -2 10 12 q-12 10 -28 0z M192 126 q8 -12 20 -2 q12 2 6 14 q-14 8 -24 -2z" fill="#F8E08A" stroke="#E5C45A"/></g>
    <g id="bt-paneer">${[[118,120],[152,142],[184,124],[206,146]].map(([x,y]) => `<rect x="${x}" y="${y}" width="13" height="13" rx="2" fill="#FBF4E3" stroke="#D9CFB2" transform="rotate(${x % 17} ${x + 6} ${y + 6})"/>`).join('')}</g>
    <g id="bt-palya">${[[108,138],[134,126],[158,142],[190,130],[214,142],[176,120]].map(([x,y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#E9C24A" stroke="#C99C27"/>`).join('')}</g>
    <g id="bt-onion">${[[124,128],[148,146],[170,124],[196,142],[214,126]].map(([x,y]) => `<path d="M${x} ${y} q8 -10 16 0" fill="none" stroke="#C99BCB" stroke-width="3.5" stroke-linecap="round"/>`).join('')}</g>
    <g id="bt-egg"><ellipse cx="166" cy="134" rx="30" ry="22" fill="#fff" stroke="#E5DFCF"/><circle cx="166" cy="134" r="10" fill="#F2A62C"/></g>
    <g id="bf-butter"><g transform="rotate(-8 150 126)"><rect x="132" y="116" width="28" height="16" rx="3" fill="#F7E27A" stroke="#D8B94A"/><rect x="135" y="119" width="12" height="3" rx="1.5" fill="#FFF6BF"/></g></g>
    <g id="bf-gheef"><ellipse cx="160" cy="134" rx="100" ry="20" fill="#FFE9A0" opacity=".5"/><path d="M110 128 q25 -10 55 -4" stroke="#fff" stroke-width="3" opacity=".7" fill="none" stroke-linecap="round"/></g>
  </g></svg>`,
  update(svg, sel, changed, first) {
    const $s = id => svg.querySelector('#' + id), anim = !first, type = sel.type;
    const shape = { plain: 'roll', masala: 'roll', mysore: 'roll', ghee: 'cone', rava: 'disc', set: 'set' }[type];
    ['roll', 'cone', 'disc', 'set'].forEach(s => { const g = $s('dz-' + s), on = s === shape; g.style.opacity = on ? 1 : 0; g.style.transition = 'opacity .35s'; });
    $s('dz-fillend').style.opacity = type === 'masala' || type === 'mysore' ? 1 : 0; $s('dz-red').style.opacity = type === 'mysore' ? 1 : 0;
    if (anim && changed === 'type') bAnim($s('b-dosa'), [{ transform: 'scale(.55,.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700 });
    if (first) bAnim($s('b-dosa'), [{ transform: 'scale(.55,.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 800 });
    ['cheese', 'paneer', 'palya', 'onion', 'egg'].forEach(k => bToggle($s('bt-' + k), sel.fill.includes(k), anim));
    bToggle($s('bf-butter'), sel.fat === 'butter', anim); bToggle($s('bf-gheef'), sel.fat === 'gheef', anim);
    Object.keys(B_SIDES).forEach(k => { const g = $s('bs-' + k), on = sel.side.includes(k), was = g.dataset.on === '1'; g.dataset.on = on ? '1' : '0'; g.style.opacity = on ? 1 : 0.0; g.style.transition = 'opacity .3s'; if (on && !was && anim) bAnim(g.querySelector('.in'), [{ transform: 'scale(.1)' }, { transform: 'none' }], { duration: 650 }); });
  }
};

/* ───────── SANDWICH ───────── */
const B_BREAD = { white: ['#D9B77A', '#F6E8C8'], brown: ['#8E5F36', '#C79A66'], multi: ['#9A6B3E', '#D2AA72'], sour: ['#B58A55', '#E8CFA0'] };
const B_XH = { cheese: 8, mayo: 7, jalapeno: 9, tomato: 9, lettuce: 11, onion: 8, olives: 8 };
function bBreadBot(sel) {
  const [cr, cm] = B_BREAD[sel.bread], tc = sel.style === 'toasted' ? '#A8672C' : cr;
  return `<rect x="62" y="-24" width="196" height="24" rx="10" fill="${tc}"/><rect x="68" y="-21" width="184" height="15" rx="7" fill="${cm}"/>`;
}
function bBreadTop(sel) {
  const [cr, cm] = B_BREAD[sel.bread], tc = sel.style === 'toasted' ? '#A8672C' : cr;
  return `<path d="M60 0 V-14 Q60 -38 110 -38 H210 Q260 -38 260 -14 V0 Z" fill="${tc}"/><path d="M68 -2 V-14 Q68 -31 112 -31 H208 Q252 -31 252 -14 V-2 Z" fill="${cm}" opacity=".0"/>`
    + (sel.bread === 'multi' ? [[100,-30],[130,-34],[165,-33],[198,-34],[226,-28],[84,-20],[240,-18]].map(([x,y]) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="1.6" fill="#F6E8C8" transform="rotate(${x % 40} ${x} ${y})"/>`).join('') : '')
    + (sel.style === 'grilled' ? `<g stroke="#5A3A1E" stroke-width="3.5" opacity=".55" stroke-linecap="round"><path d="M96 -34 l-8 20"/><path d="M130 -36 l-8 24"/><path d="M164 -36 l-8 24"/><path d="M198 -36 l-8 24"/><path d="M232 -34 l-8 20"/></g>` : '');
}
function bFillLayer(f) {
  const base = { vegg: '#7FB069', cheesecorn: '#F2C94C', paneer: '#F4E8C8', chicken: '#B77A4A', egg: '#F6EFD2', pbb: '#C9976A' }[f];
  let inner = `<rect x="66" y="-30" width="188" height="30" rx="7" fill="${base}"/>`;
  if (f === 'vegg') inner += `<path d="M70 -20 q24 -8 48 0 t48 0 t48 0 t20 -2 V-12 H70z" fill="#E7873A"/><path d="M70 -8 q24 -7 48 0 t48 0 t48 0 t20 -2 V0 H70z" fill="#C8453A" opacity=".9"/>`;
  if (f === 'cheesecorn') inner += [[84,-16],[108,-8],[132,-20],[156,-10],[180,-22],[204,-12],[228,-18],[96,-24],[170,-4],[218,-4]].map(([x,y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#FBE27A" stroke="#E0B53A"/>`).join('');
  if (f === 'paneer') inner += [[90,-14],[124,-18],[158,-12],[192,-18],[226,-14]].map(([x,y]) => `<rect x="${x - 10}" y="${y - 10}" width="20" height="20" rx="3" fill="#FBF4E3" stroke="#D9CFB2"/>`).join('') + `<path d="M76 -4 l6 -6 M150 -26 l6 5 M214 -6 l6 -6" stroke="#5E8A4C" stroke-width="3" stroke-linecap="round"/>`;
  if (f === 'chicken') inner += `<g stroke="#7A4A26" stroke-width="4" opacity=".6" stroke-linecap="round"><path d="M84 -22 l14 18"/><path d="M118 -24 l14 20"/><path d="M152 -24 l14 20"/><path d="M186 -24 l14 20"/><path d="M220 -22 l14 18"/></g>`;
  if (f === 'egg') inner += [[100,-15],[160,-15],[220,-15]].map(([x,y]) => `<ellipse cx="${x}" cy="${y}" rx="24" ry="11" fill="#fff" stroke="#E5DFCF"/><circle cx="${x}" cy="${y}" r="7" fill="#F2B632"/>`).join('');
  if (f === 'pbb') inner += [[92,-15],[128,-15],[164,-15],[200,-15],[234,-15]].map(([x,y]) => `<circle cx="${x}" cy="${y}" r="12" fill="#F4DD7A" stroke="#D9BC4A"/>`).join('');
  return inner;
}
function bExtraLayer(k) {
  switch (k) {
    case 'cheese': return `<path d="M62 0 V-8 H258 V0 L240 6 L222 0 L100 0 L80 6 Z" fill="#F6C945" stroke="#D9A82A"/>`;
    case 'mayo': return `<path d="M68 0 V-4 q16 -8 32 0 t32 0 t32 0 t32 0 t32 0 V0 Z" fill="#FFFDF4" stroke="#E5DFCF"/>`;
    case 'jalapeno': return [88,118,148,178,208,238].map((x, i) => `<circle cx="${x}" cy="${-5 - (i % 2)}" r="5.2" fill="#6FA34A" stroke="#4E7A33"/>`).join('');
    case 'tomato': return [92,132,172,212,244].map(x => `<ellipse cx="${x}" cy="-5" rx="19" ry="5.4" fill="#D9473A" stroke="#B2312A"/>`).join('');
    case 'lettuce': return `<path d="M62 0 q12 -14 24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 t24 0 V0 Z" fill="#8CC063" stroke="#5E9A3F"/>`;
    case 'onion': return [86,126,166,206,244].map(x => `<ellipse cx="${x}" cy="-5" rx="17" ry="5" fill="none" stroke="#C99BCB" stroke-width="3"/>`).join('');
    case 'olives': return [90,122,154,186,218,246].map(x => `<circle cx="${x}" cy="-5" r="5.4" fill="#3C3A2E"/><circle cx="${x}" cy="-5" r="1.8" fill="#9A9A7A"/>`).join('');
  }
  return '';
}
BSTAGE.sandwich = {
  svg: () => `<svg viewBox="0 64 320 172" role="img" aria-label="" style="overflow:visible">
  <ellipse cx="160" cy="214" rx="130" ry="13" fill="#DDE2DE" stroke="#B7BFB9"/><ellipse cx="160" cy="210" rx="128" ry="12" fill="#F1F4F1"/>
  <g id="b-layers"></g></svg>`,
  update(svg, sel, changed, first) {
    const host = svg.querySelector('#b-layers'), lay = svg._lay || (svg._lay = {}), anim = !first;
    const want = [['bot', bBreadBot(sel), 24], ['fill', bFillLayer(sel.filling), 30],
      ...bCfg('sandwich').groups.find(g => g.k === 'extra').opts.filter(o => sel.extra.includes(o.k)).map(o => ['x-' + o.k, bExtraLayer(o.k), B_XH[o.k]]), ['top', bBreadTop(sel), 38]];
    const keys = want.map(w => w[0]);
    Object.keys(lay).forEach(k => { if (!keys.includes(k)) { const g = lay[k]; delete lay[k]; if (anim && !bReduce() && g.animate) { g.firstChild.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-40px)' }], { duration: 260, easing: 'ease-out' }).onfinish = () => g.remove(); } else g.remove(); } });
    let y = 205, order = 0;
    want.forEach(([k, html, h]) => {
      let g = lay[k], isNew = false;
      if (!g) { g = svgEl('g', { 'data-l': k }); g.style.transition = 'transform .55s cubic-bezier(.16,1,.3,1)'; g.appendChild(svgEl('g', {})); lay[k] = g; host.appendChild(g); isNew = true; g.style.transform = `translateY(${y}px)`; }
      g.firstChild.innerHTML = html;
      g.style.transform = `translateY(${y}px)`;
      if (isNew && anim) bAnim(g.firstChild, [{ opacity: 0, transform: 'translateY(-90px)' }, { opacity: 1, transform: 'none' }], { duration: 640 });
      if (isNew && first) bAnim(g.firstChild, [{ opacity: 0, transform: 'translateY(-60px)' }, { opacity: 1, transform: 'none' }], { duration: 640, delay: order * 90, fill: 'backwards' });
      y -= (h - 2); order++;
    });
  }
};


/* ───────── PIZZA (TOCB) ───────── */
// Scattered places for up to five toppings: each topping gets its own ring of pieces so the picture changes as you pick.
const P_SPOTS = [[-48,-30],[-12,-54],[30,-40],[52,-6],[36,34],[2,52],[-36,40],[-56,8],[-20,-12],[16,10],[-8,24],[24,-18]];
const P_TOP = {
  zucchini: (x, y) => `<circle cx="${x}" cy="${y}" r="7" fill="#9CC26B" stroke="#5E8A3F" stroke-width="2"/><circle cx="${x}" cy="${y}" r="3" fill="#E9F1C8"/>`,
  spinach: (x, y) => `<path d="M${x - 7} ${y} q7 -10 14 0 q-7 8 -14 0z" fill="#3F7A3A"/>`,
  peppers: (x, y) => `<path d="M${x - 7} ${y + 3} q7 -12 14 0" fill="none" stroke="#E2563B" stroke-width="4" stroke-linecap="round"/>`,
  mushroom: (x, y) => `<path d="M${x - 7} ${y} q7 -11 14 0z" fill="#C9A98A" stroke="#8E6E52"/><rect x="${x - 2}" y="${y}" width="4" height="5" fill="#E8D8C4"/>`,
  onion: (x, y) => `<path d="M${x - 7} ${y} q7 -9 14 0" fill="none" stroke="#C99BCB" stroke-width="3" stroke-linecap="round"/>`,
  babycorn: (x, y) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="3.5" fill="#F2D05A" stroke="#C9A52A" transform="rotate(${(x * 7) % 90} ${x} ${y})"/>`,
  broccoli: (x, y) => `<circle cx="${x - 3}" cy="${y - 2}" r="4" fill="#4E8A3A"/><circle cx="${x + 3}" cy="${y - 2}" r="4" fill="#5E9A47"/><circle cx="${x}" cy="${y - 5}" r="4" fill="#4E8A3A"/>`,
  paneer: (x, y) => `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" rx="2" fill="#FBF4E3" stroke="#D9CFB2"/>`,
  tofu: (x, y) => `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" rx="1" fill="#F1E3B8" stroke="#C9B37A"/>`,
  jalapeno: (x, y) => `<circle cx="${x}" cy="${y}" r="5" fill="#6FA34A" stroke="#4E7A33"/><circle cx="${x}" cy="${y}" r="1.6" fill="#DDEBC2"/>`,
  olives: (x, y) => `<circle cx="${x}" cy="${y}" r="5" fill="#3C3A2E"/><circle cx="${x}" cy="${y}" r="1.8" fill="#9A9A7A"/>`,
  corn: (x, y) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#FBE27A" stroke="#E0B53A"/><circle cx="${x + 6}" cy="${y + 3}" r="3.4" fill="#FBE27A" stroke="#E0B53A"/>`,
};
BSTAGE.pizza = {
  svg: () => `<svg viewBox="0 0 320 250" role="img" aria-label="" style="overflow:visible">
  <defs><radialGradient id="bpz" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#E9BE72"/><stop offset="1" stop-color="#C98F3C"/></radialGradient>
  <clipPath id="bpzl"><rect x="0" y="0" width="160" height="250"/></clipPath><clipPath id="bpzr"><rect x="160" y="0" width="160" height="250"/></clipPath></defs>
  <ellipse cx="160" cy="132" rx="146" ry="104" fill="#8E6A45"/><ellipse cx="160" cy="128" rx="146" ry="104" fill="#B88A5A"/>
  <g id="pz-base" style="transform-box:fill-box;transform-origin:center"><circle cx="160" cy="128" r="96" fill="url(#bpz)" stroke="#A8732E" stroke-width="2"/>
    <g id="pz-grain">${[[118,70],[204,82],[92,140],[226,160],[150,212],[188,48]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="1.6" fill="#8E5F36" opacity=".55"/>`).join('')}</g>
    <circle id="pz-red" cx="160" cy="128" r="82" fill="#C8453A"/>
    <circle id="pz-green" cx="160" cy="128" r="82" fill="#5E8A3F"/>
    <g id="pz-half"><circle cx="160" cy="128" r="82" fill="#C8453A" clip-path="url(#bpzl)"/><circle cx="160" cy="128" r="82" fill="#5E8A3F" clip-path="url(#bpzr)"/></g>
    <g fill="#F8E7A8" opacity=".85">${[[130,100],[186,96],[120,150],[170,140],[200,170],[146,182],[204,120]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="15" ry="10"/>`).join('')}</g>
  </g>
  <g id="pz-tops"></g></svg>`,
  update(svg, sel, changed, first) {
    const $s = id => svg.querySelector('#' + id), anim = !first;
    $s('pz-grain').style.opacity = sel.crust === 'wheat' ? 1 : 0;
    $s('pz-base').querySelector('circle').setAttribute('r', sel.crust === 'sour' ? 100 : 96);
    $s('pz-red').style.opacity = sel.sauce === 'marinara' ? 1 : 0; $s('pz-green').style.opacity = sel.sauce === 'pesto' ? 1 : 0; $s('pz-half').style.opacity = sel.sauce === 'half' ? 1 : 0;
    if (first || (anim && changed === 'crust')) bAnim($s('pz-base'), [{ transform: 'scale(.6) rotate(-30deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700 });
    const host = $s('pz-tops'), have = new Set([...host.children].map(g => g.dataset.k));
    host.querySelectorAll('g[data-k]').forEach(g => { if (!sel.top.includes(g.dataset.k)) g.remove(); });
    sel.top.forEach((k, i) => {
      if (have.has(k) || !P_TOP[k]) return;
      const g = svgEl('g', { 'data-k': k }, P_SPOTS.filter((_, j) => j % 5 === i % 5 || j % 6 === (i + 2) % 6).map(([dx, dy]) => P_TOP[k](160 + dx + (i * 5) % 11, 128 + dy + (i * 3) % 9)).join(''));
      host.appendChild(g);
      if (anim) bAnim(g, [{ opacity: 0, transform: 'translateY(-26px)' }, { opacity: 1, transform: 'none' }], { duration: 520 });
    });
  }
};

/* ───────── PARATHA (TOCB) ───────── */
const R_FILL = { paneer: '#FBF4E3', potato: '#E9C24A', gobi: '#F3EDDA', methi: '#5E8A3F', onion: '#C99BCB' };
BSTAGE.paratha = {
  svg: () => `<svg viewBox="0 0 320 250" role="img" aria-label="" style="overflow:visible">
  <ellipse cx="160" cy="135" rx="150" ry="102" fill="#E3E8E4" stroke="#B7BFB9" stroke-width="2"/><ellipse cx="160" cy="135" rx="132" ry="86" fill="none" stroke="rgba(31,58,43,.14)"/>
  <g><circle cx="262" cy="66" r="25" fill="#E8ECE8" stroke="#B7BFB9"/><circle cx="262" cy="66" r="21" fill="#FBFAF4"/><circle cx="66" cy="70" r="20" fill="#E8ECE8" stroke="#B7BFB9"/><circle cx="66" cy="70" r="16" fill="#B0402F"/></g>
  <g id="pr-bread" style="transform-box:fill-box;transform-origin:center"><ellipse cx="158" cy="142" rx="92" ry="70" fill="#E7C383" stroke="#C99A55" stroke-width="2"/>
    ${[[118,112],[176,104],[204,150],[132,170],[164,140],[110,148],[190,178],[150,190]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="${6 + (x % 5)}" ry="${4 + (y % 3)}" fill="#A8732E" opacity=".55"/>`).join('')}
    <g id="pr-fill">${[[140,124],[178,130],[150,160],[188,158],[124,146]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" opacity=".85"/>`).join('')}</g>
    <g transform="rotate(-8 166 128)"><rect x="150" y="118" width="30" height="18" rx="3" fill="#F7E27A" stroke="#D8B94A"/><rect x="153" y="121" width="13" height="3" rx="1.5" fill="#FFF6BF"/></g></g></svg>`,
  update(svg, sel, changed, first) {
    const $s = id => svg.querySelector('#' + id);
    $s('pr-fill').querySelectorAll('circle').forEach(c => c.setAttribute('fill', R_FILL[sel.fill] || '#E9C24A'));
    if (first || changed === 'fill') bAnim($s('pr-bread'), [{ transform: 'scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 640 });
  }
};

/* ───────── COFFEE (TOCB) ───────── */
const BR_LIQ = { espresso: '#3B2416', americano: '#4A2C1A', cappuccino: '#B98A5E', latte: '#C9A27A', flatwhite: '#B48558', cortado: '#9C6B44', spanish: '#C99A66', mocha: '#7A4A2E',
  icedamericano: '#4A2C1A', icedlatte: '#C9A27A', icedmocha: '#7A4A2E', coldcoffee: '#B98A5E' };
const BR_FOAM = { cow: '#FBF4E6', oat: '#F1E3C6', almond: '#F6EBD8' };
const BR_SYR = { caramel: '#C67A1E', vanilla: '#F3E2A9', hazelnut: '#8A5A33' };
const brIced = k => /^iced|^cold/.test(k), brMilky = k => !['espresso', 'americano', 'icedamericano'].includes(k);
BSTAGE.brew = {
  svg: () => `<svg viewBox="0 0 320 250" role="img" aria-label="" style="overflow:visible">
  <defs><clipPath id="br-glass"><path d="M118 40 h84 l-10 178 h-64 z"/></clipPath><clipPath id="br-cup"><path d="M96 92 h128 q-6 74 -64 78 q-58 -4 -64 -78z"/></clipPath></defs>
  <g id="br-hot"><ellipse cx="160" cy="196" rx="112" ry="22" fill="#E3E8E4" stroke="#B7BFB9"/><ellipse cx="160" cy="192" rx="84" ry="14" fill="#F4F6F3"/>
    <path d="M224 112 q34 4 30 30 q-4 22 -36 18" fill="none" stroke="#E8ECE8" stroke-width="11"/><path d="M96 92 h128 q-6 74 -64 78 q-58 -4 -64 -78z" fill="#FBFAF4" stroke="#CFD6D0" stroke-width="2"/>
    <g clip-path="url(#br-cup)"><rect id="br-hliq" x="90" y="96" width="140" height="80" fill="#B98A5E" style="transition:fill .5s"/><ellipse id="br-hfoam" cx="160" cy="98" rx="62" ry="10" fill="#FBF4E6" style="transition:fill .5s,opacity .4s"/></g>
    <path id="br-art" d="M160 113 c-12 -14 -30 -2 -18 10 l18 14 l18 -14 c12 -12 -6 -24 -18 -10z" fill="#B98A5E" opacity=".75" style="transition:opacity .4s"/>
    <g id="br-steam" fill="none" stroke="rgba(31,58,43,.25)" stroke-width="3" stroke-linecap="round"><path d="M140 70 q-8 -12 0 -24 q8 -12 0 -24"/><path d="M162 66 q-8 -12 0 -24 q8 -12 0 -24"/><path d="M184 70 q-8 -12 0 -24 q8 -12 0 -24"/></g></g>
  <g id="br-cold"><ellipse cx="160" cy="222" rx="70" ry="10" fill="rgba(31,58,43,.12)"/>
    <g clip-path="url(#br-glass)"><rect id="br-cliq" x="110" y="84" width="100" height="140" fill="#C9A27A" style="transition:fill .5s"/><rect id="br-cfoam" x="110" y="74" width="100" height="16" fill="#FBF4E6" style="transition:fill .5s,opacity .4s"/>
      <g fill="rgba(255,255,255,.55)" stroke="rgba(255,255,255,.9)"><rect x="128" y="96" width="24" height="22" rx="4" transform="rotate(-12 140 107)"/><rect x="164" y="110" width="24" height="22" rx="4" transform="rotate(14 176 121)"/><rect x="138" y="134" width="22" height="20" rx="4" transform="rotate(6 149 144)"/></g></g>
    <path d="M118 40 h84 l-10 178 h-64 z" fill="rgba(255,255,255,.18)" stroke="#AEB8B1" stroke-width="2"/><rect x="176" y="10" width="7" height="120" rx="3" fill="#2F7A3A" transform="rotate(12 180 70)"/></g>
  <path id="br-syr" d="" fill="none" stroke-width="5" stroke-linecap="round" opacity="0" style="transition:opacity .4s"/>
  <g id="br-sweet"></g></svg>`,
  update(svg, sel, changed, first) {
    const $s = id => svg.querySelector('#' + id), iced = brIced(sel.drink), milky = brMilky(sel.drink);
    $s('br-hot').style.display = iced ? 'none' : ''; $s('br-cold').style.display = iced ? '' : 'none';
    const liq = BR_LIQ[sel.drink] || '#B98A5E', foam = BR_FOAM[sel.milk] || BR_FOAM.cow;
    $s('br-hliq').setAttribute('fill', liq); $s('br-cliq').setAttribute('fill', liq);
    $s('br-hfoam').setAttribute('fill', milky ? foam : '#6B4128'); $s('br-cfoam').setAttribute('fill', foam); $s('br-cfoam').style.opacity = milky ? 1 : 0;
    $s('br-art').style.opacity = milky && !iced && sel.drink !== 'cortado' ? .75 : 0;
    const syr = $s('br-syr'); syr.style.opacity = sel.syrup !== 'none' ? 1 : 0; syr.setAttribute('stroke', BR_SYR[sel.syrup] || '#C67A1E');
    syr.setAttribute('d', iced ? 'M124 86 q12 10 24 0 t24 0 t24 0' : 'M112 100 q12 8 24 0 t24 0 t24 0 t24 0');
    const sw = $s('br-sweet'); sw.innerHTML = sel.sweet === 'none' ? '' : sel.sweet === 'jaggery' ? '<path d="M234 186 l14 -8 l12 6 l-2 12 l-16 4z" fill="#A8692A" stroke="#7E4C1C"/>' : `<rect x="236" y="180" width="14" height="14" rx="2" fill="${sel.sweet === 'brown' ? '#B9844A' : '#FFFFFF'}" stroke="#C9C2B4"/><rect x="252" y="184" width="12" height="12" rx="2" fill="${sel.sweet === 'brown' ? '#B9844A' : '#FFFFFF'}" stroke="#C9C2B4"/>`;
    if (first || changed === 'drink') bAnim($s(iced ? 'br-cold' : 'br-hot'), [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 480 });
  }
};

/* ───────── TEAPOT (TOCB) ───────── */
const TP_COL = { green: '#A9B84E', lemon: '#E7D45E', jasmine: '#DCCB8C', mint: '#93C48C', honeylemon: '#E2B44C', kahwa: '#D08C3A', hibiscus: '#B7243C', bluepea: '#3552B5', chamomile: '#EAC66A', lavender: '#9C84C8', moringa: '#6F9140' };
const TP_BIT = { mint: '#4E8A3A', green: '#6E8F3A', moringa: '#4E7A2E', jasmine: '#FFFFFF', chamomile: '#FFFFFF', lavender: '#7B5FAF', hibiscus: '#7A1A2A', bluepea: '#1E2F7A', lemon: '#F4E27A', honeylemon: '#F4E27A', kahwa: '#E9A84A' };
BSTAGE.teapot = {
  svg: () => `<svg viewBox="0 0 320 250" role="img" aria-label="" style="overflow:visible">
  <defs><clipPath id="tp-body"><path d="M98 104 q-6 -26 26 -30 h72 q32 4 26 30 q8 70 -62 86 q-70 -16 -62 -86z"/></clipPath></defs>
  <ellipse cx="160" cy="214" rx="120" ry="16" fill="rgba(31,58,43,.12)"/>
  <path d="M222 112 q38 -6 44 -40" fill="none" stroke="#B9C3BC" stroke-width="8" stroke-linecap="round"/><path d="M96 116 q-34 6 -30 34 q4 24 34 18" fill="none" stroke="#B9C3BC" stroke-width="9"/>
  <g clip-path="url(#tp-body)"><rect id="tp-liq" x="90" y="100" width="140" height="100" fill="#3552B5" style="transition:fill 1.1s ease"/><g id="tp-bits"></g>
    <rect x="90" y="96" width="140" height="8" fill="rgba(255,255,255,.35)"/></g>
  <path d="M98 104 q-6 -26 26 -30 h72 q32 4 26 30 q8 70 -62 86 q-70 -16 -62 -86z" fill="rgba(255,255,255,.14)" stroke="#AEB8B1" stroke-width="2.5"/>
  <path d="M126 74 q34 -16 68 0" fill="#E3E8E4" stroke="#AEB8B1" stroke-width="2"/><circle cx="160" cy="62" r="7" fill="#E3E8E4" stroke="#AEB8B1" stroke-width="2"/>
  <path d="M112 118 q-2 30 14 52" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="5" stroke-linecap="round"/>
  <g transform="translate(238 172)"><ellipse cx="0" cy="22" rx="30" ry="7" fill="#E3E8E4" stroke="#B7BFB9"/><path d="M-22 0 h44 l-6 22 h-32z" fill="rgba(255,255,255,.25)" stroke="#AEB8B1" stroke-width="2"/><rect id="tp-cup" x="-19" y="4" width="38" height="16" fill="#3552B5" style="transition:fill 1.1s ease" opacity=".9"/></g>
  <g id="tp-sweet"></g></svg>`,
  update(svg, sel, changed, first) {
    const $s = id => svg.querySelector('#' + id), col = TP_COL[sel.tea] || '#A9B84E';
    $s('tp-liq').setAttribute('fill', col); $s('tp-cup').setAttribute('fill', col);
    if (first || changed === 'tea') {
      const host = $s('tp-bits'); host.innerHTML = '';
      for (let i = 0; i < 9; i++) {
        const x = 116 + (i * 37) % 92, y = 120 + (i * 23) % 60, r = (i * 47) % 180, c = TP_BIT[sel.tea] || '#6E8F3A';
        const g = svgEl('g', {}, /jasmine|chamomile/.test(sel.tea) ? `<circle cx="${x}" cy="${y}" r="5" fill="${c}" opacity=".9"/><circle cx="${x}" cy="${y}" r="2" fill="#F2C94C"/>` : /lemon/.test(sel.tea) ? `<circle cx="${x}" cy="${y}" r="9" fill="${c}" stroke="#E0B53A" stroke-width="2" opacity=".85"/>` : `<ellipse cx="${x}" cy="${y}" rx="8" ry="3.5" fill="${c}" opacity=".8" transform="rotate(${r} ${x} ${y})"/>`);
        host.appendChild(g); bAnim(g, [{ transform: 'translateY(-60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600 + i * 70 });
      }
    }
    $s('tp-sweet').innerHTML = sel.sweet === 'honey' ? '<g transform="translate(52 196)"><rect x="-4" y="-40" width="6" height="40" rx="3" fill="#B9822F"/><ellipse cx="-1" cy="-42" rx="10" ry="8" fill="#E8B23A" stroke="#B9822F"/></g>' : sel.sweet === 'jaggery' ? '<path d="M40 196 l14 -10 l14 6 l-2 12 l-18 4z" fill="#A8692A" stroke="#7E4C1C"/>' : '';
  }
};

/* ───────── SMOOTHIE BOWL (TOCB) ───────── */
const SB_COL = { dragon: '#D6377A', cacao: '#5A3726', avo: '#8DB35A', gutglow: '#F0A24A', protein: '#C9A27A', detox: '#C8DCA0' };
const SB_TOP = {
  granola: (x, y) => `<rect x="${x - 5}" y="${y - 4}" width="10" height="8" rx="3" fill="#C98F4A" stroke="#9C6A2E" transform="rotate(${x % 40} ${x} ${y})"/>`,
  banana: (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="#FBEFB6" stroke="#E5D27A"/><circle cx="${x}" cy="${y}" r="2" fill="#C9B56A"/>`,
  fruit: (x, y) => `<path d="M${x} ${y - 8} q8 6 0 16 q-8 -10 0 -16z" fill="#E2563B"/><circle cx="${x + 2}" cy="${y}" r="1" fill="#FBE27A"/>`,
  chia: (x, y) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#2E2A26"/><circle cx="${x + 5}" cy="${y + 3}" r="1.6" fill="#55504A"/><circle cx="${x - 4}" cy="${y + 4}" r="1.6" fill="#2E2A26"/>`,
  flax: (x, y) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="1.6" fill="#8A5A2E" transform="rotate(${x % 90} ${x} ${y})"/><ellipse cx="${x + 5}" cy="${y + 2}" rx="3" ry="1.6" fill="#A8743E"/>`,
  pumpkin: (x, y) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="2.6" fill="#6FA34A" transform="rotate(${x % 70} ${x} ${y})"/>`,
  nibs: (x, y) => `<path d="M${x - 4} ${y} l4 -4 l4 3 l-3 4z" fill="#4A2A1A"/>`,
  coconut: (x, y) => `<path d="M${x - 6} ${y} q6 -6 12 0" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>`,
  almonds: (x, y) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="3.4" fill="#C98F5A" stroke="#9C6A3A" transform="rotate(${x % 60} ${x} ${y})"/>`,
  pbutter: (x, y) => `<path d="M${x - 10} ${y} q5 -6 10 0 t10 0" fill="none" stroke="#B9822F" stroke-width="4" stroke-linecap="round"/>`,
};
BSTAGE.bowl = {
  svg: () => `<svg viewBox="0 0 320 250" role="img" aria-label="" style="overflow:visible">
  <ellipse cx="160" cy="138" rx="138" ry="98" fill="#8E6A45"/><ellipse cx="160" cy="132" rx="134" ry="94" fill="#B88A5A"/><ellipse cx="160" cy="128" rx="118" ry="80" fill="#9C7046"/>
  <ellipse id="sb-base" cx="160" cy="126" rx="110" ry="74" fill="#D6377A" style="transition:fill .8s ease"/>
  <g id="sb-tops"></g><g id="sb-sweet"></g></svg>`,
  update(svg, sel, changed, first) {
    const $s = id => svg.querySelector('#' + id);
    $s('sb-base').setAttribute('fill', SB_COL[sel.base] || '#D6377A');
    const host = $s('sb-tops'), n = sel.top.length;
    if (first || changed === 'top' || changed === 'base') {
      host.innerHTML = '';
      sel.top.forEach((k, i) => {      // each topping is a diagonal stripe across the bowl, acai-bowl style
        const pts = []; const off = (i - (n - 1) / 2) * 38;
        for (let j = 0; j < 9; j++) { const t = j / 8; const x = 76 + t * 168 + off * .25, y = 84 + t * 84 + off; if (((x - 160) / 110) ** 2 + ((y - 126) / 74) ** 2 < .82) pts.push([x + (j % 2) * 6, y]); }
        const g = svgEl('g', { 'data-k': k }, pts.map(([x, y]) => SB_TOP[k] ? SB_TOP[k](Math.round(x), Math.round(y)) : '').join(''));
        host.appendChild(g); if (!first) bAnim(g, [{ opacity: 0, transform: 'translateY(-22px)' }, { opacity: 1, transform: 'none' }], { duration: 420 + i * 90 });
      });
    }
    $s('sb-sweet').innerHTML = sel.sweet === 'honey' ? '<path d="M96 96 q30 30 64 4 t64 20" fill="none" stroke="#E8B23A" stroke-width="4" stroke-linecap="round" opacity=".85"/>' : sel.sweet === 'dates' ? '<path d="M100 150 q30 -20 60 0 t60 -6" fill="none" stroke="#6B3A1E" stroke-width="4" stroke-linecap="round" opacity=".8"/>' : '';
  }
};

/* ───────── EGGS YOUR WAY (TOCB) ───────── */
const EG_DRAW = {
  scrambled: () => [[130, 120], [168, 108], [190, 140], [148, 150], [116, 146], [176, 160]].map(([x, y]) => `<path d="M${x - 18} ${y} q6 -16 20 -10 q16 -6 18 10 q-4 14 -20 12 q-16 4 -18 -12z" fill="#F7D774" stroke="#E2B53E"/>`).join('') + '<g fill="#5E8A3F">' + [[140, 118], [176, 136], [128, 150]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2"/>`).join('') + '</g>',
  fried: () => [[128, 128], [192, 128]].map(([x, y]) => `<path d="M${x - 34} ${y} q-4 -30 26 -32 q30 -6 38 20 q12 26 -18 36 q-36 10 -46 -24z" fill="#FFFFFF" stroke="#E6E2D6"/><circle cx="${x}" cy="${y - 2}" r="14" fill="#F4B53A"/><circle cx="${x - 4}" cy="${y - 6}" r="4" fill="#FCD877"/>`).join(''),
  poached: () => [[132, 128], [190, 128]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="30" ry="24" fill="#FFFDF6" stroke="#E6E2D6"/><ellipse cx="${x}" cy="${y - 4}" rx="18" ry="13" fill="#FBE5B0" opacity=".85"/>`).join('') + '<path d="M120 124 q12 8 26 0 M178 124 q12 8 26 0" fill="none" stroke="#C9452E" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round"/>',
  boiled: () => [[118, 128], [164, 128], [210, 128]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="20" ry="26" fill="#FFFFFF" stroke="#E6E2D6"/><circle cx="${x}" cy="${y + 2}" r="11" fill="#F2B83E"/>`).join(''),
  omelette: (fill) => `<path d="M88 132 q72 -78 144 0 q-72 30 -144 0z" fill="#F4CC5E" stroke="#DDA93A" stroke-width="2"/><path d="M96 132 q64 18 128 0" fill="none" stroke="#DDA93A" stroke-width="2"/>` + fill,
};
const EG_FILL = {
  masala: '<g>' + [[130, 112], [160, 100], [190, 112], [146, 122], [178, 122]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 3 : 2.4}" fill="${i % 2 ? '#C9452E' : '#4E8A3A'}"/>`).join('') + '</g>',
  spanish: '<g>' + [[132, 112], [170, 104], [196, 116], [150, 122]].map(([x, y]) => `<rect x="${x - 6}" y="${y - 4}" width="12" height="8" rx="2" fill="#E9D7A8" stroke="#C9B37A"/>`).join('') + '</g>',
  mushroom: '<g>' + [[134, 112], [166, 104], [192, 116]].map(([x, y]) => `<path d="M${x - 8} ${y} q8 -12 16 0z" fill="#C9A98A" stroke="#8E6E52"/>`).join('') + '<path d="M146 122 q10 -6 20 0" fill="none" stroke="#E2563B" stroke-width="3"/></g>',
};
BSTAGE.eggs = {
  svg: () => `<svg viewBox="0 0 320 250" role="img" aria-label="" style="overflow:visible">
  <ellipse cx="160" cy="136" rx="150" ry="102" fill="#E3E8E4" stroke="#B7BFB9" stroke-width="2"/><ellipse cx="160" cy="136" rx="128" ry="84" fill="none" stroke="rgba(31,58,43,.14)"/>
  <g id="eg-bread"><path d="M222 176 q-6 -26 18 -30 h30 q22 4 16 30 l-6 36 h-52z" fill="#D9A55B" stroke="#B9822F" stroke-width="2" transform="rotate(-10 254 190)"/><rect x="232" y="168" width="18" height="10" rx="2" fill="#F7E27A" transform="rotate(-10 241 173)"/></g>
  <g id="eg-main" style="transform-box:fill-box;transform-origin:center"></g><g id="eg-add"></g></svg>`,
  update(svg, sel, changed, first) {
    const $s = id => svg.querySelector('#' + id), st = sel.style;
    $s('eg-main').innerHTML = EG_FILL[st] ? EG_DRAW.omelette(EG_FILL[st]) : (EG_DRAW[st] || EG_DRAW.scrambled)();
    $s('eg-bread').style.display = sel.side === 'bread' ? '' : 'none';
    $s('eg-add').innerHTML = (sel.add.includes('egg') ? '<g transform="translate(70 196)"><ellipse rx="16" ry="20" fill="#FFFFFF" stroke="#E6E2D6"/><circle cy="2" r="9" fill="#F2B83E"/></g>' : '') +
      (sel.add.includes('cheese') ? '<g fill="#F6D86A" stroke="#D9B53A">' + [[130, 96], [174, 92], [196, 110], [150, 150]].map(([x, y]) => `<path d="M${x} ${y} l8 -5 l6 9z"/>`).join('') + '</g>' : '');
    if (first || changed === 'style') bAnim($s('eg-main'), [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520 });
  }
};
Object.assign(B_MINI, {
  brew: '<svg class="tmini" viewBox="0 0 34 34" aria-hidden="true"><ellipse cx="17" cy="27" rx="14" ry="4" fill="#E3E8E4"/><path d="M7 12 h20 q-1 12 -10 13 q-9 -1 -10 -13z" fill="#FBFAF4" stroke="#CFD6D0"/><ellipse cx="17" cy="12.5" rx="9.5" ry="2" fill="#C9A27A"/><path d="M14 14 c-2 -2 -5 0 -3 2 l6 3 l-3 -5z" fill="#FBF4E6"/></svg>',
  teapot: '<svg class="tmini" viewBox="0 0 34 34" aria-hidden="true"><path d="M8 15 q-1 -5 5 -5 h8 q6 0 5 5 q1 11 -9 13 q-10 -2 -9 -13z" fill="#3552B5" stroke="#AEB8B1"/><path d="M26 15 q5 -1 6 -6" stroke="#B9C3BC" stroke-width="2" fill="none"/><circle cx="17" cy="8" r="2" fill="#E3E8E4"/></svg>',
  bowl: '<svg class="tmini" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="#B88A5A"/><circle cx="17" cy="17" r="12" fill="#D6377A"/><path d="M8 12 l18 10" stroke="#C98F4A" stroke-width="3"/><circle cx="13" cy="20" r="2.6" fill="#FBEFB6"/><circle cx="21" cy="12" r="2.4" fill="#FBEFB6"/></svg>',
  eggs: '<svg class="tmini" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="#E3E8E4" stroke="#B7BFB9"/><path d="M6 17 q0 -9 10 -9 q11 -1 12 8 q1 9 -10 10 q-12 1 -12 -9z" fill="#FFFFFF" stroke="#E6E2D6"/><circle cx="16" cy="16" r="5" fill="#F4B53A"/></svg>',
});

/* ───────── BOWLS (TOCB): Buddha bowl and breakfast bowl ───────── */
// Diet passport inside a builder: options the guest's diet rules out are marked, and the hint says what the bowl contains.
function bFit(x) {
  const d = (typeof state !== 'undefined' && state.diet) || {}, al = x.al || [], no = [];
  if ((d.vegan) && (x.vg === false || x.veg === false)) no.push(t('not vegan'));
  else if (d.eggFree && x.veg === false) no.push(t('egg'));
  if (!d.vegan && d.dairyFree && al.includes('dairy')) no.push(t('dairy'));
  if (d.glutenFree && al.includes('gluten')) no.push(t('gluten'));
  if (d.nutFree && al.includes('nuts')) no.push(t('nuts / sesame / soy'));
  return no;
}
function bFitSummary(key) {
  const B = bCfg(key), sel = bGet(key), no = new Set();
  B.groups.forEach(g => [].concat(sel[g.k]).forEach(k => { const x = g.opts.find(o => o.k === k); if (x) bFit(x).forEach(n => no.add(bName(x) + ' (' + n + ')')); }));
  return [...no];
}

const BU_BASE = { quinoa: ['#E9DCC0', '#D8C49A'], greens: ['#7FB069', '#5E9450'], millet: ['#F1D98A', '#DDBF62'], rice: ['#C9A97E', '#B08F66'] };
const BU_ITEM = {   // each topping drawn as a little heap in its own wedge of the bowl
  chickpea: (x, y) => [[0, 0], [9, 3], [-8, 5], [3, 10], [-3, -8], [8, -7]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="5" fill="#D9A55B" stroke="#B9822F"/>`).join(''),
  tofu: (x, y) => [[0, 0], [14, 4], [-12, 6], [2, 14]].map(([a, b]) => `<rect x="${x + a - 7}" y="${y + b - 7}" width="14" height="14" rx="2" fill="#F5EBD0" stroke="#C9A44A"/><path d="M${x + a - 6} ${y + b} h12" stroke="#B9822F" stroke-width="1.5"/>`).join(''),
  paneer: (x, y) => [[0, 0], [14, 4], [-12, 6], [2, 14]].map(([a, b]) => `<rect x="${x + a - 7}" y="${y + b - 7}" width="14" height="14" rx="2" fill="#FFF7E6" stroke="#E07B39" stroke-width="2"/>`).join(''),
  falafel: (x, y) => [[0, 0], [16, 6], [-14, 8]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="9" fill="#8A5A2E" stroke="#6B4220"/><circle cx="${x + a - 3}" cy="${y + b - 3}" r="2" fill="#5E8A3F"/>`).join(''),
  sprouts: (x, y) => [[0, 0], [8, 4], [-8, 6], [4, 11], [-4, -6], [10, -6]].map(([a, b]) => `<ellipse cx="${x + a}" cy="${y + b}" rx="4" ry="3" fill="#8DBF5A"/><path d="M${x + a} ${y + b} q5 4 8 -1" stroke="#F4F0D8" stroke-width="2" fill="none"/>`).join(''),
  egg: (x, y) => `<ellipse cx="${x}" cy="${y}" rx="15" ry="12" fill="#FFFFFF" stroke="#E6E2D6"/><circle cx="${x}" cy="${y}" r="7" fill="#F2B83E"/>`,
  pumpkin: (x, y) => [[0, 0], [12, 5], [-12, 6], [2, 13]].map(([a, b]) => `<path d="M${x + a - 8} ${y + b} q8 -10 16 0 z" fill="#F08A24" stroke="#C96A10"/>`).join(''),
  beet: (x, y) => [[0, 0], [11, 6], [-10, 7], [2, 13]].map(([a, b]) => `<rect x="${x + a - 5}" y="${y + b - 5}" width="10" height="10" rx="2" fill="#8E1F4A"/>`).join(''),
  cucumber: (x, y) => [[0, 0], [13, 5], [-12, 6], [1, 13]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="7" fill="#CFE7B0" stroke="#4E8A3A" stroke-width="2"/>`).join(''),
  tomato: (x, y) => [[0, 0], [12, 6], [-11, 6], [1, 13]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="6" fill="#E2453A"/><circle cx="${x + a + 2}" cy="${y + b - 2}" r="1.6" fill="#FFB3A8"/>`).join(''),
  carrot: (x, y) => `<path d="M${x - 16} ${y} q8 -12 16 0 t16 0" fill="none" stroke="#F08A24" stroke-width="5" stroke-linecap="round"/><path d="M${x - 14} ${y + 10} q8 -10 16 0 t14 0" fill="none" stroke="#F6A54A" stroke-width="5" stroke-linecap="round"/>`,
  avocado: (x, y) => [[0, 0], [12, 6]].map(([a, b]) => `<path d="M${x + a - 6} ${y + b - 10} q14 4 10 18 q-10 4 -14 -6 z" fill="#B9D77A" stroke="#4E6B2A" stroke-width="2"/>`).join(''),
  corn: (x, y) => [[0, 0], [7, 3], [-7, 4], [3, 9], [-3, -6], [9, -5], [-9, -3]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="3.4" fill="#F6CF3A"/>`).join(''),
  broccoli: (x, y) => [[0, 0], [15, 6], [-13, 7]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b - 3}" r="7" fill="#3F7A3A"/><circle cx="${x + a - 5}" cy="${y + b}" r="5" fill="#4E8A3A"/><circle cx="${x + a + 5}" cy="${y + b}" r="5" fill="#4E8A3A"/>`).join(''),
  cabbage: (x, y) => `<path d="M${x - 16} ${y} q16 -12 32 0 M${x - 14} ${y + 7} q14 -10 28 0 M${x - 12} ${y + 14} q12 -8 24 0" fill="none" stroke="#7B3F8E" stroke-width="3.5" stroke-linecap="round"/>`,
};
const BU_DRESS = { tahini: '#EADBB8', herb: '#C6D98A', peanut: '#C98F4A', miso: '#D9A55B', hummus: '#E8D2A6', curd: '#F7F4EC' };
BSTAGE.buddha = {
  svg: () => `<svg viewBox="0 0 320 250" role="img" aria-label="" style="overflow:visible">
  <ellipse cx="160" cy="132" rx="148" ry="104" fill="#2F4A3A"/><ellipse cx="160" cy="126" rx="142" ry="98" fill="#E9E3D2"/><ellipse cx="160" cy="124" rx="126" ry="84" fill="#F7F3E8"/>
  <ellipse id="bu-base" cx="160" cy="126" rx="116" ry="76" fill="#E9DCC0" style="transition:fill .7s ease"/><g id="bu-grain"></g>
  <g id="bu-items"></g><g id="bu-dress"></g><g id="bu-crunch"></g></svg>`,
  update(svg, sel, changed, first) {
    const $s = id => svg.querySelector('#' + id), [c1, c2] = BU_BASE[sel.base] || BU_BASE.quinoa;
    $s('bu-base').setAttribute('fill', c1);
    if (first || changed === 'base') {
      let g = ''; for (let i = 0; i < 70; i++) { const a = i * 2.39996, r = Math.sqrt(i / 70) * 70; g += sel.base === 'greens' ? `<path d="M${160 + Math.cos(a) * r * 1.5} ${126 + Math.sin(a) * r} q6 -8 12 0 q-6 6 -12 0z" fill="${i % 2 ? c2 : '#9CC67E'}"/>` : `<circle cx="${(160 + Math.cos(a) * r * 1.5).toFixed(1)}" cy="${(126 + Math.sin(a) * r).toFixed(1)}" r="${sel.base === 'rice' ? 2.4 : 1.8}" fill="${c2}"/>`; }
      $s('bu-grain').innerHTML = g;
    }
    if (first || changed === 'pro' || changed === 'veg') {
      const picks = sel.pro.concat(sel.veg), host = $s('bu-items'); host.innerHTML = '';
      picks.forEach((k, i) => {   // wedges around the bowl, Buddha-bowl style, with the base showing in the middle
        const a = -Math.PI / 2 + (i / Math.max(picks.length, 1)) * Math.PI * 2, x = Math.round(160 + Math.cos(a) * 78), y = Math.round(126 + Math.sin(a) * 48);
        const g = svgEl('g', { 'data-k': k }, BU_ITEM[k] ? BU_ITEM[k](x, y) : '');
        host.appendChild(g); if (!first && (sel.pro.includes(k) ? changed === 'pro' : changed === 'veg')) bAnim(g, [{ opacity: 0, transform: 'translateY(-18px)' }, { opacity: 1, transform: 'none' }], { duration: 380 + i * 50 });
      });
    }
    $s('bu-dress').innerHTML = `<path d="M118 112 q22 -18 42 0 t42 0" fill="none" stroke="${BU_DRESS[sel.dress] || '#EADBB8'}" stroke-width="6" stroke-linecap="round" opacity=".95"/><path d="M126 138 q18 12 34 0 t34 0" fill="none" stroke="${BU_DRESS[sel.dress] || '#EADBB8'}" stroke-width="4" stroke-linecap="round" opacity=".8"/>`;
    $s('bu-crunch').innerHTML = sel.crunch.map((k, j) => [[150, 120], [170, 128], [160, 108], [140, 132], [178, 114], [158, 140]].map(([x, y]) => k === 'seeds' ? `<ellipse cx="${x + j * 4}" cy="${y}" rx="3" ry="1.6" fill="#6FA34A"/>` : k === 'nuts' ? `<ellipse cx="${x + j * 4}" cy="${y}" rx="4" ry="2.6" fill="#C98F5A"/>` : k === 'crispy' ? `<circle cx="${x + j * 4}" cy="${y}" r="3" fill="#B9822F"/>` : `<path d="M${x + j * 4 - 5} ${y + 3} l5 -8 l5 8z" fill="#E7C383" stroke="#B9822F"/>`).join('')).join('');
    if (!first && changed === 'dress') bAnim($s('bu-dress'), [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 420 });
  }
};

const BK_BASE = { muesli: '#D8B27A', oats: '#EBDDBE', chia: '#B9B0C9', granola: '#F7F2E4' };
const BK_MILK = { oat: '#EFE3C4', almond: '#F3E7D6', coconut: '#FBF8F0', cow: '#FFFFFF' };
const BK_FRUIT = {
  banana: SB_TOP.banana, papaya: (x, y) => `<path d="M${x - 9} ${y - 5} h18 l-3 11 h-12z" fill="#F6914A" stroke="#D9692A"/><circle cx="${x}" cy="${y}" r="1.4" fill="#2E2A26"/>`,
  apple: (x, y) => `<path d="M${x - 8} ${y + 4} q8 -16 16 0 z" fill="#F7E9B8" stroke="#C9452E" stroke-width="2"/>`,
  pomegranate: (x, y) => [[0, 0], [5, 3], [-4, 4], [2, -4]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="2.6" fill="#B5123A"/>`).join(''),
  mango: (x, y) => `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" rx="3" fill="#F6B42A" stroke="#D99312"/>`,
  berries: (x, y) => [[0, 0], [8, 2], [-7, 3]].map(([a, b]) => `<circle cx="${x + a}" cy="${y + b}" r="4.5" fill="#3B2A6B"/><circle cx="${x + a - 1}" cy="${y + b - 1.5}" r="1.2" fill="#8C7BC9"/>`).join(''),
};
BSTAGE.brekkie = {
  svg: () => `<svg viewBox="0 0 320 250" role="img" aria-label="" style="overflow:visible">
  <ellipse cx="160" cy="138" rx="138" ry="98" fill="#5E7C8A"/><ellipse cx="160" cy="132" rx="134" ry="94" fill="#8FB0BD"/><ellipse cx="160" cy="128" rx="118" ry="80" fill="#F3F0E6"/>
  <ellipse id="bk-milk" cx="160" cy="128" rx="114" ry="77" fill="#EFE3C4" style="transition:fill .7s ease"/>
  <ellipse id="bk-base" cx="160" cy="124" rx="96" ry="62" fill="#EBDDBE" style="transition:fill .7s ease"/><g id="bk-tex"></g>
  <g id="bk-fruit"></g><g id="bk-top"></g><g id="bk-sweet"></g></svg>`,
  update(svg, sel, changed, first) {
    const $s = id => svg.querySelector('#' + id);
    $s('bk-base').setAttribute('fill', BK_BASE[sel.base] || '#EBDDBE'); $s('bk-milk').setAttribute('fill', BK_MILK[sel.milk] || '#EFE3C4');
    if (first || changed === 'base') {
      let g = ''; for (let i = 0; i < 46; i++) { const a = i * 2.39996, r = Math.sqrt(i / 46) * 56, x = (160 + Math.cos(a) * r * 1.5).toFixed(1), y = (124 + Math.sin(a) * r).toFixed(1);
        g += sel.base === 'chia' ? `<circle cx="${x}" cy="${y}" r="1.4" fill="#3A3346"/>` : sel.base === 'granola' ? (i % 3 ? '' : `<path d="M${x} ${y} l4 -3 l4 3 l-4 3z" fill="#C98F4A"/>`) : `<ellipse cx="${x}" cy="${y}" rx="3" ry="1.8" fill="${sel.base === 'muesli' ? '#B98350' : '#D9C49A'}"/>`; }
      $s('bk-tex').innerHTML = g;
      if (!first) bAnim($s('bk-base'), [{ transform: 'scale(.92)', opacity: .6 }, { transform: 'none', opacity: 1 }], { duration: 420 });
    }
    if (first || changed === 'fruit') {
      const host = $s('bk-fruit'); host.innerHTML = '';
      sel.fruit.forEach((k, i) => {   // each fruit fans out in its own row across the top of the bowl
        const pts = []; for (let j = 0; j < 5; j++) pts.push([108 + j * 26, 96 + i * 22 + (j % 2) * 4]);
        const g = svgEl('g', { 'data-k': k }, pts.map(([x, y]) => (BK_FRUIT[k] || SB_TOP.fruit)(x, y)).join(''));
        host.appendChild(g); if (!first) bAnim(g, [{ opacity: 0, transform: 'translateY(-20px)' }, { opacity: 1, transform: 'none' }], { duration: 420 + i * 80 });
      });
    }
    if (first || changed === 'top') $s('bk-top').innerHTML = sel.top.map((k, i) => [[120, 150], [150, 156], [180, 152], [204, 142], [136, 140]].map(([x, y]) => SB_TOP[k] ? SB_TOP[k](x + i * 6, y - i * 4) : '').join('')).join('');
    $s('bk-sweet').innerHTML = sel.sweet === 'honey' ? '<path d="M100 104 q30 30 64 4 t64 20" fill="none" stroke="#E8B23A" stroke-width="4" stroke-linecap="round" opacity=".85"/>' : sel.sweet === 'dates' ? '<path d="M104 150 q30 -20 60 0 t60 -6" fill="none" stroke="#7A3E1E" stroke-width="4" stroke-linecap="round" opacity=".8"/>' : sel.sweet === 'jaggery' ? [[130, 118], [160, 112], [190, 122]].map(([x, y]) => `<rect x="${x}" y="${y}" width="8" height="8" rx="2" fill="#B5762A"/>`).join('') : '';
  }
};
Object.assign(B_MINI, {
  buddha: '<svg class="tmini" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="#2F4A3A"/><circle cx="17" cy="17" r="12.5" fill="#F7F3E8"/><path d="M17 17 L17 6 A11 11 0 0 1 27 14 Z" fill="#8E1F4A"/><path d="M17 17 L27 14 A11 11 0 0 1 22 27 Z" fill="#F08A24"/><path d="M17 17 L22 27 A11 11 0 0 1 8 24 Z" fill="#7FB069"/><path d="M17 17 L8 24 A11 11 0 0 1 17 6 Z" fill="#E9DCC0"/><circle cx="17" cy="17" r="3" fill="#D9A55B"/></svg>',
  brekkie: '<svg class="tmini" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="#8FB0BD"/><circle cx="17" cy="17" r="12" fill="#EBDDBE"/><circle cx="12" cy="13" r="3" fill="#FBEFB6" stroke="#E5D27A"/><circle cx="19" cy="12" r="3" fill="#FBEFB6" stroke="#E5D27A"/><rect x="20" y="17" width="5" height="5" rx="1" fill="#F6914A"/><circle cx="13" cy="21" r="1.6" fill="#B5123A"/><circle cx="16" cy="23" r="1.6" fill="#B5123A"/></svg>',
});
