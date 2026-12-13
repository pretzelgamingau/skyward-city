'use strict';
/* ===== Boot, main loop, saving (local + optional cloud backup) ===== */
const CLOUD = (() => {
  // Optional backup to the viewer's Claude account when hosted as an artifact. Silent no-op offline.
  const c = { on: false, db: null, id: null, busy: false, last: 0 };
  async function init(onRemote) {
    try {
      if (!window.claude || !window.claude.use) return;
      const db = await window.claude.use('db'); const user = await window.claude.use('user');
      if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      c.db = db; c.id = id; c.on = true;
      const snap = await db.doc('data/users/' + id + '/save').get();
      if (snap && snap.exists && !(snap.metadata && snap.metadata.fromCache)) { const d = snap.data(); if (d && d.s && d.t) onRemote(d); }
    } catch (e) { c.on = false; }
  }
  async function push(str, t) {
    if (!c.on || c.busy || Date.now() - c.last < 60000) return;
    c.busy = true;
    try { await c.db.doc('data/users/' + c.id + '/save').set({ s: str, t }); c.last = Date.now(); } catch (e) { /* offline or refused */ }
    c.busy = false;
  }
  return Object.assign(c, { init, push });
})();

const GAME = (() => {
  let S = null, last = 0, simAcc = 0, saveAcc = 0, uiAcc = 0, coinAcc = 0, frameSkip = 0;
  function boot() {
    let loaded = null;
    try { loaded = ST.loadLocal(); } catch (e) { loaded = null; }
    S = loaded || ST.newCity(null);
    SIM.rebuild(S);
    SIM.tick(S, 0);
    RND.init(document.getElementById('game'), S);
    UI.init(S);
    SIM.updateGoals(S);
    const off = loaded ? SIM.offlineGain(S) : null;
    if (off && off.gain > 0) {
      S.cash += off.gain; S.rep += off.rep; S.stats.earned += off.gain; S.meta.lifetime += off.gain;
      setTimeout(() => UI.modal('Welcome back!', `<p class="desc" style="font-size:15px">You were away for <b>${U.dur(off.away)}</b>. ${U.esc(S.name)} earned <b style="color:var(--gold)">${U.money(off.gain)}</b> and ${U.fmt(off.rep)} reputation while you were gone${off.away > off.secs ? ` (offline earnings cap at ${off.capH}h)` : ''}.</p><p class="desc">Offline efficiency is ${Math.round(off.eff * 100)}%. Research kept running too.</p>`, 'coin'), 700);
    } else if (!loaded) setTimeout(() => UI.intro(), 700);
    S.t = Date.now();
    setTimeout(() => document.getElementById('splash').classList.add('hide'), 350);
    const rs = () => { RND.resize(); setTimeout(() => RND.resize(), 350); };
    addEventListener('resize', rs); addEventListener('orientationchange', rs); if (window.visualViewport) visualViewport.addEventListener('resize', rs);
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else { const o = SIM.offlineGain(S); if (o && o.gain > 0 && o.away > 120) { S.cash += o.gain; S.rep += o.rep; S.stats.earned += o.gain; UI.toast(`Away ${U.dur(o.away)}: +${U.money(o.gain)}`, 'coin', '#ffcf4a', 4000); } S.t = Date.now(); } });
    addEventListener('pagehide', save);
    requestAnimationFrame(loop);
    CLOUD.init(d => { if (d.t > (S.t || 0) + 120000) { try { const ns = ST.deserialize(d.s); load(ns); UI.toast('Restored your newer cloud backup', 'check', '#3ee0a8'); } catch (e) { /* ignore bad backup */ } } });
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  let frozen = false, perfAcc = 0, perfN = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (ts - (last || ts)) / 1000); last = ts;
    if (S.settings.fps === 30 || S.settings.quality === 'low') { frameSkip ^= 1; if (frameSkip) { simAcc += dt; return; } }
    simAcc += dt; saveAcc += dt; uiAcc += dt; coinAcc += dt;
    if (simAcc >= 0.25) { SIM.step(S, simAcc, { night: RND.nightness() }); S.t = Date.now(); simAcc = 0; if (SIM.G.dirty === false && RND._lastBuilt !== S.blds.length) { RND._lastBuilt = S.blds.length; } }
    if (SIM.G.dirty) { SIM.rebuild(S); RND.markGround(); }
    if (uiAcc >= 0.25) { UI.tick(); uiAcc = 0; }
    if (saveAcc >= 15) { save(); saveAcc = 0; }
    if (coinAcc >= 1.4) { coinAcc = 0; coinPop(); }
    const sh = !!UI.st.sheet;
    if (!sh && !document.hidden && dt > 0) { perfAcc += dt; perfN++; if (perfAcc > 3) { if (perfN > 10) RND.adapt(perfAcc / perfN); perfAcc = 0; perfN = 0; } } else { perfAcc = 0; perfN = 0; }
    if (!(sh && frozen)) RND.frame(dt); frozen = sh; // world is hidden behind full sheets
    UI.positionConfirm();
  }
  function coinPop() {
    if (RND.cam.z < 0.55 || !S.blds.length) return;
    const vis = RND.visRange(0);
    const cand = S.blds.filter((b, i) => { const bi = SIM.G.bi[i]; return bi && bi.inc > 0 && b.x >= vis.x0 && b.x <= vis.x1 && b.y >= vis.y0 && b.y <= vis.y1; });
    if (!cand.length) return;
    const b = cand[Math.floor(Math.random() * cand.length)]; const i = S.blds.indexOf(b);
    const v = SIM.G.bi[i].inc * 1.4;
    RND.floatText(b.x + D.B[b.t].s / 2, b.y + D.B[b.t].s / 2, '+' + U.money(v), '#ffe066', ART.heightOf(b) + 8);
  }
  function save(manual) {
    if (!S) return;
    S.t = Date.now();
    const str = ST.saveLocal(S);
    CLOUD.push(str, S.t);
    if (manual) UI.toast('Saved', 'check', '#3ee0a8', 1500);
  }
  function load(ns) {
    S = ns; SIM.G.dirty = true; SIM.rebuild(S); SIM.tick(S, 0); RND.setState(S); UI.setState(S); SIM.updateGoals(S); save();
  }
  function reset() { ST.wipe(); load(ST.newCity(null)); UI.intro(true); }
  function rebirth() {
    const ns = SIM.rebirth(S);
    load(ns);
    UI.modal('A new city: ' + ns.name, `<p class="desc" style="font-size:15px">Welcome to <b>${U.esc(ns.name)}</b>, a ${U.esc(D.TRAITS.find(t => t.id === ns.trait).n)}. ${U.esc(D.TRAITS.find(t => t.id === ns.trait).desc)}</p><p class="desc">You have ${U.fmt(ns.meta.legacy)} Legacy points to spend. Open Settings, then Legacy.</p>`, 'phoenix');
  }
  return { boot, save, load, reset, rebirth, get S() { return S; } };
})();
window.addEventListener('DOMContentLoaded', () => { try { GAME.boot(); } catch (e) { document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;inset:0;z-index:999;background:#200;color:#fbb;padding:20px;white-space:pre-wrap">' + U.esc(e.stack || e) + '</pre>'); } });
