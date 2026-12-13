'use strict';
/* ===== Game state: new city generation, save / load ===== */
const ST = (() => {
  const { MAP, DIST, DN } = D;
  const N = MAP * MAP;
  const SAVE_KEY = 'skyward.save.v1';
  const VERSION = 1;
  // terrain codes
  const T_GRASS = 0, T_WATER = 1, T_ROCK = 2, T_TREES = 3, T_SAND = 4;

  function cityName(rng) {
    return U.pick(rng, D.NAME_A) + (rng() < 0.5 ? ' ' : '') + U.pick(rng, D.NAME_B).replace(/^./, c => c);
  }
  function fixName(n) { // "Port haven" -> "Port Haven", "Silverford" kept
    return n.split(' ').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
  }

  function genTerrain(seed, terrain) {
    const t = new Uint8Array(N);
    const rng = U.mulberry32(seed ^ 0x9e3779b9);
    const at = (x, y) => y * MAP + x;
    if (terrain === 'river' ) {
      // meandering river from top edge to bottom edge (in grid y)
      const ph = rng() * 6.28, amp = 4 + rng() * 3, base = 12 + rng() * 16;
      for (let y = 0; y < MAP; y++) {
        const cx = base + Math.sin(y * 0.16 + ph) * amp + Math.sin(y * 0.05 + ph * 2) * 3;
        for (let x = 0; x < MAP; x++) {
          const d = Math.abs(x - cx);
          if (d < 1.6) t[at(x, y)] = T_WATER; else if (d < 2.3 && U.hash2(x, y, seed) < 0.5) t[at(x, y)] = T_SAND;
        }
      }
    } else if (terrain === 'coast') {
      for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
        const shore = MAP - 6 - U.fbm(x * 0.12, 0, seed, 3) * 5;
        if (y > shore) t[at(x, y)] = T_WATER; else if (y > shore - 1.2) t[at(x, y)] = T_SAND;
      }
    } else if (terrain === 'lake') {
      const cx = 14 + rng() * 12, cy = 14 + rng() * 12;
      for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
        const d = Math.hypot(x - cx, (y - cy) * 1.2) + (U.fbm(x * 0.2, y * 0.2, seed, 3) - 0.5) * 4;
        if (d < 4.2) t[at(x, y)] = T_WATER; else if (d < 5) t[at(x, y)] = T_SAND;
      }
    } else if (terrain === 'isles') {
      for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
        const n = (U.fbm(x * 0.1, y * 0.1, seed, 3) - 0.5) * 3;
        const dx = Math.abs(x - 19.5 + n), dy = Math.abs(y - 19.5 - n);
        if (dx < 1.4 || dy < 1.4) t[at(x, y)] = T_WATER;
      }
    } else if (terrain === 'hills') {
      for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
        if (U.fbm(x * 0.18, y * 0.18, seed + 5, 3) > 0.66) t[at(x, y)] = T_ROCK;
      }
    }
    // trees (decor, cleared automatically when building)
    for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
      const i = at(x, y);
      if (t[i] === T_GRASS && U.fbm(x * 0.15, y * 0.15, seed + 99, 3) > 0.6) t[i] = T_TREES;
    }
    return t;
  }

  function newCity(prev) {
    const meta = prev ? prev.meta : { legacy: 0, perks: {}, ach: {}, cities: 0, lifetime: 0, best: [] , settings: null };
    const idx = meta.cities;
    const seed = (Math.random() * 2 ** 31) | 0;
    const rng = U.mulberry32(seed);
    const trait = idx === 0 ? D.TRAITS[0] : D.TRAITS[1 + Math.floor(rng() * (D.TRAITS.length - 1))];
    const terrain = genTerrain(seed, trait.terrain);
    const road = new Uint8Array(N);
    // avenue grid through district centres
    for (let k = 0; k < DN; k++) {
      const c = k * DIST + 5;
      for (let i = 0; i < MAP; i++) { road[c * MAP + i] = 2; road[i * MAP + c] = 2; }
    }
    for (let i = 0; i < N; i++) if (road[i]) { if (terrain[i] === T_TREES || terrain[i] === T_ROCK) terrain[i] = T_GRASS; }
    // districts
    const names = D.DIST_NAMES.slice().sort(() => rng() - 0.5);
    const dist = [];
    for (let d = 0; d < DN * DN; d++) {
      const spec = D.DIST_SPEC[Math.floor(rng() * D.DIST_SPEC.length)];
      let water = 0;
      const dx = d % DN, dy = Math.floor(d / DN);
      for (let y = dy * DIST; y < dy * DIST + DIST; y++) for (let x = dx * DIST; x < dx * DIST + DIST; x++) if (terrain[y * MAP + x] === T_WATER || terrain[y * MAP + x] === T_ROCK) water++;
      dist.push({ n: names[d % names.length], spec: spec.id, water, own: false });
    }
    // start district: central with least water
    const cands = [5, 6, 9, 10].sort((a, b) => dist[a].water - dist[b].water);
    const start = cands[0];
    dist[start].own = true;
    const perks = meta.perks;
    const S = {
      v: VERSION, seed, idx,
      name: fixName(cityName(rng)), trait: trait.id,
      cash: 20000 * Math.pow(4, perks.seed || 0), rep: 0,
      terrain, road, dist, start,
      blds: [], stops: [], lines: [], nid: 1,
      res: { done: {}, act: [] },
      charter: null,
      goals: { list: [], chain: 0, n: 0 },
      events: [], nextEvent: 240,
      auto: { on: false, pct: 0.5 },
      stats: { earned: 0, play: 0, built: 0, ups: 0, hist: [], peakPop: 0, maxLvl: 1 },
      completed: false,
      t: Date.now(), created: Date.now(),
      lastRate: 0,
      meta,
      settings: meta.settings || { sfx: true, music: false, quality: 'high', haptics: true, labels: true, fps: 60 }
    };
    if (perks.head) for (const id in D.R) if (D.R[id].t === 1 && !D.R[id].excl) S.res.done[id] = 1;
    return S;
  }

  function enc(arr) { let s = ''; for (let i = 0; i < arr.length; i++) s += String.fromCharCode(48 + arr[i]); return s; }
  function dec(s) { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) - 48; return a; }

  function serialize(S) {
    const o = Object.assign({}, S);
    o.terrain = enc(S.terrain); o.road = enc(S.road);
    o.t = Date.now();
    return JSON.stringify(o);
  }
  function deserialize(str) {
    const o = JSON.parse(str);
    if (!o || !o.v) throw new Error('bad save');
    o.terrain = dec(o.terrain); o.road = dec(o.road);
    // migrations / defaults
    o.settings = Object.assign({ sfx: true, music: false, quality: 'high', haptics: true, labels: true, fps: 60 }, o.settings || {});
    o.auto = o.auto || { on: false, pct: 0.5 };
    o.meta = Object.assign({ legacy: 0, perks: {}, ach: {}, cities: 0, lifetime: 0, best: [] }, o.meta || {});
    o.stats = Object.assign({ earned: 0, play: 0, built: 0, ups: 0, hist: [], peakPop: 0, maxLvl: 1 }, o.stats || {});
    o.events = o.events || [];
    return o;
  }
  function saveLocal(S) {
    const str = serialize(S);
    try { localStorage.setItem(SAVE_KEY, str); localStorage.setItem(SAVE_KEY + '.bak', str); } catch (e) { /* storage unavailable */ }
    return str;
  }
  function loadLocal() {
    for (const k of [SAVE_KEY, SAVE_KEY + '.bak']) {
      try { const s = localStorage.getItem(k); if (s) return deserialize(s); } catch (e) { /* try next */ }
    }
    return null;
  }
  function exportCode(S) { return btoa(unescape(encodeURIComponent(serialize(S)))); }
  function importCode(code) { return deserialize(decodeURIComponent(escape(atob(code.trim())))); }
  function wipe() { try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SAVE_KEY + '.bak'); } catch (e) { /* ignore */ } }

  return { N, T_GRASS, T_WATER, T_ROCK, T_TREES, T_SAND, newCity, serialize, deserialize, saveLocal, loadLocal, exportCode, importCode, wipe, SAVE_KEY, fixName };
})();
if (typeof module !== 'undefined') module.exports = ST;
