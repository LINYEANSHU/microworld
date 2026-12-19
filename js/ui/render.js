// render.js — 地图渲染器：陆地与连线共用离屏层，最低画质和减少动态效果时按需绘制。
'use strict';
(function () {
  var MW = globalThis.MW;
  var U = MW.U;
  var VR = MW.visualRng; // 视觉随机（不进存档、不影响模拟）

  // 经纬度 → 画布坐标（等距圆柱，纬度裁剪 [-58, 85]）
  var LON_MIN = -180, LON_MAX = 180, LAT_MAX = 85, LAT_MIN = -58;

  var R = {
    canvas: null, ctx: null, static_: null, sctx: null,
    W: 0, H: 0, dpr: 1,
    view: { x: 0, y: 0, s: 1 },      // 视图：平移+缩放（世界坐标系：x[0,1],y[0,1]）
    world: null,
    quality: 2,
    lens: 'inf',     // 地图视角：'inf' 感染 | 'alert' 警觉封锁 | 'med' 医疗援助
    _animView: null, // 平滑视角插值目标
    // 区域视觉缓存
    rc: [],        // {cx,cy,r, col:{r,g,b}, tcol, prev, alphaC}
    fx: [],        // 涟漪池
    trav: [],      // 航线图标池
    labels: [],
    hover: -1, sel: -1,
    needStatic: true,
    fps: 0, _fc: 0, _ft: 0
  };
  MW.Renderer = R;
  var motionQuery, stillFrame = null;
  function stillMap() {
    return R.quality === 0 || (motionQuery && motionQuery.matches);
  }

  R.init = function (canvas) {
    R.canvas = canvas;
    motionQuery = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    // willReadFrequently: 强制 Chromium 使用 CPU 软件画布——本作不占用 GPU（训练机器友好）
    R.ctx = canvas.getContext('2d', { willReadFrequently: true });
    R.resize();
  };

  R.resize = function () {
    var c = R.canvas, dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    R.W = w; R.H = h; R.dpr = dpr;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    R.static_ = document.createElement('canvas');
    R.static_.width = c.width; R.static_.height = c.height;
    R.sctx = R.static_.getContext('2d', { willReadFrequently: true });
    R.needStatic = true;
    updateWS();
    R.fitView();
    R.reproject();
  };

  // 视图变化后按新投影重算区域屏幕坐标（修复 resize 后圆点错位）
  R.reproject = function () {
    for (var i = 0; i < R.rc.length; i++) {
      var rd = MW.REGIONS[i], rc = R.rc[i];
      if (!rc) continue;
      var p = px(rd.lon, rd.lat);
      rc.cx = p[0]; rc.cy = p[1];
      rc.sr = markerRadius(rc);
    }
  };

  // 世界尺寸缓存：只依赖 R.W，仅在 resize 时变化。原 worldSize() 每次调用分配对象，
  // 曾在每帧连接绘制中被 px() 间接调用 ~370 次 → 每帧上千个临时对象（GC 压力）。
  var WS = { w: 0, h: 0 };
  function updateWS() {
    WS.w = R.W;
    WS.h = R.W * (LAT_MAX - LAT_MIN) / (LON_MAX - LON_MIN);
  }
  R.fitView = function () {
    var s = R.H > 0 ? Math.min(R.W / WS.w, (R.H - 40) / WS.h) : 1;
    R.view.s = s * 1.06;
    R.view.x = (R.W - WS.w * R.view.s) / 2;
    R.view.y = (R.H - WS.h * R.view.s) / 2 + 14;
    R._animView = null;
    R.needStatic = true;
  };
  R.resetView = function () {
    R.fitView();
    R.reproject();
  };
  R.setLens = function (lens) {
    if (lens !== 'inf' && lens !== 'alert' && lens !== 'med') return;
    if (R.lens === lens) return;
    if (R.lens === 'alert' || lens === 'alert') R.needStatic = true;
    R.lens = lens;
    if (R.world) R.onSimTick(R.world, true);
  };
  R.focusRegion = function (id) {
    if (typeof id !== 'number' || id < 0 || id >= MW.REGIONS.length) return;
    R.sel = id;
    var rd = MW.REGIONS[id];
    var targetS = Math.max(R.view.s, 1.35);
    var drawerEl = typeof document !== 'undefined' ? document.getElementById('drawer') : null;
    var drawerOpen = drawerEl && !drawerEl.classList.contains('hidden');
    var visW = drawerOpen && R.W > 600 ? (R.W - 340) : R.W;
    var xNorm = (rd.lon - LON_MIN) / (LON_MAX - LON_MIN);
    var yNorm = (LAT_MAX - rd.lat) / (LAT_MAX - LAT_MIN);
    var tx = visW * 0.5 - xNorm * WS.w * targetS;
    var ty = R.H * 0.5 - yNorm * WS.h * targetS;
    if (stillMap()) {
      R.view.s = targetS; R.view.x = tx; R.view.y = ty;
      R._animView = null;
      R.needStatic = true;
      R.reproject();
    } else {
      R._animView = { x: tx, y: ty, s: targetS };
    }
    if (R.rc[id] && !stillMap()) addFx(id, 1.35, '#90c8af', 'focus');
  };
  function px(lon, lat) {
    var x = (lon - LON_MIN) / (LON_MAX - LON_MIN);
    var y = (LAT_MAX - lat) / (LAT_MAX - LAT_MIN);
    return [R.view.x + x * WS.w * R.view.s, R.view.y + y * WS.h * R.view.s];
  }

  R.zoomAt = function (factor, mx, my) {
    var ns = U.clamp(R.view.s * factor, 0.4, 8);
    R._animView = null;
    if (ns === R.view.s) return;
    R.view.x = mx - (mx - R.view.x) * (ns / R.view.s);
    R.view.y = my - (my - R.view.y) * (ns / R.view.s);
    R.view.s = ns;
    R.needStatic = true;
  };

  R.bindInput = function (canvas, ui) {
    var drag = null;
    canvas.addEventListener('pointerdown', function (e) {
      if (!e.isPrimary || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      R._animView = null;
      R.hover = -1;
      if (ui) ui.hover(-1, 0, 0);
      drag = { x: e.clientX, y: e.clientY, vx: R.view.x, vy: R.view.y, moved: false };
      canvas.classList.add('grabbing');
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!e.isPrimary) return;
      if (drag) {
        var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        if (!drag.moved) return;
        R.view.x = drag.vx + dx; R.view.y = drag.vy + dy;
        R.needStatic = true;
      } else if (R.world) {
        R.hover = R.pick(e.clientX, e.clientY);
        if (ui) ui.hover(R.hover, e.clientX, e.clientY);
      }
    });
    canvas.addEventListener('pointerup', function (e) {
      if (!e.isPrimary) return;
      if (drag && !drag.moved) {
        var id = R.pick(e.clientX, e.clientY);
        if (ui) ui.select(id);
      }
      drag = null;
      canvas.classList.remove('grabbing');
    });
    canvas.addEventListener('pointercancel', function () {
      drag = null;
      canvas.classList.remove('grabbing');
    });
    canvas.addEventListener('pointerleave', function () {
      if (!drag) { R.hover = -1; if (ui) ui.hover(-1, 0, 0); }
    });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      if (!e.deltaY) return;
      R.zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
      R.hover = -1;
      if (ui) ui.hover(-1, 0, 0);
    }, { passive: false });
  };

  R.pick = function (sx, sy) {
    if (R.needStatic) R.reproject();
    var best = -1, bd = 1e9;
    for (var i = 0; i < R.rc.length; i++) {
      var rc = R.rc[i]; if (!rc) continue;
      var dx = sx - rc.cx, dy = sy - rc.cy;
      var d = dx * dx + dy * dy;
      var rr = Math.max(9, rc.sr + 4);
      if (d < rr * rr && d < bd) { bd = d; best = i; }
    }
    return best;
  };

  // —— 静态层：海洋 + 陆地轮廓 + 当前连线；不额外分配整屏画布 ——
  var blockedLinks = [];
  R.drawStatic = function () {
    var ctx = R.sctx, W = R.static_.width, H = R.static_.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.scale(R.dpr, R.dpr);
    // 海洋
    var g = ctx.createLinearGradient(0, 0, 0, R.H);
    g.addColorStop(0, '#0c1a21'); g.addColorStop(1, '#0a141a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, R.W, R.H);
    // 经纬网格（淡）
    ctx.strokeStyle = 'rgba(120,200,220,0.045)';
    ctx.lineWidth = 1;
    for (var lon = -180; lon <= 180; lon += 30) {
      var p0 = px(lon, LAT_MAX), p1 = px(lon, LAT_MIN);
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
    }
    for (var lat = -60; lat <= 80; lat += 20) {
      var q0 = px(LON_MIN, lat), q1 = px(LON_MAX, lat);
      ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.stroke();
    }
    // 陆地（跨±180°的环在绘制时断开，避免环绕伪影）
    var polys = MW.LAND.polys;
    ctx.fillStyle = '#182e36';
    ctx.strokeStyle = 'rgba(110,190,200,0.22)';
    ctx.lineWidth = 1;
    for (var i = 0; i < polys.length; i++) {
      var f = polys[i];
      ctx.beginPath();
      var started = false, lastLon = 0;
      for (var j = 0; j < f.length; j += 2) {
        var lon = f[j];
        var pt = px(lon, f[j + 1]);
        if (!started || Math.abs(lon - lastLon) > 90) { ctx.moveTo(pt[0], pt[1]); started = true; }
        else ctx.lineTo(pt[0], pt[1]);
        lastLon = lon;
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    R.reproject();
    if (R.world && R.view.s > 0.75) {
      var links = R.world.links;
      ctx.lineWidth = R.lens === 'alert' ? 0.8 : 0.6;
      for (i = 0; i < links.length; i++) {
        var lk = links[i], a = R.rc[lk.a], b = R.rc[lk.b];
        var blocked = blockedLinks[i] = lk.cls[lk.type] === 0;
        if (R.lens === 'alert') {
          ctx.strokeStyle = blocked ? 'rgba(255,107,107,0.42)' : 'rgba(130,190,205,0.08)';
        } else {
          ctx.strokeStyle = blocked ? 'rgba(150,120,120,0.10)' :
            (lk.type === 2 ? 'rgba(140,200,225,0.13)' : (lk.type === 1 ? 'rgba(110,190,170,0.12)' : 'rgba(180,170,140,0.10)'));
        }
        ctx.beginPath(); ctx.moveTo(a.cx, a.cy); ctx.lineTo(b.cx, b.cy); ctx.stroke();
      }
    }
    R.needStatic = false;
  };

  // —— 绑定世界：建立区域视觉缓存 ——
  R.bindWorld = function (w) {
    R.world = w;
    R.needStatic = true;
    R.hover = -1;
    R.lastSimDay = -1;
    R.rc = [];
    var ac = hexRgb(anomColor(w));
    for (var i = 0; i < w.regions.length; i++) {
      var rd = MW.REGIONS[i], p = px(rd.lon, rd.lat);
      R.rc.push({
        cx: p[0], cy: p[1], r: baseR(rd), sr: 0,
        cr: 38, cg: 86, cb: 92, tr: 38, tg: 86, tb: 92, // 当前色与目标色
        ac: ac, pulse: 0, crystal: 0
      });
      R.rc[i].sr = markerRadius(R.rc[i]);
    }
    R.fx = []; R.trav = [];
    R._labels.day = -1; R._labels.list = []; // 换世界后强制重算标签候选
  };
  function anomColor(w) {
    for (var i = 0; i < MW.ANOMALIES.length; i++) if (MW.ANOMALIES[i].id === w.anomalyId) return MW.ANOMALIES[i].color;
    return '#4fd8b0';
  }
  function hexRgb(h) {
    return { r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) };
  }
  function baseR(rd) {
    return 3.2 + Math.sqrt(rd.pop0 / 1e6) * 0.62; // 4~13px
  }
  function markerRadius(rc) {
    // 小屏压缩标记，放大地图时限制圆点的同步增长，让相邻区域能分开。
    return Math.max(2.4, rc.r * Math.min(1, R.W / 840) * Math.min(R.view.s, 2));
  }

  // —— 每个 simTick 调一次：更新目标值与视觉事件 ——
  R.onSimTick = function (w, refresh) {
    var newDay = R.lastSimDay !== w.day;
    if (!newDay && !refresh) return;
    stillFrame = null;
    if (refresh) R._labels.day = -1;
    R.lastSimDay = w.day;
    if (!R.needStatic && R.view.s > 0.75) {
      for (var j = 0; j < w.links.length; j++) {
        var link = w.links[j];
        if (blockedLinks[j] !== (link.cls[link.type] === 0)) { R.needStatic = true; break; }
      }
    }
    var animate = newDay && !stillMap();
    for (var i = 0; i < w.regions.length; i++) {
      var r = w.regions[i], rc = R.rc[i], rd = MW.REGIONS[i];
      if (!r || !rc) continue;
      var L = r.S + r.E + r.I + r.R + r.C;
      var prev = L > 0 ? (r.I + r.E * 0.5) / L : 0;
      var inten = Math.min(1, Math.sqrt(prev * 14));
      var dead = Math.min(1, r.D / rd.pop0 / 0.25);
      if (R.lens === 'alert') {
        // 警觉与封锁视角：青灰(平静) → 琥珀(高警觉) → 珊瑚红(多级封锁)
        var aw = U.clamp(r.aw || 0, 0, 1);
        var clsN = (r.cA ? 1 : 0) + (r.cS ? 1 : 0) + (r.cL ? 1 : 0);
        var tr = 36 + (232 - 36) * aw;
        var tg = 76 + (180 - 76) * aw;
        var tb = 88 + (90 - 88) * aw;
        if (clsN > 0) {
          var cf = clsN / 3;
          tr = tr * (1 - cf * 0.65) + 245 * cf * 0.65;
          tg = tg * (1 - cf * 0.65) + 104 * cf * 0.65;
          tb = tb * (1 - cf * 0.65) + 104 * cf * 0.65;
        }
        rc.tr = tr; rc.tg = tg; rc.tb = tb;
      } else if (R.lens === 'med') {
        // 医疗与援助视角：医疗承载/援助(青绿) ↔ 重症压力(橙红)
        var cap = U.clamp((rd.med / 5) * 0.65 + (r.aid / 1.2) * 0.5, 0, 1);
        var strain = Math.min(1, (r.sev || 0) * (6 - rd.med) * 4.5);
        var mr = 38 + (82 - 38) * cap;
        var mg = 98 + (192 - 98) * cap;
        var mb = 104 + (168 - 104) * cap;
        rc.tr = mr * (1 - strain) + 242 * strain;
        rc.tg = mg * (1 - strain) + 106 * strain;
        rc.tb = mb * (1 - strain) + 84 * strain;
      } else {
        // 默认感染视角：基色 → 异常色（按强度），死亡压暗，晶化漂白
        var t = rc.ac;
        rc.tr = 38 + (t.r - 38) * inten;
        rc.tg = 86 + (t.g - 86) * inten;
        rc.tb = 92 + (t.b - 92) * inten;
        var dk = 1 - dead * 0.45;
        rc.tr *= dk; rc.tg *= dk; rc.tb *= dk;
        var cShare = L > 0 ? r.C / L : 0;
        rc.crystal = Math.min(1, cShare * 3);
        rc.tr = rc.tr * (1 - rc.crystal * 0.6) + 165 * rc.crystal * 0.6;
        rc.tg = rc.tg * (1 - rc.crystal * 0.6) + 215 * rc.crystal * 0.6;
        rc.tb = rc.tb * (1 - rc.crystal * 0.6) + 235 * rc.crystal * 0.6;
      }
      // 同一天切换视角或更新面板时，只刷新颜色和标签，避免重复触发动画。
      if (!animate) continue;
      // 脉冲强度：本地感染增长（与上一tick自身缓存比较）
      var cur = r.I + r.E;
      var growth = cur - (rc._prevI || 0);
      if (growth > 0) rc.pulse = Math.min(1, rc.pulse + growth / (rd.pop0 * 0.01 + 1e3));
      if (r._burstDay === w.day) {
        rc.pulse = 1;
        addFx(i, 1.2, rc.ac, 'burst');
      }
      rc._prevI = cur;
    }
    // 航线图标：视觉层基于实际压力挑几条"活跃通道"
    if (animate && R.trav.length < (R.quality === 2 ? 80 : 30)) {
      var links = w.links;
      for (var k = 0; k < 3; k++) {
        var lk = links[VR.int(links.length)];
        if (!lk || lk.cls[lk.type] === 0) continue;
        var src = w.regions[lk.a], dst = w.regions[lk.b];
        var dirAtoB = (src.I + src.E) > (dst.I + dst.E);
        R.trav.push({
          from: dirAtoB ? lk.a : lk.b, to: dirAtoB ? lk.b : lk.a,
          t: 0, dur: lk.type === 2 ? 2.2 : (lk.type === 1 ? 3.4 : 2.8),
          arc: lk.type !== 0, col: lk.type === 2 ? '#9fc9de' : (lk.type === 1 ? '#7fb9a8' : '#b3a98f')
        });
      }
    }
  };
  function addFx(id, scale, col, kind) {
    if (R.fx.length >= 64) R.fx.shift();
    R.fx.push({ id: id, t: 0, dur: kind === 'burst' ? 1.6 : 2.4, sc: scale || 1, col: col });
  }
  MW.addNewsFx = function (w, item) {
    // 新闻对应的地图涟漪：优先落在新闻关联区域，否则回退到最严重区域
    if (stillMap() || !w || !w.regions) return;
    var idx = -1;
    if (item && typeof item.regionId === 'number' && item.regionId >= 0 && item.regionId < R.rc.length) {
      idx = item.regionId;
    } else {
      var bv = -1;
      for (var i = 0; i < w.regions.length; i++) {
        var v = w.regions[i].sev || 0;
        if (v > bv) { bv = v; idx = i; }
      }
      if (bv <= 0.001) idx = -1;
    }
    if (idx >= 0 && R.rc[idx]) {
      var col = item.sev >= 3 ? '#ff6b6b' : '#e8b45a';
      addFx(idx, 1.5, col, 'news');
    }
  };

  // —— 每帧 ——
  R.draw = function (now) {
    var still = stillMap();
    if (still && stillFrame && !R.needStatic && !R._animView &&
        stillFrame.hover === R.hover && stillFrame.sel === R.sel &&
        stillFrame.lang === MW.LANG && stillFrame.quality === R.quality) return;
    if (R._animView) {
      var av = R._animView;
      R.view.x += (av.x - R.view.x) * 0.18;
      R.view.y += (av.y - R.view.y) * 0.18;
      R.view.s += (av.s - R.view.s) * 0.18;
      R.needStatic = true;
      if (still || (Math.abs(av.x - R.view.x) < 0.8 && Math.abs(av.y - R.view.y) < 0.8 && Math.abs(av.s - R.view.s) < 0.005)) {
        R.view.x = av.x; R.view.y = av.y; R.view.s = av.s;
        R._animView = null;
      }
    }
    if (R.needStatic) R.drawStatic();
    var ctx = R.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(R.static_, 0, 0);
    ctx.scale(R.dpr, R.dpr);
    var t = now / 1000;

    // 区域
    var w = R.world;
    if (!w) return;
    if (still) R.fx.length = R.trav.length = 0;
    for (var i = 0; i < R.rc.length; i++) {
      var rc = R.rc[i], reg = w.regions[i];
      var rr = markerRadius(rc);
      if (still) {
        rc.cr = rc.tr; rc.cg = rc.tg; rc.cb = rc.tb; rc.pulse = 0;
        rc._prevI = reg.I + reg.E;
      } else {
        rc.cr += (rc.tr - rc.cr) * 0.1; rc.cg += (rc.tg - rc.cg) * 0.1; rc.cb += (rc.tb - rc.cb) * 0.1;
        rc.pulse *= 0.965;
        rr *= 1 + Math.sin(t * 1.7 + i * 1.31) * 0.05 * (0.3 + rc.pulse * 2);
      }
      rc.sr = rr;
      ctx.beginPath();
      ctx.arc(rc.cx, rc.cy, rr, 0, 6.2832);
      ctx.fillStyle = 'rgb(' + (rc.cr | 0) + ',' + (rc.cg | 0) + ',' + (rc.cb | 0) + ')';
      ctx.fill();
      if (R.lens === 'alert' && reg) {
        var clsC = (reg.cA ? 1 : 0) + (reg.cS ? 1 : 0) + (reg.cL ? 1 : 0);
        if (clsC > 0) {
          ctx.strokeStyle = clsC === 3 ? 'rgba(255,107,107,0.88)' : (clsC === 2 ? 'rgba(245,148,92,0.78)' : 'rgba(232,180,90,0.7)');
          ctx.lineWidth = clsC === 3 ? 1.8 : 1.3;
          ctx.beginPath(); ctx.arc(rc.cx, rc.cy, rr + 2.5, 0, 6.2832); ctx.stroke();
        }
      } else if (R.lens === 'med' && reg) {
        if (reg.aid > 0.08) {
          ctx.strokeStyle = 'rgba(130,235,200,' + Math.min(0.88, 0.25 + reg.aid * 0.55).toFixed(2) + ')';
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(rc.cx, rc.cy, rr + 2.4, 0, 6.2832); ctx.stroke();
        }
        if (w.aidPriority === i) {
          ctx.strokeStyle = 'rgba(232,180,90,0.92)';
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.arc(rc.cx, rc.cy, rr + 5.2 + (still ? 0 : Math.sin(t * 3.5) * 1.2), 0, 6.2832); ctx.stroke();
        }
      } else if (rc.pulse > 0.03) {
        ctx.strokeStyle = 'rgba(' + (rc.ac.r) + ',' + (rc.ac.g) + ',' + (rc.ac.b) + ',' + (rc.pulse * 0.5).toFixed(3) + ')';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(rc.cx, rc.cy, rr + 2 + rc.pulse * 7, 0, 6.2832); ctx.stroke();
      }
      if (R.hover === i || R.sel === i) {
        ctx.strokeStyle = R.sel === i ? 'rgba(234,255,248,0.9)' : 'rgba(234,255,248,0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(rc.cx, rc.cy, rr + 3.5, 0, 6.2832); ctx.stroke();
      }
    }

    // 涟漪
    for (i = R.fx.length - 1; i >= 0; i--) {
      var f = R.fx[i];
      f.t += 1 / 60;
      var ph = f.t / f.dur;
      if (ph >= 1) { R.fx.splice(i, 1); continue; }
      ctx.beginPath();
      ctx.arc(R.rc[f.id].cx, R.rc[f.id].cy, 6 + ph * 42 * f.sc, 0, 6.2832);
      ctx.strokeStyle = f.col;
      ctx.globalAlpha = (1 - ph) * 0.35;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 航线图标
    var dt = 1 / 60;
    for (i = R.trav.length - 1; i >= 0; i--) {
      var tv = R.trav[i];
      tv.t += dt;
      var q = tv.t / tv.dur;
      if (q >= 1) { R.trav.splice(i, 1); continue; }
      // 用当前投影定位，拖动和缩放时航线图标仍跟随端点。
      var from = R.rc[tv.from], to = R.rc[tv.to];
      var dx = to.cx - from.cx, dy = to.cy - from.cy;
      var xe = from.cx + dx * q, ye = from.cy + dy * q;
      if (tv.arc) {
        var arc = 0.36 * (1 - q) * q;
        xe -= dy * arc; ye += dx * arc;
      }
      ctx.beginPath();
      ctx.arc(xe, ye, 1.6, 0, 6.2832);
      ctx.fillStyle = tv.col;
      ctx.globalAlpha = 0.8 * Math.min(1, (1 - q) * 4) * Math.min(1, q * 6 + 0.3);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 标签：感染 Top-N
    drawLabels(ctx, t);
    stillFrame = still ? { hover: R.hover, sel: R.sel, lang: MW.LANG, quality: R.quality } : null;
  };

  // 标签候选表缓存：感染数只随 simTick 变化（≤8Hz），无需每帧重建+排序。
  // 以 world.day 为失效依据（暂停时数据不变，命中缓存也正确）。
  R._labels = { day: -1, lens: 'inf', list: [] };
  function drawLabels(ctx, t) {
    var w = R.world; if (!w) return;
    var mini = document.body.classList.contains('mini');
    var N = R.quality === 0 ? 3 : (mini ? 3 : 8);
    if (R._labels.day !== w.day || R._labels.lens !== R.lens) {
      var arr = [];
      for (var i = 0; i < w.regions.length; i++) {
        var r = w.regions[i], rd = MW.REGIONS[i], v = 0;
        if (R.lens === 'alert') {
          var clsN = (r.cA ? 1 : 0) + (r.cS ? 1 : 0) + (r.cL ? 1 : 0);
          v = clsN * 2 + (r.aw || 0);
          if (v > 0.25) arr.push([v, i]);
        } else if (R.lens === 'med') {
          v = (w.aidPriority === i ? 10 : 0) + (r.aid || 0) * 2 + (r.sev || 0) * (6 - rd.med) * 4;
          if (v > 0.12) arr.push([v, i]);
        } else {
          v = r.I + r.E;
          if (v > 100) arr.push([v, i]);
        }
      }
      arr.sort(function (a, b) { return b[0] - a[0]; });
      R._labels.day = w.day;
      R._labels.lens = R.lens;
      R._labels.list = arr;
    }
    var list = R._labels.list;
    ctx.font = '11px "Segoe UI","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    for (var i2 = 0; i2 < Math.min(N, list.length); i2++) {
      var rc = R.rc[list[i2][1]];
      var name = MW.regionName(list[i2][1]);
      ctx.fillStyle = 'rgba(210,236,240,0.82)';
      ctx.fillText(name, rc.cx, rc.cy - rc.sr - 5);
    }
    if (R.hover >= 0) {
      var rh = R.rc[R.hover];
      if (rh) {
        ctx.fillStyle = 'rgba(234,255,248,0.95)';
        ctx.fillText(MW.regionName(R.hover), rh.cx, rh.cy - rh.sr - 5);
      }
    }
  }

  R.setQuality = function (q) { R.quality = q | 0; };
})();
