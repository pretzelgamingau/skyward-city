'use strict';
/* ===== UI: HUD, build drawer, inspector, sheets, modes, input ===== */
const UI = (() => {
  const { B, MODES, R, MIN, CAT, DN, DIST, MAP } = D;
  const $ = id => document.getElementById(id);
  const ic = ICON.svg;
  let S = null;
  const st = { mode: null, sel: null, cat: 'res', view: null, sheet: null, sheetArg: null, pressing: false, ghostConfirmAt: null, doze2: null, lastInsp: 0, lastSheet: 0, planMin: 'liv' };
  const fmt = U.fmt, money = U.money, esc = U.esc;
  const sfx = n => { if (S.settings.sfx) SFX.sfx(n); };
  const buzz = ms => { if (S.settings.haptics) SFX.buzz(ms); };

  // ---------- toasts ----------
  function toast(msg, icon = 'info', col = '#4cc3ff', ms = 3200) {
    const t = document.createElement('div'); t.className = 'toast';
    t.innerHTML = `<span style="color:${col}">${ic(icon)}</span><span>${msg}</span>`;
    const box = $('toasts'); box.appendChild(t);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
  }
  function fail(r) { if (r && r.why) toast(esc(r.why), r.cash ? 'coin' : 'x', '#ff6b6b', 2200); sfx('error'); buzz(30); }

  // ---------- HUD ----------
  let lastLvl = 0;
  function hud() {
    const E = SIM.G.eco; if (!E) return;
    $('cashv').textContent = money(S.cash);
    const r = $('ratev'); r.textContent = (E.net >= 0 ? '+' : '') + money(E.net) + '/s'; r.className = E.net >= 0 ? 'pos' : 'neg';
    $('popv').textContent = fmt(E.pop);
    $('jobv').textContent = fmt(E.jobs) + ' jobs';
    $('repv').textContent = fmt(S.rep);
    $('hapv').textContent = Math.round(E.hap) + '%';
    const cg = $('congv'); cg.textContent = 'traffic ' + Math.round(Math.min(E.cong, 9.99) * 100) + '%'; cg.className = E.cong > 1 ? 'neg' : '';
    const lvl = SIM.cityLevel(S); const a = SIM.popReq(lvl), b = SIM.popReq(lvl + 1);
    $('lvln').textContent = lvl;
    $('lvlring').setAttribute('stroke-dashoffset', 97.4 * (1 - U.clamp((E.pop - a) / Math.max(1, b - a), 0, 1)));
    $('cityname').textContent = S.name;
    if (lastLvl && lvl > lastLvl) { toast(`City level ${lvl}! ${unlockText(lvl)}`, 'crown', '#ffcf4a', 4500); sfx('unlock'); RND.sparkle(MAP / 2, MAP / 2); }
    lastLvl = lvl;
    // events chip
    const ev = S.events.filter(e => e.k !== 'airship')[0];
    const chip = $('evchip');
    if (ev) { chip.classList.add('on'); $('evtxt').textContent = ev.n; $('evbar').style.width = (100 * Math.max(0, ev.end - Date.now()) / (ev.dur * 1000)) + '%'; } else chip.classList.remove('on');
    // badges
    const gd = S.goals.list.filter(g => g.done).length + (SIM.charterAvailable(S) ? 1 : 0);
    badge('bd-goals', gd);
    const free = SIM.resSlots(S) - S.res.act.length;
    const canAny = free > 0 && Object.keys(R).some(id => SIM.canResearch(S, id).ok);
    badge('bd-plan', canAny ? '!' : 0);
    const canD = S.dist.some((d, i) => SIM.canBuyDistrict(S, i).ok);
    badge('bd-dist', canD ? '!' : 0);
    const broken = SIM.G.lines.filter(l => !l.ok || l.crowd > 1.3).length;
    badge('bd-transit', broken);
    const q = S.goals.list[0]; const ob = $('obj');
    if (q && !st.sheet) { const v = SIM.goalVal(S, q.k); ob.classList.add('on'); ob.classList.toggle('done', !!q.done); $('objt').textContent = q.n; $('objm').style.width = Math.min(100, v / q.tgt * 100) + '%'; $('objs').textContent = q.done ? 'Done! Tap to claim ' + money(q.cash) : (q.tgt > 1 ? fmt(Math.min(v, q.tgt)) + ' / ' + fmt(q.tgt) + ' · ' : '') + 'reward ' + money(q.cash); } else ob.classList.remove('on');
    const night = RND.nightness() > 0.5;
    const ci = $('clocki'); if (ci.dataset.n !== String(night)) { ci.innerHTML = ic(night ? 'moon' : 'sun'); ci.dataset.n = String(night); }
  }
  function badge(id, v) { const b = $(id); if (v) { b.textContent = v; b.classList.add('on'); } else b.classList.remove('on'); }
  function unlockText(lvl) {
    const t = Object.values(R).filter(n => n.lvl === lvl).length;
    const d = SIM.districtCost(S).lvl === lvl;
    return [t ? 'New research tier open.' : '', d ? 'You can expand to a new district.' : '', lvl === 8 ? 'Choose your City Charter in Goals.' : ''].join(' ');
  }

  // ---------- build drawer ----------
  const TABS = [['res', 'Homes', 'home'], ['com', 'Shops', 'shop'], ['off', 'Offices', 'office'], ['ind', 'Industry', 'factory'], ['svc', 'Services', 'heart'], ['lnd', 'Landmarks', 'star'], ['trn', 'Transit', 'train']];
  function openBuild(cat) {
    clearMode(); select(null);
    st.cat = cat || st.cat;
    $('drawer').classList.add('on'); $('b-build').classList.add('on');
    renderTabs(); renderCards();
    sfx('open');
  }
  function closeBuild() { $('drawer').classList.remove('on'); $('b-build').classList.remove('on'); }
  function renderTabs() {
    $('btabs').innerHTML = TABS.map(([k, n, i]) => `<button class="tab ${st.cat === k ? 'on' : ''}" style="--c:${CAT[k].col}" data-cat="${k}">${ic(i)}${n}</button>`).join('');
  }
  function reqName(def) { const r = R[def.req]; return r ? r.n : ''; }
  function renderCards() {
    const list = Object.values(B).filter(d => d.c === st.cat && !(d.c === 'trn' && d.mode === undefined && !d.fx && false)).sort((a, b) => a.order - b.order);
    $('bcards').innerHTML = list.map(d => {
      const un = SIM.unlocked(S, d); const cost = SIM.buildCost(S, d.id);
      const built = d.unique && S.blds.some(b => b.t === d.id);
      let stat = d.pop ? '+' + fmt(d.pop) + ' residents' : d.jobs ? fmt(d.jobs) + ' jobs' : d.att ? 'Tourism' : d.fx ? Object.keys(d.fx).filter(k => k !== 'r').map(k => k).join(', ') : d.mode ? MODES[d.mode].n + ' stop' : '';
      if (d.s === 2) stat += ' · 2×2';
      const sel = st.mode && st.mode.k === 'place' && st.mode.id === d.id;
      let lk = '';
      if (!un) { const rr = R[d.req]; lk = `<span class="lk">${ic('lock')}Research<br>${esc(rr ? rr.n : '?')}</span>`; }
      else if (built) lk = `<span class="lk">${ic('check')}Built</span>`;
      return `<button class="card ${un ? '' : 'lock'} ${sel ? 'sel' : ''}" data-b="${d.id}"><img alt="" src="${ART.icon(d.id, Math.min(d.max, d.s === 2 ? 8 : 6))}"><b>${esc(d.n)}</b><span class="st">${esc(stat)}</span><span class="cost ${S.cash < cost ? 'no' : ''}">${money(cost)}</span>${lk}</button>`;
    }).join('');
  }
  function refreshCardCosts() {
    if (!$('drawer').classList.contains('on')) return;
    $('bcards').querySelectorAll('.card').forEach(c => { const id = c.dataset.b; const el = c.querySelector('.cost'); el.classList.toggle('no', S.cash < SIM.buildCost(S, id)); });
  }

  // ---------- modes ----------
  function setMode(m) {
    st.mode = m; RND.view.ghost = null; RND.view.roadPrev = null; RND.view.linePrev = null; RND.view.showDist = false; RND.view.distSel = null;
    $('confirm').classList.remove('on'); $('dcard').classList.remove('on');
    ['b-road', 'b-dist'].forEach(id => $(id).classList.remove('on')); $('dozeb').style.background = '';
    const md = $('mode');
    if (!m) { md.classList.remove('on'); return; }
    md.classList.add('on');
    let t = '', x = '';
    if (m.k === 'place') { t = `${esc(B[m.id].n)} <small>${money(SIM.buildCost(S, m.id))} · tap a plot, then ✓</small>`; closeBuild(); }
    if (m.k === 'road') { $('b-road').classList.add('on'); t = `Roads <small id="roadc">drag to draw</small>`; x = `<span class="seg">${[1, 2, 3].map(k => `<button data-tier="${k}" class="${m.tier === k ? 'on' : ''}">${D.ROADS[k].n}</button>`).join('')}</span>`; closeBuild(); }
    if (m.k === 'doze') { t = 'Bulldoze <small>tap to remove · 25% refund</small>'; $('dozeb').style.background = '#ff6b6b'; closeBuild(); }
    if (m.k === 'line') { const mdl = MODES[m.m]; t = `${m.ext ? 'Extend' : 'New'} ${mdl.n} line <small id="linec">${m.ids.length} stops · tap ${mdl.road ? 'roads' : mdl.water ? 'shore plots' : 'empty plots'} or stops</small>`; RND.view.linePrev = { m: m.m, ids: m.ids, base: m.ext ? lineStops(m.ext) : null }; closeBuild(); }
    if (m.k === 'dist') { $('b-dist').classList.add('on'); t = 'Expand the city <small>tap a district</small>'; RND.view.showDist = true; RND.flyTo(MAP / 2, MAP / 2, 0.42); closeBuild(); }
    $('modet').innerHTML = t; $('modex').innerHTML = x;
    $('moded').textContent = m.k === 'line' ? (m.ids.length >= (m.ext ? 1 : 2) ? 'Create' : 'Cancel') : 'Done';
    if (m.k === 'line' && m.ext) $('moded').textContent = m.ids.length ? 'Extend' : 'Cancel';
  }
  function lineStops(lid) { const ln = S.lines.find(l => l.id === lid); return ln ? ln.stops.map(id => S.stops.find(s => s.id === id)).filter(Boolean) : null; }
  function clearMode() { setMode(null); }
  function modeDone() {
    const m = st.mode;
    if (m && m.k === 'line' && m.ids.length) {
      if (m.ext) { const ln = S.lines.find(l => l.id === m.ext); const r = SIM.extendLine(S, ln, m.ids); if (!r.ok) return fail(r); toast('Line extended', 'train', ln.col); sfx('train'); }
      else if (m.ids.length >= 2) { const r = SIM.createLine(S, m.m, m.ids); if (!r.ok) return fail(r); toast(`${esc(r.line.name)} is running!`, 'train', r.line.col); sfx('train'); buzz(20); }
    }
    clearMode();
    if (m && m.k === 'place') openBuild(st.cat);
  }

  // ---------- selection & inspector ----------
  function select(o) {
    st.sel = o; st.doze2 = null;
    RND.view.sel = o;
    const p = $('insp');
    if (!o) { p.classList.remove('on'); return; }
    closeBuild(); renderInsp(); p.classList.add('on');
  }
  function lvlColor(c) { return CAT[c] ? CAT[c].col : '#fff'; }
  function renderInsp() {
    const o = st.sel; if (!o) return;
    const p = $('insp'); const G = SIM.G; const E = G.eco;
    if (o.b) {
      const b = o.b; const idx = S.blds.indexOf(b); if (idx < 0) return select(null);
      const def = B[b.t], bi = G.bi[idx] || {};
      const dist = S.dist[SIM.dOf(b.x, b.y)];
      const spec = D.DIST_SPEC.find(s => s.id === dist.spec);
      let rows = '';
      const lm = SIM.lvlMult(b.l);
      if (def.c === 'res') {
        const cap = def.pop * SIM.popScale(b.l); const hl = U.clamp((bi.hl || 50) + (G.M.hap || 0) - (E.pens ? E.pens.traffic + E.pens.unemp + E.pens.crowd : 0), 0, 100);
        rows += row('Residents', fmt(cap * b.o) + ' / ' + fmt(cap)) + `<div class="meter"><i style="width:${b.o * 100}%"></i></div>`;
        rows += row('Local happiness', Math.round(hl) + '%');
      } else if (def.jobs) {
        rows += row('Jobs', fmt(def.jobs * SIM.popScale(b.l)));
        rows += row('Staffed', Math.round((E.staff || 0) * 100) + '%');
        if (def.c === 'com') rows += row('Customers', 'x' + (E.custF || 0).toFixed(2));
        if (def.c === 'off') rows += row('Education bonus', 'x' + (bi.eduF || 1).toFixed(2));
        if (def.c === 'ind') rows += row('Freight', bi.frF > 1 ? 'x' + bi.frF.toFixed(1) : 'none nearby');
        if (bi.adsF > 1) rows += row('Billboards', '+' + Math.round((bi.adsF - 1) * 100) + '%');
      }
      if (def.fx && def.c !== 'trn') { const r = def.fx.r + Math.floor((b.l - 1) / 5); const k = Object.keys(def.fx).filter(k => k !== 'r').map(k => ({ green: 'Green', health: 'Health', edu: 'Education', safety: 'Safety', freight: 'Freight', biz: 'Business' }[k] || k)).join(', '); rows += row('Covers', k + ' · ' + r + ' tiles'); }
      if (def.att) rows += row('Visitors drawn', fmt((bi.tour || 0) * Math.sqrt((E.pop || 0) + 1) * 2));
      if (def.mode) { const ls = S.lines.filter(l => l.stops.includes(b.stop)); rows += row('Lines', ls.length ? ls.map(l => esc(l.name)).join(', ') : 'none yet'); }
      if (def.upk) rows += row('Upkeep', '-' + money(def.upk * lm * SIM.diff(S)) + '/s');
      if (bi.inc) rows += row('Income', '<span class="pos">+' + money(bi.inc) + '/s</span>');
      if (spec && spec.id === def.c) rows += `<div class="note">${esc(dist.n)} is ${esc(spec.n.toLowerCase())}: ${esc(spec.desc)}</div>`;
      if (!bi.conn && def.c !== 'trn') rows += `<div class="warn">No road access. Build a road next to it so people can reach it.</div>`;
      if (def.c === 'res' && E.unemp > 0.15) rows += `<div class="warn">${Math.round(E.unemp * 100)}% of workers have no job. Build shops, offices or industry.</div>`;
      if (def.pol && def.pol > 5) rows += `<div class="note">Pollutes nearby homes. Keep it away from residential streets.</div>`;
      const atMax = b.l >= def.max;
      const next10 = Math.min(def.max, (Math.floor(b.l / 10) + 1) * 10);
      let ups = '';
      if (!atMax) {
        const c1 = SIM.upCost(S, b, 1), n10 = Math.min(10, def.max - b.l), c10 = SIM.upCost(S, b, n10); const mx = SIM.maxAffordable(S, b);
        ups = `<div class="upg"><button class="btn p ${S.cash < c1 ? 'off' : ''}" data-up="1">+1<small>${money(c1)}</small></button><button class="btn ${S.cash < c10 ? 'off' : ''}" data-up="${n10}">+${n10}<small>${money(c10)}</small></button><button class="btn g ${mx.n < 1 ? 'off' : ''}" data-up="max">Max +${mx.n}<small>${money(mx.c)}</small></button></div>`;
      } else ups = `<div class="note">Max level reached.${SIM.redevelopOptions(S, b).length ? ' Redevelop into a bigger building below.' : ''}</div>`;
      const red = SIM.redevelopOptions(S, b);
      const redH = red.length ? `<h4>Redevelop this plot</h4>` + red.map(o2 => `<button class="btn sm ${S.cash < o2.cost ? 'off' : ''}" data-red="${o2.id}">${esc(B[o2.id].n)} · ${money(o2.cost)}</button>`).join('') : '';
      const fl = ART.floorsOf(b);
      p.innerHTML = `<div class="ih"><img alt="" src="${ART.icon(b.t, Math.max(1, b.l))}"><div style="flex:1"><h3>${esc(def.n)}</h3><span class="chip" style="color:${lvlColor(def.c)}">${CAT[def.c].n}</span> <span class="chip">${esc(dist.n)}</span></div><button class="ibtn" data-close>${ic('x')}</button></div>
      <div class="ib"><div class="lvlbar">Lv ${b.l}<div class="meter"><i style="width:${b.l / def.max * 100}%;background:${lvlColor(def.c)}"></i></div>${def.max}</div>
      ${!atMax && def.c !== 'trn' && def.c !== 'svc' ? `<div class="desc">${fl} floor${fl > 1 ? 's' : ''} · income doubles at level ${next10}.</div>` : ''}
      ${ups}${rows}${redH}<p class="desc">${esc(def.desc)}</p>
      ${def.final ? '' : `<button class="btn sm d" data-doze>${ic('trash')}${st.doze2 === b ? 'Tap again to demolish' : 'Demolish (+' + money(SIM.buildCost(S, b.t) * 0.25) + ')'}</button>`}</div>`;
    } else if (o.st) {
      const s = o.st; const ls = S.lines.filter(l => l.stops.includes(s.id));
      p.innerHTML = `<div class="ih"><div style="width:54px;height:54px;border-radius:14px;background:${MODES[s.m].col};display:grid;place-items:center;color:#0b1220">${ic(s.m === 'bus' ? 'bus' : 'train')}</div><div style="flex:1"><h3>${MODES[s.m].n} stop</h3><span class="chip">reach ${MODES[s.m].r} tiles</span></div><button class="ibtn" data-close>${ic('x')}</button></div>
      <div class="ib">${ls.length ? ls.map(l => { const li = G.lines.find(x => x.id === l.id) || {}; return `<div class="row"><span style="color:${l.col}">${esc(l.name)}</span><span>${fmt(li.riders || 0)} riders</span></div>`; }).join('') : '<div class="note">No line uses this stop yet. Open Transit to create one.</div>'}
      <button class="btn sm" data-transit>${ic('train')}Manage lines</button><button class="btn sm d" data-dozestop>${ic('trash')}Remove stop</button></div>`;
    }
    ICON.hydrate(p);
  }
  function row(a, b) { return `<div class="row"><span>${a}</span><span>${b}</span></div>`; }
  function inspClick(e) {
    const t = e.target.closest('button'); if (!t) return;
    const o = st.sel;
    if (t.hasAttribute('data-close')) return select(null);
    if (t.dataset.up && o && o.b) {
      const b = o.b; const n = t.dataset.up === 'max' ? SIM.maxAffordable(S, b).n : +t.dataset.up;
      const before = SIM.lvlMult(b.l); const r = SIM.upgrade(S, b, n);
      if (!r.ok) return fail(r);
      sfx('upgrade'); buzz(12); RND.sparkle(b.x + B[b.t].s / 2, b.y + B[b.t].s / 2, ART.heightOf(b));
      if (Math.floor(b.l / 10) > Math.floor((b.l - n) / 10)) toast(`${esc(B[b.t].n)} hit level ${Math.floor(b.l / 10) * 10}: income doubled!`, 'up', '#3ee0a8');
      RND.markGround(); renderInsp(); return;
    }
    if (t.dataset.red && o && o.b) { const r = SIM.redevelop(S, o.b, t.dataset.red); if (!r.ok) return fail(r); sfx('build'); RND.puff(o.b.x + 0.5, o.b.y + 0.5, 14); RND.markGround(); renderInsp(); return; }
    if (t.hasAttribute('data-doze') && o && o.b) {
      if (st.doze2 !== o.b) { st.doze2 = o.b; renderInsp(); st.doze2 = o.b; t.closest('.ib').querySelector('[data-doze]').innerHTML = ic('trash') + 'Tap again to demolish'; return; }
      const r = SIM.demolish(S, o.b.x, o.b.y); if (!r.ok) return fail(r); sfx('doze'); RND.puff(o.b.x + 0.5, o.b.y + 0.5, 16, '#cbbfae'); RND.markGround(); select(null); return;
    }
    if (t.hasAttribute('data-transit')) { select(null); openSheet('transit'); }
    if (t.hasAttribute('data-dozestop') && o && o.st) { SIM.demolish(S, o.st.x, o.st.y); sfx('doze'); RND.markGround(); select(null); }
  }

  // ---------- placing ----------
  function placeGhost(tx, ty) {
    const m = st.mode; const def = B[m.id];
    const ox = def.s === 2 ? Math.max(0, tx - 0) : tx, oy = ty;
    const c = SIM.canBuild(S, m.id, ox, oy);
    RND.view.ghost = { id: m.id, x: ox, y: oy, ok: c.ok, why: c.why };
    $('clbl').textContent = c.ok ? money(c.cost) : (c.why || '');
    $('cok').classList.toggle('off', !c.ok);
    $('confirm').classList.add('on');
  }
  function confirmPlace() {
    const g = RND.view.ghost; if (!g) return;
    const r = SIM.build(S, g.id, g.x, g.y);
    if (!r.ok) return fail(r);
    sfx('build'); buzz(15); RND.puff(g.x + B[g.id].s / 2, g.y + B[g.id].s / 2, 12, '#e8e0d0'); RND.markGround();
    const def = B[g.id];
    if (def.unique || def.final) { clearMode(); openBuild(st.cat); }
    else { RND.view.ghost = null; $('confirm').classList.remove('on'); }
    refreshCardCosts();
  }
  function positionConfirm() {
    const g = RND.view.ghost; const el = $('confirm');
    if (!g || !st.mode || st.mode.k !== 'place') { el.classList.remove('on'); return; }
    const def = B[g.id];
    const [wx, wy] = RND.iso(g.x + def.s / 2, g.y + def.s / 2);
    const [sx, sy] = RND.w2s(wx, wy - Math.min(140, ART.heightOf({ t: g.id, l: 1, v: 1 })) - 4);
    el.style.left = U.clamp(sx, 60, innerWidth - 140) + 'px'; el.style.top = U.clamp(sy, 110, innerHeight - 20) + 'px';
  }

  // ---------- tap handling ----------
  function onTap(sx, sy) {
    SFX.ensure();
    if (RND.hitAirship(sx, sy)) { const g = SIM.claimAirship(S); if (g) { toast('Airship bonus: +' + money(g), 'coin', '#ffcf4a'); sfx('coin'); buzz(25); } return; }
    const [tx, ty] = RND.s2t(sx, sy);
    const m = st.mode;
    if (m && m.k === 'place') { const g = RND.view.ghost; if (g && g.x === tx && g.y === ty && g.ok) confirmPlace(); else placeGhost(tx, ty); return; }
    if (m && m.k === 'road') { const r = SIM.paintRoads(S, [[tx, ty]], m.tier); if (r.ok) { sfx('road'); RND.markGround(); } else fail(r); return; }
    if (m && m.k === 'doze') {
      const b = SIM.bldAt(S, tx, ty);
      if (b && st.doze2 !== b) { st.doze2 = b; toast(`Tap again to demolish ${esc(B[b.t].n)}`, 'trash', '#ff6b6b', 1800); return; }
      const r = SIM.demolish(S, tx, ty); st.doze2 = null;
      if (r.ok) { sfx('doze'); buzz(20); RND.puff(tx + 0.5, ty + 0.5, 12, '#cbbfae'); RND.markGround(); } else fail(r);
      return;
    }
    if (m && m.k === 'line') return lineTap(tx, ty);
    if (m && m.k === 'dist') {
      if (tx < 0 || ty < 0 || tx >= MAP || ty >= MAP) return;
      const d = SIM.dOf(tx, ty); RND.view.distSel = d; renderDistCard(d); return;
    }
    // default: select building / stop
    const b = RND.pick(sx, sy) || SIM.bldAt(S, tx, ty);
    if (b) { sfx('tap'); select({ b }); return; }
    const s = SIM.stopAt(S, tx, ty);
    if (s) { sfx('tap'); select({ st: s }); return; }
    if (st.sel) select(null);
    if (tx >= 0 && ty >= 0 && tx < MAP && ty < MAP && !S.dist[SIM.dOf(tx, ty)].own) { toast(`${esc(S.dist[SIM.dOf(tx, ty)].n)} isn't yours yet. Tap Land to expand.`, 'map', '#ffcf4a', 2200); }
    closeBuild();
  }
  function lineTap(tx, ty) {
    const m = st.mode; const md = MODES[m.m];
    let s = SIM.stopAt(S, tx, ty);
    if (s && s.m !== m.m) s = null;
    if (!s) { // try placing a new stop
      const b = SIM.bldAt(S, tx, ty);
      if (b && b.stop) { const ss = S.stops.find(x => x.id === b.stop); if (ss && ss.m === m.m) s = ss; }
    }
    if (!s) {
      const r = SIM.build(S, md.stop, tx, ty);
      if (!r.ok) return fail(r);
      s = S.stops[S.stops.length - 1]; sfx('build'); RND.puff(tx + 0.5, ty + 0.5, 6); RND.markGround();
    }
    if (m.ids[m.ids.length - 1] === s.id) return;
    if (m.ids.includes(s.id)) { toast('That stop is already on this line', 'info', '#4cc3ff', 1500); return; }
    // validate connection immediately for road modes
    const seq = (m.ext ? S.lines.find(l => l.id === m.ext).stops : []).concat(m.ids, [s.id]);
    if (seq.length >= 2) { const tmp = SIM.buildLine(S, { id: -1, m: m.m, stops: seq, col: '#fff' }); if (!tmp.ok) return fail({ why: tmp.why }); }
    m.ids.push(s.id); sfx('tap'); buzz(8);
    setMode(m);
    const c = $('linec'); if (c && m.ids.length >= 2 && !m.ext) c.textContent = `${m.ids.length} stops · line costs ${money(SIM.lineCost(S, m.m, m.ids.map(id => S.stops.find(x => x.id === id))))}`;
  }

  // ---------- road drag ----------
  let roadStart = null;
  function roadLine(a, b) {
    const out = []; const dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.abs(dx) >= Math.abs(dy)) { const s = Math.sign(dx) || 1; for (let x = a[0]; x !== b[0] + s; x += s) out.push([x, a[1]]); }
    else { const s = Math.sign(dy) || 1; for (let y = a[1]; y !== b[1] + s; y += s) out.push([a[0], y]); }
    return out;
  }
  function roadDrag(phase, sx, sy) {
    const [tx, ty] = RND.s2t(sx, sy);
    if (phase === 'start') { roadStart = [tx, ty]; }
    const tiles = roadLine(roadStart, [tx, ty]);
    if (phase !== 'end') {
      RND.view.roadPrev = tiles.map(([x, y]) => [x, y, !SIM.canRoad(S, x, y, st.mode.tier)]);
      const p = SIM.previewRoads(S, tiles.filter(([x, y]) => !SIM.canRoad(S, x, y, st.mode.tier)), st.mode.tier);
      const rc = $('roadc'); if (rc) { rc.textContent = `${p.n} tiles · ${money(p.cost)}`; rc.className = S.cash < p.cost ? 'neg' : ''; }
    } else {
      RND.view.roadPrev = null;
      const r = SIM.paintRoads(S, tiles, st.mode.tier);
      if (r.ok) { sfx('road'); buzz(10); RND.markGround(); const rc = $('roadc'); if (rc) rc.textContent = `built ${r.n} · ${money(r.cost)}`; } else if (tiles.length > 1 || r.why !== 'Nothing to build') fail(r);
    }
  }

  // ---------- district card ----------
  function renderDistCard(d) {
    const el = $('dcard'); const di = S.dist[d]; const spec = D.DIST_SPEC.find(s => s.id === di.spec);
    if (di.own) { el.innerHTML = `<div style="flex:1"><b>${esc(di.n)}</b><div class="desc">Yours. ${esc(spec.n)} district: ${esc(spec.desc)}.</div></div><button class="btn sm" data-dgo="${d}">${ic('eye')}Visit</button>`; }
    else {
      const c = SIM.districtCost(S); const can = SIM.canBuyDistrict(S, d);
      el.innerHTML = `<div style="flex:1"><b>${esc(di.n)}</b> <span class="chip">${esc(spec.n)} · ${esc(spec.desc)}</span><div class="desc" style="margin-top:4px">${money(c.cash)} · ${fmt(c.rep)} reputation · city level ${c.lvl}${di.water > 20 ? ' · lots of water' : ''}</div>${can.ok ? '' : `<div class="desc neg">${esc(can.why)}</div>`}</div><button class="btn p ${can.ok ? '' : 'off'}" data-dbuy="${d}">${ic('map')}Buy</button>`;
    }
    ICON.hydrate(el); el.classList.add('on');
  }

  // ---------- sheets ----------
  function openSheet(name, arg) {
    st.sheet = name; st.sheetArg = arg; clearMode(); select(null); closeBuild();
    $('sheet').classList.add('on'); renderSheet(); sfx('open');
  }
  function closeSheet() { st.sheet = null; $('sheet').classList.remove('on'); sfx('close'); }
  function renderSheet() {
    const n = st.sheet; if (!n) return;
    const T = { plan: [ic('flask'), 'Plan the city'], transit: [ic('train'), 'Transit network'], goals: [ic('target'), 'Goals & milestones'], stats: [ic('chart'), 'City statistics'], menu: [ic('gear'), 'Settings'], legacy: [ic('phoenix'), 'Legacy & rebirth'], city: [ic('crown'), S.name] };
    $('sht').innerHTML = T[n][0] + esc(T[n][1]);
    $('shx').innerHTML = n === 'menu' || n === 'city' ? `<button class="btn sm" data-sheet="legacy">${ic('phoenix')}Legacy</button>` : n === 'plan' ? `<span class="chip">${S.res.act.length}/${SIM.resSlots(S)} slots busy</span>` : '';
    const b = $('shb');
    const keep = b.querySelector('.tree') ? b.querySelector('.tree').scrollLeft : 0;
    const top = b.scrollTop;
    b.innerHTML = ({ plan: sheetPlan, transit: sheetTransit, goals: sheetGoals, stats: sheetStats, menu: sheetMenu, legacy: sheetLegacy, city: sheetCity })[n]();
    ICON.hydrate(b);
    if (b.querySelector('.tree')) b.querySelector('.tree').scrollLeft = keep;
    b.scrollTop = top;
    if (n === 'stats') drawCharts();
  }
  function sheetPlan() {
    const slots = []; const ns = SIM.resSlots(S);
    for (let i = 0; i < ns; i++) {
      const a = S.res.act[i];
      if (a) { const n = R[a.id]; const left = Math.max(0, (a.end - Date.now()) / 1000); const pr = 1 - left * 1000 / a.dur; const rc = SIM.rushCost(S, a);
        slots.push(`<div class="slot" style="--c:${MIN[n.m].col}"><div style="flex:none">${ic(MIN[n.m].icon)}</div><div style="flex:1"><b style="font-size:13px">${esc(n.n)}</b><div class="meter"><i data-prog="${a.id}" style="width:${pr * 100}%;background:${MIN[n.m].col}"></i></div><small style="color:var(--mute);font-weight:700" data-left="${a.id}">${U.dur(left)} left</small></div><button class="btn sm ${S.rep < rc ? 'off' : ''}" data-rush="${i}">${ic('bolt')}${fmt(rc)} rep</button></div>`); }
      else slots.push(`<div class="slot empty">${ic('flask')}Free research slot: pick a project below</div>`);
    }
    const mins = Object.entries(MIN).map(([k, m]) => { const done = Object.keys(R).filter(id => R[id].m === k && S.res.done[id]).length, tot = Object.keys(R).filter(id => R[id].m === k).length; const can = Object.keys(R).some(id => R[id].m === k && SIM.canResearch(S, id).ok); return `<button class="min ${st.planMin === k ? 'on' : ''}" style="--c:${m.col}" data-min="${k}"><span class="dot">${ic(m.icon)}</span><span>${m.n}${can ? ' <span style="color:var(--gold)">•</span>' : ''}<small>${done}/${tot} done</small></span></button>`; }).join('');
    const civBtn = `<button class="min ${st.planMin === 'civic' ? 'on' : ''}" style="--c:#c4a8ff" data-min="civic"><span class="dot">${ic('laurel')}</span><span>Civic<small>spend reputation</small></span></button>`;
    if (st.planMin === 'civic') {
      const cards = SIM.CIVIC.map(c => { const l = SIM.civicLvl(S, c.id), cost = SIM.civicCost(S, c.id), mx = l >= c.max; return `<div class="node" style="--c:#c4a8ff"><b>${esc(c.n)} <span class="chip">Lv ${l}</span></b><p>${esc(c.d)}</p><div class="meta"><span class="${S.rep < cost ? 'neg' : ''}">${mx ? 'Maxed' : fmt(cost) + ' reputation'}</span><button class="btn sm p ${mx || S.rep < cost ? 'off' : ''}" data-civic="${c.id}">Fund</button></div></div>`; }).join('');
      return `<div class="slots">${slots.join('')}</div><div class="rlay"><div class="mins">${mins}${civBtn}</div><div><p class="desc" style="margin-top:0">Civic projects never run out. Reputation spent here is reputation you can't spend on new districts, so balance the two. You have <b>${fmt(S.rep)}</b> reputation.</p><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px">${cards}</div></div></div>`;
    }
    const nodes = Object.values(R).filter(n => n.m === st.planMin);
    const tiers = {}; nodes.forEach(n => (tiers[n.t] = tiers[n.t] || []).push(n));
    const col = MIN[st.planMin].col;
    const tierH = Object.keys(tiers).sort((a, b) => a - b).map(t => {
      const list = tiers[t]; const seen = new Set(); let html = '';
      for (const n of list) {
        if (seen.has(n.id)) continue; seen.add(n.id);
        html += nodeCard(n, col);
        if (n.excl && list.find(x => x.id === n.excl) && !seen.has(n.excl)) { seen.add(n.excl); html += `<span class="or">CHOOSE ONE</span>` + nodeCard(R[n.excl], col); }
      }
      return `<div class="tier"><h5>Tier ${t} · city level ${D.RLVL[t]}</h5>${html}</div>`;
    }).join('');
    return `<div class="slots">${slots.join('')}</div><div class="rlay"><div class="mins">${mins}${civBtn}<p class="desc" style="margin:6px 2px">${esc(MIN[st.planMin].desc)}. Forks lock the other branch for this city: rebirth to try the other path.</p></div><div class="tree">${tierH}</div></div>`;
  }
  function nodeCard(n, col) {
    const done = S.res.done[n.id], act = S.res.act.find(a => a.id === n.id), locked = SIM.resLocked(S, n.id);
    const can = SIM.canResearch(S, n.id);
    const cls = done ? 'done' : act ? 'act' : locked ? 'x' : (!SIM.reqMet(S, n.req) || SIM.maxLevelSeen(S) < n.lvl) ? 'lock' : '';
    let foot;
    if (done) foot = `<span style="color:${col}">${ic('check')} Researched</span>`;
    else if (act) foot = `<span style="color:var(--sky)">In progress</span>`;
    else if (locked) foot = `<span>Path not taken</span>`;
    else foot = `<span class="${S.cash < SIM.resCost(S, n.id) ? 'neg' : ''}">${money(SIM.resCost(S, n.id))} · ${U.dur(SIM.resTime(S, n.id))}</span><button class="btn sm p ${can.ok ? '' : 'off'}" data-res="${n.id}">Fund</button>`;
    const why = !done && !act && !locked && !can.ok && !can.cash && can.why !== 'All research slots busy' ? `<p style="color:#ffb36b">${esc(can.why)}</p>` : '';
    return `<div class="node ${cls}" style="--c:${col}"><b>${esc(n.n)}</b><p>${esc(n.desc)}</p>${why}<div class="meta">${foot}</div></div>`;
  }
  function sheetTransit() {
    const G = SIM.G; const E = G.eco;
    const modes = Object.entries(MODES).filter(([k, m]) => SIM.unlocked(S, B[m.stop]));
    const newl = modes.map(([k, m]) => `<button class="btn sm" data-newline="${k}" style="border-color:${m.col}">${ic(k === 'bus' ? 'bus' : 'train')}New ${m.n} line</button>`).join('');
    const locked = Object.entries(MODES).filter(([k, m]) => !SIM.unlocked(S, B[m.stop])).map(([k, m]) => `<span class="chip">${ic('lock')}${m.n}: ${esc(reqName(B[m.stop]))}</span>`).join(' ');
    const share = E.workers > 0 ? E.riders / Math.max(1, E.workers * (1 - E.unemp)) : 0;
    const lines = S.lines.map((ln, k) => {
      const li = G.lines.find(l => l.id === ln.id) || {}; const md = MODES[ln.m];
      const crowd = li.crowd || 0;
      const vc = SIM.vehCost(S, ln), tc = SIM.tierCost(S, ln), mv = SIM.maxVeh(S, ln);
      return `<div class="line"><div class="lc" style="background:${ln.col}">${ic(ln.m === 'bus' ? 'bus' : 'train')}</div>
      <div><b>${esc(ln.name)}</b> <span class="chip">${ln.stops.length} stops · ${ln.veh}/${mv} vehicles · tier ${ln.tier}</span>
      ${li.ok ? `<div class="row" style="margin-top:4px"><span>${fmt(li.riders || 0)} riders of ${fmt(li.demand || 0)} wanting · capacity ${fmt(li.capacity || 0)}</span><span class="pos">+${money(li.inc || 0)}/s</span></div><div class="meter"><i style="width:${Math.min(100, crowd * 100)}%;background:${crowd > 1.3 ? '#ff6b6b' : crowd > 0.9 ? '#ffcf4a' : '#3ee0a8'}"></i></div>${crowd > 1.3 ? '<small class="neg" style="font-weight:800">Overcrowded: add vehicles or upgrade the tier</small>' : ''}` : `<div class="warn" style="margin-top:4px">${esc(li.why || 'Broken line')}</div>`}
      <div class="row" style="margin-top:6px"><span>Fare x${ln.fare.toFixed(2)} ${ln.fare > 1 ? '(fewer riders)' : ln.fare < 1 ? '(more riders)' : ''}</span><span></span></div><input type="range" min="0.5" max="2" step="0.25" value="${ln.fare}" data-fare="${ln.id}" aria-label="Fare"></div>
      <div class="lacts"><button class="btn sm p ${S.cash < vc || ln.veh >= mv ? 'off' : ''}" data-veh="${ln.id}">${ic('plus')}${money(vc)}</button><button class="btn sm ${S.cash < tc || ln.tier >= 8 ? 'off' : ''}" data-tier="${ln.id}">${ic('up')}Tier · ${money(tc)}</button><button class="btn sm" data-ext="${ln.id}">${ic('plus')}Stops</button><button class="btn sm" data-show="${ln.id}">${ic('eye')}</button><button class="btn sm d" data-del="${ln.id}">${ic('trash')}</button></div></div>`;
    }).join('');
    return `<div class="cols" style="margin-bottom:12px"><div class="box"><h3>Network</h3>${row('Riders', fmt(E.riders))}${row('Transit share of commuters', Math.round(share * 100) + '%')}${row('Traffic load', Math.round(E.cong * 100) + '%')}${row('Fare income', money(E.fare) + '/s')}</div><div class="box"><h3>How it works</h3><p class="desc" style="margin:0">Lines earn when they link homes with jobs and sights. Riders take cars off the road, which cuts traffic and lifts happiness. Stops of different lines within one tile form interchanges that boost both lines.</p></div></div>
    <div class="newl">${newl}</div>${locked ? `<p class="desc">${locked}</p>` : ''}${lines || '<div class="note">No lines yet. Tap "New Bus line", then tap two road tiles: stops are placed for you.</div>'}`;
  }
  function sheetGoals() {
    let ch = '';
    if (SIM.charterAvailable(S)) ch = `<div class="box" style="margin-bottom:12px;border-color:var(--gold)"><h3>${ic('crown')} Choose your City Charter</h3><p class="desc">A once-per-city decision that shapes everything. Choose wisely; you can pick differently next city.</p><div class="charters">${D.CHARTERS.map(c => `<button class="charter" data-charter="${c.id}"><span class="dot" style="background:${c.col}">${ic(c.icon)}</span><b>${esc(c.n)}</b><span class="desc">${esc(c.desc)}</span></button>`).join('')}</div></div>`;
    else if (S.charter) { const c = D.CHARTERS.find(c => c.id === S.charter); ch = `<div class="note" style="margin-bottom:12px">${ic('crown')} Charter: <b>${esc(c.n)}</b>. ${esc(c.desc)}</div>`; }
    else ch = `<div class="note" style="margin-bottom:12px">At city level 8 you'll choose a City Charter that shapes this city's strengths.</div>`;
    const goals = S.goals.list.map((g, i) => { const v = SIM.goalVal(S, g.k); const pr = Math.min(1, v / g.tgt); return `<div class="goal ${g.done ? 'done' : ''}"><span style="color:${g.done ? 'var(--mint)' : 'var(--mute)'}">${ic(g.done ? 'check' : 'target')}</span><div class="gt"><b>${esc(g.n)}</b><div class="meter" style="margin:4px 0"><i style="width:${pr * 100}%"></i></div><small>Reward ${money(g.cash)}${g.rep ? ' · ' + fmt(g.rep) + ' rep' : ''}</small></div><button class="btn sm ${g.done ? 'g' : 'off'}" data-claim="${i}">Claim</button></div>`; }).join('');
    const ach = SIM.ACH.map(([id, n, d]) => `<div class="ach ${S.meta.ach[id] ? 'on' : ''}"><b>${esc(n)}</b>${esc(d)}</div>`).join('');
    const nd = S.dist.filter(d => d.own).length;
    return `${ch}<div class="cols"><div><h4>Current goals</h4>${goals}</div><div><h4>Road to a finished city</h4><div class="box">${row('Districts owned', nd + ' / 16')}<div class="meter"><i style="width:${nd / 16 * 100}%"></i></div>${row('Research done', Object.keys(S.res.done).length + ' / ' + Object.keys(R).length)}${row('Sky Spire', S.blds.some(b => b.t === 'skyspire') ? 'Built!' : 'Not yet')}<p class="desc">Own all 16 districts, research The Sky Spire and build it to complete the city and unlock Rebirth.</p></div><h4>Achievements (+2% income each, forever)</h4><div class="achs">${ach}</div></div></div>`;
  }
  function sheetStats() {
    const E = SIM.G.eco; const items = [['Residential', E.res, '#5ec27a'], ['Commercial', E.com, '#4aa8ff'], ['Office', E.off, '#8b7cff'], ['Industry', E.ind, '#f2a33a'], ['Tourism', E.tour, '#ffd23f'], ['Transit fares', E.fare, '#2ec4d6'], ['Upkeep', -E.upk, '#ff6b6b']];
    const mx = Math.max(1, ...items.map(i => Math.abs(i[1])));
    const bars = items.map(([n, v, c]) => `<div class="br"><span>${n}</span><div class="meter"><i style="width:${Math.abs(v) / mx * 100}%;background:${c}"></i></div><span class="${v < 0 ? 'neg' : ''}">${money(v)}/s</span></div>`).join('');
    const p = E.pens || {};
    return `<div class="cols"><div class="box"><h3>Income per second</h3><div class="bars">${bars}</div>${row('Net', '<span class="' + (E.net >= 0 ? 'pos' : 'neg') + '">' + money(E.net) + '/s</span>')}</div>
    <div class="box"><h3>People</h3>${row('Residents', fmt(E.pop) + ' / ' + fmt(E.cap) + ' homes')}${row('Workers', fmt(E.workers))}${row('Jobs', fmt(E.jobs))}${row('Unemployment', Math.round(E.unemp * 100) + '%')}${row('Tourists', fmt(E.tourists))}${row('Transit riders', fmt(E.riders))}${row('Happiness', Math.round(E.hap) + '%')}${row('  traffic penalty', '-' + Math.round(p.traffic || 0))}${row('  unemployment penalty', '-' + Math.round(p.unemp || 0))}${row('  crowded transit', '-' + Math.round(p.crowd || 0))}</div>
    <div class="box"><h3>Net income history</h3><canvas class="chart" id="ch1"></canvas></div><div class="box"><h3>Population history</h3><canvas class="chart" id="ch2"></canvas></div>
    <div class="box"><h3>This city</h3>${row('Trait', esc(D.TRAITS.find(t => t.id === S.trait).n))}${row('Played', U.dur(S.stats.play))}${row('Earned', money(S.stats.earned))}${row('Buildings', S.blds.length)}${row('Upgrades bought', fmt(S.stats.ups))}${row('Peak residents', fmt(S.stats.peakPop))}</div><div class="box"><h3>All cities</h3>${row('Cities reborn', S.meta.cities)}${row('Lifetime earnings', money(S.meta.lifetime))}${row('Legacy points', fmt(S.meta.legacy))}${row('Achievements', Object.keys(S.meta.ach).length + ' / ' + SIM.ACH.length)}</div></div>`;
  }
  function drawCharts() {
    const h = S.stats.hist; if (h.length < 2) return;
    for (const [id, k, col] of [['ch1', 1, '#3ee0a8'], ['ch2', 2, '#4cc3ff']]) {
      const c = $(id); if (!c) continue; const w = c.clientWidth, hh = c.clientHeight; c.width = w * 2; c.height = hh * 2; const g = c.getContext('2d'); g.scale(2, 2);
      const vals = h.map(r => Math.max(0, r[k])); const mx = Math.max(...vals) || 1;
      g.strokeStyle = 'rgba(255,255,255,.08)'; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, hh * i / 4); g.lineTo(w, hh * i / 4); g.stroke(); }
      g.beginPath(); vals.forEach((v, i) => { const x = i / (vals.length - 1) * w, y = hh - 4 - v / mx * (hh - 16); i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.strokeStyle = col; g.lineWidth = 2; g.stroke(); g.lineTo(w, hh); g.lineTo(0, hh); g.fillStyle = col + '22'; g.fill();
      g.fillStyle = '#9ba7be'; g.font = '700 11px system-ui'; g.fillText((k === 1 ? money(mx) + '/s' : fmt(mx)), 4, 12);
    }
  }
  function tg(k, label) { return `<div class="toggle"><span>${label}</span><button class="sw ${S.settings[k] ? 'on' : ''}" data-set="${k}" aria-label="${label}"></button></div>`; }
  function sheetMenu() {
    const auto = SIM.autoAvailable(S);
    return `<div class="cols"><div class="box"><h3>Game</h3>${tg('sfx', 'Sound effects')}${tg('music', 'Ambient music')}${tg('haptics', 'Vibration')}${tg('labels', 'District labels')}${isIOS ? '' : tg('autoFull', 'Start in full screen')}
      <div class="toggle"><span>Graphics</span><span class="seg"><button data-q="high" class="${S.settings.quality === 'high' ? 'on' : ''}">Sharp</button><button data-q="low" class="${S.settings.quality === 'low' ? 'on' : ''}">Battery saver</button></span></div>
      <div class="toggle"><span>Auto-upgrade advisors ${auto ? '' : '<small style="color:var(--mute)">(research City Advisors)</small>'}</span><button class="sw ${S.auto.on && auto ? 'on' : ''} ${auto ? '' : 'off'}" data-auto aria-label="Auto upgrade"></button></div>
      ${auto ? `<div class="row"><span>Advisors may spend ${Math.round(S.auto.pct * 100)}% of cash</span><span></span></div><input type="range" min="0.1" max="0.9" step="0.1" value="${S.auto.pct}" data-autopct aria-label="Advisor budget">` : ''}
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">${isStandalone() ? '' : `<button class="btn sm" data-full>${ic('full')}${isIOS ? 'Full screen (add to Home Screen)' : 'Fullscreen'}</button>`}<button class="btn sm" data-tour>${ic('info')}How to play</button></div></div>
      <div class="box"><h3>Save</h3><p class="desc" style="margin-top:0">The game saves on this device every few seconds and works fully offline.${CLOUD.on ? ' A backup also syncs to your Claude account when online.' : ''}</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm p" data-save>${ic('check')}Save now</button><button class="btn sm" data-export>Copy save code</button></div>
      <h4>Load a save code</h4><textarea id="imp" placeholder="Paste a save code here"></textarea><div style="display:flex;gap:8px;margin-top:8px"><button class="btn sm" data-import>Load code</button><button class="btn sm d" data-reset>${ic('trash')}${st.reset2 ? 'Tap again: erase everything' : 'Erase all progress'}</button></div></div></div>`;
  }
  function sheetLegacy() {
    const gain = SIM.legacyGain(S);
    const perks = D.PERKS.map(p => { const l = S.meta.perks[p.id] || 0; const c = p.cost(l); const mx = l >= p.max; return `<div class="perk"><div><b>${esc(p.n)}</b> <span class="chip">${l}/${p.max}</span><small>${esc(p.desc)}</small></div><button class="btn sm ${mx || S.meta.legacy < c ? 'off' : 'g'}" data-perk="${p.id}">${mx ? 'Max' : fmt(c) + ' LP'}</button></div>`; }).join('');
    const past = S.meta.best.map(c => `<div class="row"><span>${esc(c.name)}</span><span>${fmt(c.pop)} people · ${U.dur(c.play)} · +${c.gain} LP</span></div>`).join('') || '<p class="desc">No reborn cities yet.</p>';
    const next = D.TRAITS.slice(1).map(t => esc(t.n)).join(', ');
    return `<div class="cols"><div><div class="box" style="margin-bottom:12px"><h3>${ic('phoenix')} Rebirth</h3>${row('Legacy points', fmt(S.meta.legacy) + ' LP')}${row('This city would give', '+' + gain + ' LP')}<p class="desc">Finish the city by building the Sky Spire, then start fresh in a brand new city with a new layout and a random trait (${next}). Legacy perks, achievements and lifetime stats carry over. Each new city is bigger in scale.</p><button class="btn ${S.completed ? 'g' : 'off'}" data-rebirth>${ic('phoenix')}${S.completed ? (st.reb2 ? 'Tap again to rebirth' : 'Rebirth into a new city') : 'Build the Sky Spire to rebirth'}</button></div><div class="box"><h3>Past cities</h3>${past}</div></div><div><h4>Legacy perks</h4>${perks}</div></div>`;
  }
  function sheetCity() {
    const tr = D.TRAITS.find(t => t.id === S.trait); const E = SIM.G.eco; const lvl = SIM.cityLevel(S);
    return `<div class="cols"><div class="box"><h3>${esc(S.name)}</h3>${row('Trait', esc(tr.n))}<p class="desc">${esc(tr.desc)}</p>${row('City level', lvl)}${row('Next level at', fmt(SIM.popReq(lvl + 1)) + ' residents')}${row('City number', S.idx + 1)}${row('Charter', S.charter ? esc(D.CHARTERS.find(c => c.id === S.charter).n) : 'Not chosen')}</div><div class="box"><h3>Districts</h3>${S.dist.map((d, i) => row(esc(d.n), d.own ? '<span class="pos">Owned</span>' : SIM.districtAdj(S, i) ? 'For sale' : 'Locked')).join('')}</div></div>`;
  }
  function sheetClick(e) {
    const t = e.target.closest('button, input'); if (!t) return;
    const d = t.dataset;
    if (d.min) { st.planMin = d.min; sfx('tap'); return renderSheet(); }
    if (d.res) { const r = SIM.startResearch(S, d.res); if (!r.ok) return fail(r); sfx('upgrade'); toast(`Research started: ${esc(R[d.res].n)}`, 'flask', MIN[R[d.res].m].col); return renderSheet(); }
    if (d.civic) { const r = SIM.buyCivic(S, d.civic); if (!r.ok) return fail(r); sfx('upgrade'); return renderSheet(); }
    if (d.rush) { const a = S.res.act[+d.rush]; if (a && SIM.rushResearch(S, a)) { sfx('unlock'); renderSheet(); } else fail({ why: 'Not enough reputation' }); return; }
    if (d.newline) { const m = d.newline; closeSheet(); setMode({ k: 'line', m, ids: [] }); RND.view.overlay = null; toast(MODES[m].road ? 'Tap road tiles to place stops in order. Then tap Create.' : MODES[m].water ? 'Tap plots beside water for piers, in order.' : 'Tap empty plots for stations, in order. Tracks run straight between them.', 'train', MODES[m].col, 4000); return; }
    if (d.veh) { const ln = S.lines.find(l => l.id === +d.veh); const r = SIM.addVeh(S, ln); if (!r.ok) return fail(r); sfx('train'); return renderSheet(); }
    if (d.tier) { const ln = S.lines.find(l => l.id === +d.tier); const r = SIM.upTier(S, ln); if (!r.ok) return fail(r); sfx('upgrade'); return renderSheet(); }
    if (d.ext) { const ln = S.lines.find(l => l.id === +d.ext); closeSheet(); setMode({ k: 'line', m: ln.m, ids: [], ext: ln.id }); return; }
    if (d.show) { const ln = S.lines.find(l => l.id === +d.show); closeSheet(); const s0 = S.stops.find(s => s.id === ln.stops[0]); if (s0) RND.flyTo(s0.x, s0.y, 0.8); RND.view.sel = { line: ln.id }; setTimeout(() => { if (RND.view.sel && RND.view.sel.line) RND.view.sel = null; }, 4000); return; }
    if (d.del) { const ln = S.lines.find(l => l.id === +d.del); if (t.dataset.sure) { SIM.deleteLine(S, ln); sfx('doze'); return renderSheet(); } t.dataset.sure = 1; t.innerHTML = 'Delete?'; return; }
    if (d.claim != null) { const g = S.goals.list[+d.claim]; if (g && SIM.claimGoal(S, g)) { sfx('coin'); buzz(20); toast(`Goal complete! +${money(g.cash)}`, 'coin', '#ffcf4a'); renderSheet(); } return; }
    if (d.charter) { SIM.chooseCharter(S, d.charter); sfx('unlock'); toast(`Charter adopted: ${esc(D.CHARTERS.find(c => c.id === d.charter).n)}`, 'crown', '#ffcf4a'); return renderSheet(); }
    if (d.set) { S.settings[d.set] = !S.settings[d.set]; applySettings(); return renderSheet(); }
    if (d.q) { S.settings.quality = d.q; applySettings(); RND.resize(); RND.refresh(); return renderSheet(); }
    if (t.hasAttribute('data-auto')) { S.auto.on = !S.auto.on; return renderSheet(); }
    if (t.hasAttribute('data-full')) { if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else goFull(false); return; }
    if (t.hasAttribute('data-tour')) { closeSheet(); return intro(true); }
    if (t.hasAttribute('data-save')) { GAME.save(true); return; }
    if (t.hasAttribute('data-export')) { const code = ST.exportCode(S); const ta = $('imp'); ta.value = code; ta.select(); try { navigator.clipboard.writeText(code).then(() => toast('Save code copied', 'check', '#3ee0a8')).catch(() => toast('Code is in the box: select and copy it', 'info')); } catch (err) { toast('Code is in the box: select and copy it', 'info'); } return; }
    if (t.hasAttribute('data-import')) { try { const ns = ST.importCode($('imp').value); GAME.load(ns); closeSheet(); toast('Save loaded', 'check', '#3ee0a8'); } catch (err) { fail({ why: 'That save code did not work' }); } return; }
    if (t.hasAttribute('data-reset')) { if (!st.reset2) { st.reset2 = 1; return renderSheet(); } st.reset2 = 0; GAME.reset(); closeSheet(); return; }
    if (d.perk) { if (SIM.buyPerk(S, d.perk)) { sfx('unlock'); renderSheet(); } return; }
    if (t.hasAttribute('data-rebirth')) { if (!S.completed) return; if (!st.reb2) { st.reb2 = 1; return renderSheet(); } st.reb2 = 0; GAME.rebirth(); closeSheet(); return; }
    if (d.sheet) return openSheet(d.sheet);
  }
  function sheetInput(e) {
    const t = e.target;
    if (t.dataset.fare) { const ln = S.lines.find(l => l.id === +t.dataset.fare); ln.fare = +t.value; SIM.G.dirty = true; }
    if (t.hasAttribute('data-autopct')) { S.auto.pct = +t.value; const r = t.previousElementSibling; if (r) r.firstChild.textContent = `Advisors may spend ${Math.round(S.auto.pct * 100)}% of cash`; }
  }
  function sheetTick() {
    if (st.sheet === 'plan') {
      let need = false;
      S.res.act.forEach(a => { const el = document.querySelector(`[data-prog="${a.id}"]`); if (!el) { need = true; return; } const left = Math.max(0, (a.end - Date.now()) / 1000); el.style.width = (100 * (1 - left * 1000 / a.dur)) + '%'; const l = document.querySelector(`[data-left="${a.id}"]`); if (l) l.textContent = U.dur(left) + ' left'; });
      if (need || Date.now() - st.lastSheet > 3000) { st.lastSheet = Date.now(); if (!st.pressing) renderSheet(); }
    } else if (['transit', 'goals', 'stats', 'city'].includes(st.sheet) && Date.now() - st.lastSheet > 1500 && !st.pressing) { st.lastSheet = Date.now(); renderSheet(); }
  }
  function applySettings() {
    SFX.setEnabled(S.settings.sfx); SFX.setMusic(!!S.settings.music); window.__haptics = S.settings.haptics;
  }

  // ---------- intro / modals ----------
  function intro(force) {
    if (!force && S.stats.play > 5) return;
    st.sheet = 'intro'; $('sheet').classList.add('on');
    $('sht').innerHTML = ic('crane') + 'Welcome to ' + esc(S.name); $('shx').innerHTML = '';
    const tr = D.TRAITS.find(t => t.id === S.trait);
    $('shb').innerHTML = `<div class="cols"><div><p class="desc" style="font-size:14.5px">You are the planner of <b>${esc(S.name)}</b>, a ${esc(tr.n.toLowerCase())}. ${esc(tr.desc)}</p>
      <div class="box"><h3>How the city grows</h3><p class="desc">${ic('road')} <b>Roads</b>: drag to draw streets off the avenue. Buildings need a road beside them.<br>${ic('crane')} <b>Build</b> homes, shops, offices and industry. People need jobs; shops need customers.<br>${ic('up')} <b>Tap any building</b> to grow it floor by floor. Income doubles every 10 levels.<br>${ic('train')} <b>Transit</b>: link homes to jobs with buses, then trams, metro, monorail and maglev. Less traffic, happier people, fare income.<br>${ic('flask')} <b>Plan</b>: invest in six pathways. Some choices lock the other branch.<br>${ic('map')} <b>Land</b>: buy neighbouring districts as you grow.<br>${ic('phoenix')} Own all 16 districts and raise the Sky Spire to finish the city and rebirth.</p></div></div>
      <div><div class="box"><h3>Controls</h3><p class="desc">Drag to move the camera, pinch to zoom. Two-finger drag pans while drawing roads. Tap the golden airship when it flies past.</p></div><div class="box" style="margin-top:12px"><h3>Offline</h3><p class="desc">Everything runs on your device with no connection needed. Your city keeps earning while you are away (up to a few hours at first).</p></div><button class="btn p" style="margin-top:14px;width:100%" data-introok>${ic('check')}Let's build</button></div></div>`;
    ICON.hydrate($('shb'));
  }
  function modal(title, html, icon = 'info') {
    st.sheet = 'modal'; $('sheet').classList.add('on'); $('shb').scrollTop = 0;
    $('sht').innerHTML = ic(icon) + esc(title); $('shx').innerHTML = '';
    $('shb').innerHTML = html + `<button class="btn p" style="margin-top:14px" data-introok>${ic('check')}Continue</button>`; ICON.hydrate($('shb'));
  }

  // ---------- input ----------
  function initInput() {
    const cv = $('game');
    const pts = new Map(); let gesture = null; let vel = [0, 0]; let lastMove = 0;
    const cam = RND.cam;
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
      vel = [0, 0]; cam.tx = null;
      if (pts.size === 1) gesture = { k: 'one', moved: false, road: st.mode && st.mode.k === 'road' };
      else if (pts.size === 2) { const [a, b] = [...pts.values()]; gesture = { k: 'two', d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, z: cam.z }; RND.view.roadPrev = null; }
    });
    cv.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (!gesture) return;
      if (gesture.k === 'one') {
        if (!gesture.moved && Math.hypot(p.x - p.sx, p.y - p.sy) > 8) { gesture.moved = true; if (gesture.road) roadDrag('start', p.sx, p.sy); }
        if (!gesture.moved) return;
        if (gesture.road) roadDrag('move', p.x, p.y);
        else { cam.x -= dx / cam.z; cam.y -= dy / cam.z; const now = performance.now(); const dt = Math.max(1, now - lastMove); vel = [-dx / cam.z / dt * 16, -dy / cam.z / dt * 16]; lastMove = now; }
      } else if (gesture.k === 'two' && pts.size >= 2) {
        const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        const [wx, wy] = RND.s2w(cx, cy);
        cam.z = U.clamp(gesture.z * d / Math.max(10, gesture.d), 0.28, 3);
        const [wx2, wy2] = RND.s2w(cx, cy); cam.x += wx - wx2; cam.y += wy - wy2;
        cam.x -= (cx - gesture.cx) / cam.z; cam.y -= (cy - gesture.cy) / cam.z; gesture.cx = cx; gesture.cy = cy;
      }
    });
    const up = e => {
      const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId);
      if (gesture && gesture.k === 'one') {
        if (!gesture.moved && performance.now() - p.t < 500) onTap(p.x, p.y);
        else if (gesture.road && gesture.moved) roadDrag('end', p.x, p.y);
        else if (performance.now() - lastMove < 60) inertia(vel);
        gesture = null;
      } else if (gesture && gesture.k === 'two' && pts.size === 0) gesture = null;
      else if (gesture && gesture.k === 'two' && pts.size === 1) gesture = { k: 'one', moved: true, road: false };
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); const [wx, wy] = RND.s2w(e.clientX, e.clientY); cam.z = U.clamp(cam.z * Math.exp(-e.deltaY * 0.0015), 0.28, 3); const [wx2, wy2] = RND.s2w(e.clientX, e.clientY); cam.x += wx - wx2; cam.y += wy - wy2; }, { passive: false });
    let iv = null;
    function inertia(v) { clearInterval(iv); let [vx, vy] = v; iv = setInterval(() => { cam.x += vx; cam.y += vy; vx *= 0.9; vy *= 0.9; if (Math.abs(vx) + Math.abs(vy) < 0.2 || pts.size) clearInterval(iv); }, 16); }
    // keyboard (desktop)
    addEventListener('keydown', e => {
      if (e.target.tagName === 'TEXTAREA') return;
      const k = e.key; const s = 40 / cam.z;
      if (k === 'ArrowLeft' || k === 'a') cam.x -= s; if (k === 'ArrowRight' || k === 'd') cam.x += s; if (k === 'ArrowUp' || k === 'w') cam.y -= s; if (k === 'ArrowDown' || k === 's') cam.y += s;
      if (k === '+' || k === '=') cam.z = Math.min(3, cam.z * 1.15); if (k === '-') cam.z = Math.max(0.28, cam.z / 1.15);
      if (k === 'Escape') { if (st.sheet) closeSheet(); else if (st.mode) clearMode(); else { select(null); closeBuild(); } }
    });

    // HUD buttons
    $('b-build').onclick = () => { if ($('drawer').classList.contains('on') && !st.mode) closeBuild(); else openBuild(); };
    $('b-road').onclick = () => { if (st.mode && st.mode.k === 'road') clearMode(); else { select(null); setMode({ k: 'road', tier: 1 }); sfx('open'); } };
    $('b-transit').onclick = () => openSheet('transit');
    $('b-plan').onclick = () => openSheet('plan');
    $('b-goals').onclick = () => openSheet('goals');
    $('b-dist').onclick = () => { if (st.mode && st.mode.k === 'dist') clearMode(); else { select(null); setMode({ k: 'dist' }); } };
    $('menub').onclick = () => openSheet('menu');
    $('statsb').onclick = () => openSheet('stats');
    $('city').onclick = () => openSheet('city');
    $('clockb').onclick = () => { const t = RND.getTime(); RND.setTime(t < 0.62 ? 0.7 : 0.05); sfx('tap'); };
    $('dozeb').onclick = () => { if (st.mode && st.mode.k === 'doze') clearMode(); else { select(null); setMode({ k: 'doze' }); } };
    $('viewsb').onclick = () => { $('views').classList.toggle('on'); $('viewsb').style.background = $('views').classList.contains('on') ? 'var(--sky)' : ''; };
    $('views').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; const v = b.dataset.v; RND.view.overlay = RND.view.overlay === v ? null : v; document.querySelectorAll('.vchip').forEach(c => c.classList.toggle('on', c.dataset.v === RND.view.overlay)); sfx('tap'); };
    $('moded').onclick = modeDone;
    $('modex').onclick = e => { const b = e.target.closest('[data-tier]'); if (b && st.mode && st.mode.k === 'road') { st.mode.tier = +b.dataset.tier; setMode(st.mode); } };
    $('btabs').onclick = e => { const b = e.target.closest('[data-cat]'); if (!b) return; st.cat = b.dataset.cat; renderTabs(); renderCards(); $('bcards').scrollLeft = 0; sfx('tap'); };
    $('bcards').onclick = e => {
      const c = e.target.closest('[data-b]'); if (!c) return; const def = B[c.dataset.b];
      if (!SIM.unlocked(S, def)) { const r = R[def.req]; if (r) { st.planMin = r.m; openSheet('plan'); } return; }
      if (def.unique && S.blds.some(b => b.t === def.id)) { const b = S.blds.find(b => b.t === def.id); closeBuild(); RND.flyTo(b.x, b.y); select({ b }); return; }
      setMode({ k: 'place', id: def.id }); sfx('tap');
    };
    $('cok').onclick = confirmPlace;
    $('cno').onclick = () => { RND.view.ghost = null; $('confirm').classList.remove('on'); };
    $('insp').addEventListener('click', inspClick);
    $('shc').onclick = closeSheet;
    $('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); if (e.target.closest('[data-introok]')) closeSheet(); });
    $('shb').addEventListener('click', sheetClick);
    $('shx').addEventListener('click', sheetClick);
    $('shb').addEventListener('input', sheetInput);
    $('dcard').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.dbuy) { const d = +b.dataset.dbuy; const r = SIM.buyDistrict(S, d); if (!r.ok) return fail(r); sfx('unlock'); buzz(30); toast(`${esc(S.dist[d].n)} is now part of ${esc(S.name)}!`, 'map', '#3ee0a8', 4000); RND.markGround(); renderDistCard(d); const dx = d % DN, dy = Math.floor(d / DN); RND.sparkle(dx * DIST + 5, dy * DIST + 5, 60); }
      if (b.dataset.dgo) { const d = +b.dataset.dgo; clearMode(); RND.flyTo((d % DN) * DIST + 5, Math.floor(d / DN) * DIST + 5, 1); }
    };
    ['insp', 'shb', 'drawer'].forEach(id => { const el = $(id); el.addEventListener('pointerdown', () => st.pressing = true); el.addEventListener('pointerup', () => setTimeout(() => st.pressing = false, 50)); el.addEventListener('pointercancel', () => st.pressing = false); });
    $('rotok').onclick = () => $('rotate').classList.remove('need');
    $('obj').onclick = () => { const q = S.goals.list[0]; if (q && q.done) { SIM.claimGoal(S, q); sfx('coin'); buzz(20); toast(`Goal complete! +${money(q.cash)}`, 'coin', '#ffcf4a'); } else if (q && q.hint) { const h = q.hint; if (h.startsWith('build:')) openBuild(h.slice(6)); else if (h === 'roads') $('b-road').onclick(); else if (h === 'transit') openSheet('transit'); else if (h === 'invest') openSheet('plan'); else if (h === 'districts') $('b-dist').onclick(); else if (h === 'tapbld') toast('Tap any building, then +1 to upgrade it', 'up', '#3ee0a8'); else openSheet('goals'); } else openSheet('goals'); };
  }

  // ---------- events from sim ----------
  function initEvents() {
    SIM.on((type, d) => {
      if (type === 'research-done') { toast(`Research complete: ${esc(R[d].n)}`, 'flask', MIN[R[d].m].col, 4500); sfx('unlock'); if ($('drawer').classList.contains('on')) renderCards(); if (st.sheet === 'plan') renderSheet(); }
      if (type === 'event') { if (d.k === 'airship') toast('A golden airship is flying over the city. Tap it!', 'coin', '#ffcf4a', 5000); else toast(`<b>${esc(d.n)}</b>: ${esc(d.txt)}`, 'bolt', '#c4a8ff', 5000); sfx('open'); }
      if (type === 'ach') { toast(`Achievement: <b>${esc(d.n)}</b> (+2% income)`, 'star', '#ffcf4a', 4500); sfx('unlock'); }
      if (type === 'complete') { modal('City complete!', `<p class="desc" style="font-size:15px">The Sky Spire pierces the clouds above ${esc(S.name)}. Your city is complete. Open Legacy from Settings to rebirth into a new city and spend your Legacy points.</p>`, 'crown'); sfx('unlock'); }
      if (type === 'auto' && st.sel) renderInsp();
    });
  }
  // ---------- full screen ----------
  const isStandalone = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
  const isIOS = /iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 && !document.documentElement.requestFullscreen);
  function iosHint() {
    S.settings.iosHint = 1;
    modal('Play full screen on iPhone', `<p class="desc" style="font-size:14px">iPhone Safari doesn't let web pages go full screen, but the game can run as its own app with no browser bars:</p>
      <div class="desc" style="font-size:14px;line-height:1.9"><b>1.</b> Tap the Share button ${ic('share')} in Safari's toolbar (turn the phone upright if you can't see the toolbar).<br><b>2.</b> Scroll down and tap <b>Add to Home Screen</b> ${ic('plus2')}.<br><b>3.</b> Open <b>Skyward</b> from your home screen. It runs full screen and offline.</div>
      <p class="desc">The home screen app keeps its own save. To carry this city over, use Settings, then Export here, and Import in the app.</p>`, 'full');
  }
  function goFull(quiet) {
    const el = document.documentElement; const f = el.requestFullscreen || el.webkitRequestFullscreen;
    if (isIOS && !isStandalone()) { if (!quiet) iosHint(); return; }
    if (!f) { if (!quiet) toast('Full screen is not available in this browser. Add the game to your home screen instead.', 'info'); return; }
    try {
      const r = f.call(el, { navigationUI: 'hide' });
      const ok = () => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* not supported */ } };
      if (r && r.then) r.then(ok).catch(() => { if (!quiet) toast('Full screen was blocked here. Open the game from its own page or home screen.', 'info'); }); else ok();
    } catch (e) { if (!quiet) toast('Full screen is not available here', 'info'); }
  }
  let triedFull = false;
  function autoFull() {
    if (triedFull) return; triedFull = true;
    if (S.settings.autoFull === false || isStandalone() || document.fullscreenElement || document.webkitFullscreenElement) return;
    goFull(true);
  }
  function init(state) { S = state; if (S.settings.autoFull === undefined) S.settings.autoFull = true; ICON.hydrate(); initInput(); initEvents(); applySettings(); document.addEventListener('pointerup', autoFull, true); }
  function setState(state) { S = state; if (S.settings.autoFull === undefined) S.settings.autoFull = true; lastLvl = 0; select(null); clearMode(); closeBuild(); applySettings(); }
  let iosT = 0;
  function tick() {
    if (isIOS && !S.settings.iosHint && !isStandalone() && !st.sheet && (iosT += 0.25) > 25) iosHint();
    hud(); refreshCardCosts(); sheetTick();
    if (st.sel && Date.now() - st.lastInsp > 1000 && !st.pressing) { st.lastInsp = Date.now(); renderInsp(); }
    if (st.mode && st.mode.k === 'dist' && RND.view.distSel != null && Date.now() - st.lastInsp > 1000) { st.lastInsp = Date.now(); renderDistCard(RND.view.distSel); }
    if (innerHeight > innerWidth && innerWidth < 820 && !st.rotShown) { st.rotShown = 1; $('rotate').classList.add('need'); }
  }
  return { init, setState, tick, toast, positionConfirm, intro, modal, st, openSheet };
})();
