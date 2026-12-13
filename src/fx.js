'use strict';
/* ===== Icons (inline SVG), synthesized audio, haptics ===== */
const ICON = (() => {
  const P = {
    share: '<path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M7 11H5.5v9.5h13V11H17"/>',
    plus2: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-1-1.6-1.6-2.8-1.6-1.6 0-2.8.9-2.8 2.1 0 2.8 5.8 1.5 5.8 4.4 0 1.2-1.3 2.2-3 2.2-1.3 0-2.5-.6-3-1.7M12 6v1.6M12 16.3V18"/>',
    people: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2c2.4-.4 4.5 1 5 3.8"/>',
    laurel: '<path d="M12 20V9"/><path d="M12 9c-2-1-3-3-3-5 2 .5 3 2.5 3 5zM12 9c2-1 3-3 3-5-2 .5-3 2.5-3 5z"/><path d="M7 7c-2 2-2.5 5-1.5 8 1.8-1.6 2.3-4.4 1.5-8zM17 7c2 2 2.5 5 1.5 8-1.8-1.6-2.3-4.4-1.5-8z"/><path d="M5 13c-1 2 0 5 2.5 6.5.5-2-.5-4.5-2.5-6.5zM19 13c1 2 0 5-2.5 6.5-.5-2 .5-4.5 2.5-6.5z"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14c.9 1.4 2.1 2 3.5 2s2.6-.6 3.5-2"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
    crane: '<path d="M5 21V4l3-1v18M3 21h8M8 5h12l-3 3M8 5l4 4M17 8v4"/><rect x="15" y="12" width="4" height="3" rx=".5"/>',
    road: '<path d="M8 3 4 21M16 3l4 18M12 4v3M12 10.5v3M12 17v3"/>',
    train: '<rect x="5" y="3" width="14" height="13" rx="3"/><path d="M5 10h14M9 16l-2 4M15 16l2 4M8.5 13h.01M15.5 13h.01" /><path d="M9 6.5h6"/>',
    bus: '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M7 18v2M17 18v2M7.5 14.5h.01M16.5 14.5h.01"/>',
    flask: '<path d="M9 3h6M10 3v6L4.5 18.5A1.8 1.8 0 0 0 6 21h12a1.8 1.8 0 0 0 1.5-2.5L14 9V3"/><path d="M7.5 15h9"/>',
    map: '<path d="M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7 9 4z"/><path d="M9 4v13M15 7v13"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/>',
    doze: '<path d="M3 17h11v-5H7l-2 2.5H3V17z"/><path d="M14 13h3l3 4M17 9l4 8"/><circle cx="6" cy="19" r="1.5"/><circle cx="12" cy="19" r="1.5"/>',
    chart: '<path d="M4 20V4M4 20h16"/><path d="m7 15 4-4 3 3 5-6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    home: '<path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
    shop: '<path d="M4 9h16l-1.5-5h-13L4 9z"/><path d="M5 9v11h14V9"/><path d="M4 9c0 1.7 1.3 2.5 2.7 2.5S9.3 10.7 9.3 9c0 1.7 1.3 2.5 2.7 2.5s2.7-.8 2.7-2.5c0 1.7 1.3 2.5 2.7 2.5S20 10.7 20 9"/><path d="M10 20v-4h4v4"/>',
    office: '<rect x="6" y="3" width="12" height="18" rx="1"/><path d="M9.5 7h1M13.5 7h1M9.5 11h1M13.5 11h1M9.5 15h1M13.5 15h1"/>',
    factory: '<path d="M3 21V11l5 3v-3l5 3v-3l5 3V5h3v16H3z"/><path d="M7 18h2M12 18h2"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 3c0 5.4-7.5 10-7.5 10z"/>',
    star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5z"/>',
    car: '<path d="M5 16V12l2-5h10l2 5v4"/><path d="M3 16h18v2H3z"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="16.5" cy="18.5" r="1.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3z"/>',
    robot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 8V4M9 13h.01M15 13h.01" stroke-width="3"/><path d="M9.5 16.5h5"/>',
    crown: '<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z"/>',
    phoenix: '<path d="M12 21c-4-2-6-6-5-10 1 2 2 3 4 3-2-3-1-7 1-10 1 3 3 5 3 8 1-1 2-2 2-4 2 4 1 9-5 13z"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01" stroke-width="2.5"/>',
    swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'
  };
  function svg(name, cls = 'i') { return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.info}</svg>`; }
  function hydrate(root = document) { root.querySelectorAll('[data-i]').forEach(el => { if (!el.dataset.done) { el.innerHTML = svg(el.dataset.i); el.dataset.done = 1; } }); }
  return { svg, hydrate, P };
})();

const SFX = (() => {
  let ac = null, master = null, musicGain = null, musicOn = false, enabled = true, musicTimer = null;
  function ensure() {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination); musicGain = ac.createGain(); musicGain.gain.value = 0; musicGain.connect(master); } catch (e) { ac = null; }
    return ac;
  }
  function tone(f, t0, dur, type = 'sine', vol = 0.2, slide = 0) {
    if (!ac) return; const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(t0, dur, vol = 0.1, freq = 800) {
    if (!ac) return; const len = Math.floor(ac.sampleRate * dur); const buf = ac.createBuffer(1, len, ac.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ac.createBufferSource(); s.buffer = buf; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; const g = ac.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(master); s.start(t0);
  }
  const play = {
    tap() { tone(880, ac.currentTime, 0.06, 'sine', 0.08); },
    build() { const t = ac.currentTime; noise(t, 0.18, 0.18, 500); tone(180, t, 0.15, 'triangle', 0.2, 0.6); tone(660, t + 0.08, 0.12, 'sine', 0.12); tone(990, t + 0.14, 0.18, 'sine', 0.1); },
    road() { const t = ac.currentTime; noise(t, 0.1, 0.1, 1200); tone(300, t, 0.08, 'square', 0.04); },
    upgrade() { const t = ac.currentTime; [523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.06, 0.16, 'triangle', 0.12)); },
    coin() { const t = ac.currentTime; tone(1318, t, 0.08, 'square', 0.05); tone(1760, t + 0.07, 0.2, 'square', 0.05); },
    error() { const t = ac.currentTime; tone(160, t, 0.18, 'sawtooth', 0.08, 0.8); },
    unlock() { const t = ac.currentTime; [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, t + i * 0.08, 0.35, 'triangle', 0.12)); },
    doze() { const t = ac.currentTime; noise(t, 0.35, 0.25, 300); tone(90, t, 0.3, 'sawtooth', 0.08, 0.5); },
    open() { tone(600, ac.currentTime, 0.07, 'sine', 0.06, 1.4); },
    close() { tone(700, ac.currentTime, 0.07, 'sine', 0.05, 0.7); },
    train() { const t = ac.currentTime; tone(660, t, 0.25, 'sine', 0.08); tone(523, t + 0.22, 0.35, 'sine', 0.08); }
  };
  function sfx(name) { if (!enabled) return; if (!ensure()) return; try { play[name] && play[name](); } catch (e) { /* audio unavailable */ } }
  // gentle generative ambient pad
  const CH = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 392]];
  let ci = 0;
  function pad() {
    if (!musicOn || !ac) return;
    const t = ac.currentTime; const ch = CH[ci++ % CH.length];
    ch.forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
      o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f / 2; fl.type = 'lowpass'; fl.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 2); g.gain.exponentialRampToValueAtTime(0.0001, t + 7.5);
      o.connect(fl); fl.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 8);
    });
    for (let k = 0; k < 3; k++) { const f = ch[Math.floor(Math.random() * 4)] * 2; const st = t + 1 + k * 2 + Math.random(); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.025, st + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, st + 1.6); o.connect(g); g.connect(musicGain); o.start(st); o.stop(st + 1.7); }
  }
  function setMusic(on) {
    musicOn = on; if (!ensure()) return;
    musicGain.gain.cancelScheduledValues(ac.currentTime); musicGain.gain.linearRampToValueAtTime(on ? 1 : 0, ac.currentTime + 1);
    clearInterval(musicTimer); if (on) { pad(); musicTimer = setInterval(pad, 6500); }
  }
  function setEnabled(v) { enabled = v; }
  function buzz(ms = 10) { try { if (window.__haptics !== false && navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* no haptics */ } }
  return { sfx, setMusic, setEnabled, ensure, buzz };
})();
