'use strict';
/* ===== Simulation: city structure, economy, transit, traffic, progression ===== */
const SIM = (() => {
  const { MAP, DIST, DN, B, MODES, R } = D;
  const N = MAP * MAP;
  const G = { dirty: true, eco: {}, lines: [], bi: [], occ: null, stopAt: null, conn: null, roadLoad: null, grids: {}, log: [] };
  const TAX = 1; // income multipliers live in defs
  const dOf = (x, y) => Math.floor(y / DIST) * DN + Math.floor(x / DIST);
  const inMap = (x, y) => x >= 0 && y >= 0 && x < MAP && y < MAP;
  const lvlMult = L => L * Math.pow(2, Math.floor(L / 10));
  const popScale = L => 1 + 0.3 * (L - 1);
  const popReq = n => n <= 1 ? 0 : Math.round(20 * Math.pow(1.62, n - 1));
  let listeners = [];
  function emit(type, data) { for (const f of listeners) f(type, data); }
  function on(f) { listeners.push(f); }

  // ---------- modifiers ----------
  function mods(S) {
    const M = { res: 0, com: 0, off: 0, ind: 0, tour: 0, fare: 0, ride: 0, hap: 0, rep: 0, ads: 0, pol: 0, buscap: 0, metrocap: 0, metror: 0, veh: 0, xfer: 0, slot: 0, offline: 0, offhrs: 0, auto: 0, grow: 0, fest: 0, unify: 0, rtime: 0, trnCost: 0, comCost: 0, bcost: 0, bridge: 0, ferry: 0, green: 0 };
    const add = fx => { for (const k in fx) M[k] = (M[k] || 0) + fx[k]; };
    for (const id in S.res.done) if (R[id]) add(R[id].fx);
    if (S.charter) { const c = D.CHARTERS.find(c => c.id === S.charter); if (c) add(c.fx); }
    const tr = D.TRAITS.find(t => t.id === S.trait); if (tr) add(tr.fx);
    const p = S.meta.perks;
    M.income = 0.2 * (p.income || 0) + 0.02 * Object.keys(S.meta.ach).length;
    M.rtime -= 0.07 * (p.rtime || 0);
    M.slot += (p.slot || 0);
    M.offhrs += 3 * (p.offhrs || 0);
    M.offline += 0.1 * (p.offeff || 0);
    M.trncap = 0.2 * (p.trncap || 0);
    M.land = 0.06 * (p.land || 0);
    M.rep += 0.25 * (p.rep || 0);
    if (p.auto) M.auto = 1;
    const cv = S.civic || {};
    M.income += 0.08 * (cv.tax || 0); M.ride += 0.06 * (cv.ride || 0); M.trncap += 0.06 * (cv.ride || 0); M.tour += 0.08 * (cv.tour || 0); M.house = 0.05 * (cv.house || 0); M.bcost -= 0.03 * (cv.cheap || 0);
    return M;
  }
  function diff(S) { return Math.pow(3, S.idx || 0); }
  function unlocked(S, def) {
    if (!def.req) return true;
    if (S.res.done[def.req]) return true;
    if ((def.req === 'trn2a' || def.req === 'trn2b') && S.res.done.trnuni) return true;
    return false;
  }
  function costMul(S, def) {
    const M = G.M || mods(S);
    let m = diff(S) * (1 + M.bcost);
    if (def.c === 'com') m *= 1 + M.comCost;
    if (def.c === 'trn') m *= 1 + M.trnCost;
    return Math.max(0.1, m);
  }
  function buildCost(S, id) { const def = B[id]; return def.cost * costMul(S, def); }
  function upCost(S, b, n = 1) {
    const def = B[b.t]; let c = 0;
    const base = def.cost * costMul(S, def) * (def.c === 'lnd' ? 2.2 : 1);
    const g = def.c === 'lnd' ? 1.32 : def.g;
    for (let i = 0; i < n; i++) c += base * Math.pow(g, b.l + i);
    return c;
  }
  function maxAffordable(S, b) {
    const def = B[b.t]; let n = 0, c = 0;
    while (b.l + n < def.max) { const nc = upCost(S, { t: b.t, l: b.l + n }, 1); if (c + nc > S.cash) break; c += nc; n++; if (n > 200) break; }
    return { n, c };
  }

  // ---------- structure rebuild ----------
  function footprint(b) { const s = B[b.t].s; const a = []; for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) a.push([b.x + dx, b.y + dy]); return a; }
  function rebuild(S) {
    const M = G.M = mods(S);
    G.occ = new Int32Array(N).fill(-1);
    G.stopAt = new Int32Array(N).fill(-1);
    S.blds.forEach((b, i) => { for (const [x, y] of footprint(b)) G.occ[y * MAP + x] = i; });
    S.stops.forEach((s, i) => { G.stopAt[s.y * MAP + s.x] = i; });
    // road connectivity: BFS from roads touching map edge
    const conn = G.conn = new Uint8Array(N);
    const q = [];
    for (let i = 0; i < MAP; i++) for (const t of [i, (MAP - 1) * MAP + i, i * MAP, i * MAP + MAP - 1]) if (S.road[t] && !conn[t]) { conn[t] = 1; q.push(t); }
    let roadCap = 0;
    while (q.length) {
      const t = q.pop(); const x = t % MAP, y = (t / MAP) | 0;
      roadCap += D.ROADS[S.road[t]].cap * (S.dist[dOf(x, y)].own ? 1 : 0.3);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (!inMap(nx, ny)) continue;
        const n = ny * MAP + nx; if (S.road[n] && !conn[n]) { conn[n] = 1; q.push(n); }
      }
    }
    G.roadCap = roadCap;
    // grids
    const g = G.grids = { green: new Float32Array(N), health: new Float32Array(N), edu: new Float32Array(N), safety: new Float32Array(N), pol: new Float32Array(N), freight: new Float32Array(N), biz: new Float32Array(N), tcov: new Float32Array(N) };
    const spread = (cx, cy, r, key, v) => {
      const R2 = r + 0.5;
      for (let y = Math.max(0, Math.floor(cy - R2)); y <= Math.min(MAP - 1, Math.ceil(cy + R2)); y++)
        for (let x = Math.max(0, Math.floor(cx - R2)); x <= Math.min(MAP - 1, Math.ceil(cx + R2)); x++) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d > R2) continue;
          g[key][y * MAP + x] += v * (1 - 0.5 * d / R2);
        }
    };
    G.bi = S.blds.map(b => {
      const def = B[b.t]; const s = def.s;
      let c = false;
      if (def.c === 'trn' && !def.fx) c = true; else {
        for (let dy = -1; dy <= s && !c; dy++) for (let dx = -1; dx <= s && !c; dx++) {
          if ((dx === -1 || dx === s) && (dy === -1 || dy === s)) continue;
          if (dx >= 0 && dx < s && dy >= 0 && dy < s) continue;
          const x = b.x + dx, y = b.y + dy; if (inMap(x, y) && conn[y * MAP + x]) c = true;
        }
      }
      return { conn: c, cx: b.x + s / 2, cy: b.y + s / 2, d: dOf(b.x, b.y) };
    });
    S.blds.forEach((b, i) => {
      const def = B[b.t], bi = G.bi[i]; if (!bi.conn) return;
      const fx = def.fx;
      if (fx) {
        const lm = 1 + 0.1 * (b.l - 1); const r = fx.r + Math.floor((b.l - 1) / 5);
        if (fx.green) spread(bi.cx, bi.cy, r, 'green', fx.green * lm * (1 + M.green));
        if (fx.health) spread(bi.cx, bi.cy, r, 'health', fx.health * lm);
        if (fx.edu) spread(bi.cx, bi.cy, r, 'edu', fx.edu * lm);
        if (fx.safety) spread(bi.cx, bi.cy, r, 'safety', fx.safety * lm);
        if (fx.freight) spread(bi.cx, bi.cy, r, 'freight', 1);
        if (fx.biz) spread(bi.cx, bi.cy, r, 'biz', fx.biz * lm);
      }
      if (def.pol) spread(bi.cx, bi.cy, 4 + def.s, 'pol', def.pol * Math.sqrt(b.l) * Math.max(0, 1 + M.pol));
    });
    // transit lines
    G.lines = S.lines.map(ln => buildLine(S, ln));
    // stations coverage
    const stationNear = new Uint8Array(N);
    G.lines.forEach(li => {
      if (!li.ok) return;
      li.stations.forEach(st => {
        const r = li.r;
        for (let y = Math.max(0, st.y - r); y <= Math.min(MAP - 1, st.y + r); y++) for (let x = Math.max(0, st.x - r); x <= Math.min(MAP - 1, st.x + r); x++) {
          const d = Math.hypot(x - st.x, y - st.y); if (d > r + 0.3) continue;
          const t = y * MAP + x; g.tcov[t] = Math.max(g.tcov[t], (1 - d / (r + 1)) * MODES[li.m].share * 2.5);
          if (d <= 3) stationNear[t] = 1;
        }
      });
    });
    // interchanges: stops of different lines within 1 tile
    G.lines.forEach((li, a) => {
      li.xfers = 0;
      if (!li.ok) return;
      G.lines.forEach((lj, b) => {
        if (a === b || !lj.ok) return;
        let hit = false;
        for (const s1 of li.stations) { for (const s2 of lj.stations) if (Math.abs(s1.x - s2.x) <= 1 && Math.abs(s1.y - s2.y) <= 1) { hit = true; break; } if (hit) break; }
        if (hit) li.xfers++;
      });
    });
    // per building static factors
    const hub = S.blds.find(b => B[b.t].hub && G.bi[S.blds.indexOf(b)] && G.bi[S.blds.indexOf(b)].conn);
    G.hubF = hub ? 1.5 + 0.05 * (hub.l - 1) : 1;
    const exch = S.blds.find(b => B[b.t].bank);
    G.exchF = exch ? 1.25 + 0.05 * (exch.l - 1) : 1;
    const port = S.blds.find(b => B[b.t].portBonus);
    G.portF = port ? 1.5 + 0.05 * (port.l - 1) : 1;
    S.blds.forEach((b, i) => {
      const def = B[b.t], bi = G.bi[i];
      const t = Math.floor(bi.cy) * MAP + Math.floor(bi.cx);
      const sp = S.dist[bi.d].spec;
      bi.spec = (sp === def.c ? 1.3 : 1);
      bi.tourSpec = sp === 'tour' ? 1.5 : 1;
      if (def.c === 'res') {
        const hl = 50 + Math.min(g.green[t], 22) + Math.min(g.health[t], 18) + Math.min(g.edu[t], 15) * 0.6 + Math.min(g.safety[t], 12) + g.tcov[t] * 8 - g.pol[t] * 1.6;
        bi.hl = hl;
      }
      if (def.c === 'off') bi.eduF = 0.85 + Math.min(g.edu[t], 25) / 25 * (def.eduBonus ? 0.9 : 0.45) + Math.min(g.biz[t], 0.6);
      if (def.c === 'ind') bi.frF = g.freight[t] > 0 ? (b.t === 'logistics' ? 2 : 1.6) : 1;
      if (def.c === 'com' || def.c === 'off') bi.adsF = (stationNear[t] && (b.l >= 10 || def.ads)) ? 1 + M.ads + (def.ads ? 0.5 + M.ads * 2 : 0) : 1;
      bi.tcov = g.tcov[t];
    });
    // road load weights for visuals
    const w = G.roadW = new Float32Array(N);
    let wsum = 0, rc = 0;
    for (let t = 0; t < N; t++) if (S.road[t] && conn[t]) {
      const x = t % MAP, y = (t / MAP) | 0; let s = 0.15;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy; if (!inMap(nx, ny)) continue;
        const bi = G.occ[ny * MAP + nx]; if (bi >= 0) { const bb = S.blds[bi]; s += Math.sqrt(bb.l) * (1 - g.tcov[ny * MAP + nx] * 0.4) / B[bb.t].s; }
      }
      w[t] = s / (D.ROADS[S.road[t]].cap / 30); wsum += w[t]; rc++;
    }
    G.roadWAvg = rc ? wsum / rc : 1;
    G.roadLoad = new Float32Array(N);
    G.dirty = false;
    emit('rebuild');
  }

  // BFS path on a predicate grid
  function bfs(sx, sy, tx, ty, pass) {
    if (sx === tx && sy === ty) return [[sx, sy]];
    const prev = new Int32Array(N).fill(-1); const s = sy * MAP + sx, e = ty * MAP + tx;
    prev[s] = s; const q = [s]; let qi = 0;
    while (qi < q.length) {
      const t = q[qi++]; if (t === e) break;
      const x = t % MAP, y = (t / MAP) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (!inMap(nx, ny)) continue;
        const n = ny * MAP + nx; if (prev[n] !== -1 || !(pass(n) || n === e)) continue;
        prev[n] = t; q.push(n);
      }
    }
    if (prev[e] === -1) return null;
    const path = []; let c = e; while (c !== s) { path.push([c % MAP, (c / MAP) | 0]); c = prev[c]; } path.push([sx, sy]);
    return path.reverse();
  }
  function waterAdj(S, x, y, s = 1) {
    for (let dy = -1; dy <= s; dy++) for (let dx = -1; dx <= s; dx++) {
      if (dx >= 0 && dx < s && dy >= 0 && dy < s) continue;
      if ((dx === -1 || dx === s) && (dy === -1 || dy === s)) continue;
      const nx = x + dx, ny = y + dy; if (inMap(nx, ny) && S.terrain[ny * MAP + nx] === ST.T_WATER && !S.road[ny * MAP + nx]) return [nx, ny];
    }
    return null;
  }
  function buildLine(S, ln) {
    const md = MODES[ln.m]; const M = G.M;
    const stations = ln.stops.map(id => S.stops.find(s => s.id === id)).filter(Boolean);
    const li = { id: ln.id, m: ln.m, col: ln.col, stations, ok: stations.length >= 2, path: [], len: 0, r: md.r + (ln.m === 'metro' ? M.metror : 0), xfers: 0 };
    if (!li.ok) { li.why = 'Needs at least 2 stops'; return li; }
    let path = [];
    for (let i = 0; i < stations.length - 1; i++) {
      const a = stations[i], b = stations[i + 1];
      let seg;
      if (md.road) seg = bfs(a.x, a.y, b.x, b.y, n => S.road[n] > 0);
      else if (md.water) {
        const wa = waterAdj(S, a.x, a.y), wb = waterAdj(S, b.x, b.y);
        seg = wa && wb ? bfs(wa[0], wa[1], wb[0], wb[1], n => S.terrain[n] === ST.T_WATER) : null;
        if (seg) seg = [[a.x, a.y]].concat(seg, [[b.x, b.y]]);
      } else seg = [[a.x, a.y], [b.x, b.y]];
      if (!seg) { li.ok = false; li.why = 'Stops ' + (i + 1) + ' and ' + (i + 2) + ' are not connected' + (md.road ? ' by road' : ' by water'); return li; }
      if (path.length) seg = seg.slice(1);
      path = path.concat(seg);
    }
    li.path = path.map(([x, y]) => [x + 0.5, y + 0.5]);
    let len = 0; for (let i = 1; i < li.path.length; i++) len += Math.hypot(li.path[i][0] - li.path[i - 1][0], li.path[i][1] - li.path[i - 1][1]);
    li.len = len;
    // catchment: building indices per station (each building assigned once per line to nearest station)
    const seen = new Map();
    stations.forEach((st, si) => {
      const r = li.r;
      for (let y = Math.max(0, st.y - r); y <= Math.min(MAP - 1, st.y + r); y++) for (let x = Math.max(0, st.x - r); x <= Math.min(MAP - 1, st.x + r); x++) {
        const bi = G.occ[y * MAP + x]; if (bi < 0) continue;
        const b = S.blds[bi]; const s = B[b.t].s;
        const d = Math.hypot(b.x + s / 2 - 0.5 - st.x, b.y + s / 2 - 0.5 - st.y);
        if (d > r + 0.3) continue;
        const cur = seen.get(bi); if (!cur || cur.d > d) seen.set(bi, { si, d });
      }
    });
    li.catch = stations.map(() => []);
    for (const [bi, v] of seen) li.catch[v.si].push(bi);
    li.stLvl = stations.reduce((a, s) => a + s.l, 0) / stations.length;
    return li;
  }

  // ---------- economy tick ----------
  function evMul(S, kind, d) {
    let m = 1;
    for (const e of S.events) if (e.k === kind && (e.d == null || e.d === d)) m *= e.m;
    return m;
  }
  function tick(S, dt, opts = {}) {
    if (G.dirty) rebuild(S);
    const M = G.M; const now = Date.now();
    const E = { res: 0, com: 0, off: 0, ind: 0, tour: 0, fare: 0, upk: 0, pop: 0, cap: 0, jobs: 0, workers: 0, tourists: 0, riders: 0, hap: 50, cong: 0 };
    const night = opts.night || 0;
    // pass 1: population and jobs
    let popW = 0, hapW = 0, comJobs = 0;
    const blds = S.blds, bis = G.bi;
    for (let i = 0; i < blds.length; i++) {
      const b = blds[i], def = B[b.t], bi = bis[i];
      if (!bi.conn) continue;
      if (def.c === 'res') { const cap = def.pop * popScale(b.l) * (1 + M.house); E.cap += cap; const p = cap * b.o; E.pop += p; hapW += p * bi.hl; popW += p; }
      else if (def.jobs) { const j = def.jobs * popScale(b.l); E.jobs += j; if (def.c === 'com') comJobs += j; }
      if (def.upk) E.upk += def.upk * lvlMult(b.l) * costMul(S, def);
    }
    E.workers = E.pop * 0.6;
    const unemp = E.workers > 0 ? Math.max(0, 1 - E.jobs / E.workers) : 0;
    // transit demand
    const staffBase = E.jobs > 0 ? Math.min(1, E.workers / E.jobs) : 0;
    let riders = 0; const cong0 = G.lastCong || 0;
    const rideEv = evMul(S, 'ride');
    G.lines.forEach((li, k) => {
      const ln = S.lines[k]; li.riders = 0; li.demand = 0; li.capacity = 0;
      if (!li.ok) return;
      const md = MODES[li.m];
      let Jl = 0, Pl = 0; const P = [], J = [];
      li.catch.forEach((arr, si) => {
        let p = 0, j = 0;
        for (const bi of arr) {
          const b = blds[bi], def = B[b.t]; if (!bis[bi].conn) continue;
          if (def.c === 'res') p += def.pop * popScale(b.l) * (1 + M.house) * b.o;
          else if (def.jobs) j += def.jobs * popScale(b.l) * staffBase;
          if (def.att) j += attOf(S, b) * 0.5;
        }
        P.push(p); J.push(j); Pl += p; Jl += j;
      });
      let base = 0;
      if (Jl > 0) for (let i = 0; i < P.length; i++) base += P[i] * (Jl - J[i]) / Jl;
      // tourists ride between attractions and homes too
      const share = md.share * (1 + 0.8 * Math.min(cong0, 1.5)) * (1 + M.ride) * rideEv * (1.5 - 0.5 * ln.fare) * (1 + li.xfers * 0.15 * (1 + M.xfer)) * G.hubF * (1 + 0.1 * (li.stLvl - 1)) * (li.m === 'ferry' ? 1 + M.ferry : 1);
      li.demand = base * share * 2;
      let cap = md.cap * (1 + 0.6 * (ln.tier - 1)) * (1 + M.trncap);
      if (li.m === 'bus') cap *= 1 + M.buscap; if (li.m === 'metro') cap *= 1 + M.metrocap;
      li.capacity = ln.veh * cap * 2 * Math.min(2, md.speed * 6 / Math.max(6, li.len));
      li.riders = Math.min(li.demand, li.capacity);
      li.crowd = li.capacity > 0 ? li.demand / li.capacity : 0;
      riders += li.riders;
      E.upk += ln.veh * md.veh * 0.0006 * Math.pow(2.2, ln.tier - 1) * costMul(S, B[md.stop]);
    });
    const commuters = E.workers * (1 - unemp);
    if (riders > commuters * 0.9 && riders > 0) { const f = commuters * 0.9 / riders; riders *= f; G.lines.forEach(li => li.riders *= f); }
    E.riders = riders;
    // tourism: landmarks attract visitors who spend a share of the city's economy
    let tpow = 0;
    for (let i = 0; i < blds.length; i++) {
      const b = blds[i], def = B[b.t], bi = bis[i]; bi.tour = 0; if (!def.att || !bi.conn) continue;
      let a = tourPow(b) * (0.4 + 0.6 * Math.min(1, bi.tcov)) * bi.tourSpec;
      if (b.t === 'nightmkt') a *= 1 + night;
      bi.tour = a; tpow += a;
    }
    const tourM = (1 + M.tour) * evMul(S, 'tour');
    const tourists = tpow * Math.sqrt(E.pop + 1) * 2 * tourM;
    G.tpow = tpow;
    E.tourists = tourists;
    // traffic
    const drivers = Math.max(0, commuters - riders) * 0.55 + tourists * 0.3 + comJobs * 0.05;
    const load = G.roadCap > 0 ? drivers / G.roadCap : 0;
    const cong = Math.pow(load / 20, 0.4) * evMul(S, 'jam');
    G.lastCong = cong; E.cong = cong;
    const trafficPen = U.clamp((cong - 0.8) * 20, 0, 25);
    const unempPen = unemp * 25 * Math.min(1, E.pop / 300);
    let crowdPen = 0; G.lines.forEach(li => { if (li.crowd > 1.3) crowdPen += 1.5; }); crowdPen = Math.min(crowdPen, 10);
    const globalAdj = M.hap - trafficPen - unempPen - crowdPen + (evMul(S, 'hap') - 1) * 10;
    E.hap = popW > 0 ? U.clamp(hapW / popW + globalAdj, 0, 100) : U.clamp(60 + globalAdj, 0, 100);
    E.pens = { traffic: trafficPen, unemp: unempPen, crowd: crowdPen };
    const hapF = 0.6 + 0.8 * E.hap / 100;
    const access = 1 / (1 + Math.max(0, cong - 1) * 0.5);
    const staff = staffBase * access;
    const custF = comJobs > 0 ? U.clamp((E.pop + tourists * 2) / (comJobs * 2.5), 0.3, 1.4) : 1;
    E.staff = staff; E.custF = custF; E.unemp = unemp;
    const inc = 1 + M.income;
    const growRate = 0.035 * (1 + M.grow) * dt;
    // pass 2: incomes and occupancy
    for (let i = 0; i < blds.length; i++) {
      const b = blds[i], def = B[b.t], bi = bis[i];
      bi.inc = 0;
      if (!bi.conn) { if (def.c === 'res') b.o = Math.max(0, b.o - growRate); continue; }
      const lm = lvlMult(b.l) * bi.spec * inc * (def.valMul || 1);
      let v = 0;
      if (def.c === 'res') {
        const hl = U.clamp(bi.hl + globalAdj, 0, 100);
        const target = U.clamp(0.3 + 0.7 * hl / 75, 0.3, 1);
        b.o += (target - b.o) * Math.min(1, growRate * 3);
        v = def.val * lm * b.o * hapF * (1 + M.res);
        E.res += v;
      } else if (def.c === 'com') {
        v = def.val * lm * staff * custF * (1 + M.com) * bi.adsF * evMul(S, 'com', bi.d) * (b.t === 'nightmkt' ? 1 + night : 1);
        E.com += v;
      } else if (def.c === 'off') {
        v = def.val * lm * staff * bi.eduF * (1 + M.off) * bi.adsF * G.exchF * evMul(S, 'off');
        E.off += v;
      } else if (def.c === 'ind') {
        v = def.val * lm * staff * bi.frF * (1 + M.ind) * G.portF;
        E.ind += v;
      }
      bi.inc = v;
    }
    const baseInc = E.res + E.com + E.off + E.ind;
    if (tpow > 0) for (let i = 0; i < blds.length; i++) { const bi = bis[i]; if (!bi.tour) continue; const tv = bi.tour * 0.02 * baseInc * tourM; bi.inc += tv; E.tour += tv; }
    // fares: a share of average resident income per rider
    const perCap = E.pop > 0 ? E.res / E.pop : 0;
    G.lines.forEach((li, k) => {
      const ln = S.lines[k];
      li.inc = li.riders * perCap * 1.1 * ln.fare * (1 + M.fare) * (li.m === 'ferry' ? 1.2 : 1);
      E.fare += li.inc;
    });
    E.gross = E.res + E.com + E.off + E.ind + E.tour + E.fare;
    E.net = E.gross - E.upk;
    E.rep = 0.02 * Math.sqrt(E.pop) * (E.hap / 60) * (1 + M.rep) + Math.sqrt(tourists) * 0.01;
    G.eco = E;
    if (dt > 0) {
      S.cash += E.net * dt;
      if (E.net > 0) { S.stats.earned += E.net * dt; S.meta.lifetime += E.net * dt; }
      S.rep += E.rep * dt;
      S.stats.play += dt;
      S.stats.peakPop = Math.max(S.stats.peakPop, E.pop);
      S.lastRate = E.net;
    }
    // road load for visuals
    if (G.roadW) { const k = cong / Math.max(0.0001, G.roadWAvg); for (let t = 0; t < N; t++) if (G.roadW[t]) G.roadLoad[t] = G.roadW[t] * k; }
    return E;
  }
  function tourPow(b) { const def = B[b.t]; if (!def.att) return 0; return (def.c === 'lnd' ? def.tier + 1 : def.att * 0.05) * (1 + 0.15 * (b.l - 1)); }
  function attOf(S, b) { return tourPow(b) * Math.sqrt((G.eco.pop || 0) + 1) * 2; }

  // ---------- city level / research ----------
  function cityLevel(S) { const pop = G.eco.pop || 0; let n = 1; while (n < 40 && pop >= popReq(n + 1)) n++; return n; }
  function maxLevelSeen(S) { const l = cityLevel(S); if (l > (S.stats.maxLvl || 1)) S.stats.maxLvl = l; return S.stats.maxLvl; }
  function resSlots(S) { return 1 + G.M.slot; }
  function reqMet(S, req) { return req.every(r => r.split('|').some(x => S.res.done[x])); }
  function resLocked(S, id) { const n = R[id]; return n.excl && (S.res.done[n.excl] || S.res.act.some(a => a.id === n.excl)); }
  function resCost(S, id) { return R[id].cost * diff(S); }
  function resTime(S, id) { return R[id].time * Math.max(0.2, 1 + G.M.rtime); }
  function canResearch(S, id) {
    const n = R[id];
    if (S.res.done[id]) return { ok: false, why: 'Done' };
    if (S.res.act.some(a => a.id === id)) return { ok: false, why: 'In progress' };
    if (resLocked(S, id)) return { ok: false, why: 'Locked by your choice of ' + R[n.excl].n };
    if (!reqMet(S, n.req)) return { ok: false, why: 'Needs ' + n.req.map(r => r.split('|').map(x => R[x].n).join(' or ')).join(', ') };
    if (maxLevelSeen(S) < n.lvl) return { ok: false, why: 'Needs city level ' + n.lvl };
    if (S.res.act.length >= resSlots(S)) return { ok: false, why: 'All research slots busy' };
    if (S.cash < resCost(S, id)) return { ok: false, why: 'Not enough cash', cash: 1 };
    return { ok: true };
  }
  function startResearch(S, id) {
    const c = canResearch(S, id); if (!c.ok) return c;
    S.cash -= resCost(S, id);
    S.res.act.push({ id, end: Date.now() + resTime(S, id) * 1000, dur: resTime(S, id) * 1000 });
    emit('research-start', id);
    return { ok: true };
  }
  function rushCost(S, a) { const left = Math.max(0, (a.end - Date.now()) / 1000); return Math.ceil(left / 60) * Math.max(1, Math.sqrt(R[a.id].t)) * 3; }
  function rushResearch(S, a) { const c = rushCost(S, a); if (S.rep < c) return false; S.rep -= c; a.end = Date.now(); return true; }
  function updateResearch(S) {
    const now = Date.now(); let any = false;
    S.res.act = S.res.act.filter(a => { if (now >= a.end) { S.res.done[a.id] = 1; any = true; emit('research-done', a.id); return false; } return true; });
    if (any) G.dirty = true;
  }

  // ---------- districts ----------
  const DCOST = [0, 4e4, 4e5, 4e6, 4e7, 5e8, 6e9, 6e10, 5e11, 4e12, 3e13, 2e14, 8e14, 4e15, 2e16, 8e16];
  function ownedCount(S) { return S.dist.filter(d => d.own).length; }
  function districtCost(S) {
    const k = ownedCount(S); // k-th purchase (1..15)
    const M = G.M || mods(S);
    return { cash: (DCOST[k] || DCOST[DCOST.length - 1]) * diff(S) * (1 - M.land), rep: Math.round(60 * Math.pow(2.4, k - 1)), lvl: Math.min(29, Math.round(1 + k * 1.85)) };
  }
  function districtAdj(S, d) {
    const dx = d % DN, dy = Math.floor(d / DN);
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const x = dx + a, y = dy + b; return x >= 0 && y >= 0 && x < DN && y < DN && S.dist[y * DN + x].own; });
  }
  function canBuyDistrict(S, d) {
    if (S.dist[d].own) return { ok: false, why: 'Owned' };
    if (!districtAdj(S, d)) return { ok: false, why: 'Must border a district you own' };
    const c = districtCost(S);
    if (maxLevelSeen(S) < c.lvl) return { ok: false, why: 'Needs city level ' + c.lvl };
    if (S.rep < c.rep) return { ok: false, why: 'Needs ' + U.fmt(c.rep) + ' reputation' };
    if (S.cash < c.cash) return { ok: false, why: 'Needs ' + U.money(c.cash), cash: 1 };
    return { ok: true };
  }
  function buyDistrict(S, d) {
    const c = canBuyDistrict(S, d); if (!c.ok) return c;
    const k = districtCost(S); S.cash -= k.cash; S.rep -= k.rep; S.dist[d].own = true; G.dirty = true;
    emit('district', d); return { ok: true };
  }

  // ---------- building ----------
  function tileFree(S, x, y) {
    if (!inMap(x, y)) return 'Off the map';
    const t = y * MAP + x;
    if (!S.dist[dOf(x, y)].own) return 'District not owned';
    if (S.terrain[t] === ST.T_WATER) return 'Water';
    if (S.terrain[t] === ST.T_ROCK) return 'Rocky ground';
    if (S.road[t]) return 'Road in the way';
    if (G.occ[t] >= 0) return 'Occupied';
    return null;
  }
  function canBuild(S, id, x, y) {
    if (G.dirty) rebuild(S);
    const def = B[id];
    if (!unlocked(S, def)) return { ok: false, why: 'Locked' };
    if (def.unique && S.blds.some(b => b.t === id)) return { ok: false, why: 'Already built' };
    if (def.final && ownedCount(S) < DN * DN) return { ok: false, why: 'Own all ' + DN * DN + ' districts first' };
    if (def.overlay) {
      if (!inMap(x, y)) return { ok: false, why: 'Off the map' };
      const t = y * MAP + x;
      if (!S.dist[dOf(x, y)].own) return { ok: false, why: 'District not owned' };
      if (!S.road[t]) return { ok: false, why: 'Place on a road' };
      if (G.stopAt[t] >= 0) return { ok: false, why: 'Stop already here' };
    } else {
      for (let dy = 0; dy < def.s; dy++) for (let dx = 0; dx < def.s; dx++) { const w = tileFree(S, x + dx, y + dy); if (w) return { ok: false, why: w }; }
      if (def.water && !waterAdj(S, x, y, def.s)) return { ok: false, why: 'Must touch water' };
    }
    const c = buildCost(S, id);
    if (S.cash < c) return { ok: false, why: 'Need ' + U.money(c), cash: 1 };
    return { ok: true, cost: c };
  }
  function build(S, id, x, y) {
    const c = canBuild(S, id, x, y); if (!c.ok) return c;
    const def = B[id];
    S.cash -= c.cost;
    if (def.overlay || def.mode) {
      const stop = { id: S.nid++, m: def.mode, x, y, l: 1 };
      S.stops.push(stop);
      if (!def.overlay) S.blds.push({ id: stop.id, t: id, x, y, l: 1, o: 0, stop: stop.id });
    } else {
      for (let dy = 0; dy < def.s; dy++) for (let dx = 0; dx < def.s; dx++) { const t = (y + dy) * MAP + x + dx; if (S.terrain[t] === ST.T_TREES) S.terrain[t] = ST.T_GRASS; }
      S.blds.push({ id: S.nid++, t: id, x, y, l: 1, o: def.c === 'res' ? 0.15 : 0, v: Math.floor(Math.random() * 1000) });
    }
    S.stats.built++;
    G.dirty = true;
    emit('build', { id, x, y });
    return { ok: true };
  }
  function bldAt(S, x, y) { if (!inMap(x, y)) return null; const i = G.occ[y * MAP + x]; return i >= 0 ? S.blds[i] : null; }
  function stopAt(S, x, y) { if (!inMap(x, y)) return null; const i = G.stopAt[y * MAP + x]; return i >= 0 ? S.stops[i] : null; }
  function upgrade(S, b, n = 1) {
    const def = B[b.t];
    n = Math.min(n, def.max - b.l); if (n <= 0) return { ok: false, why: 'Max level' };
    const c = upCost(S, b, n); if (S.cash < c) return { ok: false, why: 'Need ' + U.money(c), cash: 1 };
    S.cash -= c; b.l += n; S.stats.ups += n;
    if (b.stop) { const st = S.stops.find(s => s.id === b.stop); if (st) st.l = b.l; }
    G.dirty = true; emit('upgrade', b);
    return { ok: true };
  }
  function redevelopOptions(S, b) {
    const def = B[b.t];
    if (!['res', 'com', 'off', 'ind'].includes(def.c)) return [];
    return Object.values(B).filter(o => o.c === def.c && o.s === def.s && o.tier > def.tier && unlocked(S, o)).map(o => ({ id: o.id, cost: buildCost(S, o.id) * 0.85 }));
  }
  function redevelop(S, b, id) {
    const opt = redevelopOptions(S, b).find(o => o.id === id); if (!opt) return { ok: false };
    if (S.cash < opt.cost) return { ok: false, why: 'Need ' + U.money(opt.cost), cash: 1 };
    S.cash -= opt.cost; b.t = id; b.l = 1; G.dirty = true; emit('build', { id, x: b.x, y: b.y });
    return { ok: true };
  }
  function demolish(S, x, y) {
    if (G.dirty) rebuild(S);
    const b = bldAt(S, x, y);
    if (b) {
      if (B[b.t].final) return { ok: false, why: 'The Sky Spire is forever' };
      if (b.stop) removeStop(S, b.stop);
      S.blds.splice(S.blds.indexOf(b), 1);
      S.cash += buildCost(S, b.t) * 0.25;
      G.dirty = true; emit('demolish', { x, y }); return { ok: true, what: B[b.t].n };
    }
    const s = stopAt(S, x, y);
    if (s) { removeStop(S, s.id); G.dirty = true; emit('demolish', { x, y }); return { ok: true, what: 'stop' }; }
    const t = y * MAP + x;
    if (inMap(x, y) && S.road[t]) {
      if (!S.dist[dOf(x, y)].own) return { ok: false, why: 'District not owned' };
      S.road[t] = 0; G.dirty = true; emit('demolish', { x, y }); return { ok: true, what: 'road' };
    }
    if (inMap(x, y) && S.terrain[t] === ST.T_TREES && S.dist[dOf(x, y)].own) { S.terrain[t] = ST.T_GRASS; G.dirty = true; return { ok: true, what: 'trees' }; }
    return { ok: false, why: 'Nothing here' };
  }
  function removeStop(S, sid) {
    S.stops = S.stops.filter(s => s.id !== sid);
    S.lines.forEach(l => { l.stops = l.stops.filter(id => id !== sid); });
    S.lines = S.lines.filter(l => l.stops.length >= 2 || l.keep);
  }
  // roads
  function roadCost(S, x, y, tier) {
    const t = y * MAP + x; const cur = S.road[t];
    if (cur >= tier) return 0;
    let c = D.ROADS[tier].cost - (cur ? D.ROADS[cur].cost : 0);
    if (S.terrain[t] === ST.T_WATER) c *= 8 * (1 + (G.M.bridge || 0));
    return c * diff(S);
  }
  function canRoad(S, x, y, tier) {
    if (!inMap(x, y)) return 'Off the map';
    const t = y * MAP + x;
    if (!S.dist[dOf(x, y)].own) return 'District not owned';
    if (G.occ[t] >= 0) return 'Building in the way';
    if (S.terrain[t] === ST.T_ROCK) return 'Rocky ground';
    if (S.road[t] >= tier) return 'Already built';
    return null;
  }
  function paintRoads(S, tiles, tier) {
    if (G.dirty) rebuild(S);
    let cost = 0; const ok = [];
    for (const [x, y] of tiles) if (!canRoad(S, x, y, tier)) { const c = roadCost(S, x, y, tier); cost += c; ok.push([x, y, c]); }
    if (!ok.length) return { ok: false, why: 'Nothing to build' };
    if (S.cash < cost) return { ok: false, why: 'Need ' + U.money(cost), cash: 1 };
    S.cash -= cost;
    for (const [x, y] of ok) { const t = y * MAP + x; S.road[t] = tier; if (S.terrain[t] === ST.T_TREES) S.terrain[t] = ST.T_GRASS; }
    G.dirty = true; emit('road', ok.length);
    return { ok: true, n: ok.length, cost };
  }
  function previewRoads(S, tiles, tier) {
    let cost = 0, n = 0; for (const [x, y] of tiles) if (!canRoad(S, x, y, tier)) { cost += roadCost(S, x, y, tier); n++; }
    return { cost, n };
  }

  // ---------- transit lines ----------
  function lineCost(S, mode, stops) {
    const md = MODES[mode]; let c = md.veh;
    if (md.track) for (let i = 0; i < stops.length - 1; i++) c += Math.hypot(stops[i].x - stops[i + 1].x, stops[i].y - stops[i + 1].y) * md.track;
    return c * costMul(S, B[md.stop]);
  }
  function createLine(S, mode, stopIds) {
    const stops = stopIds.map(id => S.stops.find(s => s.id === id));
    if (stops.length < 2) return { ok: false, why: 'Pick at least 2 stops' };
    const c = lineCost(S, mode, stops);
    if (S.cash < c) return { ok: false, why: 'Need ' + U.money(c), cash: 1 };
    const tmp = buildLine(S, { id: -1, m: mode, stops: stopIds, col: '#fff' });
    if (!tmp.ok) return { ok: false, why: tmp.why };
    S.cash -= c;
    const used = S.lines.map(l => l.col);
    const col = D.LINE_COLS.find(c => !used.includes(c)) || D.LINE_COLS[S.lines.length % D.LINE_COLS.length];
    const num = S.lines.filter(l => l.m === mode).length + 1;
    const ln = { id: S.nid++, m: mode, name: MODES[mode].n + ' ' + num, col, stops: stopIds.slice(), veh: 1, tier: 1, fare: 1 };
    S.lines.push(ln); G.dirty = true; emit('line', ln);
    return { ok: true, line: ln };
  }
  function extendLine(S, ln, stopIds) {
    const all = ln.stops.concat(stopIds);
    const md = MODES[ln.m];
    const last = S.stops.find(s => s.id === ln.stops[ln.stops.length - 1]);
    const add = [last].concat(stopIds.map(id => S.stops.find(s => s.id === id)));
    let c = 0; if (md.track) for (let i = 0; i < add.length - 1; i++) c += Math.hypot(add[i].x - add[i + 1].x, add[i].y - add[i + 1].y) * md.track * costMul(S, B[md.stop]);
    if (S.cash < c) return { ok: false, why: 'Need ' + U.money(c), cash: 1 };
    const tmp = buildLine(S, { id: -1, m: ln.m, stops: all, col: '#fff' }); if (!tmp.ok) return { ok: false, why: tmp.why };
    S.cash -= c; ln.stops = all; G.dirty = true; return { ok: true };
  }
  function maxVeh(S, ln) { return MODES[ln.m].maxVeh + (G.M.veh || 0) + Math.floor(ln.stops.length / 2); }
  function vehCost(S, ln) { return MODES[ln.m].veh * Math.pow(2.5, ln.tier - 1) * Math.pow(1.12, ln.veh - 1) * costMul(S, B[MODES[ln.m].stop]); }
  function addVeh(S, ln) {
    if (ln.veh >= maxVeh(S, ln)) return { ok: false, why: 'Line is at max vehicles' };
    const c = vehCost(S, ln); if (S.cash < c) return { ok: false, why: 'Need ' + U.money(c), cash: 1 };
    S.cash -= c; ln.veh++; G.dirty = true; emit('veh', ln); return { ok: true };
  }
  function tierCost(S, ln) { return MODES[ln.m].veh * ln.veh * Math.pow(3, ln.tier) * costMul(S, B[MODES[ln.m].stop]); }
  function upTier(S, ln) {
    if (ln.tier >= 8) return { ok: false, why: 'Top tier' };
    const c = tierCost(S, ln); if (S.cash < c) return { ok: false, why: 'Need ' + U.money(c), cash: 1 };
    S.cash -= c; ln.tier++; G.dirty = true; emit('veh', ln); return { ok: true };
  }
  function deleteLine(S, ln) { S.lines = S.lines.filter(l => l !== ln); G.dirty = true; }

  // ---------- civic projects (repeatable reputation sinks) ----------
  const CIVIC = [
    { id: 'tax', n: 'Municipal Bonds', d: '+8% all income per level', base: 200, g: 1.45, max: 200 },
    { id: 'house', n: 'Zoning Reform', d: '+5% homes in every residential building per level', base: 300, g: 1.5, max: 200 },
    { id: 'ride', n: 'Transit Levy', d: '+6% ridership and line capacity per level', base: 250, g: 1.45, max: 200 },
    { id: 'tour', n: 'City Marketing', d: '+8% tourism per level', base: 250, g: 1.45, max: 200 },
    { id: 'cheap', n: 'Builders Guild', d: '-3% building and upgrade costs per level', base: 400, g: 1.6, max: 20 }
  ];
  function civicLvl(S, id) { return (S.civic && S.civic[id]) || 0; }
  function civicCost(S, id) { const c = CIVIC.find(c => c.id === id); return Math.ceil(c.base * Math.pow(c.g, civicLvl(S, id))); }
  function buyCivic(S, id) {
    const c = CIVIC.find(c => c.id === id); const l = civicLvl(S, id); if (l >= c.max) return { ok: false, why: 'Maxed' };
    const cost = civicCost(S, id); if (S.rep < cost) return { ok: false, why: 'Needs ' + U.fmt(cost) + ' reputation' };
    S.rep -= cost; S.civic = S.civic || {}; S.civic[id] = l + 1; G.dirty = true; emit('civic', id); return { ok: true };
  }

  // ---------- charter ----------
  function charterAvailable(S) { return !S.charter && maxLevelSeen(S) >= 8; }
  function chooseCharter(S, id) { if (!charterAvailable(S)) return; S.charter = id; G.dirty = true; emit('charter', id); }

  // ---------- events ----------
  const EVENTS = [
    { k: 'ride', m: 2, dur: 90, n: 'Rush Hour', d: 'Transit demand doubled!' },
    { k: 'com', m: 3, dur: 120, n: 'Street Festival', d: 'Shops in {d} earn triple!', dist: 1 },
    { k: 'tour', m: 3, dur: 120, n: 'Tour Convention', d: 'Tourism tripled!' },
    { k: 'off', m: 2, dur: 90, n: 'Investor Summit', d: 'Office income doubled!' },
    { k: 'hap', m: 1.8, dur: 120, n: 'Sunny Weekend', d: 'Everyone is happier.' },
    { k: 'jam', m: 1.6, dur: 60, n: 'Gridlock', d: 'Traffic +60%. Good transit softens the blow.' },
    { k: 'airship', m: 1, dur: 25, n: 'Golden Airship', d: 'Tap the airship for a bonus!' }
  ];
  function updateEvents(S, dt) {
    const now = Date.now();
    S.events = S.events.filter(e => e.end > now);
    S.nextEvent -= dt;
    if (S.nextEvent <= 0 && S.blds.length > 6) {
      const fest = G.M.fest;
      S.nextEvent = (180 + Math.random() * 240) * (fest ? 0.6 : 1);
      const owned = S.dist.map((d, i) => d.own ? i : -1).filter(i => i >= 0);
      const pool = EVENTS.filter(e => e.k !== 'ride' || S.lines.length);
      const e = pool[Math.floor(Math.random() * pool.length)];
      const ev = { k: e.k, m: e.m, n: e.n, end: now + e.dur * 1000 * (fest ? 1.5 : 1), dur: e.dur * (fest ? 1.5 : 1) };
      if (e.dist) { ev.d = owned[Math.floor(Math.random() * owned.length)]; ev.txt = e.d.replace('{d}', S.dist[ev.d].n); } else ev.txt = e.d;
      if (e.k === 'airship') ev.reward = Math.max(500, (G.eco.net || 0) * 120);
      S.events.push(ev); emit('event', ev);
    }
  }
  function claimAirship(S) {
    const e = S.events.find(e => e.k === 'airship'); if (!e) return 0;
    S.events = S.events.filter(x => x !== e); S.cash += e.reward; return e.reward;
  }

  // ---------- goals ----------
  const TUT = [
    { k: 'roads', n: 'Lay 3 street tiles off the avenue', tgt: 3, cash: 2000, hint: 'roads' },
    { k: 'count:cottage', n: 'Build 3 Cottage Rows next to a road', tgt: 3, cash: 2500, hint: 'build:res' },
    { k: 'count:shop', n: 'Open a Corner Shop', tgt: 1, cash: 2500, hint: 'build:com' },
    { k: 'workplace', n: 'Build a Workshop or Small Office', tgt: 1, cash: 4000, hint: 'build:ind' },
    { k: 'maxlvl', n: 'Upgrade any building to level 3', tgt: 3, cash: 4000, hint: 'tapbld' },
    { k: 'lines', n: 'Create a bus line between two stops', tgt: 1, cash: 9000, hint: 'transit' },
    { k: 'count:park', n: 'Build a Pocket Park', tgt: 1, cash: 3000, hint: 'build:svc' },
    { k: 'pop', n: 'Reach 150 residents', tgt: 150, cash: 10000, hint: '' },
    { k: 'research', n: 'Fund a research project', tgt: 1, cash: 10000, hint: 'invest' },
    { k: 'districts', n: 'Expand into a second district', tgt: 2, cash: 30000, rep: 50, hint: 'districts' }
  ];
  function goalVal(S, k) {
    const E = G.eco;
    if (k === 'roads') return S.road.reduce((a, r) => a + (r === 1 ? 1 : 0), 0);
    if (k.startsWith('count:')) { const id = k.slice(6); return S.blds.filter(b => b.t === id).length; }
    if (k.startsWith('cat:')) { const c = k.slice(4); return S.blds.filter(b => B[b.t].c === c).length; }
    if (k === 'workplace') return S.blds.filter(b => b.t === 'workshop' || b.t === 'office').length;
    if (k === 'maxlvl') return S.blds.reduce((a, b) => Math.max(a, B[b.t].c === 'trn' ? 0 : b.l), 0);
    if (k === 'lines') return S.lines.length;
    if (k === 'pop') return E.pop || 0;
    if (k === 'research') return Object.keys(S.res.done).length + S.res.act.length;
    if (k === 'districts') return ownedCount(S);
    if (k === 'riders') return E.riders || 0;
    if (k === 'income') return E.net || 0;
    if (k === 'hap') return E.hap || 0;
    if (k === 'tourists') return E.tourists || 0;
    if (k === 'levels') return S.blds.reduce((a, b) => a + b.l, 0);
    if (k === 'veh') return S.lines.reduce((a, l) => a + l.veh, 0);
    return 0;
  }
  function genGoal(S, used) {
    const E = G.eco; const net = Math.max(10, E.net || 0);
    const opts = [];
    const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, v)))); return Math.ceil(v / p * 2) / 2 * p; };
    opts.push({ k: 'pop', n: 'Reach {t} residents', tgt: nice((E.pop || 100) * 1.6 + 50) });
    opts.push({ k: 'income', n: 'Earn {$t}/s', tgt: nice(net * 1.7 + 20) });
    opts.push({ k: 'levels', n: 'Reach {t} total building levels', tgt: Math.ceil(goalVal(S, 'levels') * 1.25 + 10) });
    if (S.lines.length) opts.push({ k: 'riders', n: 'Carry {t} transit riders', tgt: nice((E.riders || 10) * 1.6 + 20) });
    if (S.lines.length) opts.push({ k: 'veh', n: 'Run {t} transit vehicles', tgt: goalVal(S, 'veh') + 3 });
    opts.push({ k: 'hap', n: 'Reach {t}% happiness', tgt: Math.min(95, Math.ceil((E.hap || 50) + 6)) });
    if (E.tourists > 0) opts.push({ k: 'tourists', n: 'Attract {t} tourists', tgt: nice(E.tourists * 1.8 + 10) });
    opts.push({ k: 'maxlvl', n: 'Upgrade a building to level {t}', tgt: Math.min(75, goalVal(S, 'maxlvl') + 3 + Math.floor(goalVal(S, 'maxlvl') / 10)) });
    for (const c of ['res', 'com', 'off', 'ind', 'svc']) opts.push({ k: 'cat:' + c, n: 'Own {t} ' + D.CAT[c].n + ' buildings', tgt: goalVal(S, 'cat:' + c) + 2 + Math.floor(Math.random() * 3) });
    const pool = opts.filter(o => !used.includes(o.k));
    const o = pool[Math.floor(Math.random() * pool.length)];
    o.n = o.n.replace('{t}', U.fmt(o.tgt)).replace('{$t}', U.money(o.tgt));
    o.cash = Math.max(1000, net * (90 + Math.random() * 120));
    o.rep = Math.round(5 + Math.sqrt(E.pop || 0) * 0.3);
    return o;
  }
  function updateGoals(S) {
    const g = S.goals;
    if (g.chain < TUT.length) { if (!g.list.length || g.list[0].tut !== g.chain) g.list = [Object.assign({ tut: g.chain }, TUT[g.chain])]; }
    else { while (g.list.length < 3) g.list.push(genGoal(S, g.list.map(x => x.k))); }
    for (const q of g.list) q.done = goalVal(S, q.k) >= q.tgt;
  }
  function claimGoal(S, q) {
    if (!q.done) return false;
    S.cash += q.cash; S.rep += q.rep || 0; S.goals.n++;
    if (q.tut != null) S.goals.chain++;
    S.goals.list = S.goals.list.filter(x => x !== q);
    emit('goal', q); updateGoals(S); return true;
  }

  // ---------- achievements ----------
  const ACH = [
    ['pop1', 'Village', 'Reach 100 residents', S => G.eco.pop >= 100], ['pop2', 'Town', 'Reach 5,000 residents', S => G.eco.pop >= 5e3],
    ['pop3', 'City', 'Reach 100K residents', S => G.eco.pop >= 1e5], ['pop4', 'Metropolis', 'Reach 2M residents', S => G.eco.pop >= 2e6],
    ['pop5', 'Megacity', 'Reach 20M residents', S => G.eco.pop >= 2e7],
    ['inc1', 'In Business', 'Earn $1K/s', S => G.eco.net >= 1e3], ['inc2', 'Prosperous', 'Earn $1M/s', S => G.eco.net >= 1e6],
    ['inc3', 'Wealthy', 'Earn $1B/s', S => G.eco.net >= 1e9], ['inc4', 'Opulent', 'Earn $1T/s', S => G.eco.net >= 1e12],
    ['lvl25', 'Skyscraper', 'Upgrade a building to level 25', S => goalVal(S, 'maxlvl') >= 25], ['lvl50', 'Supertall', 'Upgrade a building to level 50', S => goalVal(S, 'maxlvl') >= 50],
    ['line5', 'Network', 'Run 5 transit lines', S => S.lines.length >= 5], ['line12', 'Spaghetti Map', 'Run 12 transit lines', S => S.lines.length >= 12],
    ['ride1', 'Commuter Town', 'Carry 1,000 riders', S => G.eco.riders >= 1e3], ['ride2', 'Packed Platforms', 'Carry 1M riders', S => G.eco.riders >= 1e6],
    ['metro', 'Skyrail', 'Open a metro line', S => S.lines.some(l => l.m === 'metro')], ['maglev', 'Floating Trains', 'Open a maglev line', S => S.lines.some(l => l.m === 'maglev')],
    ['hap90', 'Utopia', 'Reach 90% happiness with 10K+ residents', S => G.eco.hap >= 90 && G.eco.pop >= 1e4],
    ['d4', 'Expansion', 'Own 4 districts', S => ownedCount(S) >= 4], ['d8', 'Half Way', 'Own 8 districts', S => ownedCount(S) >= 8], ['d16', 'Whole City', 'Own all 16 districts', S => ownedCount(S) >= 16],
    ['res20', 'Scholar', 'Complete 20 research projects', S => Object.keys(S.res.done).length >= 20], ['res50', 'Visionary', 'Complete 50 research projects', S => Object.keys(S.res.done).length >= 50],
    ['tour', 'Postcard City', 'Attract 10K tourists', S => G.eco.tourists >= 1e4], ['spire', 'Touch the Sky', 'Build the Sky Spire', S => S.blds.some(b => b.t === 'skyspire')],
    ['reborn', 'Phoenix', 'Rebirth a city', S => S.meta.cities >= 1], ['reborn3', 'Dynasty', 'Rebirth 3 cities', S => S.meta.cities >= 3]
  ];
  function checkAch(S) {
    for (const [id, n, d, f] of ACH) if (!S.meta.ach[id] && f(S)) { S.meta.ach[id] = Date.now(); G.dirty = true; emit('ach', { id, n, d }); }
  }

  // ---------- auto upgrade ----------
  function autoAvailable(S) { return !!G.M.auto; }
  function autoUpgrade(S) {
    if (!S.auto.on || !autoAvailable(S)) return 0;
    let budget = S.cash * S.auto.pct, spent = 0, count = 0;
    for (let iter = 0; iter < 25; iter++) {
      let best = null, bestR = 0;
      S.blds.forEach((b, i) => {
        const def = B[b.t]; if (b.l >= def.max || !G.bi[i] || !G.bi[i].conn || def.c === 'trn' || def.c === 'svc' || def.c === 'lnd') return;
        const c = upCost(S, b, 1); if (c > budget) return;
        const gain = (lvlMult(b.l + 1) - lvlMult(b.l)) / lvlMult(b.l) * Math.max(1, G.bi[i].inc || 1);
        const r = gain / c; if (r > bestR) { bestR = r; best = b; }
      });
      if (!best) break;
      const c = upCost(S, best, 1); S.cash -= c; budget -= c; spent += c; best.l++; count++; S.stats.ups++;
    }
    if (count) { G.dirty = true; emit('auto', count); }
    return count;
  }

  // ---------- offline ----------
  function offlineGain(S) {
    const away = (Date.now() - (S.t || Date.now())) / 1000;
    if (away < 60) return null;
    const M = G.M || mods(S);
    const capH = 4 + M.offhrs; const eff = 0.5 + M.offline;
    const secs = Math.min(away, capH * 3600);
    const gain = Math.max(0, S.lastRate || 0) * secs * eff;
    const rep = (G.eco.rep || 0) * secs * eff;
    return { away, secs, gain, rep, capH, eff };
  }

  // ---------- rebirth ----------
  function legacyGain(S) {
    const e = S.stats.earned / diff(S);
    return Math.floor(15 * Math.pow(Math.max(0, e) / 1e9, 0.2) + (S.completed ? 40 : 0));
  }
  function rebirth(S) {
    const gain = legacyGain(S);
    const meta = S.meta;
    meta.legacy += gain; meta.cities++;
    meta.best.push({ name: S.name, pop: S.stats.peakPop, earned: S.stats.earned, play: S.stats.play, gain, trait: S.trait });
    meta.settings = S.settings;
    const N2 = ST.newCity({ meta });
    G.dirty = true;
    return N2;
  }
  function buyPerk(S, id) {
    const p = D.PERKS.find(p => p.id === id); const l = S.meta.perks[id] || 0;
    if (l >= p.max) return false; const c = p.cost(l); if (S.meta.legacy < c) return false;
    S.meta.legacy -= c; S.meta.perks[id] = l + 1; G.dirty = true; return true;
  }

  // master step
  let acc = 0, achT = 0, autoT = 0, histT = 0;
  function step(S, dt, opts) {
    updateResearch(S);
    updateEvents(S, dt);
    const E = tick(S, dt, opts);
    achT += dt; if (achT > 2) { achT = 0; checkAch(S); updateGoals(S); maxLevelSeen(S); }
    autoT += dt; if (autoT > 3) { autoT = 0; autoUpgrade(S); }
    histT += dt; if (histT > 30) { histT = 0; S.stats.hist.push([Math.round(S.stats.play), E.net, E.pop, E.riders]); if (S.stats.hist.length > 240) S.stats.hist.splice(0, S.stats.hist.length - 240); }
    if (!S.completed && S.blds.some(b => B[b.t].final)) { S.completed = true; emit('complete'); }
    return E;
  }

  return { CIVIC, civicLvl, civicCost, buyCivic, G, on, emit, mods, unlocked, buildCost, upCost, maxAffordable, rebuild, tick, step, canBuild, build, bldAt, stopAt, upgrade, demolish, redevelopOptions, redevelop,
    paintRoads, previewRoads, canRoad, roadCost, lineCost, createLine, extendLine, addVeh, vehCost, maxVeh, tierCost, upTier, deleteLine, buildLine,
    canResearch, startResearch, resCost, resTime, resSlots, resLocked, rushCost, rushResearch, reqMet,
    districtCost, canBuyDistrict, buyDistrict, ownedCount, districtAdj, charterAvailable, chooseCharter, claimAirship,
    updateGoals, claimGoal, goalVal, ACH, offlineGain, legacyGain, rebirth, buyPerk, autoAvailable, cityLevel, maxLevelSeen, popReq, lvlMult, popScale, attOf, dOf, waterAdj, diff, EVENTS };
})();
if (typeof module !== 'undefined') module.exports = SIM;
