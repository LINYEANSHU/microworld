// node test/map-browser.js [--bench [HEAD]] — 需要 playwright-core 和 Chrome/Edge。
// 只打开本机游戏，使用独立浏览器上下文，不读取或改写玩家存档。
'use strict';
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var execFileSync = require('node:child_process').execFileSync;
var chromium = require('playwright-core').chromium;
var root = path.resolve(__dirname, '..');
var url = require('node:url').pathToFileURL(path.join(root, 'index.html')).href;
var executablePath = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(function (p) { return p && fs.existsSync(p); });

async function bench(page, revision) {
  // 使用相同的 HTML、游戏数据和场景，仅替换待测 renderer。主循环留在开始屏。
  var source = revision ? execFileSync('git', ['show', revision + ':js/ui/render.js'],
    { cwd: root, encoding: 'utf8' }) : fs.readFileSync(path.join(root, 'js/ui/render.js'), 'utf8');
  await page.addScriptTag({ content: source });
  return page.evaluate(function () {
    var R = MW.Renderer;
    MW.UI.show('screen-game');
    R.init(document.getElementById('map'));
    var copies = 0, original = R.ctx.drawImage;
    R.ctx.drawImage = function () { copies++; return original.apply(this, arguments); };
    function run(quality, frames) {
      var w = MW.createWorld({ seedStr: 'map-bench', scenario: 'std', anomaly: 'fog' });
      for (var i = 0; i < 300; i++) MW.simTick(w);
      R.setQuality(quality);
      R.bindWorld(w);
      R.onSimTick(w);
      for (i = 0; i < 10; i++) R.draw(i * 1000 / 60);
      copies = 0;
      var t0 = performance.now();
      for (i = 0; i < frames; i++) {
        if (i % 60 === 0) MW.simTick(w);
        R.onSimTick(w);
        R.draw((i + 10) * 1000 / 60);
      }
      R.ctx.getImageData(0, 0, 1, 1);
      return { ms: +(performance.now() - t0).toFixed(2), copies: copies, day: w.day };
    }
    return [0, 2].map(function (quality) {
      run(quality, 60);
      var samples = [];
      for (var i = 0; i < 5; i++) samples.push(run(quality, 600));
      return samples.sort(function (a, b) { return a.ms - b.ms; })[2];
    });
  });
}

async function checkMap(page) {
  await page.click('#btn-start');
  await page.click('.spd[data-s="0"]');
  await page.selectOption('#sel-quality', '0', { force: true });
  assert.equal(await page.getAttribute('.spd[data-s="0"]', 'aria-pressed'), 'true');
  var view = function () { return page.evaluate(function () { return MW.Renderer.view; }); };
  var initial = await view();
  await page.click('#btn-zoom-in');
  assert.ok((await view()).s > initial.s);
  await page.click('#btn-zoom-out');
  assert.ok(Math.abs((await view()).s - initial.s) < 1e-8);
  await page.click('#btn-reset-view');
  assert.deepEqual(await view(), initial);
  await page.focus('#map');
  await page.keyboard.press('ArrowRight');
  assert.ok((await view()).x < initial.x);
  await page.keyboard.press('=');
  assert.ok((await view()).s > initial.s);
  await page.keyboard.press('r');
  assert.deepEqual(await view(), initial);
  await page.mouse.move(540, 320);
  await page.mouse.wheel(0, -100);
  await page.waitForFunction(function (s) { return MW.Renderer.view.s > s; }, initial.s);
  var zoom = await view();
  assert.ok(Math.abs((540 - initial.x) / initial.s - (540 - zoom.x) / zoom.s) < 1e-6);
  await page.mouse.down();
  await page.mouse.move(590, 360);
  await page.mouse.up();
  assert.equal((await view()).x, zoom.x + 50);
  assert.equal(await page.isVisible('#drawer'), false);
  await page.click('#btn-reset-view');
  // 同一暂停帧中逐项检查缓存失效，不依赖机器真实刷新率。
  assert.deepEqual(await page.evaluate(function () {
    var R = MW.Renderer, drawImage = R.ctx.drawImage, n = 0, result = [];
    R.draw(0);
    R.ctx.drawImage = function () { n++; return drawImage.apply(this, arguments); };
    function sample() {
      n = 0;
      for (var i = 0; i < 3; i++) R.draw(i * 16);
      result.push(n);
    }
    try {
      sample();
      R.hover = 0; sample();
      R.hover = -1; R.sel = 1; sample();
      R.sel = -1; sample();
      MW.LANG = 'en'; sample();
      MW.LANG = 'zh'; sample();
      R.setLens('med'); sample();
      R.setLens('alert'); sample();
      R.resetView(); sample();
      R.setQuality(2); sample();
      R.setQuality(0); sample();
      return result;
    } finally { R.ctx.drawImage = drawImage; }
  }), [0, 1, 1, 1, 1, 1, 1, 1, 1, 3, 1]);
  // 用独立的显示数据检查连线样式变更；不改动实际游戏或存档。
  assert.equal(await page.evaluate(function () {
    var R = MW.Renderer, w = R.world;
    var link = w.links.find(function (l) {
      return Math.abs(R.rc[l.a].cx - R.rc[l.b].cx) > 150;
    });
    var route = Object.assign({}, link, { cls: [1, 1, 1] });
    var scene = Object.assign({}, w, { links: [route] });
    try {
      R.bindWorld(scene); R.onSimTick(scene); R.draw(0);
      var original = R.static_.toDataURL();
      route.cls[route.type] = 0;
      R.onSimTick(scene, true); R.draw(16);
      var changed = R.static_.toDataURL() !== original;
      route.cls[route.type] = 1;
      R.onSimTick(scene, true); R.draw(32);
      return changed && R.static_.toDataURL() === original;
    } finally { R.bindWorld(w); R.onSimTick(w); R.draw(48); }
  }), true);
  await page.click('[data-lens="med"]');
  var point = await page.evaluate(function () {
    var R = MW.Renderer;
    var i = R.rc.findIndex(function (r, j) {
      return r.cx > 360 && r.cx < 900 && r.cy > 180 && r.cy < 570 && R.pick(r.cx, r.cy) === j;
    });
    return { id: i, x: R.rc[i].cx, y: R.rc[i].cy };
  });
  await page.mouse.click(point.x, point.y);
  assert.equal(await page.evaluate(function () { return MW.UI.sel; }), point.id);
  await page.click('.directive-row:first-child button');
  await page.waitForFunction(function (id) {
    var first = MW.Renderer._labels.list[0];
    return first && first[1] === id;
  }, point.id);
  await page.click('#drawer-close');
  await page.selectOption('#sel-lang', 'en', { force: true });
  assert.match(await page.getAttribute('#btn-zoom-in', 'aria-label'), /zoom in/i);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.waitForFunction(function () { return MW.Renderer.W === 320; });
  for (var lang of ['en', 'zh']) {
    await page.selectOption('#sel-lang', lang, { force: true });
    var obscured = await page.evaluate(function () {
      return Array.from(document.querySelectorAll('.spd, .hud-btn, #map-controls button, #drawer-open')).filter(function (button) {
        var b = button.getBoundingClientRect();
        return b.left < 0 || b.right > innerWidth || document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) !== button;
      }).map(function (button) { return button.textContent; });
    });
    assert.deepEqual(obscured, []);
  }
  await page.tap('#btn-zoom-in');
  assert.ok((await view()).s > initial.s);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.selectOption('#sel-quality', '2', { force: true });
  assert.equal(await page.evaluate(function () {
    var R = MW.Renderer;
    R.focusRegion(0);
    R.draw(0);
    return !R._animView && !R.trav.length && !R.fx.length && R.pick(R.W / 2, R.H / 2) === 0;
  }), true);
  assert.deepEqual(await page.evaluate(function () { return window.__errs; }), []);
}

(async function () {
  var browser = await chromium.launch({ headless: true, executablePath: executablePath,
    args: ['--disable-gpu', '--disable-gpu-compositing'] });
  try {
    var page = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true, reducedMotion: 'no-preference' });
    page.setDefaultTimeout(5000);
    await page.goto(url);
    if (process.argv[2] === '--bench') {
      var revision = process.argv[3] || 'HEAD';
      console.log(browser.version(), 'CPU Canvas 1280x720, 600 calls at 60 Hz, 1x, median of 5');
      var before = await bench(page, revision);
      var after = await bench(page);
      [0, 2].forEach(function (q, i) {
        assert.equal(before[i].day, after[i].day);
        assert.equal(after[i].copies, q === 0 ? 10 : 600);
        console.log('quality', q, revision, before[i], 'working tree', after[i],
          'speedup', (before[i].ms / after[i].ms).toFixed(2) + 'x');
      });
    } else {
      await checkMap(page);
      console.log('Map checks passed');
    }
  } finally { await browser.close(); }
})().catch(function (err) { console.error(err); process.exitCode = 1; });
