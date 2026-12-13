'use strict';
/* ===== Renderer: camera, ground, depth-sorted objects, vehicles, effects ===== */
const RND = (() => {
  const { MAP, DIST, DN, B, MODES } = D;
  const { HW, HH } = ART;
  const N = MAP * MAP;
  let cv, ctx, W = 0, H = 0, DPR = 1;
  const cam = { x: 0, y: MAP * HH, z: 1, tx: null, ty: null, tz: null };
  const view = { overlay: null, sel: null, ghost: null, roadPrev: null, linePrev: null, hover: null, distSel: null, showDist: false };
  let groundDirty = true, paths = null, objs = [], shadowPath = null;
  let cars = [], parts = [], floaters = [], clouds = [], time = 0, dayT = 0.15;
  const CYCLE = 720; // seconds per day
  let S = null;
  let airship = null;

  function init(canvas, state) {
    cv = canvas; ctx = cv.getContext('2d', { alpha: false }); S = state;
    resize();
    const st = S.start, dx = st % DN, dy = Math.floor(st / DN);
    centerOn(dx * DIST + 5, dy * DIST + 5); cam.z = 1.1;
    for (let i = 0; i < 6; i++) clouds.push({ x: Math.random() * MAP, y: Math.random() * MAP, s: 0.6 + Math.random() * 0.8, v: 0.15 + Math.random() * 0.2 });
  }
  function setState(s) { S = s; groundDirty = true; cars = []; const st = S.start; centerOn((st % DN) * DIST + 5, Math.floor(st / DN) * DIST + 5); }
  let dprCap = 2;
  // lower the canvas resolution step by step if the phone can't keep up (never below 1)
  function adapt(avgDt) { if (avgDt > 0.026 && dprCap > 1 && (window.devicePixelRatio || 1) > 1) { dprCap = Math.max(1, dprCap - 0.25); resize(); return true; } return false; }
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, S && S.settings.quality === 'low' ? 1 : dprCap);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ART.setScale(S && S.settings.quality === 'low' ? 1 : 1.5);
  }
  const iso = (x, y) => [(x - y) * HW, (x + y) * HH];
  function w2s(wx, wy) { return [(wx - cam.x) * cam.z + W / 2, (wy - cam.y) * cam.z + H / 2]; }
  function s2w(sx, sy) { return [(sx - W / 2) / cam.z + cam.x, (sy - H / 2) / cam.z + cam.y]; }
  function s2t(sx, sy) { const [wx, wy] = s2w(sx, sy); const x = (wx / HW + wy / HH) / 2, y = (wy / HH - wx / HW) / 2; return [Math.floor(x), Math.floor(y), x, y]; }
  function centerOn(tx, ty, z) { const [wx, wy] = iso(tx, ty); cam.x = wx; cam.y = wy + HH; if (z) cam.z = z; }
  function flyTo(tx, ty, z) { const [wx, wy] = iso(tx, ty); cam.tx = wx; cam.ty = wy + HH; cam.tz = z || cam.z; }
  function clampCam() {
    const minX = -MAP * HW, maxX = MAP * HW, minY = 0, maxY = MAP * 2 * HH;
    cam.x = U.clamp(cam.x, minX, maxX); cam.y = U.clamp(cam.y, minY - 100, maxY);
    cam.z = U.clamp(cam.z, 0.28, 3);
  }
  function markGround() { groundDirty = true; }

  // ---------- ground geometry ----------
  function diamond(p, x, y, inset = 0) {
    const [sx, sy] = iso(x, y);
    const i = inset;
    p.moveTo(sx, sy + 2 * HH * i); p.lineTo(sx + HW * (1 - i), sy + HH); p.lineTo(sx, sy + 2 * HH * (1 - i)); p.lineTo(sx - HW * (1 - i), sy + HH); p.closePath();
  }
  function quad(p, a, b, c, d) { p.moveTo(...a); p.lineTo(...b); p.lineTo(...c); p.lineTo(...d); p.closePath(); }
  const L = (x, y) => iso(x, y);
  function buildGround() {
    const t0 = S.terrain, rd = S.road;
    const P = k => (paths[k] || (paths[k] = new Path2D()));
    paths = {};
    const own = i => S.dist[Math.floor((i / MAP | 0) / DIST) * DN + Math.floor((i % MAP) / DIST)].own;
    for (let i = 0; i < N; i++) {
      const x = i % MAP, y = (i / MAP) | 0; const o = own(i);
      const tr = t0[i];
      let k;
      if (tr === ST.T_WATER) k = 'water'; else if (tr === ST.T_SAND) k = o ? 'sand' : 'sandL'; else if (tr === ST.T_ROCK) k = o ? 'rock' : 'rockL'; else if (tr === ST.T_TREES) k = o ? 'forest' : 'forestL';
      else k = o ? ((x + y) % 2 ? 'grass' : 'grass2') : ((x + y) % 2 ? 'grassL' : 'grassL2');
      diamond(P(k), x, y);
      if (rd[i]) {
        const tier = rd[i];
        const nb = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < MAP && ny < MAP && rd[ny * MAP + nx] > 0; });
        diamond(P(tr === ST.T_WATER ? 'bridge' : 'side'), x, y);
        diamond(P(tier === 1 ? 'asph1' : tier === 2 ? 'asph2' : 'asph3'), x, y, 0);
        // sidewalks along edges without neighbour (edge order: N(y-1) E(x+1) S(y+1) W(x-1))
        const sw = 0.16;
        const edges = [
          [[x, y], [x + 1, y], [x + 1, y + sw], [x, y + sw]],
          [[x + 1, y], [x + 1, y + 1], [x + 1 - sw, y + 1], [x + 1 - sw, y]],
          [[x, y + 1], [x + 1, y + 1], [x + 1, y + 1 - sw], [x, y + 1 - sw]],
          [[x, y], [x, y + 1], [x + sw, y + 1], [x + sw, y]]
        ];
        edges.forEach((e, k2) => { if (!nb[k2]) quad(P(tr === ST.T_WATER ? 'rail' : 'side'), ...e.map(([a, b]) => L(a, b))); });
        const cnt = nb.filter(Boolean).length;
        const ns = nb[0] || nb[2], ew = nb[1] || nb[3];
        if (cnt >= 3) {
          // zebra crossings on connected edges
          const zk = 'zebra';
          for (let k2 = 0; k2 < 4; k2++) if (nb[k2]) for (let s = 0; s < 4; s++) {
            const a = 0.22 + s * 0.15, b2 = a + 0.08;
            if (k2 === 0) quad(P(zk), L(x + a, y + 0.04), L(x + b2, y + 0.04), L(x + b2, y + 0.16), L(x + a, y + 0.16));
            if (k2 === 2) quad(P(zk), L(x + a, y + 0.84), L(x + b2, y + 0.84), L(x + b2, y + 0.96), L(x + a, y + 0.96));
            if (k2 === 1) quad(P(zk), L(x + 0.84, y + a), L(x + 0.96, y + a), L(x + 0.96, y + b2), L(x + 0.84, y + b2));
            if (k2 === 3) quad(P(zk), L(x + 0.04, y + a), L(x + 0.16, y + a), L(x + 0.16, y + b2), L(x + 0.04, y + b2));
          }
        } else {
          const mk = tier >= 2 ? 'yellow' : 'dash';
          const w = tier >= 2 ? 0.025 : 0.02;
          if (ns && !ew) { for (const s of tier >= 2 ? [-0.035, 0.035] : [0]) { const c = 0.5 + s; if (tier >= 2) quad(P(mk), L(x + c - w, y), L(x + c + w, y), L(x + c + w, y + 1), L(x + c - w, y + 1)); else for (const a of [0.1, 0.6]) quad(P(mk), L(x + c - w, y + a), L(x + c + w, y + a), L(x + c + w, y + a + 0.3), L(x + c - w, y + a + 0.3)); } if (tier === 3) quad(P('median'), L(x + 0.42, y), L(x + 0.58, y), L(x + 0.58, y + 1), L(x + 0.42, y + 1)); }
          else if (ew && !ns) { for (const s of tier >= 2 ? [-0.035, 0.035] : [0]) { const c = 0.5 + s; if (tier >= 2) quad(P(mk), L(x, y + c - w), L(x + 1, y + c - w), L(x + 1, y + c + w), L(x, y + c + w)); else for (const a of [0.1, 0.6]) quad(P(mk), L(x + a, y + c - w), L(x + a + 0.3, y + c - w), L(x + a + 0.3, y + c + w), L(x + a, y + c + w)); } if (tier === 3) quad(P('median'), L(x, y + 0.42), L(x + 1, y + 0.42), L(x + 1, y + 0.58), L(x, y + 0.58)); }
        }
      }
    }
    // district borders
    const bp = P('border');
    for (let k = 1; k < DN; k++) { bp.moveTo(...L(k * DIST, 0)); bp.lineTo(...L(k * DIST, MAP)); bp.moveTo(...L(0, k * DIST)); bp.lineTo(...L(MAP, k * DIST)); }
    groundDirty = false;
  }
  const GC = {
    grass: '#9fd27c', grass2: '#9bcf78', grassL: '#7e9a78', grassL2: '#7c9876', forest: '#86c26c', forestL: '#71906c', sand: '#ead9a6', sandL: '#b8ad8e', rock: '#a7a093', rockL: '#8a857c',
    water: '#58b4e2', side: '#d5d0c6', bridge: '#b9b2a6', rail: '#e8e2d6', asph1: '#626a76', asph2: '#575e69', asph3: '#4f5560', zebra: 'rgba(255,255,255,.85)', dash: 'rgba(255,255,255,.8)', yellow: '#ffd23f', median: '#79b866'
  };
  const GN = { grass: '#2a3f3a', grass2: '#283c37', forest: '#243a30', side: '#3a4048', asph1: '#272c35', asph2: '#252a32', asph3: '#22262e', water: '#1c3b58', sand: '#4a4636', rock: '#3c3a38' };

  // ---------- objects ----------
  function buildObjects() {
    objs = [];
    shadowPath = new Path2D();
    S.blds.forEach((b, i) => {
      const def = B[b.t]; const s = def.s;
      objs.push({ d: (b.x + s - 1) + (b.y + s - 1), k: 'b', b, i });
      const h = ART.heightOf(b);
      if (h > 20 && def.style !== 'park' && def.style !== 'plaza') {
        const sl = Math.min(h * 0.55, 160) / HH / 2;
        const m = 0.12;
        const a = L(b.x + m, b.y + m), c = L(b.x + s - m, b.y + m), d2 = L(b.x + s - m, b.y + s - m), e = L(b.x + m, b.y + s - m);
        const off = [sl * HW * 0.9, sl * HH * 0.35];
        shadowPath.moveTo(a[0], a[1]); shadowPath.lineTo(a[0] + off[0], a[1] + off[1]); shadowPath.lineTo(c[0] + off[0], c[1] + off[1]); shadowPath.lineTo(d2[0] + off[0], d2[1] + off[1]); shadowPath.lineTo(d2[0], d2[1]); shadowPath.lineTo(e[0], e[1]); shadowPath.closePath();
      }
    });
    S.stops.forEach(st => { const def = B[MODES[st.m].stop]; if (def.overlay) objs.push({ d: st.x + st.y, k: 's', st }); });
    for (let i = 0; i < N; i++) {
      const tr = S.terrain[i]; if (tr !== ST.T_TREES && tr !== ST.T_ROCK) continue;
      if (G().occ && G().occ[i] >= 0) continue;
      const x = i % MAP, y = (i / MAP) | 0;
      objs.push({ d: x + y, k: tr === ST.T_TREES ? 't' : 'r', x, y, h: U.hash2(x, y, S.seed) });
    }
    objs.sort((a, b) => a.d - b.d || (a.k === 'b' ? a.b.x : a.x || 0) - (b.k === 'b' ? b.b.x : b.x || 0));
  }
  const G = () => SIM.G;

  // tree sprite cache
  let treeSpr = null;
  function getTreeSprites() {
    if (treeSpr) return treeSpr;
    treeSpr = [];
    for (const night of [0, 1]) for (let v = 0; v < 3; v++) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 96; const g = c.getContext('2d'); g.scale(2, 2);
      const A = ART.mk(g, 32, 24);
      const cols = ['#5fae5a', '#4f9e55', '#74b85e'];
      const pos = [[[0.3, 0.35], [0.7, 0.4], [0.45, 0.75]], [[0.5, 0.3], [0.3, 0.65], [0.75, 0.7]], [[0.4, 0.4], [0.7, 0.75]]][v];
      for (const [u, vv] of pos) A.tree(u, vv, 0.85, night ? U.shade(cols[v], -0.55) : cols[v]);
      treeSpr.push(c);
    }
    return treeSpr;
  }

  // ---------- vehicles ----------
  function spawnCars() {
    const g = G(); if (!g.conn) return;
    const roads = []; for (let i = 0; i < N; i++) if (S.road[i] && g.conn[i]) roads.push(i);
    const E = g.eco || {};
    const target = Math.min(S.settings.quality === 'low' ? 50 : 140, Math.round(roads.length * 0.18 + Math.sqrt(E.pop || 0) * 0.5) * U.clamp(0.5 + (E.cong || 0), 0.5, 1.4));
    while (cars.length > target) cars.pop();
    const cols = ['#e5484d', '#ffffff', '#3b82f6', '#f5c518', '#2f9e6b', '#222831', '#ff8a3d', '#9aa5b1'];
    while (cars.length < target && roads.length) {
      const t = roads[Math.floor(Math.random() * roads.length)];
      cars.push({ x: t % MAP, y: (t / MAP) | 0, nx: t % MAP, ny: (t / MAP) | 0, p: 1, sp: 0.6 + Math.random() * 0.6, col: cols[Math.floor(Math.random() * cols.length)], taxi: Math.random() < 0.08 });
    }
  }
  function stepCars(dt) {
    const g = G();
    for (const c of cars) {
      const load = g.roadLoad ? g.roadLoad[c.ny * MAP + c.nx] || 0 : 0;
      c.p += dt * c.sp * (load > 1 ? 1 / (0.5 + load) : 1);
      if (c.p >= 1) {
        c.x = c.nx; c.y = c.ny; c.p = 0;
        const opts = [];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = c.x + dx, ny = c.y + dy; if (nx < 0 || ny < 0 || nx >= MAP || ny >= MAP) continue;
          if (S.road[ny * MAP + nx] && !(c.px === nx && c.py === ny)) opts.push([nx, ny]);
        }
        if (!opts.length) { if (c.px != null) opts.push([c.px, c.py]); else { c.p = 1; continue; } }
        const [nx, ny] = opts[Math.floor(Math.random() * opts.length)];
        c.px = c.x; c.py = c.y; c.nx = nx; c.ny = ny;
      }
    }
  }
  function lineVehicles() {
    const out = [];
    G().lines.forEach((li, k) => {
      if (!li.ok || li.path.length < 2) return; const ln = S.lines[k]; if (!ln) return;
      const md = MODES[li.m];
      const n = Math.min(ln.veh, 8);
      const total = li.len * 2;
      for (let i = 0; i < n; i++) {
        let d = ((time * md.speed * 0.6) + total * i / n) % total;
        const fwd = d < li.len; if (!fwd) d = total - d;
        // walk path
        let acc = 0, px = li.path[0][0], py = li.path[0][1], dir = [1, 0];
        for (let j = 1; j < li.path.length; j++) {
          const a = li.path[j - 1], b = li.path[j]; const sl = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (acc + sl >= d) { const t = sl ? (d - acc) / sl : 0; px = a[0] + (b[0] - a[0]) * t; py = a[1] + (b[1] - a[1]) * t; dir = [(b[0] - a[0]) / (sl || 1), (b[1] - a[1]) / (sl || 1)]; break; }
          acc += sl; px = b[0]; py = b[1];
        }
        if (!fwd) dir = [-dir[0], -dir[1]];
        out.push({ m: li.m, x: px, y: py, dir, col: ln.col, elev: md.elev, tier: ln.tier });
      }
    });
    return out;
  }

  // ---------- particles ----------
  function puff(tx, ty, n = 8, col = '#fff') { const [wx, wy] = iso(tx, ty); for (let i = 0; i < n; i++) parts.push({ x: wx + (Math.random() - 0.5) * 30, y: wy + HH + (Math.random() - 0.5) * 12, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, life: 0.8 + Math.random() * 0.4, t: 0, r: 4 + Math.random() * 5, col }); }
  function sparkle(tx, ty, h = 30) { const [wx, wy] = iso(tx, ty); for (let i = 0; i < 14; i++) parts.push({ x: wx + (Math.random() - 0.5) * 36, y: wy + HH - Math.random() * h, vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 40, life: 0.9, t: 0, r: 2, col: '#ffe066', star: 1 }); }
  function floatText(tx, ty, txt, col = '#ffe066', z = 30) { const [wx, wy] = iso(tx, ty); floaters.push({ x: wx, y: wy + HH - z, txt, col, t: 0 }); }

  // ---------- frame ----------
  function nightness() {
    const t = dayT;
    if (t < 0.62) return 0; if (t < 0.72) return (t - 0.62) / 0.1; if (t < 0.9) return 1; return 1 - (t - 0.9) / 0.1;
  }
  let detail = 1;
  function frame(dt) {
    // iOS can report a stale size around rotation: keep the backing store matched to the CSS size every frame
    if (cv.clientWidth !== W || cv.clientHeight !== H || cv.width !== Math.round(W * DPR)) resize();
    time += dt; dayT = (dayT + dt / CYCLE) % 1;
    if (cam.tx != null) { const k = Math.min(1, dt * 5); cam.x += (cam.tx - cam.x) * k; cam.y += (cam.ty - cam.y) * k; cam.z += (cam.tz - cam.z) * k; if (Math.abs(cam.tx - cam.x) < 1 && Math.abs(cam.tz - cam.z) < 0.01) cam.tx = null; }
    clampCam();
    const g = G();
    if (groundDirty || !paths) { buildGround(); buildObjects(); spawnCars(); }
    const nf = nightness();
    { const need = DPR * cam.z; const t = need <= 0.6 ? 0.5 : need <= 1.1 ? 1 : need <= 1.6 ? 1.5 : 2; const lo = { 2: 1.6, 1.5: 1.1, 1: 0.6, 0.5: 0 }[detail]; if (t > detail || need < lo - 0.1) detail = t; }
    ART.beginFrame(groundDirty ? 1e9 : 7);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, U.mix('#bfe3f2', '#0d1426', nf)); bg.addColorStop(1, U.mix('#e6f2e8', '#141b2e', nf));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // world transform
    const z = cam.z;
    ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (W / 2 - cam.x * z), DPR * (H / 2 - cam.y * z));
    // slab
    const top = L(0, 0), rt = L(MAP, 0), bt = L(MAP, MAP), lf = L(0, MAP); const th = 26;
    ctx.fillStyle = U.mix('#8a6f55', '#2a2420', nf); ctx.beginPath(); ctx.moveTo(lf[0], lf[1]); ctx.lineTo(bt[0], bt[1]); ctx.lineTo(bt[0], bt[1] + th); ctx.lineTo(lf[0], lf[1] + th); ctx.fill();
    ctx.fillStyle = U.mix('#6e5743', '#201b18', nf); ctx.beginPath(); ctx.moveTo(bt[0], bt[1]); ctx.lineTo(rt[0], rt[1]); ctx.lineTo(rt[0], rt[1] + th); ctx.lineTo(bt[0], bt[1] + th); ctx.fill();
    // ground
    const gk = ['grass', 'grass2', 'grassL', 'grassL2', 'forest', 'forestL', 'sand', 'sandL', 'rock', 'rockL', 'water', 'side', 'bridge', 'rail', 'asph1', 'asph2', 'asph3', 'median', 'zebra', 'dash', 'yellow'];
    for (const k of gk) if (paths[k]) { const base = GC[k]; const nk = GN[k] || GN[k.replace(/L2?$/, '')] || null; ctx.fillStyle = nf > 0 && base[0] === '#' ? U.mix(base, nk || U.shade(base, -0.65), nf * 0.85) : base; ctx.fill(paths[k]); }
    // water shimmer
    if (S.settings.quality !== 'low') {
      ctx.strokeStyle = nf > 0.5 ? 'rgba(160,200,255,.18)' : 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
      ctx.beginPath();
      const vis = visRange();
      for (let y = vis.y0; y <= vis.y1; y++) for (let x = vis.x0; x <= vis.x1; x++) {
        if (S.terrain[y * MAP + x] !== ST.T_WATER || S.road[y * MAP + x]) continue;
        const ph = U.hash2(x, y, 3) * 6.28; const s = Math.sin(time * 1.3 + ph);
        if (s < 0.3) continue;
        const [sx, sy] = iso(x + 0.3 + 0.2 * Math.sin(ph), y + 0.5); ctx.moveTo(sx - 6, sy + HH * 0.2); ctx.lineTo(sx + 6 * s, sy + HH * 0.2);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = nf > 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(40,60,40,.18)'; ctx.lineWidth = 1.5 / z; ctx.setLineDash([6 / z, 6 / z]); ctx.stroke(paths.border); ctx.setLineDash([]);
    // locked district veil
    if (view.showDist) drawDistrictPlates(nf);
    // overlays
    if (view.overlay) drawOverlay(view.overlay);
    // shadows
    if (shadowPath && nf < 0.95) { ctx.fillStyle = `rgba(20,30,40,${0.16 * (1 - nf)})`; ctx.fill(shadowPath); }
    // street lights at night
    if (nf > 0.2) drawStreetGlow(nf);
    // objects + vehicles, depth merged
    stepCars(dt);
    const lv = lineVehicles();
    const groundV = [];
    for (const c of cars) { const x = c.x + (c.nx - c.x) * c.p, y = c.y + (c.ny - c.y) * c.p; groundV.push({ k: 'car', c, x, y, d: Math.floor(x + 0.5) + Math.floor(y + 0.5) }); }
    for (const v of lv) if (!v.elev) groundV.push({ k: 'lv', v, x: v.x, y: v.y, d: Math.floor(v.x) + Math.floor(v.y) });
      else for (let c = 0; c < 3; c++) { const x = v.x - v.dir[0] * c * 0.55, y = v.y - v.dir[1] * c * 0.55; groundV.push({ k: 'car3', v, x, y, d: Math.floor(x) + Math.floor(y) + 0.6 }); }
    for (const e of elevPieces()) groundV.push(e);
    groundV.sort((a, b) => a.d - b.d);
    const vis = visRange(4);
    let vi = 0;
    const night = nf > 0.5;
    const trees = getTreeSprites();
    for (const o of objs) {
      while (vi < groundV.length && groundV[vi].d <= o.d) drawVehicle(groundV[vi++], nf);
      const ox = o.k === 'b' ? o.b.x : o.k === 's' ? o.st.x : o.x, oy = o.k === 'b' ? o.b.y : o.k === 's' ? o.st.y : o.y;
      if (ox < vis.x0 - 2 || ox > vis.x1 + 2 || oy < vis.y0 - 2 || oy > vis.y1 + 8) continue;
      if (o.k === 'b') drawBuilding(o.b, nf, o.i);
      else if (o.k === 't') { const [sx, sy] = iso(o.x, o.y); ctx.drawImage(trees[(night ? 3 : 0) + Math.floor(o.h * 3)], sx - 32, sy - 24 + HH * 0, 64, 48); }
      else if (o.k === 'r') drawRock(o, nf);
      else if (o.k === 's') drawStop(o.st, nf);
    }
    while (vi < groundV.length) drawVehicle(groundV[vi++], nf);
    // previews
    drawPreviews();
    // particles
    drawParticles(dt);
    // clouds & airship
    drawSky(dt, nf);
    // night tint over everything world (subtle)
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (nf > 0) { ctx.fillStyle = `rgba(12,18,48,${0.18 * nf})`; ctx.fillRect(0, 0, W, H); }
    drawLabels(nf);
  }
  function visRange(pad = 2) {
    const c = [s2t(0, 0), s2t(W, 0), s2t(0, H), s2t(W, H)];
    const xs = c.map(a => a[0]), ys = c.map(a => a[1]);
    return { x0: Math.max(0, Math.min(...xs) - pad), x1: Math.min(MAP - 1, Math.max(...xs) + pad), y0: Math.max(0, Math.min(...ys) - pad), y1: Math.min(MAP - 1, Math.max(...ys) + pad) };
  }
  function drawBuilding(b, nf, idx) {
    const def = B[b.t];
    if (def.style === 'wheel') return drawWheel(b, nf);
    const [sx, sy] = iso(b.x, b.y);
    const sc = ART.cache;
    const blend = nf > 0.02 && nf < 0.98;
    const dl = blend ? Math.max(0.5, detail - 0.5) : detail; // dusk/dawn needs two images per building, keep them lighter
    const spD = (nf < 0.98) ? ART.sprite(b, false, dl) : null;
    const spN = (nf > 0.02) ? ART.sprite(b, true, dl) : null;
    const sp = spD || spN; const k = 1 / (sp.cv.width / sp.w);
    const bi = G().bi[idx != null ? idx : S.blds.indexOf(b)];
    if (spD) ctx.drawImage(spD.cv, sx - spD.ox, sy - spD.oy, spD.w, spD.h);
    if (spN) { if (blend) ctx.globalAlpha = nf; ctx.drawImage(spN.cv, sx - spN.ox, sy - spN.oy, spN.w, spN.h); ctx.globalAlpha = 1; }
    // status badge: unconnected
    if (bi && !bi.conn && def.c !== 'trn') {
      const h = ART.heightOf(b); const [cx, cy] = iso(b.x + def.s / 2, b.y + def.s / 2);
      const bob = Math.sin(time * 4) * 2;
      ctx.fillStyle = '#ff5d5d'; ctx.beginPath(); ctx.arc(cx, cy - h - 12 + bob, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('!', cx, cy - h - 8 + bob);
    }
    // smoke
    if ((def.style === 'factory') && bi && bi.conn && Math.random() < 0.08 * (S.settings.quality === 'low' ? 0.3 : 1)) {
      const h = 10 + ART.floorsOf(b) * 5 + 30; const [cx, cy] = iso(b.x + 0.25, b.y + 0.25);
      parts.push({ x: cx, y: cy - h + HH * 0.5, vx: 6 + Math.random() * 6, vy: -12 - Math.random() * 8, life: 2.5, t: 0, r: 3, col: def.pol > 10 ? '#6b6b6b' : '#d8d8d8', grow: 1 });
    }
  }
  function drawWheel(b, nf) {
    const [sx, sy] = iso(b.x + 1, b.y + 1);
    ctx.fillStyle = nf > 0.5 ? '#3a3f48' : '#d6d0c6'; ctx.beginPath(); ctx.moveTo(...iso(b.x + 0.1, b.y + 0.1)); ctx.lineTo(...iso(b.x + 1.9, b.y + 0.1)); ctx.lineTo(...iso(b.x + 1.9, b.y + 1.9)); ctx.lineTo(...iso(b.x + 0.1, b.y + 1.9)); ctx.fill();
    const cx = sx, cy = sy + HH - 75, R = 62;
    ctx.strokeStyle = nf > 0.5 ? '#9aa' : '#8a9099'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - 22, sy + HH); ctx.lineTo(cx, cy); ctx.lineTo(cx + 22, sy + HH); ctx.stroke();
    ctx.strokeStyle = nf > 0.5 ? '#ff6fb5' : '#f2f2f2'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(cx, cy, R * 0.55, R, 0, 0, 7); ctx.stroke();
    const n = 16, rot = time * 0.15;
    ctx.lineWidth = 0.8; ctx.strokeStyle = nf > 0.5 ? 'rgba(255,150,210,.6)' : '#c8c8c8';
    for (let i = 0; i < n; i++) { const a = rot + i / n * 6.283; const px = cx + Math.cos(a) * R * 0.55, py = cy + Math.sin(a) * R; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke(); ctx.fillStyle = ['#ff5d5d', '#ffd23f', '#4cc3ff', '#2fd3a0'][i % 4]; ctx.fillRect(px - 3, py - 2, 6, 6); }
  }
  function drawRock(o, nf) {
    const [sx, sy] = iso(o.x, o.y); const c = nf > 0.5 ? '#4a4844' : '#a39b8c';
    ctx.fillStyle = U.shade(c, -0.2); ctx.beginPath(); ctx.moveTo(sx - 18, sy + HH + 4); ctx.lineTo(sx - 8, sy + HH - 12 - o.h * 8); ctx.lineTo(sx + 6, sy + HH - 8); ctx.lineTo(sx + 16, sy + HH + 3); ctx.lineTo(sx, sy + HH + 10); ctx.fill();
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(sx - 18, sy + HH + 4); ctx.lineTo(sx - 8, sy + HH - 12 - o.h * 8); ctx.lineTo(sx - 2, sy + HH + 2); ctx.lineTo(sx, sy + HH + 10); ctx.fill();
  }
  function drawStop(st, nf) {
    const [sx, sy] = iso(st.x, st.y); const col = st.m === 'tram' ? '#ff6b6b' : '#ffb020';
    const A = ART.mk(ctx, sx, sy);
    A.box(0.62, 0.15, 0.82, 0.45, 0, 1, '#ccc', '#bbb', '#aaa');
    A.box(0.62, 0.15, 0.66, 0.45, 1, 12, 'rgba(200,230,255,.8)', 'rgba(170,210,240,.7)', 'rgba(150,190,220,.7)');
    A.box(0.58, 0.12, 0.86, 0.48, 12, 14, col, U.shade(col, -0.1), U.shade(col, -0.3));
    const [px, py] = A.P(0.86, 0.5, 0); ctx.fillStyle = '#555'; ctx.fillRect(px - 0.5, py - 20, 1.2, 20); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py - 21, 3.5, 0, 7); ctx.fill();
  }
  function drawVehicle(o, nf) {
    if (o.k === 'el') return drawPiece(o, nf);
    if (o.k === 'car3') return drawTrainCar(o.v, o.x, o.y, nf);
    if (o.k === 'car') {
      const c = o.c; const dx = c.nx - c.x, dy = c.ny - c.y;
      // lane offset (right-hand traffic)
      const ox = -dy * 0.17, oy = dx * 0.17;
      const x = o.x + 0.5 + ox, y = o.y + 0.5 + oy;
      drawCarAt(x, y, dx, dy, c.taxi ? '#f5c518' : c.col, 0.22, 0.12, 6, nf);
    } else {
      const v = o.v; const len = v.m === 'tram' ? 0.62 : v.m === 'ferry' ? 0.5 : 0.42;
      const ox = -v.dir[1] * 0.15, oy = v.dir[0] * 0.15;
      if (v.m === 'ferry') drawBoat(v.x, v.y, v.dir, v.col, nf);
      else drawCarAt(v.x + ox, v.y + oy, v.dir[0], v.dir[1], v.col, len, 0.15, v.m === 'tram' ? 10 : 11, nf, true);
    }
  }
  function drawCarAt(x, y, dx, dy, col, len, wid, h, nf, bus) {
    const A = ART.mk(ctx, 0, 0);
    const hl = len / 2, hw = wid / 2;
    const ax = Math.abs(dx) > Math.abs(dy);
    const u0 = x - (ax ? hl : hw), u1 = x + (ax ? hl : hw), v0 = y - (ax ? hw : hl), v1 = y + (ax ? hw : hl);
    const dark = nf > 0.5;
    A.box(u0, v0, u1, v1, 1, h * 0.55, U.shade(col, dark ? -0.4 : 0.15), U.shade(col, dark ? -0.5 : -0.05), U.shade(col, dark ? -0.6 : -0.25));
    if (bus) { A.box(u0, v0, u1, v1, h * 0.55, h, U.shade(col, dark ? -0.3 : 0.25), dark ? '#ffe9a8' : '#cfe6f2', dark ? '#e8d090' : '#a9c8da'); }
    else { const k = 0.25; const cu0 = ax ? u0 + len * k : u0, cu1 = ax ? u1 - len * k : u1, cv0 = ax ? v0 : v0 + len * k, cv1 = ax ? v1 : v1 - len * k; A.box(cu0, cv0, cu1, cv1, h * 0.55, h, U.shade(col, dark ? -0.3 : 0.25), dark ? '#2a3140' : '#9cc4d8', dark ? '#222a36' : '#86aec4'); }
    if (nf > 0.3) { const [fx, fy] = A.P(x + dx * hl, y + dy * hl, 3); ctx.fillStyle = `rgba(255,240,180,${nf * 0.8})`; ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, 7); ctx.fill(); }
  }
  function drawBoat(x, y, dir, col, nf) {
    const [sx, sy] = iso(x, y);
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(sx - dir[0] * 14, sy - dir[1] * 6, 10, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#f4f4f4'; ctx.beginPath(); ctx.ellipse(sx, sy - 2, 13, 6, Math.atan2(dir[1] * HH, dir[0] * HW - dir[1] * HW) * 0, 0, 7); ctx.fill();
    ctx.fillStyle = col; ctx.fillRect(sx - 6, sy - 10, 12, 6);
  }
  let elevCache = null, elevKey = '';
  function elevPieces() {
    const lines = G().lines; const key = lines.map(l => l.id + ':' + l.path.length + ':' + l.ok).join('|');
    if (key === elevKey && elevCache) return elevCache;
    elevKey = key; elevCache = [];
    lines.forEach(li => {
      if (!li.ok) return; const md = MODES[li.m]; if (!md.elev) return;
      for (let i = 1; i < li.path.length; i++) {
        const a = li.path[i - 1], b = li.path[i]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = Math.max(1, Math.ceil(len / 0.5));
        for (let j = 0; j < n; j++) {
          const t0 = j / n, t1 = (j + 1) / n;
          const x0 = a[0] + (b[0] - a[0]) * t0, y0 = a[1] + (b[1] - a[1]) * t0, x1 = a[0] + (b[0] - a[0]) * t1, y1 = a[1] + (b[1] - a[1]) * t1;
          const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
          const pil = (Math.round((i * 7 + j)) % 3 === 0) && j > 0;
          elevCache.push({ k: 'el', d: Math.floor(mx) + Math.floor(my) + 0.5, x0, y0, x1, y1, e: md.elev, col: li.col, pil, px: x0, py: y0 });
        }
      }
    });
    elevCache.sort((p, q) => p.d - q.d);
    return elevCache;
  }
  function drawPiece(o, nf) {
    const [ax, ay] = iso(o.x0, o.y0), [bx, by] = iso(o.x1, o.y1); const e = o.e;
    if (o.pil) { ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.beginPath(); ctx.ellipse(ax + 3, ay + 1, 5, 2, 0, 0, 7); ctx.fill(); ctx.fillStyle = nf > 0.5 ? '#3c4048' : '#a8a299'; ctx.fillRect(ax - 2, ay - e, 4, e); }
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay - e); ctx.lineTo(bx, by - e);
    ctx.strokeStyle = nf > 0.5 ? '#2b2f36' : '#8f8a82'; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = nf > 0.5 ? '#454a54' : '#cfc9bf'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = o.col; ctx.lineWidth = 1.5; ctx.stroke();
  }
  function drawTrainCar(v, x, y, nf) {
    const [sx, sy] = iso(x, y); const e = v.elev;
    const ang = Math.atan2((v.dir[0] + v.dir[1]) * HH, (v.dir[0] - v.dir[1]) * HW);
    ctx.save(); ctx.translate(sx, sy - e - 4); ctx.rotate(ang);
    const L = v.m === 'maglev' ? 13 : 11;
    ctx.fillStyle = nf > 0.5 ? '#3a404a' : '#f2f2f2'; ctx.fillRect(-L, -5, L * 2, 9);
    ctx.fillStyle = v.col; ctx.fillRect(-L, 1, L * 2, 3);
    ctx.fillStyle = nf > 0.5 ? '#ffe9a8' : '#6e8ca8'; for (let w = -L + 2; w < L - 1; w += 5) ctx.fillRect(w, -3, 3, 3);
    ctx.restore();
  }
  function drawStreetGlow(nf) {
    const vis = visRange();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,190,90,${0.07 * nf})`;
    for (let y = vis.y0; y <= vis.y1; y++) for (let x = vis.x0; x <= vis.x1; x++) {
      const i = y * MAP + x; if (!S.road[i] || (x + y) % 2) continue;
      const [sx, sy] = iso(x + 0.5, y + 0.5); ctx.beginPath(); ctx.ellipse(sx, sy, 26, 13, 0, 0, 7); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  function drawDistrictPlates(nf) {
    for (let d = 0; d < DN * DN; d++) {
      const di = S.dist[d]; const dx = d % DN, dy = Math.floor(d / DN);
      const p = new Path2D(); const a = L(dx * DIST, dy * DIST), b = L(dx * DIST + DIST, dy * DIST), c = L(dx * DIST + DIST, dy * DIST + DIST), e = L(dx * DIST, dy * DIST + DIST);
      p.moveTo(...a); p.lineTo(...b); p.lineTo(...c); p.lineTo(...e); p.closePath();
      if (!di.own) { const can = SIM.districtAdj(S, d); ctx.fillStyle = view.distSel === d ? 'rgba(255,210,63,.35)' : can ? 'rgba(46,196,214,.18)' : 'rgba(20,24,40,.28)'; ctx.fill(p); }
      if (view.distSel === d) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3 / cam.z; ctx.stroke(p); }
    }
  }
  function heat(v) { // 0..1+ -> color
    v = U.clamp(v, 0, 1.4) / 1.4;
    const r = v < 0.5 ? Math.round(80 + v * 2 * 175) : 255, g = v < 0.5 ? 220 : Math.round(220 - (v - 0.5) * 2 * 180);
    return `rgba(${r},${g},70,.75)`;
  }
  function drawOverlay(kind) {
    const g = G(); const vis = visRange();
    ctx.fillStyle = 'rgba(15,20,35,.35)'; ctx.beginPath(); ctx.moveTo(...L(0, 0)); ctx.lineTo(...L(MAP, 0)); ctx.lineTo(...L(MAP, MAP)); ctx.lineTo(...L(0, MAP)); ctx.fill();
    for (let y = vis.y0; y <= vis.y1; y++) for (let x = vis.x0; x <= vis.x1; x++) {
      const i = y * MAP + x; let col = null;
      if (kind === 'traffic') { if (S.road[i]) col = g.conn[i] ? heat(g.roadLoad[i] || 0) : 'rgba(255,60,60,.9)'; }
      else if (kind === 'cov') { const v = g.grids.tcov[i]; if (v > 0) col = `rgba(46,196,214,${Math.min(0.85, v * 0.9)})`; }
      else if (kind === 'hap') { const bi = g.occ[i]; if (bi >= 0 && B[S.blds[bi].t].c === 'res') { const h = U.clamp((g.bi[bi].hl || 50) - (g.eco.pens ? g.eco.pens.traffic + g.eco.pens.unemp : 0), 0, 100); col = heat(1.4 - h / 100 * 1.4); } }
      else if (kind === 'pol') { const v = g.grids.pol[i]; if (v > 0.5) col = `rgba(160,110,60,${Math.min(0.85, v / 20)})`; }
      else if (kind === 'svc') { const v = g.grids.green[i] + g.grids.health[i] + g.grids.edu[i] + g.grids.safety[i]; if (v > 0) col = `rgba(255,122,138,${Math.min(0.8, v / 60)})`; }
      if (col) { ctx.fillStyle = col; const p = new Path2D(); diamond(p, x, y, 0.04); ctx.fill(p); }
    }
  }
  function ringAt(cx, cy, r, col) {
    ctx.save(); ctx.translate(...iso(cx, cy)); ctx.scale(1, 0.5); ctx.rotate(Math.PI / 4);
    ctx.beginPath(); ctx.arc(0, 0, r * HW * 1.414, 0, 7); ctx.fillStyle = col.replace(/[\d.]+\)$/, '0.12)'); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2 / cam.z; ctx.setLineDash([8 / cam.z, 6 / cam.z]); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  function drawPreviews() {
    const pulse = 0.55 + Math.sin(time * 5) * 0.25;
    if (view.sel) {
      const s = view.sel;
      if (s.b) {
        const def = B[s.b.t]; const p = new Path2D();
        for (let dy = 0; dy < def.s; dy++) for (let dx = 0; dx < def.s; dx++) diamond(p, s.b.x + dx, s.b.y + dy);
        ctx.strokeStyle = `rgba(255,230,90,${pulse})`; ctx.lineWidth = 3 / cam.z; ctx.stroke(p);
        if (def.fx && def.fx.r) ringAt(s.b.x + def.s / 2, s.b.y + def.s / 2, def.fx.r + Math.floor((s.b.l - 1) / 5), 'rgba(255,122,138,.9)');
        if (def.mode) ringAt(s.b.x + 0.5, s.b.y + 0.5, MODES[def.mode].r, 'rgba(46,196,214,.9)');
      }
      if (s.st) { ringAt(s.st.x + 0.5, s.st.y + 0.5, MODES[s.st.m].r, 'rgba(46,196,214,.9)'); }
      if (s.line != null) { const li = G().lines.find(l => l.id === s.line); if (li && li.ok) { const md = MODES[li.m]; ctx.beginPath(); li.path.forEach(([x, y], i) => { const [sx, sy] = iso(x, y); i ? ctx.lineTo(sx, sy - md.elev) : ctx.moveTo(sx, sy - md.elev); }); ctx.strokeStyle = `rgba(255,255,255,${pulse})`; ctx.lineWidth = 5 / cam.z + 2; ctx.stroke(); } }
    }
    if (view.ghost) {
      const gh = view.ghost; const def = B[gh.id];
      const p = new Path2D(); for (let dy = 0; dy < def.s; dy++) for (let dx = 0; dx < def.s; dx++) diamond(p, gh.x + dx, gh.y + dy);
      ctx.fillStyle = gh.ok ? 'rgba(62,224,168,.35)' : 'rgba(255,93,93,.4)'; ctx.fill(p);
      ctx.strokeStyle = gh.ok ? '#3ee0a8' : '#ff5d5d'; ctx.lineWidth = 2 / cam.z; ctx.stroke(p);
      if (!def.overlay) { const sp = ART.sprite({ t: gh.id, l: 1, v: 1, x: gh.x, y: gh.y }, false); const [sx, sy] = iso(gh.x, gh.y); ctx.globalAlpha = 0.6; ctx.drawImage(sp.cv, sx - sp.ox, sy - sp.oy, sp.w, sp.h); ctx.globalAlpha = 1; }
      if (def.fx && def.fx.r) ringAt(gh.x + def.s / 2, gh.y + def.s / 2, def.fx.r, 'rgba(255,122,138,.9)');
      if (def.mode) ringAt(gh.x + 0.5, gh.y + 0.5, MODES[def.mode].r, 'rgba(46,196,214,.9)');
    }
    if (view.roadPrev) {
      const p = new Path2D(), bad = new Path2D();
      for (const [x, y, ok] of view.roadPrev) diamond(ok ? p : bad, x, y, 0.05);
      ctx.fillStyle = 'rgba(62,224,168,.5)'; ctx.fill(p); ctx.fillStyle = 'rgba(255,93,93,.35)'; ctx.fill(bad);
    }
    if (view.linePrev) {
      const lp = view.linePrev; const md = MODES[lp.m];
      // candidate stops
      for (const st of S.stops) if (st.m === lp.m) { const [sx, sy] = iso(st.x + 0.5, st.y + 0.5); ctx.fillStyle = lp.ids.includes(st.id) ? md.col : 'rgba(255,255,255,.85)'; ctx.strokeStyle = md.col; ctx.lineWidth = 3 / cam.z; ctx.beginPath(); ctx.arc(sx, sy - md.elev, 8 + pulse * 3, 0, 7); ctx.fill(); ctx.stroke(); }
      const pts = lp.ids.map(id => S.stops.find(s => s.id === id)).filter(Boolean);
      if (lp.base) pts.unshift(...lp.base);
      if (pts.length > 1) { ctx.beginPath(); pts.forEach((s, i) => { const [sx, sy] = iso(s.x + 0.5, s.y + 0.5); i ? ctx.lineTo(sx, sy - md.elev) : ctx.moveTo(sx, sy - md.elev); }); ctx.strokeStyle = md.col; ctx.lineWidth = 4 / cam.z + 1; ctx.setLineDash([10 / cam.z, 6 / cam.z]); ctx.stroke(); ctx.setLineDash([]); }
      pts.forEach((s, i) => { const [sx, sy] = iso(s.x + 0.5, s.y + 0.5); ctx.fillStyle = '#fff'; ctx.font = `bold ${12 / cam.z + 4}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(String(i + 1), sx, sy - md.elev - 14); });
    }
  }
  function drawParticles(dt) {
    for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.grow) p.r += dt * 4; }
    parts = parts.filter(p => p.t < p.life);
    if (parts.length > 400) parts.splice(0, parts.length - 400);
    for (const p of parts) { const a = 1 - p.t / p.life; ctx.globalAlpha = a * (p.grow ? 0.5 : 0.9); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    for (const f of floaters) f.t += dt;
    floaters = floaters.filter(f => f.t < 1.6);
    ctx.textAlign = 'center';
    for (const f of floaters) {
      const a = f.t < 1.2 ? 1 : 1 - (f.t - 1.2) / 0.4; ctx.globalAlpha = a;
      ctx.font = `800 ${Math.max(11, 13 / Math.sqrt(cam.z))}px ui-rounded, system-ui`;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.strokeText(f.txt, f.x, f.y - f.t * 30); ctx.fillStyle = f.col; ctx.fillText(f.txt, f.x, f.y - f.t * 30);
    }
    ctx.globalAlpha = 1;
  }
  function drawSky(dt, nf) {
    if (S.settings.quality !== 'low' && cam.z < 1.2) {
      for (const c of clouds) {
        c.x += c.v * dt; c.y -= c.v * dt * 0.3; if (c.x > MAP + 8) { c.x = -8; c.y = Math.random() * MAP; }
        const [sx, sy] = iso(c.x, c.y);
        const a = (1.2 - cam.z) * 0.6;
        ctx.fillStyle = `rgba(20,30,40,${0.06 * a})`; ctx.beginPath(); ctx.ellipse(sx + 60, sy + 40, 80 * c.s, 30 * c.s, 0, 0, 7); ctx.fill();
        ctx.fillStyle = nf > 0.5 ? `rgba(120,130,170,${0.25 * a})` : `rgba(255,255,255,${0.55 * a})`;
        for (const [ox, oy, r] of [[0, 0, 40], [35, 8, 30], [-35, 8, 28], [10, -15, 26]]) { ctx.beginPath(); ctx.ellipse(sx + ox * c.s, sy - 220 + oy * c.s, r * c.s * 1.4, r * c.s * 0.8, 0, 0, 7); ctx.fill(); }
      }
    }
    const ev = S.events.find(e => e.k === 'airship');
    if (ev) {
      if (!airship) airship = { x: -4, y: MAP * Math.random(), t: 0 };
      airship.x += dt * 1.8; if (airship.x > MAP + 6) airship.x = -4;
      const [sx, sy0] = iso(airship.x, airship.y); const sy = sy0 - 170 + Math.sin(time * 2) * 6;
      airship.sx = sx; airship.sy = sy;
      ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.beginPath(); ctx.ellipse(sx + 20, sy0 + 10, 30, 10, 0, 0, 7); ctx.fill();
      const g = ctx.createLinearGradient(0, sy - 16, 0, sy + 16); g.addColorStop(0, '#ffe58a'); g.addColorStop(1, '#e0a420');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(sx, sy, 38, 15, -0.12, 0, 7); ctx.fill();
      ctx.fillStyle = '#c47f12'; ctx.beginPath(); ctx.moveTo(sx - 36, sy + 2); ctx.lineTo(sx - 48, sy - 10); ctx.lineTo(sx - 46, sy + 12); ctx.fill();
      ctx.fillStyle = '#7a4f10'; ctx.fillRect(sx - 9, sy + 13, 18, 6);
      ctx.fillStyle = '#fff'; ctx.font = '900 12px ui-rounded,system-ui'; ctx.textAlign = 'center'; ctx.fillText('$', sx, sy + 4);
      const r = 46 + Math.sin(time * 6) * 4; ctx.strokeStyle = 'rgba(255,230,120,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.stroke();
    } else airship = null;
  }
  function hitAirship(sx, sy) { if (!airship || airship.sx == null) return false; const [wx, wy] = s2w(sx, sy); return Math.hypot(wx - airship.sx, wy - airship.sy) < 60; }
  function drawLabels(nf) {
    if (!S.settings.labels) return;
    ctx.textAlign = 'center';
    if (cam.z < 0.75 || view.showDist) {
      for (let d = 0; d < DN * DN; d++) {
        const di = S.dist[d]; const [wx, wy] = iso((d % DN) * DIST + 5, Math.floor(d / DN) * DIST + 5);
        const [sx, sy] = w2s(wx, wy + HH);
        if (sx < -100 || sy < -50 || sx > W + 100 || sy > H + 50) continue;
        const t = di.n; const sub = di.own ? '' : (SIM.districtAdj(S, d) ? 'For sale · ' : 'Locked · ') + D.DIST_SPEC.find(s => s.id === di.spec).desc;
        ctx.font = '800 13px ui-rounded,system-ui'; let w = ctx.measureText(t).width; ctx.font = '700 10.5px ui-rounded,system-ui'; w = Math.max(w, ctx.measureText(sub).width) + 20;
        const h = sub ? 36 : 24;
        ctx.fillStyle = di.own ? 'rgba(15,22,38,.78)' : 'rgba(15,22,38,.62)'; roundRect(sx - w / 2, sy - 13, w, h, 12); ctx.fill();
        ctx.font = '800 13px ui-rounded,system-ui'; ctx.fillStyle = di.own ? '#fff' : 'rgba(255,255,255,.8)'; ctx.fillText(t, sx, sy + 4);
        if (sub) { ctx.font = '700 10.5px ui-rounded,system-ui'; ctx.fillStyle = SIM.districtAdj(S, d) ? '#ffd23f' : '#9ba7be'; ctx.fillText(sub, sx, sy + 18); }
      }
    }
  }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  // pick a building by its silhouette (front-most first)
  function pick(sx, sy) {
    const [wx, wy] = s2w(sx, sy);
    for (let i = objs.length - 1; i >= 0; i--) {
      const o = objs[i]; if (o.k !== 'b') continue;
      const b = o.b, def = B[b.t]; const s = def.s;
      const [lx] = iso(b.x, b.y + s), [rx] = iso(b.x + s, b.y); const [, ty] = iso(b.x, b.y), [, by] = iso(b.x + s, b.y + s);
      const h = ART.heightOf(b);
      if (wx > lx + 4 && wx < rx - 4 && wy > ty - h + 6 && wy < by) {
        // inside the footprint diamond or above it
        const [tx, tyy] = s2t(sx, sy);
        if (wy < (ty + by) / 2 + HH * s * 0.5 || (tx >= b.x && tx < b.x + s && tyy >= b.y && tyy < b.y + s)) return b;
      }
    }
    return null;
  }
  function refresh() { groundDirty = true; }
  function getTime() { return dayT; }
  function setTime(t) { dayT = t; }
  return { init, setState, resize, adapt, frame, cam, view, s2t, s2w, w2s, iso, centerOn, flyTo, refresh, markGround, puff, sparkle, floatText, pick, hitAirship, nightness, getTime, setTime, spawnCars, visRange };
})();
