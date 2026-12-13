const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  p.on('pageerror', e => errs.push('pageerror: ' + e.stack));
  await p.goto('file://' + process.cwd() + '/dist/index.html');
  await p.waitForTimeout(1500);
  const script = process.argv[2];
  if (script) await eval('(async()=>{' + require('fs').readFileSync(script, 'utf8') + '})()');
  await p.screenshot({ path: process.argv[3] || '/tmp/shot.png' });
  console.log(errs.slice(0, 20).join('\n') || 'no errors');
  await b.close();
})();
