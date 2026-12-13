const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage();
  await p.goto('file://' + process.cwd() + '/dist/index.html');
  await p.waitForTimeout(800);
  for (const size of [192, 512]) {
    const data = await p.evaluate((size) => {
      const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 0, size); grd.addColorStop(0, '#1d2c4f'); grd.addColorStop(1, '#0b1122');
      g.fillStyle = grd; g.fillRect(0, 0, size, size);
      const ids = [['glasstower', 30], ['highrise', 40], ['arcade', 20]];
      const k = size / 192;
      const pos = [[0.3, 0.86], [0.55, 0.9], [0.75, 0.86]];
      ids.forEach(([id, lvl], i) => { const sp = ART.sprite({ t: id, l: lvl, v: i + 1, x: 0, y: 0 }, false); const sc = (size * 0.62) / sp.cv.height; g.drawImage(sp.cv, size * pos[i][0] - sp.cv.width * sc / 2, size * pos[i][1] - sp.cv.height * sc, sp.cv.width * sc, sp.cv.height * sc); });
      return c.toDataURL('image/png');
    }, size);
    require('fs').writeFileSync('dist/icon-' + size + '.png', Buffer.from(data.split(',')[1], 'base64'));
  }
  await b.close(); console.log('icons ok');
})();
