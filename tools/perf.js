const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('pageerror: ' + e.stack));
  await p.goto('file://' + process.cwd() + '/dist/index.html');
  await p.waitForTimeout(1500);
  const setup = process.argv[2]; if (setup) await eval('(async()=>{' + require('fs').readFileSync(setup, 'utf8') + '})()');
  await p.waitForTimeout(1000);
  const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +(process.env.THR||1) });
  // patch timing
  await p.evaluate(() => {
    window.__t = { frame: 0, nf: 0, sim: 0, ns: 0, ui: 0, nu: 0, reb: 0, nr: 0, sheet: 0, nsh: 0 };
    const wrap = (o, k, a, n) => { const f = o[k]; o[k] = function () { const t = performance.now(); const r = f.apply(this, arguments); __t[a] += performance.now() - t; __t[n]++; return r; }; };
    wrap(RND, 'frame', 'frame', 'nf'); wrap(SIM, 'step', 'sim', 'ns'); wrap(UI, 'tick', 'ui', 'nu'); wrap(SIM, 'rebuild', 'reb', 'nr');
  });
  const rep = async (label) => { const t = await p.evaluate(() => { const r = JSON.parse(JSON.stringify(__t)); for (const k in __t) __t[k] = 0; return r; }); console.log(label, 'frames', t.nf, 'avg frame ms', (t.frame / t.nf).toFixed(1), 'sim', (t.sim / Math.max(1, t.ns)).toFixed(1), 'ui', (t.ui / Math.max(1, t.nu)).toFixed(1), 'rebuilds', t.nr, (t.reb / Math.max(1, t.nr)).toFixed(1)); };
  await p.evaluate(()=>{window.__fps=[];let l=0;const f=t=>{if(l)__fps.push(t-l);l=t;requestAnimationFrame(f)};requestAnimationFrame(f)}); await p.waitForTimeout(3000); await rep('idle'); console.log('raf avg', await p.evaluate(()=>(__fps.reduce((a,b)=>a+b,0)/__fps.length).toFixed(1)));
  // pan
  for (let i = 0; i < 10; i++) { await p.mouse.move(400, 200); await p.mouse.down(); await p.mouse.move(300 + (i % 2) * 200, 220, { steps: 8 }); await p.mouse.up(); }
  await rep('pan');
  await p.evaluate(() => RND.cam.z = 0.3); await p.waitForTimeout(3000); await rep('zoomed out');
  await p.evaluate(() => RND.cam.z = 1.1);
  await p.tap('#b-plan'); await p.waitForTimeout(3000); await rep('plan open');
  const t0 = Date.now(); await p.evaluate(() => document.querySelector('[data-min]').click()); console.log('min click', Date.now() - t0); console.log(JSON.stringify(await p.evaluate(()=>ART.stats())));
  await b.close();
})();
