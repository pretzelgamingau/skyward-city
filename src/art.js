'use strict';
/* ===== Procedural isometric building art (cached sprites) ===== */
const ART = (() => {
  const HW = 32, HH = 16, FH = 7;
  const { B } = D;
  const cache = new Map();
  let bytes = 0, BUDGET = 72e6; // canvas pixel memory budget for sprites
  let scale = 2, maxScale = 2;
  // per-frame build budget: when exceeded, fall back to any cached version of the building
  let frameBudget = 1e9, frameStart = 0, misses = 0;
  const lastByType = new Map();
  function setScale(s) { maxScale = s; scale = s; }
  function beginFrame(ms) { frameStart = performance.now(); frameBudget = ms; misses = 0; }
  function setBudget(b) { BUDGET = b; trim(); }
  function trim() { while (bytes > BUDGET && cache.size) { const k = cache.keys().next().value; const v = cache.get(k); bytes -= v.bytes; cache.delete(k); if (v.cv.width) { v.cv.width = 0; v.cv.height = 0; } } }

  function floorsOf(b) { const d = B[b.t]; return d.fl + Math.floor((b.l - 1) * (d.fpl || 0)); }
  function heightOf(b) {
    const d = B[b.t], f = floorsOf(b);
    switch (d.style) {
      case 'park': return 14; case 'plaza': return 18; case 'busstop': case 'tramstop': return 14;
      case 'metro': return D.MODES.metro.elev + 16; case 'mono': return D.MODES.mono.elev + 16; case 'maglev': return D.MODES.maglev.elev + 18;
      case 'wheel': return 150; case 'skyspire': return 520; case 'clock': return 120; case 'stadium': return 40;
      case 'house': return 10 + f * 9 + 12; case 'shop': return 12 + f * 10;
      default: return 8 + f * FH + 14;
    }
  }

  // drawing context helper: local iso coords -> sprite px
  function mk(ctx, ox, oy) {
    const P = (u, v, z) => [ox + (u - v) * HW, oy + (u + v) * HH - z];
    const poly = (pts, fill, stroke) => {
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 0.6; ctx.stroke(); }
    };
    // box faces; returns nothing. cols: [top,left,right]
    const box = (u0, v0, u1, v1, z0, z1, top, left, right, edge) => {
      poly([P(u0, v1, z0), P(u1, v1, z0), P(u1, v1, z1), P(u0, v1, z1)], left);
      poly([P(u1, v0, z0), P(u1, v1, z0), P(u1, v1, z1), P(u1, v0, z1)], right);
      poly([P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)], top);
      if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 0.7; ctx.beginPath(); const a = P(u1, v1, z0), b = P(u1, v1, z1); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    };
    const cbox = (u0, v0, u1, v1, z0, z1, col, k = 1) => box(u0, v0, u1, v1, z0, z1, U.shade(col, 0.18 * k), U.shade(col, -0.05 * k), U.shade(col, -0.22 * k), U.shade(col, 0.25));
    // windows on left face (v=vf) spanning u0..u1, and right face (u=uf) spanning v0..v1
    const winL = (vf, u0, u1, z0, z1, cols, rows, fill, rng, lit, litP, wfrac = 0.62, hfrac = 0.6) => {
      const du = (u1 - u0) / cols, dz = (z1 - z0) / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const ua = u0 + du * (c + (1 - wfrac) / 2), ub = ua + du * wfrac, za = z0 + dz * (r + (1 - hfrac) / 2), zb = za + dz * hfrac;
        const isLit = lit && rng() < litP;
        poly([P(ua, vf, za), P(ub, vf, za), P(ub, vf, zb), P(ua, vf, zb)], isLit ? (rng() < 0.3 ? '#fff1c4' : '#ffc96b') : fill);
      }
    };
    const winR = (uf, v0, v1, z0, z1, cols, rows, fill, rng, lit, litP, wfrac = 0.62, hfrac = 0.6) => {
      const dv = (v1 - v0) / cols, dz = (z1 - z0) / rows;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const va = v0 + dv * (c + (1 - wfrac) / 2), vb = va + dv * wfrac, za = z0 + dz * (r + (1 - hfrac) / 2), zb = za + dz * hfrac;
        const isLit = lit && rng() < litP;
        poly([P(uf, va, za), P(uf, vb, za), P(uf, vb, zb), P(uf, va, zb)], isLit ? (rng() < 0.3 ? '#fff1c4' : '#ffc96b') : fill);
      }
    };
    const cyl = (cu, cv, r, z0, z1, col, segs = 18) => {
      const [cx, cy0] = P(cu, cv, z0); const [, cy1] = P(cu, cv, z1);
      const rx = r * HW * 1.414, ry = r * HH * 1.414;
      const g = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
      g.addColorStop(0, U.shade(col, 0.05)); g.addColorStop(0.45, U.shade(col, -0.05)); g.addColorStop(1, U.shade(col, -0.3));
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy0, rx, ry, 0, 0, Math.PI); ctx.lineTo(cx - rx, cy1); ctx.ellipse(cx, cy1, rx, ry, 0, Math.PI, 0, true); ctx.closePath(); ctx.fill();
      ctx.fillStyle = U.shade(col, 0.2); ctx.beginPath(); ctx.ellipse(cx, cy1, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      return { cx, cy0, cy1, rx, ry };
    };
    const tree = (u, v, s = 1, col = '#5fae5a') => {
      const [x, y] = P(u, v, 0);
      ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(x + 3 * s, y + 1, 6 * s, 3 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#7a5a3c'; ctx.fillRect(x - 1 * s, y - 6 * s, 2 * s, 6 * s);
      ctx.fillStyle = U.shade(col, -0.15); ctx.beginPath(); ctx.arc(x + 1 * s, y - 10 * s, 6 * s, 0, 7); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x - 1 * s, y - 11 * s, 5 * s, 0, 7); ctx.fill();
      ctx.fillStyle = U.shade(col, 0.25); ctx.beginPath(); ctx.arc(x - 2.5 * s, y - 13 * s, 2.2 * s, 0, 7); ctx.fill();
    };
    const ground = (s, col) => poly([P(0, 0, 0), P(s, 0, 0), P(s, s, 0), P(0, s, 0)], col);
    return { P, poly, box, cbox, winL, winR, cyl, tree, ground, ctx };
  }

  const GLASS = '#3b4b5e', GLASS_D = '#56677a';
  const AD_COLS = ['#ff4d6d', '#ffd23f', '#3fd0ff', '#7cff6b', '#ff8a3d', '#c77dff', '#ffffff'];

  function drawStyle(A, def, b, f, s, night, rng) {
    const { P, poly, box, cbox, winL, winR, cyl, tree, ground, ctx } = A;
    const v = (b.v || 0);
    const col = def.col ? def.col[v % def.col.length] : '#cccccc';
    const lit = night; const litP = 0.55;
    const m = 0.1 * s, u0 = m, v0 = m, u1 = s - m, v1 = s - m;
    const H = 8 + f * FH;
    const winFill = night ? '#2b3446' : GLASS_D;
    const pad = (c = '#d9d4cc') => poly([P(0.02, 0.02, 0), P(s - 0.02, 0.02, 0), P(s - 0.02, s - 0.02, 0), P(0.02, s - 0.02, 0)], c);
    switch (def.style) {
      case 'house': {
        pad('#a8d08d');
        const roof = def.roof[v % def.roof.length];
        const n = 2; // two cottages
        for (let i = 0; i < n; i++) {
          const a = 0.12 + i * 0.44, bU = a + 0.36;
          const h = 10 + f * 9;
          cbox(a, 0.2, bU, 0.8, 0, h, col);
          winL(0.8, a, bU, 2, h - 2, 2, Math.max(1, f), winFill, rng, lit, 0.7, 0.4, 0.55);
          // gable roof along v
          const mid = (a + bU) / 2;
          poly([P(a - 0.03, 0.8 + 0.03, h), P(mid, 0.8 + 0.03, h + 11), P(mid, 0.2 - 0.03, h + 11), P(a - 0.03, 0.2 - 0.03, h)], U.shade(roof, -0.1));
          poly([P(bU + 0.03, 0.2 - 0.03, h), P(mid, 0.2 - 0.03, h + 11), P(mid, 0.8 + 0.03, h + 11), P(bU + 0.03, 0.8 + 0.03, h)], U.shade(roof, 0.12));
          poly([P(a, 0.8, h), P(bU, 0.8, h), P(mid, 0.8, h + 11)], U.shade(col, -0.02));
          box(bU - 0.1, 0.3, bU - 0.04, 0.36, h + 2, h + 14, '#8a8a8a', '#777', '#666');
        }
        tree(0.9, 0.12, 0.6);
        break;
      }
      case 'shop': {
        pad('#d8d2c8');
        const h = 12 + f * 10;
        cbox(u0, v0, u1, v1, 0, h, col);
        const aw = def.awn[v % def.awn.length];
        // big shop window + awning on left face
        poly([P(u0 + 0.08, v1, 2), P(u1 - 0.08, v1, 2), P(u1 - 0.08, v1, 10), P(u0 + 0.08, v1, 10)], night ? '#ffd98a' : '#9fc3d8');
        for (let i = 0; i < 6; i++) { const a = u0 + (u1 - u0) * i / 6, c = a + (u1 - u0) / 6; poly([P(a, v1, 11), P(c, v1, 11), P(c, v1 + 0.12, 8), P(a, v1 + 0.12, 8)], i % 2 ? '#fff' : aw); }
        poly([P(u1, v0 + 0.1, 3), P(u1, v1 - 0.1, 3), P(u1, v1 - 0.1, 10), P(u1, v0 + 0.1, 10)], night ? '#ffd98a' : '#8fb3c8');
        if (f > 1) winL(v1, u0, u1, 13, h - 1, 3, f - 1, winFill, rng, lit, litP);
        // roof sign
        box(0.3, 0.45, 0.7, 0.5, h, h + 7, aw, U.shade(aw, -0.1), U.shade(aw, -0.25));
        box(0.62, 0.15, 0.78, 0.3, h, h + 4, '#cfcfcf', '#b5b5b5', '#9a9a9a');
        break;
      }
      case 'brick': {
        pad('#cfc8bd');
        cbox(u0, v0, u1, v1, 0, H, col);
        const rows = f, cols = Math.max(2, Math.round(3 * s));
        winL(v1, u0, u1, 6, H - 3, cols, rows, night ? '#2b3446' : '#3d3a3a', rng, lit, litP, 0.5, 0.62);
        winR(u1, v0, v1, 6, H - 3, cols, rows, night ? '#262d3c' : '#353232', rng, lit, litP, 0.5, 0.62);
        poly([P(u0, v1, 0), P(u1, v1, 0), P(u1, v1, 5), P(u0, v1, 5)], U.shade(col, -0.25));
        cbox(u0 - 0.03, v0 - 0.03, u1 + 0.03, v1 + 0.03, H, H + 2.5, U.shade(col, 0.3), 0.6);
        // fire escape on right face
        ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 0.8;
        for (let r = 1; r < rows; r++) { const z = 6 + (H - 9) * r / rows; const a = P(u1 + 0.05, v0 + 0.25, z), c = P(u1 + 0.05, v0 + 0.55, z); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
        if (v % 2 === 0 && def.id === 'brownstone') { // water tank
          const t = cyl(0.62, 0.38, 0.1, H + 8, H + 18, '#7d6a58');
          ctx.fillStyle = '#5a4a3c'; ctx.beginPath(); ctx.moveTo(t.cx - t.rx, t.cy1); ctx.lineTo(t.cx, t.cy1 - 6); ctx.lineTo(t.cx + t.rx, t.cy1); ctx.fill();
          ctx.strokeStyle = '#3a3a3a'; ctx.beginPath(); ctx.moveTo(t.cx - t.rx * 0.7, t.cy0); ctx.lineTo(t.cx - t.rx * 0.7, t.cy0 + 8); ctx.moveTo(t.cx + t.rx * 0.7, t.cy0); ctx.lineTo(t.cx + t.rx * 0.7, t.cy0 + 8); ctx.stroke();
        } else box(0.3, 0.3, 0.5, 0.5, H + 2, H + 7, '#9aa3a8', '#848c91', '#6d7479');
        break;
      }
      case 'apt': case 'startup': {
        pad('#d8d2c8');
        cbox(u0, v0, u1, v1, 0, H, col);
        const cols = Math.max(3, Math.round(4 * s));
        winL(v1, u0, u1, 4, H - 2, cols, f, winFill, rng, lit, litP, 0.6, 0.55);
        winR(u1, v0, v1, 4, H - 2, cols, f, night ? '#262d3c' : '#4a5a6c', rng, lit, litP, 0.6, 0.55);
        // balcony bands
        for (let r = 1; r < f; r++) { const z = 4 + (H - 6) * r / f; poly([P(u0, v1 + 0.04, z), P(u1, v1 + 0.04, z), P(u1, v1 + 0.04, z + 1.5), P(u0, v1 + 0.04, z + 1.5)], U.shade(col, 0.4)); }
        if (def.style === 'startup') { box(u0 + 0.1, v0 + 0.1, u1 - 0.3, v1 - 0.3, H, H + 2, '#b7865b', '#9c7049', '#7f5a3a'); tree(u1 - 0.2, v0 + 0.25, 0.45); poly([P(u0, v1, 0), P(u1, v1, 0), P(u1, v1, 5), P(u0, v1, 5)], '#ffb84d'); }
        else { box(0.25, 0.25, 0.45, 0.45, H, H + 6, '#c8ccd0', '#aeb3b8', '#959aa0'); box(0.55, 0.5, 0.7, 0.65, H, H + 4, '#e0e0e0', '#c0c0c0', '#a0a0a0'); }
        break;
      }
      case 'pastel': {
        pad('#e9dfd0');
        const c2 = def.col[(v + 2) % def.col.length];
        const hA = H, hB = H * 0.72;
        cbox(u0, v0, 0.55 * s, v1, 0, hA, col);
        cbox(0.55 * s, v0 + 0.15, u1, v1, 0, hB, c2);
        winL(v1, u0, 0.55 * s, 4, hA - 2, 2, f, winFill, rng, lit, litP);
        winL(v1, 0.55 * s, u1, 4, hB - 2, 2, Math.max(1, Math.floor(f * 0.72)), winFill, rng, lit, litP);
        winR(u1, v0 + 0.15, v1, 4, hB - 2, 2, Math.max(1, Math.floor(f * 0.72)), winFill, rng, lit, litP);
        poly([P(0.6 * s, v0 + 0.22, hB + 0.5), P(u1 - 0.06, v0 + 0.22, hB + 0.5), P(u1 - 0.06, v1 - 0.06, hB + 0.5), P(0.6 * s, v1 - 0.06, hB + 0.5)], '#8cc46f');
        tree(0.75 * s, 0.5 * s, 0.45);
        box(0.2, 0.25, 0.4, 0.4, hA, hA + 5, '#f0f0f0', '#d8d8d8', '#c0c0c0');
        break;
      }
      case 'garden': case 'arcology': {
        pad(def.style === 'arcology' ? '#9fcf8a' : '#d8d2c8');
        const tiers = def.style === 'arcology' ? 5 : 3;
        let a = u0, c = v0, e = u1, g = v1, z = 0;
        for (let t = 0; t < tiers; t++) {
          const h = H / tiers;
          cbox(a, c, e, g, z, z + h, col);
          const cols = Math.max(2, Math.round((e - a) * 4));
          const rows = Math.max(1, Math.round(f / tiers));
          winL(g, a, e, z + 2, z + h - 1, cols, rows, winFill, rng, lit, litP);
          winR(e, c, g, z + 2, z + h - 1, cols, rows, winFill, rng, lit, litP);
          z += h; const sh = 0.07 * s;
          // green terrace ring
          poly([P(a, c, z + 0.3), P(e, c, z + 0.3), P(e, g, z + 0.3), P(a, g, z + 0.3)], '#7cbf62');
          a += sh; c += sh; e -= sh; g -= sh;
          tree(e - 0.02, g - 0.02, 0.35 * Math.min(1.6, s), '#5fae5a');
        }
        if (def.style === 'arcology') { const t = cyl(s / 2, s / 2, 0.08, z, z + 30, '#e9efe6'); }
        break;
      }
      case 'deco': {
        pad('#cfc8bd');
        const t1 = H * 0.55, t2 = H * 0.82;
        const sets = [[u0, v0, u1, v1, 0, t1], [u0 + 0.1, v0 + 0.1, u1 - 0.1, v1 - 0.1, t1, t2], [u0 + 0.2, v0 + 0.2, u1 - 0.2, v1 - 0.2, t2, H]];
        for (const [a, c, e, g, za, zb] of sets) {
          cbox(a, c, e, g, za, zb, col);
          const rows = Math.max(1, Math.round((zb - za) / FH));
          winL(g, a, e, za + 2, zb - 1, Math.max(3, Math.round((e - a) * 6)), rows, night ? '#2b3446' : '#5a5f66', rng, lit, litP, 0.35, 0.7);
          winR(e, c, g, za + 2, zb - 1, Math.max(3, Math.round((g - c) * 6)), rows, night ? '#262d3c' : '#4c5158', rng, lit, litP, 0.35, 0.7);
          cbox(a - 0.02, c - 0.02, e + 0.02, g + 0.02, zb, zb + 1.5, U.shade(col, 0.25), 0.5);
        }
        const tip = P(s / 2, s / 2, H + 22); const bs = P(s / 2, s / 2, H);
        ctx.strokeStyle = '#b8a77a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(bs[0], bs[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
        if (night) { ctx.fillStyle = '#ff4040'; ctx.beginPath(); ctx.arc(tip[0], tip[1], 1.5, 0, 7); ctx.fill(); }
        break;
      }
      case 'glass': case 'mega': {
        pad('#cfd2d6');
        const mega = def.style === 'mega';
        const taper = mega ? 0.18 * s : 0;
        const sideC = col;
        const segs = mega ? 3 : 1; let za = 0;
        for (let i = 0; i < segs; i++) {
          const zb = mega ? H * [0.5, 0.82, 1][i] : H; const ins = taper * i;
          const a = u0 + ins, c = v0 + ins, e = u1 - ins, g = v1 - ins;
          const gl = ctx.createLinearGradient(...P(a, g, za), ...P(a, g, zb));
          gl.addColorStop(0, U.shade(sideC, -0.1)); gl.addColorStop(1, U.shade(sideC, 0.25));
          poly([P(a, g, za), P(e, g, za), P(e, g, zb), P(a, g, zb)], night ? U.shade(sideC, -0.55) : gl);
          poly([P(e, c, za), P(e, g, za), P(e, g, zb), P(e, c, zb)], night ? U.shade(sideC, -0.65) : U.shade(sideC, -0.25));
          poly([P(a, c, zb), P(e, c, zb), P(e, g, zb), P(a, g, zb)], U.shade(sideC, 0.35));
          // horizontal floor lines + lit strips
          ctx.lineWidth = 0.5;
          for (let z = za + 3; z < zb - 1; z += FH) {
            ctx.strokeStyle = night ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.35)';
            let p1 = P(a, g, z), p2 = P(e, g, z), p3 = P(e, c, z); ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.stroke();
            if (night) {
              const n = Math.max(3, Math.round((e - a) * 6));
              for (let k = 0; k < n; k++) if (rng() < 0.45) { const ua = a + (e - a) * k / n, ub = ua + (e - a) / n * 0.8; poly([P(ua, g, z + 1), P(ub, g, z + 1), P(ub, g, z + FH - 2), P(ua, g, z + FH - 2)], rng() < 0.3 ? '#e8f4ff' : '#ffd88a'); }
              for (let k = 0; k < n; k++) if (rng() < 0.35) { const va = c + (g - c) * k / n, vb = va + (g - c) / n * 0.8; poly([P(e, va, z + 1), P(e, vb, z + 1), P(e, vb, z + FH - 2), P(e, va, z + FH - 2)], '#e0b870'); }
            }
          }
          // vertical mullions
          ctx.strokeStyle = night ? 'rgba(255,255,255,.05)' : 'rgba(20,40,60,.25)';
          for (let k = 1; k < 5; k++) { const uu = a + (e - a) * k / 5; let p1 = P(uu, g, za), p2 = P(uu, g, zb); ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke(); }
          za = zb;
        }
        const ins = taper * (segs - 1);
        if (f >= 20 && !mega) { // helipad
          const [hx, hy] = P(s / 2, s / 2, H + 0.5);
          ctx.fillStyle = '#5b6470'; ctx.beginPath(); ctx.ellipse(hx, hy, 14 * s * 0.8, 7 * s * 0.8, 0, 0, 7); ctx.fill();
          ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(hx, hy, 11 * s * 0.8, 5.5 * s * 0.8, 0, 0, 7); ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('H', hx, hy + 2.5);
        } else box(u0 + ins + 0.15, v0 + ins + 0.15, u0 + ins + 0.4, v0 + ins + 0.4, H, H + 6, '#c9cdd2', '#adb2b8', '#93989e');
        if (mega) { const bs = P(s / 2, s / 2, H), tip = P(s / 2, s / 2, H + 60); ctx.strokeStyle = '#d8dde3'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bs[0], bs[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke(); if (night) { ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(tip[0], tip[1], 2, 0, 7); ctx.fill(); } }
        break;
      }
      case 'neon': case 'media': {
        pad('#c8c2b8');
        const media = def.style === 'media';
        cbox(u0, v0, u1, v1, 0, H, col);
        winL(v1, u0, u1, 4, H - 2, 4, f, night ? '#262d3c' : '#5c6168', rng, lit, 0.4, 0.7, 0.5);
        winR(u1, v0, v1, 4, H - 2, 4, f, night ? '#20283a' : '#4c5158', rng, lit, 0.4, 0.7, 0.5);
        // billboards
        const nb = media ? 2 : 1 + (f > 6 ? 1 : 0);
        for (let i = 0; i < nb; i++) {
          const ac = AD_COLS[(v + i * 3) % AD_COLS.length];
          const za = H * (0.25 + 0.4 * i), zb = Math.min(H - 2, za + H * (media ? 0.35 : 0.25));
          poly([P(u0 + 0.06, v1 + 0.01, za), P(u1 - 0.06, v1 + 0.01, za), P(u1 - 0.06, v1 + 0.01, zb), P(u0 + 0.06, v1 + 0.01, zb)], night ? U.shade(ac, 0.15) : ac);
          poly([P(u0 + 0.14, v1 + 0.015, za + (zb - za) * 0.35), P(u1 - 0.3, v1 + 0.015, za + (zb - za) * 0.35), P(u1 - 0.3, v1 + 0.015, za + (zb - za) * 0.55), P(u0 + 0.14, v1 + 0.015, za + (zb - za) * 0.55)], 'rgba(255,255,255,.75)');
          if (media) poly([P(u1 + 0.01, v0 + 0.06, za), P(u1 + 0.01, v1 - 0.06, za), P(u1 + 0.01, v1 - 0.06, zb), P(u1 + 0.01, v0 + 0.06, zb)], night ? AD_COLS[(v + i + 1) % 7] : U.shade(AD_COLS[(v + i + 1) % 7], -0.2));
        }
        // vertical sign
        const vs = AD_COLS[(v + 1) % AD_COLS.length];
        box(u1 - 0.02, v1 - 0.25, u1 + 0.1, v1 - 0.18, H * 0.3, H * 0.9, vs, U.shade(vs, -0.1), U.shade(vs, -0.3));
        // rooftop billboard frame
        const rb = AD_COLS[(v + 4) % AD_COLS.length];
        ctx.strokeStyle = '#666'; ctx.lineWidth = 0.8;
        const fa = P(u0 + 0.2, v1 - 0.25, H), fb = P(u1 - 0.1, v1 - 0.25, H);
        ctx.beginPath(); ctx.moveTo(fa[0], fa[1]); ctx.lineTo(fa[0], fa[1] - 10); ctx.moveTo(fb[0], fb[1]); ctx.lineTo(fb[0], fb[1] - 10); ctx.stroke();
        poly([P(u0 + 0.15, v1 - 0.25, H + 8), P(u1 - 0.05, v1 - 0.25, H + 8), P(u1 - 0.05, v1 - 0.25, H + 22), P(u0 + 0.15, v1 - 0.25, H + 22)], night ? U.shade(rb, 0.2) : rb);
        poly([P(u0 + 0.22, v1 - 0.25, H + 13), P(u1 - 0.3, v1 - 0.25, H + 13), P(u1 - 0.3, v1 - 0.25, H + 17), P(u0 + 0.22, v1 - 0.25, H + 17)], '#fff');
        break;
      }
      case 'cyl': {
        pad('#cfc8bd');
        cbox(u0, v0, u1, v1, 0, H * 0.45, '#d4d4d4');
        winL(v1, u0, u1, 3, H * 0.45 - 2, 4, Math.max(1, Math.floor(f * 0.45)), winFill, rng, lit, litP);
        const t = cyl(0.42 * s, 0.58 * s, 0.3 * s, 0, H + 6, col);
        ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 0.6;
        for (let z = 6; z < H; z += FH) { ctx.beginPath(); ctx.ellipse(t.cx, t.cy0 - z, t.rx, t.ry, 0, 0, Math.PI); ctx.stroke(); }
        const ac = AD_COLS[v % AD_COLS.length];
        ctx.fillStyle = night ? U.shade(ac, 0.2) : ac; ctx.fillRect(t.cx - t.rx * 0.45, t.cy1 + H * 0.25, t.rx * 0.9, H * 0.3);
        ctx.fillStyle = '#333'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(['109', 'GO', 'MOD', 'ZEN'][v % 4], t.cx, t.cy1 + 11);
        break;
      }
      case 'market': case 'nightmkt': {
        pad(def.style === 'nightmkt' ? '#6b5a4e' : '#d8d2c8');
        if (def.style === 'market') {
          cbox(u0, v0 + 0.1, u1, v1 - 0.1, 0, H * 0.7, col);
          winL(v1 - 0.1, u0, u1, 3, H * 0.7 - 2, 4, 1, night ? '#ffd98a' : '#9fc3d8', rng, false, 0, 0.7, 0.7);
          // arched roof
          const n = 8;
          for (let i = 0; i < n; i++) {
            const a = v0 + 0.1 + (v1 - v0 - 0.2) * i / n, c = v0 + 0.1 + (v1 - v0 - 0.2) * (i + 1) / n;
            const za = H * 0.7 + Math.sin(Math.PI * i / n) * 10, zb = H * 0.7 + Math.sin(Math.PI * (i + 1) / n) * 10;
            poly([P(u0, a, za), P(u1, a, za), P(u1, c, zb), P(u0, c, zb)], U.shade('#7a8f9a', (i - n / 2) * -0.05));
          }
        } else {
          for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
            const a = u0 + i * 0.27, c = v0 + j * 0.42;
            const sc = ['#c0392b', '#e67e22', '#8e44ad', '#16a085'][(i + j + v) % 4];
            box(a, c, a + 0.22, c + 0.32, 0, 8, U.shade(sc, 0.2), sc, U.shade(sc, -0.25));
          }
          ctx.fillStyle = night ? '#ffd56b' : '#d9b56b';
          for (let i = 0; i < 14; i++) { const [x, y] = P(u0 + (u1 - u0) * i / 13, 0.5, 14 + Math.sin(i / 13 * Math.PI) * 3); ctx.beginPath(); ctx.arc(x, y, night ? 1.6 : 1, 0, 7); ctx.fill(); }
          for (let i = 0; i < 3; i++) { const [x, y] = P(0.25 + i * 0.25, v1, 16); ctx.fillStyle = '#e03131'; ctx.beginPath(); ctx.ellipse(x, y, 2.4, 3.2, 0, 0, 7); ctx.fill(); }
        }
        break;
      }
      case 'mall': {
        pad('#d6d0c6');
        cbox(u0, v0, u1, v1, 0, H, col);
        winL(v1, u0, u1, 3, H - 2, 8, f, winFill, rng, lit, litP, 0.8, 0.6);
        winR(u1, v0, v1, 3, H - 2, 8, f, winFill, rng, lit, litP, 0.8, 0.6);
        poly([P(0.5, 0.5, H + 0.5), P(s - 0.5, 0.5, H + 0.5), P(s - 0.5, s - 0.5, H + 0.5), P(0.5, s - 0.5, H + 0.5)], night ? '#ffe2a0' : '#9cc8e0');
        for (let i = 0; i < 3; i++) { const ac = AD_COLS[(v + i) % 7]; poly([P(u0 + 0.2 + i * 0.55, v1 + 0.01, H - 8), P(u0 + 0.6 + i * 0.55, v1 + 0.01, H - 8), P(u0 + 0.6 + i * 0.55, v1 + 0.01, H - 2), P(u0 + 0.2 + i * 0.55, v1 + 0.01, H - 2)], ac); }
        break;
      }
      case 'warehouse': case 'factory': case 'fab': case 'fusion': {
        pad('#bdb8ae');
        if (def.style === 'fusion') {
          cbox(u0, v0, u1, v1, 0, 14, '#d5dde6');
          const [cx, cy] = P(s / 2, s / 2, 14);
          const g = ctx.createRadialGradient(cx - 10, cy - 30, 4, cx, cy - 10, 44);
          g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#9fb4c8');
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, 42, 21, 0, Math.PI, 0); ctx.ellipse(cx, cy, 42, 40, 0, 0, Math.PI, true); ctx.fill();
          ctx.strokeStyle = night ? '#6ff' : '#3fb6ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, cy - 18, 46, 12, 0, 0, 7); ctx.stroke();
          break;
        }
        const h = 10 + f * 5;
        cbox(u0, v0, u1, v1, 0, h, col);
        // doors
        for (let i = 0; i < 2; i++) { const a = u0 + 0.12 + i * 0.38; poly([P(a, v1, 0), P(a + 0.22, v1, 0), P(a + 0.22, v1, 8), P(a, v1, 8)], '#6c727a'); }
        winR(u1, v0, v1, h * 0.55, h - 2, 4, 1, night ? '#ffd27a' : '#7a8794', rng, false, 0);
        if (def.style === 'factory') {
          const n = 3;
          for (let i = 0; i < n; i++) { const a = v0 + (v1 - v0) * i / n, c = a + (v1 - v0) / n; poly([P(u0, a, h), P(u1, a, h), P(u1, c, h + 9), P(u0, c, h + 9)], U.shade(col, 0.15)); poly([P(u0, c, h), P(u1, c, h), P(u1, c, h + 9), P(u0, c, h + 9)], night ? '#ffd27a' : '#8fb3c8'); }
          cyl(0.25 * s, 0.25 * s, 0.07, h, h + 30, '#8a7466');
        } else if (def.style === 'fab') {
          for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const a = u0 + 0.06 + i * 0.26, c = v0 + 0.08 + j * 0.38; poly([P(a, c, h + 1), P(a + 0.22, c, h + 1), P(a + 0.22, c + 0.3, h + 3), P(a, c + 0.3, h + 3)], '#2f5fa8', 'rgba(255,255,255,.4)'); }
        } else {
          ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 0.5;
          for (let i = 1; i < 10; i++) { const a = P(u0 + (u1 - u0) * i / 10, v1, 9), c = P(u0 + (u1 - u0) * i / 10, v1, h); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
          box(0.3, 0.3, 0.55, 0.45, h, h + 4, '#a0a0a0', '#888', '#707070');
        }
        break;
      }
      case 'park': case 'botanic': {
        ground(s, '#86c96f');
        poly([P(0.45 * s, 0, 0.2), P(0.55 * s, 0, 0.2), P(0.55 * s, s, 0.2), P(0.45 * s, s, 0.2)], '#e2d6bd');
        poly([P(0, 0.45 * s, 0.2), P(s, 0.45 * s, 0.2), P(s, 0.55 * s, 0.2), P(0, 0.55 * s, 0.2)], '#e2d6bd');
        if (def.style === 'botanic') {
          for (const [cu, cv] of [[0.5, 0.5], [1.5, 1.5], [1.5, 0.5]]) {
            const [x, y] = P(cu, cv, 0);
            ctx.fillStyle = night ? 'rgba(255,240,180,.75)' : 'rgba(190,230,240,.85)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.7;
            ctx.beginPath(); ctx.ellipse(x, y, 22, 11, 0, 0, Math.PI); ctx.ellipse(x, y, 22, 26, 0, 0, Math.PI, true); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(x, y - 26); ctx.lineTo(x, y + 11); ctx.stroke();
          }
          tree(0.4, 1.6, 0.9); tree(0.8, 1.2, 0.7); tree(1.2, 0.2, 0.7);
        } else {
          const spots = [[0.22, 0.22], [0.78, 0.22], [0.22, 0.78], [0.78, 0.78], [0.25, 0.6]];
          for (let i = 0; i < 4 + (b.l > 5 ? 1 : 0); i++) tree(spots[i][0] * s, spots[i][1] * s, 0.8 + rng() * 0.3, rng() < 0.3 ? '#4f9e5a' : '#6dbb5e');
          const [bx, by] = P(0.62, 0.42, 1); ctx.fillStyle = '#8a6a4a'; ctx.fillRect(bx - 4, by - 2, 8, 2);
        }
        break;
      }
      case 'plaza': {
        ground(s, '#e6dccb');
        ctx.strokeStyle = 'rgba(0,0,0,.08)'; ctx.lineWidth = 0.5;
        for (let i = 1; i < 6; i++) { let a = P(i / 6, 0, 0), c = P(i / 6, 1, 0); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); a = P(0, i / 6, 0); c = P(1, i / 6, 0); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
        const [x, y] = P(0.5, 0.5, 0);
        ctx.fillStyle = '#c9bca6'; ctx.beginPath(); ctx.ellipse(x, y, 16, 8, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#6cc4e8'; ctx.beginPath(); ctx.ellipse(x, y - 1, 13, 6.5, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#d8d0c0'; ctx.fillRect(x - 1.5, y - 10, 3, 9);
        ctx.fillStyle = 'rgba(220,245,255,.9)'; ctx.beginPath(); ctx.arc(x, y - 11, 3, 0, 7); ctx.fill();
        tree(0.12, 0.12, 0.6); tree(0.88, 0.12, 0.6); tree(0.12, 0.88, 0.6);
        break;
      }
      case 'civic': case 'campus': {
        pad('#cfc8bd');
        const acc = def.accent || '#3b82f6';
        if (def.style === 'campus') {
          cbox(0.15, 0.15, 0.9, 0.9, 0, 24, '#c9a27e'); winL(0.9, 0.15, 0.9, 3, 22, 4, 2, winFill, rng, lit, litP);
          cbox(1.1, 0.15, 1.85, 0.9, 0, 18, '#bfa07e'); winL(0.9, 1.1, 1.85, 3, 16, 4, 2, winFill, rng, lit, litP);
          cbox(0.15, 1.1, 0.9, 1.85, 0, 18, '#bfa07e'); winR(0.9, 1.1, 1.85, 3, 16, 4, 2, winFill, rng, lit, litP);
          poly([P(1.05, 1.05, 0.2), P(1.95, 1.05, 0.2), P(1.95, 1.95, 0.2), P(1.05, 1.95, 0.2)], '#86c96f');
          tree(1.5, 1.5, 0.8); cbox(0.4, 0.4, 0.62, 0.62, 24, 50, '#d4b48e'); break;
        }
        cbox(u0, v0, u1, v1, 0, H, col);
        winL(v1, u0, u1, 4, H - 2, 4, f, winFill, rng, lit, litP);
        winR(u1, v0, v1, 4, H - 2, 4, f, winFill, rng, lit, litP);
        poly([P(u0, v1 + 0.005, H - 5), P(u1, v1 + 0.005, H - 5), P(u1, v1 + 0.005, H - 2), P(u0, v1 + 0.005, H - 2)], acc);
        const [x, y] = P(0.5, 0.5, H + 2);
        ctx.fillStyle = '#fff'; ctx.fillRect(x - 6, y - 10, 12, 10);
        ctx.fillStyle = acc;
        if (def.id === 'clinic' || def.id === 'hospital') { ctx.fillRect(x - 1.5, y - 9, 3, 8); ctx.fillRect(x - 4, y - 6.5, 8, 3); }
        else if (def.id === 'school') { ctx.beginPath(); ctx.moveTo(x - 4, y - 5); ctx.lineTo(x, y - 9); ctx.lineTo(x + 4, y - 5); ctx.lineTo(x, y - 2); ctx.fill(); }
        else { ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 4, y - 7); ctx.lineTo(x + 3, y - 2); ctx.lineTo(x, y - 1); ctx.lineTo(x - 3, y - 2); ctx.lineTo(x - 4, y - 7); ctx.fill(); }
        break;
      }
      case 'museum': {
        pad('#e2dccf');
        cbox(u0, v0, u1, v1, 0, 6, '#d8d0c0');
        cbox(u0 + 0.05, v0 + 0.05, u1 - 0.05, v1 - 0.2, 6, 30, col);
        for (let i = 0; i < 6; i++) { const a = u0 + 0.1 + i * 0.14; box(a, v1 - 0.18, a + 0.05, v1 - 0.13, 6, 30, '#fff', '#f0ebe0', '#d8d0c0'); }
        poly([P(u0, v1 - 0.12, 30), P(u1, v1 - 0.12, 30), P((u0 + u1) / 2, v1 - 0.12, 42)], U.shade(col, 0.15));
        poly([P(u1, v0, 30), P(u1, v1 - 0.12, 30), P(u1, v1 - 0.12, 30), P(u1, (v0 + v1) / 2, 42)], U.shade(col, -0.2));
        poly([P(u0, v0, 30), P(u0, v1 - 0.12, 30), P((u0 + u1) / 2, v1 - 0.12, 42), P((u0 + u1) / 2, v0, 42)], U.shade(col, 0.05));
        poly([P((u0 + u1) / 2, v0, 42), P((u0 + u1) / 2, v1 - 0.12, 42), P(u1, v1 - 0.12, 30), P(u1, v0, 30)], U.shade(col, -0.12));
        break;
      }
      case 'clock': {
        pad('#d8d0c0');
        cbox(0.3, 0.3, 0.7, 0.7, 0, 92, col);
        winL(0.7, 0.3, 0.7, 6, 70, 1, 6, winFill, rng, lit, 0.8, 0.4, 0.5);
        cbox(0.27, 0.27, 0.73, 0.73, 92, 96, U.shade(col, 0.2));
        for (const side of [0, 1]) { const [x, y] = side ? P(0.73, 0.5, 82) : P(0.5, 0.73, 82); ctx.fillStyle = night ? '#fff5cc' : '#f8f4e8'; ctx.beginPath(); ctx.ellipse(x, y, 6.5, 6.5, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#333'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 4.5); ctx.moveTo(x, y); ctx.lineTo(x + 3, y + 1); ctx.stroke(); }
        poly([P(0.27, 0.73, 96), P(0.73, 0.73, 96), P(0.5, 0.5, 120)], '#5a6e7a'); poly([P(0.73, 0.27, 96), P(0.73, 0.73, 96), P(0.5, 0.5, 120)], '#45565f');
        break;
      }
      case 'station': {
        pad('#d8d0c0');
        cbox(0.15, 0.15, 1.85, 1.85, 0, 22, col);
        winL(1.85, 0.15, 1.85, 4, 20, 8, 2, winFill, rng, lit, litP, 0.6, 0.7);
        winR(1.85, 0.15, 1.85, 4, 20, 8, 2, winFill, rng, lit, litP, 0.6, 0.7);
        const n = 10;
        for (let i = 0; i < n; i++) {
          const a = 0.2 + 1.6 * i / n, c = 0.2 + 1.6 * (i + 1) / n;
          const za = 22 + Math.sin(Math.PI * i / n) * 22, zb = 22 + Math.sin(Math.PI * (i + 1) / n) * 22;
          poly([P(0.25, a, za), P(1.75, a, za), P(1.75, c, zb), P(0.25, c, zb)], night ? '#ffe7a8' : U.shade('#9fc6d8', (i - n / 2) * -0.04), 'rgba(255,255,255,.4)');
        }
        poly([P(1.75, 0.2, 22), P(1.75, 1.8, 22), P(1.75, 1.8, 22), P(1.75, 1.0, 44)], U.shade(col, -0.15));
        cbox(1.6, 1.5, 1.85, 1.75, 22, 60, U.shade(col, 0.05));
        { const [x, y] = P(1.85, 1.62, 52); ctx.fillStyle = '#fff8e0'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); }
        break;
      }
      case 'stadium': {
        pad('#cfcfcf');
        const [cx, cy] = P(1, 1, 0);
        ctx.fillStyle = '#9aa0a6'; ctx.beginPath(); ctx.ellipse(cx, cy, 56, 28, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#e4e4e4'; ctx.beginPath(); ctx.ellipse(cx, cy - 26, 56, 28, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#b0b5ba'; ctx.beginPath(); ctx.ellipse(cx, cy, 56, 28, 0, 0, Math.PI); ctx.lineTo(cx - 56, cy - 26); ctx.ellipse(cx, cy - 26, 56, 28, 0, Math.PI, 0, true); ctx.fill();
        ctx.fillStyle = '#c94a4a'; ctx.beginPath(); ctx.ellipse(cx, cy - 24, 46, 23, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#4caf50'; ctx.beginPath(); ctx.ellipse(cx, cy - 18, 32, 15, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.ellipse(cx, cy - 18, 6, 3, 0, 0, 7); ctx.moveTo(cx, cy - 33); ctx.lineTo(cx, cy - 3); ctx.stroke();
        if (night) for (const [dx, dy] of [[-50, -30], [50, -30], [-30, -50], [30, -50]]) { ctx.fillStyle = 'rgba(255,255,230,.9)'; ctx.beginPath(); ctx.arc(cx + dx, cy + dy - 14, 3, 0, 7); ctx.fill(); }
        break;
      }
      case 'port': {
        pad('#a9b0b8');
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const cc = ['#d9534f', '#3b82f6', '#f0ad4e', '#5cb85c'][(i * 3 + j + v) % 4]; const a = 0.2 + i * 0.4, c = 0.25 + j * 0.3; box(a, c, a + 0.32, c + 0.2, 0, 7 + (j % 2) * 7, U.shade(cc, 0.2), cc, U.shade(cc, -0.25)); }
        for (const cu of [0.4, 1.4]) { const bs = P(cu, 1.85, 0), tp = P(cu, 1.85, 60), arm = P(cu, 2.5, 60); ctx.strokeStyle = '#e07b39'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(bs[0], bs[1]); ctx.lineTo(tp[0], tp[1]); ctx.lineTo(arm[0], arm[1]); ctx.moveTo(tp[0], tp[1]); ctx.lineTo(P(cu, 1.4, 60)[0], P(cu, 1.4, 60)[1]); ctx.stroke(); }
        break;
      }
      case 'opera': {
        pad('#e8e4dc');
        cbox(0.2, 0.2, 1.8, 1.8, 0, 8, '#d8d2c6');
        const shells = [[0.6, 1.0, 46], [1.0, 1.0, 58], [1.4, 1.0, 40], [1.2, 1.5, 30]];
        for (const [cu, cv, h] of shells) {
          const [x, y] = P(cu, cv, 8);
          const g = ctx.createLinearGradient(x - 20, y - h, x + 20, y);
          g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d7d3cb');
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 22, y); ctx.quadraticCurveTo(x - 10, y - h * 1.1, x + 10, y - h); ctx.quadraticCurveTo(x + 6, y - h * 0.4, x + 20, y); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,.08)'; ctx.stroke();
        }
        if (night) { ctx.fillStyle = 'rgba(255,220,150,.5)'; const [x, y] = P(1, 1.8, 8); ctx.fillRect(x - 30, y - 6, 60, 6); }
        break;
      }
      case 'skyspire': {
        pad('#c9d3dc');
        let a = 0.25, z = 0; const H2 = 470;
        for (let i = 0; i < 6; i++) {
          const zb = H2 * (i + 1) / 6, e = 2 - a;
          const gl = ctx.createLinearGradient(...P(a, e, z), ...P(a, e, zb));
          gl.addColorStop(0, '#8fb3d1'); gl.addColorStop(1, '#e6f0fa');
          poly([P(a, e, z), P(e, e, z), P(e, e, zb), P(a, e, zb)], night ? '#2c3b52' : gl);
          poly([P(e, a, z), P(e, e, z), P(e, e, zb), P(e, a, zb)], night ? '#1f2b3d' : '#7b9bb8');
          if (night) for (let zz = z + 3; zz < zb; zz += 9) { poly([P(a, e, zz), P(e, e, zz), P(e, e, zz + 2), P(a, e, zz + 2)], 'rgba(160,220,255,.55)'); }
          poly([P(a, a, zb), P(e, a, zb), P(e, e, zb), P(a, e, zb)], '#f2f7fc');
          z = zb; a += 0.1;
        }
        const bs = P(1, 1, H2), tip = P(1, 1, 515);
        ctx.strokeStyle = '#e8eef5'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bs[0], bs[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
        ctx.fillStyle = night ? '#9ff' : '#fff'; ctx.beginPath(); ctx.arc(tip[0], tip[1], 3.5, 0, 7); ctx.fill();
        break;
      }
      case 'metro': case 'mono': case 'maglev': {
        const md = D.MODES[def.mode]; const e = md.elev;
        pad('#cfc8bd');
        for (const [pu, pv] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) box(pu - 0.04, pv - 0.04, pu + 0.04, pv + 0.04, 0, e, '#b0aaa0', '#9c968c', '#857f76');
        cbox(0.1, 0.1, 0.9, 0.9, e, e + 5, '#d6d0c6');
        cbox(0.15, 0.3, 0.85, 0.7, e + 5, e + 14, md.col, 0.6);
        poly([P(0.15, 0.7, e + 7), P(0.85, 0.7, e + 7), P(0.85, 0.7, e + 12), P(0.15, 0.7, e + 12)], night ? '#ffe9a8' : '#bfe0f0');
        // stairs
        for (let i = 0; i < 6; i++) box(0.72, 0.82 + 0, 0.9, 0.95, e * i / 6, e * (i + 1) / 6, '#e0dad0', '#c8c2b8', '#b0aaa0');
        break;
      }
      case 'pier': {
        ground(s, '#cbb89a');
        poly([P(0.2, 0.2, 2), P(0.8, 0.2, 2), P(0.8, 0.8, 2), P(0.2, 0.8, 2)], '#9b7a55');
        box(0.3, 0.3, 0.6, 0.55, 2, 14, '#3fb6ff', '#e8eef2', '#c8d0d6');
        break;
      }
      case 'cargo': {
        pad('#a9a39a');
        ctx.strokeStyle = '#6b5a4a'; ctx.lineWidth = 1;
        for (const vv of [0.3, 0.5, 0.7]) { const a = P(0.05, vv, 0.5), c = P(0.95, vv, 0.5); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
        for (let i = 0; i < 3; i++) { const cc = ['#d9534f', '#3b82f6', '#f0ad4e'][(i + v) % 3]; box(0.1 + i * 0.28, 0.42, 0.34 + i * 0.28, 0.58, 0, 8, U.shade(cc, 0.2), cc, U.shade(cc, -0.25)); }
        break;
      }
      default: cbox(u0, v0, u1, v1, 0, H, col || '#ccc');
    }
  }

  const SCALES = [0.5, 1, 1.5, 2];
  function sprite(b, night, want) {
    const def = B[b.t]; const f = floorsOf(b);
    const sc = want ? Math.min(want, maxScale) : scale;
    const base = '|' + b.t + '|' + f + '|' + ((b.v || 0) % 8) + '|' + (night ? 1 : 0) + (def.style === 'park' ? '|' + Math.min(b.l, 6) : '');
    const key = sc + base;
    let sp = cache.get(key);
    if (sp) { cache.delete(key); cache.set(key, sp); return sp; }
    if (performance.now() - frameStart > frameBudget) {
      misses++;
      for (const s2 of SCALES) { const o = cache.get(s2 + base); if (o) return o; }
      const any = lastByType.get(b.t + '|' + (night ? 1 : 0) + '|' + def.s);
      if (any && cache.has(any.key)) return any;
    }
    const old = scale; scale = sc;
    sp = build(b, night, def, f);
    scale = old;
    sp.key = key; sp.bytes = sp.cv.width * sp.cv.height * 4;
    cache.set(key, sp); bytes += sp.bytes; trim();
    lastByType.set(b.t + '|' + (night ? 1 : 0) + '|' + def.s, sp);
    return sp;
  }
  function build(b, night, def, f) {
    let sp;
    const s = def.s; const h = heightOf(b) + 30;
    const w = s * 64 + 24; const hh = s * 32 + h + 10;
    const cv = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(Math.ceil(w * scale), Math.ceil(hh * scale)) : Object.assign(document.createElement('canvas'), { width: Math.ceil(w * scale), height: Math.ceil(hh * scale) });
    const ctx = cv.getContext('2d');
    ctx.scale(scale, scale);
    const ox = w / 2, oy = h;
    const A = mk(ctx, ox, oy);
    const rng = U.mulberry32(((b.v || 1) * 7919 + f * 31) | 0);
    try { drawStyle(A, def, b, f, s, night, rng); } catch (e) { console.warn('art', def.style, e); }
    if (night) { // darken non-lit parts lightly via overlay on whole sprite using source-atop
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(10,16,40,0.18)'; ctx.fillRect(0, 0, w, hh);
      ctx.globalCompositeOperation = 'source-over';
    }
    sp = { cv, ox, oy, w, h: hh };
    return sp;
  }
  // small icon (for UI cards): render building at level-based sample into data URL
  const iconCache = {};
  function icon(id, lvl = 1) {
    const k = id + '|' + lvl; if (iconCache[k]) return iconCache[k];
    const def = B[id];
    const fake = { t: id, l: Math.min(def.max, lvl), v: 1, x: 0, y: 0 };
    const sp = (()=>{const o=scale; scale=1.5; const r=build(fake,false,def,floorsOf(fake)); scale=o; return r;})(); // not cached
    const c = document.createElement('canvas'); const S = 120; c.width = S; c.height = S;
    const g = c.getContext('2d');
    const k2 = Math.min(S / sp.cv.width, S / sp.cv.height) * 0.95;
    g.drawImage(sp.cv, (S - sp.cv.width * k2) / 2, S - sp.cv.height * k2 - 2, sp.cv.width * k2, sp.cv.height * k2);
    const url = c.toDataURL();
    iconCache[k] = url; return url;
  }
  return { HW, HH, FH, sprite, floorsOf, heightOf, setScale, beginFrame, setBudget, icon, mk, cache, stats: () => ({ n: cache.size, mb: Math.round(bytes / 1e6), misses }) };
})();
