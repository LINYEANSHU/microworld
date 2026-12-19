// ui.js — DOM 界面：HUD、新闻带、"刚才发生了什么"、抽屉（区域/演化/趋势/时间线）、
// 菜单、设置、结局摘要。全部非阻塞（无 alert/confirm）。中英双语经 MW.T。
'use strict';
(function () {
  var MW = globalThis.MW;
  var U = MW.U;
  var $ = function (id) { return document.getElementById(id); };
  function T(key, fb, p) { return MW.T(key, fb, p); }

  var UI = MW.UI = {
    w: null, tab: 'region', sel: -1,
    style: 1, tickerSev: 1,
    trendSel: 'inf',
    tlFilter: '全部',
    lens: 'inf',
    hooks: {} // main 注入的回调
  };

  // ---------- 轻量零素材 WebAudio 遥测提示音（默认静音） ----------
  var Audio = MW.Audio = (function () {
    var ctx = null;
    var muted = true;
    var lastCueAt = 0;

    function ensureCtx() {
      if (ctx) {
        if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* ignore */ } }
        return ctx;
      }
      var AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      return ctx;
    }

    function tone(freq, delay, dur, gainPeak, type) {
      var c = ensureCtx();
      if (!c) return;
      var t0 = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gainPeak || 0.045, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    }

    function canCue(force) {
      if (muted) return false;
      var now = Date.now();
      if (!force && now - lastCueAt < 260) return false;
      lastCueAt = now;
      return true;
    }

    return {
      isMuted: function () { return muted; },
      setMuted: function (m) { muted = !!m; if (!muted) ensureCtx(); },
      playUnlock: function () {
        if (muted) return;
        tone(523.25, 0, 0.14, 0.035, 'sine');
        tone(659.25, 0.06, 0.18, 0.032, 'sine');
      },
      playNews: function (sev) {
        if (!canCue(false)) return;
        if (sev >= 3) {
          tone(587.33, 0, 0.18, 0.05, 'triangle');
          tone(440.0, 0.12, 0.28, 0.048, 'sine');
        } else if (sev === 2) {
          tone(659.25, 0, 0.22, 0.038, 'sine');
        }
      },
      playEvo: function () {
        if (!canCue(false)) return;
        tone(440.0, 0, 0.16, 0.03, 'triangle');
        tone(554.37, 0.07, 0.18, 0.032, 'triangle');
        tone(659.25, 0.14, 0.26, 0.034, 'sine');
      },
      playCure: function (deployed) {
        if (!canCue(true)) return;
        if (deployed) {
          tone(523.25, 0, 0.85, 0.042, 'sine');
          tone(659.25, 0.06, 0.85, 0.038, 'sine');
          tone(783.99, 0.12, 0.9, 0.036, 'triangle');
          tone(1174.66, 0.18, 0.95, 0.025, 'sine');
        } else {
          tone(523.25, 0, 0.45, 0.035, 'sine');
          tone(659.25, 0.08, 0.5, 0.034, 'sine');
          tone(783.99, 0.16, 0.55, 0.03, 'sine');
        }
      },
      playEnding: function (endId) {
        if (!canCue(true)) return;
        var seq = endId === 'eradicated' || endId === 'fadeout'
          ? [392.0, 493.88, 587.33, 783.99]
          : (endId === 'collapse' ? [329.63, 293.66, 246.94, 196.0] : [392.0, 440.0, 523.25, 587.33]);
        for (var i = 0; i < seq.length; i++) {
          tone(seq[i], i * 0.16, 0.55 + i * 0.12, 0.042, 'sine');
        }
      }
    };
  })();

  function catDisplay(cat) {
    if (MW.LANG !== 'en') return cat;
    var m = MW.DATA_EN.events.cats;
    return m[cat] || cat;
  }

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  // ---------- toast ----------
  UI.toast = function (msg, isErr) {
    var t = el('div', 'toast' + (isErr ? ' err' : ''), msg);
    $('toasts').appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity .4s'; }, 2600);
    setTimeout(function () { t.remove(); }, 3100);
  };

  // ---------- 屏幕切换 ----------
  UI.show = function (id) {
    ['screen-start', 'screen-setup', 'screen-about', 'screen-game'].forEach(function (s) {
      $(s).classList.toggle('hidden', s !== id);
    });
  };

  // ---------- 开始/设置屏 ----------
  var SHOWCASE_IDS = ['std', 'frost', 'isles', 'steel', 'sleep', 'ash'];
  function anomDef(id) {
    for (var i = 0; i < MW.ANOMALIES.length; i++) if (MW.ANOMALIES[i].id === id) return MW.ANOMALIES[i];
    return MW.ANOMALIES[0];
  }
  UI.renderStartScenarios = function () {
    var box = $('start-scenarios');
    if (!box) return;
    box.innerHTML = '';
    SHOWCASE_IDS.forEach(function (id) {
      var s = MW.scenById(id);
      if (!s) return;
      var a = anomDef(s.anomaly);
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'scen-card';
      card.dataset.scen = s.id;
      card.innerHTML =
        '<div class="scen-card-top">' +
          '<span class="scen-dot" style="background:' + a.color + ';color:' + a.color + '"></span>' +
          '<span class="scen-name">' + MW.scenName(s.id) + '</span>' +
          '<span class="scen-anom">' + MW.anomName(s.anomaly) + '</span>' +
        '</div>' +
        '<div class="scen-tag">' + MW.scenDesc(s.id) + '</div>';
      card.onclick = function () {
        if (UI.hooks.startScenario) UI.hooks.startScenario(s.id, s.anomaly);
      };
      box.appendChild(card);
    });
  };
  UI.syncModeAndSound = function () {
    var auto = UI.hooks.isAutoEvo ? UI.hooks.isAutoEvo() : ($('ck-autoevo') ? $('ck-autoevo').checked : true);
    var mb = $('btn-mode');
    if (mb) {
      mb.textContent = auto ? T('mode.auto', '自动观察') : T('mode.guide', '引导演化');
      mb.classList.toggle('manual', !auto);
      mb.setAttribute('aria-pressed', String(!auto));
      mb.title = auto
        ? T('mode.autoTitle', '自动观察：异常自主演化（点击切换为手动引导演化）')
        : T('mode.guideTitle', '引导演化：可在演化页手动购买特性（点击切回自动观察）');
    }
    var ck = $('ck-autoevo');
    if (ck) ck.checked = !!auto;
    var soundOn = !Audio.isMuted();
    var sb = $('btn-sound');
    if (sb) {
      sb.textContent = soundOn ? '🔊' : '🔇';
      sb.classList.toggle('on', soundOn);
      sb.setAttribute('aria-pressed', String(soundOn));
      sb.title = soundOn
        ? T('sound.onTitle', '遥测提示音已开启（点击静音）')
        : T('sound.offTitle', '静音中（点击开启轻柔遥测提示音）');
    }
    var ckm = $('ck-muted');
    if (ckm) ckm.checked = !soundOn;
  };
  UI.setLens = function (lens) {
    if (lens !== 'inf' && lens !== 'alert' && lens !== 'med') return;
    UI.lens = lens;
    document.querySelectorAll('.lens-btn').forEach(function (b) {
      var on = b.dataset.lens === lens;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (MW.Renderer && typeof MW.Renderer.setLens === 'function') MW.Renderer.setLens(lens);
  };
  UI.fillSetup = function () {
    var selS = $('sel-scenario'), selA = $('sel-anomaly'), selR = $('sel-region');
    selS.innerHTML = '';
    MW.SCENARIOS.forEach(function (s) {
      var o = document.createElement('option');
      var cx = MW.LANG === 'en' ? MW.DATA_EN.complexity[s.complexity] : MW.COMPLEXITY[s.complexity];
      o.value = s.id; o.textContent = MW.scenName(s.id) + '（' + (MW.LANG === 'en' ? 'complexity' : '复杂度') + '·' + cx + '）';
      selS.appendChild(o);
    });
    selA.innerHTML = '';
    MW.ANOMALIES.forEach(function (a) {
      var o = document.createElement('option');
      var mech = MW.LANG === 'en' ? MW.DATA_EN.anomalies[a.id].mech : a.mech;
      o.value = a.id; o.textContent = MW.anomName(a.id) + ' · ' + mech;
      selA.appendChild(o);
    });
    selR.innerHTML = '<option value="-1">' + T('setup.regionRand') + '</option>';
    MW.REGIONS.forEach(function (r) {
      var o = document.createElement('option');
      o.value = r.id; o.textContent = MW.regionName(r.id);
      selR.appendChild(o);
    });
    function syncDesc() {
      $('scen-desc').textContent = MW.scenDesc(selS.value);
      var a = selA.value;
      $('anom-desc').textContent = MW.anomTagline(a);
    }
    selS.onchange = syncDesc; selA.onchange = syncDesc;
    syncDesc();
    $('in-seed').value = 'MW-' + Math.floor(Math.random() * 1e9).toString(36);
  };
  UI.readSetup = function () {
    return {
      scenario: $('sel-scenario').value,
      anomaly: $('sel-anomaly').value,
      seedStr: $('in-seed').value.trim() || 'MW',
      startRegion: +$('sel-region').value,
      speedIdx: +$('sel-speed').value,
      eventFreq: +$('sel-freq').value,
      style: +$('sel-style').value,
      offCapH: +$('sel-offcap').value
    };
  };

  // ---------- 绑定世界 ----------
  UI.bindWorld = function (w) {
    UI.w = w;
    UI.sel = -1; UI.tab = 'region'; UI.tlFilter = '全部';
    UI.lastNewsDay = -1;
    UI.lastEvoCount = w.evoLog.length;
    UI.endNoted = !!w.flags.ended;
    if (MW.Renderer) MW.Renderer.sel = -1;
    UI.setLens('inf');
    UI.syncModeAndSound();
    renderWhatnow();
  };

  // ---------- HUD（低频更新） ----------
  var lastTot = { I: 0 };
  UI._tlDirty = false; // 时间线待刷新标记（抽屉打开时新闻推送只标记，由 4Hz HUD 节拍统一重建）
  UI.updateHUD = function () {
    // 时间线增量节流：新闻高频时避免每条都全量重建 ≤200 个 DOM 节点
    if (UI._tlDirty) {
      UI._tlDirty = false;
      if (UI.tab === 'timeline' && !$('drawer').classList.contains('hidden')) renderTimeline();
    }
    var w = UI.w; if (!w) return;
    updateDirectiveControls();
    $('hud-day').textContent = U.fmtDay(w.day);
    var spd = document.querySelectorAll('.spd');
    for (var i = 0; i < spd.length; i++) {
      var sv = +spd[i].dataset.s;
      var on = sv === 0 ? UI.hooks.isPaused() : (sv === (w.speedIdx || 1) && !UI.hooks.isPaused());
      spd[i].classList.toggle('on', on);
      spd[i].setAttribute('aria-pressed', String(on));
    }
    var tot = w._tot;
    if (!tot) { $('chip-phase').textContent = T('phase.monitor', '监测期'); return; }
    var pop0 = MW.WORLD_POP0;
    var phase = w.aiPhase || '监测期';
    var phaseKey = w.aiPhase === '恢复期' ? 'Recovery' : w.aiPhase === '遏制期' ? 'Contain' : w.aiPhase === '冲刺期' ? 'Sprint' : 'Watch';
    var infShare = tot.L > 0 ? tot.I / tot.L : 0;
    var cls = 'chip';
    if (w.flags.ended) { phase = T('phase.locked', '已定格'); cls += ' warn'; }
    else if (tot.D / pop0 > 0.05 || infShare > 0.08) { phase = T('phase.crisis', '危机'); cls += ' bad'; }
    else if (infShare > 0.02) { phase = T('phase.spread', '蔓延'); cls += ' warn'; }
    else { phase = T('phase.monitor', '监测期'); }
    if (MW.LANG === 'en' && !w.flags.ended && !(tot.D / pop0 > 0.05 || infShare > 0.08) && infShare <= 0.02) {
      phase = T('phase.' + (w.aiPhase === '恢复期' ? 'recovery' : 'monitor'), phaseKey === 'Watch' ? 'Watch' : phase);
    }
    $('chip-phase').textContent = phase;
    $('chip-phase').className = cls;
    var infEl = $('st-inf').querySelector('b');
    infEl.textContent = U.fmtPop(tot.I);
    var dI = tot.I - (lastTot.I || tot.I);
    var tr = $('tr-inf');
    tr.textContent = dI > tot.I * 0.0005 ? '▲' : (dI < -tot.I * 0.0005 ? '▼' : '―');
    tr.className = dI > 0 ? 'tr-up' : 'tr-down';
    lastTot.I = tot.I;
    $('st-dead').querySelector('b').textContent = U.fmtPop(tot.D);
    var curePct = Math.round(w.research.progress * 100);
    $('st-cure').querySelector('b').textContent = (w.research.deployed ? T('cure.deployed', '已部署') : curePct + '%');
    $('bar-cure').style.width = (w.research.progress * 100) + '%';
    $('st-aw').querySelector('b').textContent = Math.round((w._awG || 0) * 100) + '%';
    $('st-ap').querySelector('b').textContent = Math.floor(w.ap);
  };

  // ---------- 新闻带 & 刚才发生 ----------
  UI.pushNewsItem = function (item) {
    var t = $('ticker-text');
    t.textContent = '【' + catDisplay(item.cat) + '】' + item.text + '　·　' + U.fmtDay(item.day);
    var tk = $('ticker');
    tk.className = '';
    if (item.sev >= 3) tk.classList.add('sev3');
    else if (item.sev === 2) tk.classList.add('sev2');
    UI.tickerSev = item.sev;
    if (item.sev >= 2) MW.addNewsFx(UI.w, item);
    renderWhatnow();
    if (UI.tab === 'timeline' && !$('drawer').classList.contains('hidden')) UI._tlDirty = true;
  };
  function styleOf(w, n) {
    if (UI.style === 0 && n < 2) return null;
    if (UI.style === 2) return true;
    return n >= 1;
  }
  function renderWhatnow() {
    var w = UI.w; if (!w) return;
    var body = $('whatnow-body');
    body.innerHTML = '';
    var items = [];
    for (var i = w.news.length - 1; i >= 0 && items.length < 5; i--) {
      var n = w.news[i];
      if (styleOf(w, n.sev || 1)) items.push(n);
    }
    items.forEach(function (n) {
      var hasReg = typeof n.regionId === 'number' && n.regionId >= 0 && n.regionId < MW.REGIONS.length;
      var itemEl = el('div', 'wn-item sev' + (n.sev || 1) + (hasReg ? ' clickable' : ''),
        '<span class="d">' + U.fmtDay(n.day) + '</span>' + n.text +
        (hasReg ? '<span class="loc-pin" aria-hidden="true">⌖</span>' : ''));
      if (hasReg) bindRegionJump(itemEl, n.regionId);
      body.appendChild(itemEl);
    });
    if (!items.length) body.appendChild(el('div', 'wn-item dim', T('what.none', '暂无——世界暂时平静。')));
  }
  function bindRegionJump(node, regionId) {
    node.setAttribute('role', 'button');
    node.setAttribute('tabindex', '0');
    node.title = T('news.jumpHint', '点击定位区域：{r}', { r: MW.regionName(regionId) });
    node.onclick = function () { UI.jumpToRegion(regionId); };
    node.onkeydown = function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); UI.jumpToRegion(regionId); }
    };
  }
  UI.jumpToRegion = function (id) {
    if (typeof id !== 'number' || id < 0 || id >= MW.REGIONS.length) return;
    UI.select(id);
    if (MW.Renderer && typeof MW.Renderer.focusRegion === 'function') MW.Renderer.focusRegion(id);
  };

  // ---------- 抽屉 ----------
  UI.openDrawer = function (tab) {
    $('drawer').classList.remove('hidden');
    $('drawer-open').classList.add('hidden');
    if (tab) UI.tab = tab;
    document.querySelectorAll('.dtab').forEach(function (b) {
      b.classList.toggle('on', b.dataset.tab === UI.tab);
    });
    UI._tlDirty = false; // 立即渲染即为最新，无需再等 4Hz 刷新
    renderTab();
  };
  UI.closeDrawer = function () {
    $('drawer').classList.add('hidden');
    $('drawer-open').classList.remove('hidden');
  };
  UI.select = function (id) {
    UI.sel = id;
    if (MW.Renderer) MW.Renderer.sel = id;
    if (id >= 0) UI.openDrawer('region');
    else renderTab();
  };
  UI.hover = function (id, x, y) {
    var tip = $('tooltip');
    if (id < 0) { tip.classList.add('hidden'); return; }
    var rd = MW.REGIONS[id], r = UI.w.regions[id];
    var L = r.S + r.E + r.I + r.R + r.C;
    var prev = L > 0 ? (r.I + r.E) / L : 0;
    tip.innerHTML = '<b>' + MW.regionName(id) + '</b> <span class="dim">' + MW.climName(rd.clim) + ' · ' +
      T('region.pop', '人口') + U.fmtPop(L) + '</span><br>' +
      T('stat.inf', '感染') + ' <b>' + U.fmtPop(r.I + r.E) + '</b>（' + U.fmtPct(prev) + '）· ' +
      T('region.dead', '死亡') + ' ' + U.fmtPop(r.D) +
      (r.cA || r.cS || r.cL ? '<br><span class="dim">' + closuresText(r) + '</span>' : '');
    tip.classList.remove('hidden');
    tip.style.left = Math.min(window.innerWidth - 250, x + 14) + 'px';
    tip.style.top = (y + 14) + 'px';
  };
  function closuresText(r) {
    if (MW.LANG === 'en') {
      var s = [];
      if (r.cA) s.push('air'); if (r.cS) s.push('sea'); if (r.cL) s.push('land');
      return 'Closed: ' + s.join(' / ');
    }
    var s2 = [];
    if (r.cA) s2.push('空'); if (r.cS) s2.push('海'); if (r.cL) s2.push('陆');
    return '管制：' + s2.join('、');
  }

  function renderTab() {
    var body = $('drawer-body');
    if (UI.tab === 'region') renderRegion(body);
    else if (UI.tab === 'evo') renderEvo(body);
    else if (UI.tab === 'trend') renderTrend(body);
    else renderTimeline();
  }
  UI.renderTab = renderTab;

  function renderRegion(body) {
    body.innerHTML = '';
    if (UI.sel < 0) {
      body.appendChild(el('p', 'dim', T('drawer.clickHint', '点击地图上的区域查看详情。<br><br>拖动地图或在地图上按方向键平移。用滚轮或 + / − 缩放，按 R 复位。')));
      return;
    }
    var rd = MW.REGIONS[UI.sel], r = UI.w.regions[UI.sel];
    var L = r.S + r.E + r.I + r.R + r.C;
    body.appendChild(el('h3', '', MW.regionName(UI.sel) + ' <span class="dim">' + rd.en + '</span>'));
    body.appendChild(el('div', '', '<span class="tag">' + MW.climName(rd.clim) + '</span>' +
      '<span class="tag">' + T('tag.urban', '城市化') + Math.round(rd.urb * 100) + '%</span>' +
      '<span class="tag">' + T('tag.med', '医疗') + rd.med + '/5</span>' +
      '<span class="tag">' + T('tag.res', '研究') + rd.res + '/5</span>'));
    body.appendChild(el('div', 'sec-title', T('region.pop', '人口')));
    body.appendChild(el('div', 'kv', '<i>' + T('region.pop', '人口') + '</i><b>' + U.fmtPop(L) + '</b>'));
    body.appendChild(el('div', 'kv', '<i>' + T('region.dead', '死亡') + '</i><b>' + U.fmtPop(r.D) + '</b>'));
    body.appendChild(el('div', 'sec-title', T('region.comp', '构成')));
    var comps = [['S', r.S, '#4d8f96'], ['E', r.E, '#caa84d'], ['I', r.I, anomCss(UI.w)],
    ['R', r.R, '#5fae7f'], ['C', r.C, '#a5d8e8']];
    comps.forEach(function (c) {
      var pct = L > 0 ? c[1] / L : 0;
      body.appendChild(el('div', 'comp-row', '<i>' + c[0] + '</i>' +
        '<div class="cbar"><div style="width:' + Math.min(100, pct * 100) + '%;background:' + c[2] + '"></div></div>' +
        '<b>' + U.fmtPop(c[1]) + '</b>'));
    });
    body.appendChild(el('div', 'sec-title', T('region.resp', '响应状态')));
    var closed = [];
    if (r.cA) closed.push('Air'); if (r.cS) closed.push('Sea'); if (r.cL) closed.push('Land');
    var closedTxt = closed.length ? (MW.LANG === 'en' ? closed.join(', ') : closed.join('、').replace(/Air/g, '空').replace(/Sea/g, '海').replace(/Land/g, '陆')) : T('region.none', '无');
    body.appendChild(el('div', 'kv', '<i>' + T('region.closures', '交通管制') + '</i><b>' + closedTxt + '</b>'));
    body.appendChild(el('div', 'kv', '<i>' + T('region.aware', '公众警觉') + '</i><b>' + Math.round(r.aw * 100) + '%</b>'));
    body.appendChild(el('div', 'kv', '<i>' + T('region.aid', '援助加成') + '</i><b>' + U.fmtPct(r.aid, 0) + '</b>'));
    body.appendChild(el('div', 'kv', '<i>' + T('region.camp', '卫生运动') + '</i><b>' + U.fmtPct(r.camp, 0) + '</b>'));
    body.appendChild(el('div', 'kv', '<i>' + T('region.output', '经济产出') + '</i><b>' + Math.round(r.outMul * 100) + '%</b>'));
    // 手动干预（可选）：观察者指令区
    body.appendChild(el('div', 'sec-title', T('region.directives', '观察者指令')));
    var dirBox = el('div', 'directive-box');
    var prioRow = el('div', 'directive-row', '<i>' + T('region.aid', '援助加成') + '</i>');
    var prioBtn = document.createElement('button');
    prioBtn.type = 'button';
    prioBtn.className = 'btn-mini' + (UI.w.aidPriority === UI.sel ? ' on' : '');
    prioBtn.textContent = UI.w.aidPriority === UI.sel ? T('region.aidUnset', '取消优先援助') : T('region.aidSet', '设为优先援助');
    prioBtn.onclick = function () {
      if (UI.hooks.setAidPriority) UI.hooks.setAidPriority(UI.w.aidPriority === UI.sel ? -1 : UI.sel);
      renderTab(); // 重新渲染本页以反映状态
    };
    prioRow.appendChild(prioBtn);
    dirBox.appendChild(prioRow);

    var relief = el('div', 'directive-row relief-controls', '<i id="relief-status"></i>');
    var send = el('button', 'btn-mini', T('relief.send', '派送应急补给'));
    send.id = 'relief-send';
    send.type = 'button';
    send.onclick = function () {
      if (UI.hooks.sendRelief) UI.hooks.sendRelief(UI.sel);
      renderTab();
    };
    relief.appendChild(send);
    dirBox.appendChild(relief);

    var advRow = el('div', 'directive-row', '<i id="advisory-status"></i>');
    var advBtn = el('button', 'btn-mini', T('directive.advisory', '公众防护通告'));
    advBtn.id = 'advisory-send';
    advBtn.type = 'button';
    advBtn.onclick = function () {
      if (UI.hooks.issueAdvisory) UI.hooks.issueAdvisory(UI.sel);
      renderTab();
    };
    advRow.appendChild(advBtn);
    dirBox.appendChild(advRow);

    body.appendChild(dirBox);
    updateDirectiveControls();
    var near = nearRegions(UI.sel);
    if (near.length) {
      body.appendChild(el('div', 'sec-title', T('region.neighbors', '邻接区域')));
      near.forEach(function (i) {
        var rr = UI.w.regions[i];
        var ll = rr.S + rr.E + rr.I + rr.R + rr.C;
        var p = ll > 0 ? (rr.I + rr.E) / ll : 0;
        body.appendChild(el('div', 'kv', '<i>' + MW.regionName(i) + '</i><b>' +
          (p > 0.0001 ? U.fmtPct(p) : '—') + '</b>'));
      });
    }
  }
  function updateDirectiveControls() {
    var w = UI.w; if (!w) return;
    // 1) HUD 科研拨款快捷按钮
    var gState = MW.researchGrantStatus(w);
    var gHud = $('btn-grant-hud');
    if (gHud) {
      gHud.disabled = gState !== 'ready';
      gHud.classList.toggle('ready', gState === 'ready');
      var gBase = T('directive.grantHud', '科研拨款');
      if (gState === 'cooldown') gHud.textContent = gBase + ' (' + Math.max(1, (w.grantReadyDay || 0) - w.day) + 'd)';
      else gHud.textContent = gBase;
    }
    // 2) 趋势页科研拨款行
    var gBtn = $('grant-send'), gTxt = $('grant-status');
    if (gBtn && gTxt) {
      var gLabels = {
        unavailable: '观察已定格', deployed: '解药已部署', cooldown: '还需等待 {days} 天',
        stock: '库存 {stock} / {cost}', ready: '消耗 {cost} 补给（库存 {stock}）'
      };
      var gVal = T('directive.grant.' + gState, gLabels[gState], {
        days: Math.max(0, (w.grantReadyDay || 0) - w.day), stock: Math.floor(w.aidPool), cost: MW.GRANT_COST
      });
      if (gTxt.textContent !== gVal) gTxt.textContent = gVal;
      gBtn.disabled = gState !== 'ready';
    }
    // 3) 区域页应急补给与公众通告
    if (UI.sel < 0 || UI.tab !== 'region') return;
    var button = $('relief-send'), text = $('relief-status');
    if (button && text) {
      var state = MW.reliefStatus(w, UI.sel);
      var label = {
        unavailable: '观察已定格', cooldown: '还需等待 {days} 天', capacity: '该地区补给充足',
        stock: '库存 {stock} / {cost}', ready: '消耗 {cost} 补给（库存 {stock}）'
      };
      var value = T('relief.' + state, label[state], {
        days: Math.max(0, w.reliefReadyDay - w.day), stock: Math.floor(w.aidPool), cost: MW.RELIEF_COST
      });
      if (text.textContent !== value) text.textContent = value;
      button.disabled = state !== 'ready';
    }
    var aBtn = $('advisory-send'), aTxt = $('advisory-status');
    if (aBtn && aTxt) {
      var aState = MW.advisoryStatus(w, UI.sel);
      var aLabels = {
        unavailable: '观察已定格', cooldown: '还需等待 {days} 天', ready: '提升警觉与卫生防护（{d}天）'
      };
      var aVal = T('directive.advisory.' + aState, aLabels[aState], {
        days: Math.max(0, (w.advisoryReadyDay || 0) - w.day), d: MW.ADVISORY_DAYS
      });
      if (aTxt.textContent !== aVal) aTxt.textContent = aVal;
      aBtn.disabled = aState !== 'ready';
    }
  }
  function anomCss(w) {
    for (var i = 0; i < MW.ANOMALIES.length; i++) if (MW.ANOMALIES[i].id === w.anomalyId) return MW.ANOMALIES[i].color;
    return '#f60';
  }
  function nearRegions(id) {
    var set = {};
    UI.w.links.forEach(function (l) {
      if (l.a === id) set[l.b] = 1;
      else if (l.b === id) set[l.a] = 1;
    });
    return Object.keys(set).map(Number).slice(0, 8);
  }

  function renderEvo(body) {
    body.innerHTML = '';
    var w = UI.w;
    body.appendChild(el('div', 'kv', '<i>' + T('evo.points', '适应点') + '</i><b>' + Math.floor(w.ap) + '</b>'));
    var auto = UI.hooks.isAutoEvo ? UI.hooks.isAutoEvo() : $('ck-autoevo').checked;
    var modeRow = el('div', 'directive-row', '<i>' + T('evo.mode', '模式') + '：' +
      (auto ? T('evo.auto', '自动（评分决策）') : T('evo.manual', '手动')) + '</i>');
    var modeBtn = document.createElement('button');
    modeBtn.type = 'button';
    modeBtn.className = 'btn-mini' + (auto ? '' : ' on');
    modeBtn.textContent = auto ? T('mode.guide', '引导演化') : T('mode.auto', '自动观察');
    modeBtn.onclick = function () {
      if (UI.hooks.onAutoEvo) UI.hooks.onAutoEvo(!auto);
      renderTab();
    };
    modeRow.appendChild(modeBtn);
    body.appendChild(modeRow);
    var last = w.evoLog[w.evoLog.length - 1];
    if (last) body.appendChild(el('div', 'evo-why', '<b>' + U.fmtDay(last.day) + ' · ' +
      (last.id === 'refine' ? last.name : MW.traitName(last.id)) + '</b><br>' + (last.reason || '')));
    var ownedSet = {};
    w.owned.forEach(function (id) { ownedSet[id] = true; });
    body.appendChild(el('div', 'sec-title', T('evo.tree', '特性树') + '（' + w.owned.length + T('evo.owned', ' 已获得') + '）'));
    MW.TRAITS.forEach(function (t) {
      if (t.type !== w.anomalyId) return;
      var isOwned = ownedSet[t.id];
      var reqOk = t.req.every(function (r) { return ownedSet[r]; });
      var cls = 'evo-node ' + (isOwned ? 'owned' : (reqOk ? '' : 'locked'));
      var div = el('div', cls, '<div><div class="nm">' + MW.traitName(t.id) + ' <span class="dim">' + t.cost + '</span></div>' +
        '<div class="ds">' + MW.traitDesc(t.id) + '</div></div>');
      if (!isOwned && reqOk && !UI.hooks.isAutoEvo()) {
        var b = document.createElement('button');
        b.className = 'btn-mini'; b.textContent = T('evo.buy', '购买');
        b.onclick = function () { UI.hooks.manualBuy(t.id); };
        div.appendChild(b);
      }
      body.appendChild(div);
    });
    if (w.refineLvl > 0) {
      body.appendChild(el('div', 'sec-title', T('evo.refine', '精炼')));
      var rn = MW.LANG === 'en' ? MW.DATA_EN.refine[w.anomalyId] : MW.REFINE[w.anomalyId].name;
      body.appendChild(el('div', 'evo-node owned', '<div><div class="nm">' + rn + ' Lv.' + w.refineLvl + '</div>' +
        '<div class="ds">' + T('evo.refineDesc', '每级：传播 +6%，可见度 +3%') + '</div></div>'));
    }
  }

  function sparkline(canvas, series, color) {
    var ctx = canvas.getContext('2d');
    var W = canvas.width = canvas.clientWidth * 2, H = canvas.height = 180;
    ctx.clearRect(0, 0, W, H);
    if (series.length < 2) return;
    var mx = 0;
    for (var i = 0; i < series.length; i++) if (series[i] > mx) mx = series[i];
    if (mx <= 0) mx = 1;
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.beginPath();
    for (i = 0; i < series.length; i++) {
      var x = i / (series.length - 1) * (W - 8) + 4;
      var y = H - 8 - (series[i] / mx) * (H - 20);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function renderTrend(body) {
    body.innerHTML = '';
    var w = UI.w, h = w.hist;
    var defs = [
      ['inf', T('stat.inf', '感染'), anomCss(w)],
      ['dead', T('region.dead', '死亡'), '#ff6b6b'],
      ['cure', T('stat.cure', '研究'), '#6fb8e8'],
      ['aw', T('stat.aw', '警觉'), '#e8b45a']
    ];
    var sel = UI.trendSel;
    defs.forEach(function (d) {
      var b = document.createElement('button');
      b.className = 'tf' + (sel === d[0] ? ' on' : '');
      b.textContent = d[1];
      b.onclick = function () { UI.trendSel = d[0]; renderTrend(body); };
      body.appendChild(b);
    });
    var idx = { inf: 1, dead: 2, cure: 3, aw: 4 }[sel];
    var cv = document.createElement('canvas');
    cv.className = 'spark';
    body.appendChild(cv);
    var series = [h.inf, h.dead, h.cure, h.aw][idx - 1] || [];
    var cols = { inf: anomCss(w), dead: '#ff6b6b', cure: '#6fb8e8', aw: '#e8b45a' };
    sparkline(cv, series, cols[sel]);
    var maxV = 0;
    for (var i = 0; i < series.length; i++) if (series[i] > maxV) maxV = series[i];
    body.appendChild(el('div', 'dim', T('trend.peak', '峰值') + '：' + (sel === 'cure' ? U.fmtPct(maxV, 0) : U.fmtPop(maxV)) +
      ' · ' + T('trend.sample', '采样每2日（上限1500点）')));
    body.appendChild(el('div', 'sec-title', T('trend.overview', '世界概况')));
    var tot = w._tot || { I: 0, E: 0, D: 0, C: 0, L: 1 };
    body.appendChild(el('div', 'kv', '<i>' + T('trend.live', '现存感染') + '</i><b>' + U.fmtPop(tot.I + tot.E) + '</b>'));
    body.appendChild(el('div', 'kv', '<i>' + T('trend.crystal', '晶化载体') + '</i><b>' + U.fmtPop(tot.C) + '</b>'));
    body.appendChild(el('div', 'kv', '<i>' + T('trend.ever', '历史感染人次') + '</i><b>' + U.fmtPop(w.stats.infEver) + '</b>'));
    body.appendChild(el('div', 'kv', '<i>' + T('trend.bursts', '齐鸣爆发次数') + '</i><b>' + w.stats.bursts + '</b>'));
    body.appendChild(el('div', 'kv', '<i>' + T('trend.seed', '世界种子') + '</i><b>' + w.seedStr + '</b>'));
    body.appendChild(el('div', 'kv', '<i>' + T('trend.scen', '场景') + '</i><b>' + MW.scenName(w.scenarioId) + '</b>'));
    var shareRow = el('div', 'seed-share-row', '<span class="dim">' + MW.anomName(w.anomalyId) + '</span>');
    var copyBtn = document.createElement('button');
    copyBtn.id = 'btn-copy-seed';
    copyBtn.type = 'button';
    copyBtn.className = 'btn-mini';
    copyBtn.textContent = T('trend.copyLink', '复制种子链接');
    copyBtn.onclick = function () { if (UI.hooks.copySeedLink) UI.hooks.copySeedLink(); };
    shareRow.appendChild(copyBtn);
    body.appendChild(shareRow);
    body.appendChild(el('div', 'sec-title', T('region.directives', '观察者指令')));
    var grantRow = el('div', 'directive-row', '<i id="grant-status"></i>');
    var grantBtn = document.createElement('button');
    grantBtn.id = 'grant-send';
    grantBtn.type = 'button';
    grantBtn.className = 'btn-mini';
    grantBtn.textContent = T('directive.grant', '科研专项拨款');
    grantBtn.onclick = function () {
      if (UI.hooks.grantResearch) UI.hooks.grantResearch();
      renderTab();
    };
    grantRow.appendChild(grantBtn);
    body.appendChild(grantRow);
    updateDirectiveControls();
  }

  var TL_CATS = ['全部', '封锁', '援助', '研究', '异常', '演化', '自然', '社会', '医疗', '系统'];
  function catLabel(c) {
    if (c === '全部') return T('timeline.by', '全部');
    return catDisplay(c);
  }
  function renderTimeline() {
    var body = $('drawer-body');
    body.innerHTML = '';
    var fl = el('div', 'tl-filters');
    TL_CATS.forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'tf' + (UI.tlFilter === c ? ' on' : '');
      b.textContent = catLabel(c);
      b.onclick = function () { UI.tlFilter = c; renderTimeline(); };
      fl.appendChild(b);
    });
    body.appendChild(fl);
    var w = UI.w;
    var shown = 0;
    for (var i = w.news.length - 1; i >= 0 && shown < 200; i--) {
      var n = w.news[i];
      if (UI.tlFilter !== '全部' && n.cat !== UI.tlFilter) continue;
      var hasReg = typeof n.regionId === 'number' && n.regionId >= 0 && n.regionId < MW.REGIONS.length;
      var row = el('div', 'tl-item sev' + (n.sev || 1) + (hasReg ? ' clickable' : ''),
        '<span class="d">' + U.fmtDay(n.day) + '</span>【' + catDisplay(n.cat) + '】' + n.text +
        (hasReg ? '<span class="loc-pin" aria-hidden="true">⌖</span>' : ''));
      if (hasReg) bindRegionJump(row, n.regionId);
      body.appendChild(row);
      shown++;
    }
    if (!shown) body.appendChild(el('p', 'dim', T('tl.none', '暂无记录。')));
  }

  // ---------- 结局 ----------
  UI.showEnding = function (w) {
    var s = w.flags.endSummary || MW.buildSummary(w, w.flags.ended);
    var def = MW.endingDef(s.id);
    $('end-name').textContent = def.name;
    $('end-desc').textContent = def.desc;
    $('end-grade').textContent = MW.grade(s);
    var g = $('end-stats');
    g.innerHTML = '';
    function kv(k, v) { g.appendChild(el('div', 'kv', '<i>' + k + '</i><b>' + v + '</b>')); }
    kv(T('end.time', '历经时间'), U.fmtDay(s.day));
    kv(T('end.dead', '累计死亡'), U.fmtPop(s.dead) + '（' + U.fmtPct(s.dead / MW.WORLD_POP0) + '）');
    kv(T('end.ever', '历史感染'), U.fmtPop(s.infEver));
    kv(T('end.peak', '感染峰值'), U.fmtPop(s.maxI) + '（' + U.fmtDay(s.maxIday) + '）');
    kv(T('end.start', '始发区域'), MW.regionName(w.stats.startRegion));
    kv(T('end.cure', '解药部署'), s.cure || T('end.cureNo', '未完成'));
    kv(T('end.evo', '演化决策'), s.evoCount + ' ' + (MW.LANG === 'en' ? 'times' : '次'));
    kv(T('end.bursts', '爆发事件'), s.bursts + ' ' + (MW.LANG === 'en' ? 'times' : '次'));
    var evo = $('end-evo');
    evo.innerHTML = '<b>' + T('end.road', '演化之路：') + '</b><br>' + w.evoLog.slice(-10).map(function (e2) {
      return U.fmtDay(e2.day) + ' ' + MW.traitName(e2.id);
    }).join(' · ');
    $('overlay-ending').classList.remove('hidden');
  };

  // ---------- 结局总结明信片 PNG 导出 ----------
  function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
    var chars = Array.from(String(text || ''));
    var line = '', lines = 0;
    for (var i = 0; i < chars.length; i++) {
      var test = line + chars[i];
      if (ctx.measureText(test).width > maxW && line) {
        lines++;
        if (lines >= maxLines) {
          ctx.fillText(line.slice(0, -1) + '…', x, y);
          return y + lineH;
        }
        ctx.fillText(line, x, y);
        y += lineH;
        line = chars[i] === ' ' ? '' : chars[i];
      } else {
        line = test;
      }
    }
    if (line) { ctx.fillText(line, x, y); y += lineH; }
    return y;
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  UI.exportEndingPng = function (w) {
    if (!w) return;
    try {
      var s = w.flags.endSummary || MW.buildSummary(w, w.flags.ended || 'stalemate');
      var def = MW.endingDef(s.id);
      var grade = MW.grade(s);
      var a = anomDef(w.anomalyId);
      var W = 1200, H = 760;
      var cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      var ctx = cv.getContext('2d');

      // 背景
      var bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#091318');
      bg.addColorStop(1, '#0d1f28');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      // 细边框
      ctx.strokeStyle = 'rgba(120,200,220,0.22)';
      ctx.lineWidth = 2;
      roundRectPath(ctx, 18, 18, W - 36, H - 36, 16);
      ctx.stroke();

      // 顶栏标题与元信息
      ctx.fillStyle = '#cfe8ea';
      ctx.font = '300 22px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.fillText(T('end.cardTitle', '微疫世界 · 观察档案'), 44, 58);

      ctx.beginPath();
      ctx.arc(49, 82, 5, 0, Math.PI * 2);
      ctx.fillStyle = a.color;
      ctx.fill();
      ctx.fillStyle = '#96b7bb';
      ctx.font = '14px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.fillText(MW.scenName(w.scenarioId) + ' · ' + MW.anomName(w.anomalyId) + ' · ' + w.seedStr, 62, 87);

      // 右上角评级圆徽
      var gx = W - 82, gy = 66;
      ctx.beginPath();
      ctx.arc(gx, gy, 34, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(79,216,176,0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(79,216,176,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#eafff8';
      ctx.font = '300 32px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(grade, gx, gy + 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      // 中部最终地图快照
      var mx = 44, my = 110, mw = W - 88, mh = 360;
      ctx.save();
      roundRectPath(ctx, mx, my, mw, mh, 12);
      ctx.clip();
      ctx.fillStyle = '#0b181f';
      ctx.fillRect(mx, my, mw, mh);
      var src = MW.Renderer && MW.Renderer.canvas;
      if (src && src.width > 0 && src.height > 0) {
        var scale = Math.max(mw / src.width, mh / src.height);
        var dw = src.width * scale, dh = src.height * scale;
        var dx = mx + (mw - dw) / 2, dy = my + (mh - dh) / 2;
        ctx.drawImage(src, dx, dy, dw, dh);
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(120,200,220,0.22)';
      ctx.lineWidth = 1.5;
      roundRectPath(ctx, mx, my, mw, mh, 12);
      ctx.stroke();

      // 结局名称与描述
      ctx.fillStyle = '#eafff8';
      ctx.font = '400 28px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.fillText(def.name, 44, 512);
      ctx.fillStyle = '#96b7bb';
      ctx.font = '14px "Segoe UI","Microsoft YaHei",sans-serif';
      wrapText(ctx, def.desc, 44, 538, W - 88, 21, 2);

      // 关键指标 4x2 网格
      var stats = [
        [T('end.time', '历经时间'), U.fmtDay(s.day)],
        [T('end.dead', '累计死亡'), U.fmtPop(s.dead) + ' (' + U.fmtPct(s.dead / MW.WORLD_POP0) + ')'],
        [T('end.ever', '历史感染'), U.fmtPop(s.infEver)],
        [T('end.peak', '感染峰值'), U.fmtPop(s.maxI) + ' · ' + U.fmtDay(s.maxIday)],
        [T('end.start', '始发区域'), MW.regionName(w.stats.startRegion)],
        [T('end.cure', '解药部署'), s.cure || T('end.cureNo', '未完成')],
        [T('end.evo', '演化决策'), s.evoCount + (MW.LANG === 'en' ? '' : ' 次')],
        [T('end.bursts', '爆发事件'), s.bursts + (MW.LANG === 'en' ? '' : ' 次')]
      ];
      var colW = (W - 88) / 4;
      for (var i = 0; i < stats.length; i++) {
        var col = i % 4, row = Math.floor(i / 4);
        var sx = 44 + col * colW, sy = 594 + row * 56;
        ctx.fillStyle = 'rgba(16,32,40,0.72)';
        roundRectPath(ctx, sx, sy, colW - 12, 46, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,200,220,0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#96b7bb';
        ctx.font = '11px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.fillText(stats[i][0], sx + 12, sy + 17);
        ctx.fillStyle = '#e4f7f7';
        ctx.font = '600 14px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.fillText(stats[i][1], sx + 12, sy + 36);
      }

      // 底部页脚（演化摘录 + 种子参数）
      var evoSummary = w.evoLog.slice(-6).map(function (e2) {
        return e2.id === 'refine' ? e2.name : MW.traitName(e2.id);
      }).join(' · ');
      ctx.fillStyle = '#7ea3a8';
      ctx.font = '11px "Segoe UI","Microsoft YaHei",sans-serif';
      if (evoSummary) {
        ctx.fillText(T('end.road', '演化之路：') + ' ' + evoSummary, 44, H - 32);
      }
      ctx.textAlign = 'right';
      ctx.fillText('?scen=' + w.scenarioId + '&anom=' + w.anomalyId + '&seed=' + w.seedStr, W - 44, H - 32);
      ctx.textAlign = 'left';

      var fname = 'MicroWorld_' + w.scenarioId + '_' + w.seedStr.replace(/[^a-zA-Z0-9_-]/g, '') + '_' + grade + '.png';
      function finishUrl(url, revoke) {
        var link = document.createElement('a');
        link.href = url;
        link.download = fname;
        document.body.appendChild(link);
        link.click();
        link.remove();
        if (revoke) setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        UI.toast(T('toast.pngSaved', '已保存结局卡片 (PNG)'));
      }
      if (cv.toBlob) {
        cv.toBlob(function (blob) {
          if (blob) finishUrl(URL.createObjectURL(blob), true);
          else finishUrl(cv.toDataURL('image/png'), false);
        }, 'image/png');
      } else {
        finishUrl(cv.toDataURL('image/png'), false);
      }
    } catch (e) {
      UI.toast(T('toast.pngFail', '结局卡片导出失败'), true);
    }
  };

  // ---------- 补算进度 ----------
  UI.showCatchup = function (show) {
    $('overlay-catchup').classList.toggle('hidden', !show);
  };
  UI.catchupProgress = function (done, total, note) {
    $('catchup-bar').style.width = total > 0 ? (done / total * 100) + '%' : '100%';
    $('catchup-note').textContent = note || '';
  };

  // ---------- 事件绑定（main 调用一次） ----------
  UI.bind = function (hooks) {
    UI.hooks = hooks;
    document.querySelectorAll('.dtab').forEach(function (b) {
      b.onclick = function () { UI.tab = b.dataset.tab; UI.openDrawer(); };
    });
    $('drawer-close').onclick = UI.closeDrawer;
    $('drawer-open').onclick = function () { UI.openDrawer(); };
    $('ticker').onclick = function () { UI.openDrawer('timeline'); };
    $('whatnow-head').onclick = function () {
      var folded = $('whatnow').classList.toggle('folded');
      this.setAttribute('aria-expanded', String(!folded));
    };
    $('whatnow-head').onkeydown = function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); this.click(); }
    };
    $('ck-autoevo').onchange = function () { if (UI.hooks.onAutoEvo) UI.hooks.onAutoEvo(this.checked); };
    $('btn-mode').onclick = function () {
      var cur = UI.hooks.isAutoEvo ? UI.hooks.isAutoEvo() : $('ck-autoevo').checked;
      if (UI.hooks.onAutoEvo) UI.hooks.onAutoEvo(!cur);
    };
    $('ck-muted').onchange = function () { if (UI.hooks.onSoundToggle) UI.hooks.onSoundToggle(!this.checked); };
    $('btn-sound').onclick = function () {
      if (UI.hooks.onSoundToggle) UI.hooks.onSoundToggle(Audio.isMuted());
    };
    document.querySelectorAll('.lens-btn').forEach(function (b) {
      b.onclick = function () { UI.setLens(b.dataset.lens); };
    });
    function zoomMap(factor) {
      var r = MW.Renderer, drawer = $('drawer');
      var width = r.W > 600 ? r.W - drawer.offsetWidth : r.W;
      r.zoomAt(factor, width / 2, r.H / 2);
      r.hover = -1;
      UI.hover(-1, 0, 0);
    }
    $('btn-zoom-in').onclick = function () { zoomMap(1.25); };
    $('btn-zoom-out').onclick = function () { zoomMap(1 / 1.25); };
    $('btn-reset-view').onclick = function () { MW.Renderer.resetView(); };
    $('btn-grant-hud').onclick = function () {
      if (UI.hooks.grantResearch) UI.hooks.grantResearch();
    };
    $('btn-end-save').onclick = function () { UI.exportEndingPng(UI.w); };
    $('btn-menu').onclick = function (e) { e.stopPropagation(); $('menu-pop').classList.toggle('hidden'); $('pop-settings').classList.add('hidden'); };
    $('mi-settings').onclick = function () { $('pop-settings').classList.toggle('hidden'); };
    $('btn-set-close').onclick = function () { $('pop-settings').classList.add('hidden'); };
    $('mi-perf').onclick = function () {
      var p = UI.hooks.perf();
      $('perf-line').innerHTML = p;
      $('pop-settings').classList.remove('hidden');
    };
    $('btn-mini').onclick = function () { if (UI.hooks.toggleMini) UI.hooks.toggleMini(); };
    document.addEventListener('click', function (e) {
      if (!$('menu-pop').contains(e.target) && e.target !== $('btn-menu')) $('menu-pop').classList.add('hidden');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { $('menu-pop').classList.add('hidden'); $('pop-settings').classList.add('hidden'); }
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if ((e.target === $('map') || e.target.closest('.map-zoom')) && e.key.indexOf('Arrow') === 0) {
        e.preventDefault();
        var r = MW.Renderer;
        r._animView = null;
        r.view.x += e.key === 'ArrowLeft' ? 48 : e.key === 'ArrowRight' ? -48 : 0;
        r.view.y += e.key === 'ArrowUp' ? 48 : e.key === 'ArrowDown' ? -48 : 0;
        r.needStatic = true;
        r.hover = -1;
        UI.hover(-1, 0, 0);
        return;
      }
      if (!$('screen-game').classList.contains('hidden') && !e.target.closest('input, textarea, select') && !e.target.isContentEditable) {
        if (e.key === '+' || e.key === '=' || e.key === '-') { e.preventDefault(); zoomMap(e.key === '-' ? 1 / 1.25 : 1.25); return; }
        if (e.key === 'r' || e.key === 'R') { MW.Renderer.resetView(); return; }
      }
      if (e.target.closest('input, textarea, select, button, [role="button"]') || e.target.isContentEditable) return;
      if (e.key === ' ' && UI.hooks.togglePause) { e.preventDefault(); UI.hooks.togglePause(); }
      if (e.key >= '1' && e.key <= '4' && UI.hooks.setSpeed) UI.hooks.setSpeed([1, 2, 4, 8][+e.key - 1]);
    });
    document.querySelectorAll('.spd').forEach(function (b) {
      b.onclick = function () { if (UI.hooks.setSpeed) UI.hooks.setSpeed(+b.dataset.s); };
    });
    $('sel-quality').onchange = function () { if (UI.hooks.setQuality) UI.hooks.setQuality(+this.value); };
    $('btn-lang').onclick = function () { if (UI.hooks.toggleLang) UI.hooks.toggleLang(); };
    $('sel-lang').onchange = function () { if (UI.hooks.setLang) UI.hooks.setLang(this.value); };
  };

  // 设置控件初始值
  UI.initSettings = function (st) {
    $('ck-autoevo').checked = st.autoEvo !== false;
    Audio.setMuted(!st.soundOn);
    $('ck-muted').checked = !st.soundOn;
    $('sel-quality').value = String(st.quality);
    $('sel-lang').value = MW.LANG;
    UI.syncModeAndSound();
  };
})();
