'use strict';
/* ===== Utilities: RNG, noise, formatting, math ===== */
const U = (() => {
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash2(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + (s | 0) * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    const u = smooth(xf), v = smooth(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s, oct = 4) {
    let f = 0, amp = 0.5, fr = 1, n = 0;
    for (let i = 0; i < oct; i++) { f += vnoise(x * fr, y * fr, s + i * 17) * amp; n += amp; amp *= 0.5; fr *= 2; }
    return f / n;
  }
  const SUF = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  function sufAt(i) {
    if (i < SUF.length) return SUF[i];
    const j = i - SUF.length; // aa, ab, ...
    return String.fromCharCode(97 + Math.floor(j / 26) % 26) + String.fromCharCode(97 + (j % 26));
  }
  function fmt(n, dp) {
    if (n === Infinity) return '∞';
    if (!isFinite(n)) return '0';
    const neg = n < 0; n = Math.abs(n);
    let s;
    if (n < 1000) s = n < 10 && dp !== 0 && n % 1 ? n.toFixed(dp == null ? 1 : dp) : Math.floor(n).toString();
    else {
      let i = Math.floor(Math.log10(n) / 3);
      let v = n / Math.pow(1000, i);
      if (v >= 999.5) { i++; v /= 1000; }
      s = (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + sufAt(i);
    }
    return (neg ? '-' : '') + s;
  }
  function money(n) { return '$' + fmt(n); }
  function dur(sec) {
    sec = Math.max(0, Math.round(sec));
    if (sec < 60) return sec + 's';
    const m = Math.floor(sec / 60), s = sec % 60;
    if (m < 60) return m + 'm' + (s ? ' ' + s + 's' : '');
    const h = Math.floor(m / 60), mm = m % 60;
    if (h < 24) return h + 'h' + (mm ? ' ' + mm + 'm' : '');
    const d = Math.floor(h / 24);
    return d + 'd ' + (h % 24) + 'h';
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbToHex(r, g, b) { return '#' + ((1 << 24) | (clamp(r | 0, 0, 255) << 16) | (clamp(g | 0, 0, 255) << 8) | clamp(b | 0, 0, 255)).toString(16).slice(1); }
  function shade(h, f) { // f<0 darker, f>0 lighter
    const [r, g, b] = hexToRgb(h);
    if (f < 0) return rgbToHex(r * (1 + f), g * (1 + f), b * (1 + f));
    return rgbToHex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f);
  }
  function mix(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  return { mulberry32, hash2, vnoise, fbm, fmt, money, dur, clamp, lerp, shade, mix, hexToRgb, rgbToHex, pick, esc };
})();
if (typeof module !== 'undefined') module.exports = U;
