// ryve.me opening (local draft, 30 Dec).
// One dot grid covers the whole page (a canvas behind everything), and the header row and
// the wordmark sit exactly on it. On load: the sheet appears, a drop lands in the middle and
// ripples out, the header links join their dots into capsules, the wordmark is drawn dot to
// dot and curves into its real shape. After that the strokes keep wandering into new forms
// and come back, the red dot in the R sends a pulse through the grid every 3 to 5 seconds,
// and the whole sheet breathes a little.
(function(){
  var field = document.querySelector('.dotfield');
  var hero = field && field.closest('.hero');
  var bar = document.querySelector('.bar');
  var logo = bar && bar.querySelector('.logo');
  if (!field || !logo) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NS = 'http://www.w3.org/2000/svg';
  function now(){ return performance.now(); }
  function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }
  function rnd(n){ return Math.floor(Math.random() * n); }
  function pick(a){ return a[rnd(a.length)]; }
  function U(c){ return c * 76 + 24; }              // grid cell -> wordmark units
  var T0 = now();
  var G = {caps: []}, markOn = false, mouse = null;
  bar.classList.add('hide-mark');

  // header links get a label span so the capsule can grow before the words appear
  var links = [].slice.call(bar.querySelectorAll('nav a'));
  links.forEach(function(a){
    var s = document.createElement('span'); s.className = 'lbl';
    while (a.firstChild) s.appendChild(a.firstChild);
    a.appendChild(s);
  });

  // ---------- canvases ----------
  function mk(cls){ var c = document.createElement('canvas'); c.className = cls; c.setAttribute('aria-hidden', 'true'); return c; }
  var cv = mk('dotgrid'), hv = mk('dotbar');
  document.body.prepend(cv); bar.prepend(hv);
  var ctx = cv.getContext('2d'), hctx = hv.getContext('2d');
  var DPR = 1, CW = 0, CH = 0;
  var ink = [237, 234, 227];
  function readInk(){
    var m = getComputedStyle(document.body).color.match(/[\d.]+/g);
    if (m) ink = [+m[0], +m[1], +m[2]];
  }
  readInk();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function(){ readInk(); if (reduce) draw(); });
  function size(c, w, h){
    c.width = Math.round(w * DPR); c.height = Math.round(h * DPR);
  }

  // ---------- layout: one lattice for header, wordmark, screenshot and page ----------
  function px(name, v){ hero.style.setProperty(name, v.toFixed(2) + 'px'); }
  function layout(){
    var W = document.documentElement.clientWidth, VH = window.innerHeight;
    G.nav = W >= 900;
    var p = G.nav ? clamp(W * 0.02, 36, 52) : Math.max(20, (W - 32) / 13.5);
    G.p = p; G.s = p / 76; G.r = 24 * G.s; G.W = W;
    bar.classList.toggle('dotnav', G.nav);
    hero.classList.toggle('wide', G.nav);
    bar.style.setProperty('--bar-h', p.toFixed(2) + 'px');
    document.documentElement.style.setProperty('--bar-h', (G.nav ? p : bar.offsetHeight).toFixed(2) + 'px');
    var sy = window.scrollY;
    G.barTop = bar.getBoundingClientRect().top + sy;
    G.barH = G.nav ? p : bar.offsetHeight;
    var hr = hero.getBoundingClientRect();
    G.hTop = hr.top + sy; G.hLeft = hr.left;
    var lw = 884 * G.s, lh = 201 * G.s;
    G.x0 = G.nav ? G.hLeft : (W - lw) / 2;               // big logo on the left (centred on phones)
    G.ox = G.x0 + G.r;                                    // centre of grid column 0
    G.base = G.nav ? G.barTop + p / 2 : G.hTop + p / 2;   // centre of grid row 0
    G.j0 = Math.ceil((G.hTop + 1.5 * p - G.base) / p);     // first wordmark row
    G.y0 = G.base + G.j0 * p - G.r;
    G.lh = lh;
    px('--wm-x', G.x0 - G.hLeft); px('--wm-y', G.y0 - G.hTop); px('--wm-w', lw); px('--wm-h', lh);
    px('--wm-space', G.y0 + lh + 1.4 * p - G.hTop);
    G.cx = G.x0 + lw / 2; G.cy = G.y0 + lh / 2;
    if (G.nav) {
      // the app peeks in from the right, its top on the logo's top row, its left edge on a column
      var leftW = Math.max(lw, W * 0.36);
      px('--left-w', leftW);
      var sx0 = G.x0 + leftW + 1.5 * p;
      var sw = Math.max(W * 0.5, Math.min((W - sx0) / 0.84, (VH - (G.y0 - G.barTop) - 1.5 * p) * 1.6));
      var sx = Math.max(sx0, W - 0.86 * sw);
      sx = G.ox + Math.ceil((sx - G.ox + G.r) / p) * p - G.r;
      px('--shot-x', sx - G.hLeft); px('--shot-y', G.y0 - G.hTop); px('--shot-w', sw);
      px('--hero-h', G.y0 + sw / 1.6 + 2 * p - G.hTop);
    }
    DPR = Math.min(2, window.devicePixelRatio || 1);
    CW = cv.clientWidth; CH = cv.clientHeight;
    size(cv, CW, CH);
    if (G.nav) size(hv, W, p);
    layoutNav();
    updateMark();
  }
  // The small header logo only shows once the big one has gone under the header.
  function updateMark(){
    var on = G.y0 + G.lh - window.scrollY < G.barH;
    if (on !== markOn) { markOn = on; bar.classList.toggle('mark-on', on); }
  }

  // Each header link becomes a capsule spanning N neighbouring dots of the header row.
  function layoutNav(){
    var old = G.caps; G.caps = [];
    if (!G.nav) { links.forEach(function(a){ a.removeAttribute('style'); }); return; }
    var p = G.p, r = G.r;
    bar.style.setProperty('--rr', r.toFixed(2) + 'px');
    bar.style.setProperty('--dd', (2 * r).toFixed(2) + 'px');
    bar.style.setProperty('--nav-fs', clamp(2 * r * 0.42, 11, 14).toFixed(1) + 'px');
    var vis = links.filter(function(a){ return getComputedStyle(a).display !== 'none'; });
    var ws = vis.map(function(a){ return a.querySelector('.lbl').getBoundingClientRect().width; });
    var pad = Math.max(r * 0.95, 9);
    var Ns = ws.map(function(w){ return Math.max(1, Math.ceil((w + 2 * pad - 2 * r) / p) + 1); });
    var gutter = parseFloat(getComputedStyle(bar).paddingRight) || 24;
    var total = Ns.reduce(function(s, n){ return s + n; }, 0) + Ns.length - 1;
    var c = Math.floor((G.W - gutter - r - G.ox) / p) - total + 1;
    vis.forEach(function(a, k){
      var N = Ns[k];
      a.style.left = (G.ox + c * p - r).toFixed(2) + 'px';
      a.style.top = (p / 2 - r).toFixed(2) + 'px';
      a.style.width = ((N - 1) * p + 2 * r).toFixed(2) + 'px';
      a.style.height = (2 * r).toFixed(2) + 'px';
      a.style.setProperty('--d', (k * 110) + 'ms');
      var was = old.filter(function(o){ return o.a === a; })[0];
      G.caps.push({i0: c, i1: c + N - 1, a: a, k: k, at: was ? was.at : Infinity});
      c += N + 1;
    });
    var lr = logo.getBoundingClientRect();
    G.logoL = lr.left - r * 0.4; G.logoR = lr.right + r * 0.4;
  }

  // ---------- ripples ----------
  var ripples = []; // page coords {x, y, t, a}
  function drop(x, y, a){ ripples.push({x: x, y: y, t: now(), a: a}); if (reduce) draw(); }
  function wave(rp, xv, yv, t, sy){
    var age = (t - rp.t) / 1000; if (age < 0) return 0;
    var d = Math.hypot(xv - rp.x, yv - (rp.y - sy));
    var u = (d - age * 1500) / (G.p * 1.4);
    if (u < -4 || u > 4) return 0;
    return rp.a * Math.exp(-u * u) * Math.cos(u * 2.4) * Math.exp(-age / 1.3) / (1 + d / 2200);
  }

  // opening timeline (ms after load)
  var TL = {sheet: 60, drop: 520};
  TL.join = TL.drop + 380;
  TL.connect = TL.drop + 950;
  TL.curve = TL.connect + 105 * 10 + 420;
  TL.dot = TL.curve + 380;
  var lettersDark = 0, lettersLight = 0;

  function letterAlpha(x, y, t, a){
    var dark = 0, light = 0;
    if (lettersDark) dark = clamp((t - (lettersDark + Math.hypot(x - G.cx, y - G.cy) / 1.5 + 120)) / 350, 0, 1);
    if (lettersLight) light = ease(clamp((t - lettersLight) / 1400, 0, 1));
    return a + (0.5 - a) * dark * (1 - light);              // back to the same tone as every other dot
  }
  function dot(c, x, yv, alpha, w, vy){
    var g = 0;
    if (mouse) { var dx = x - mouse[0], dy = vy - mouse[1], R = G.p * 2.4; g = Math.exp(-(dx * dx + dy * dy) / (2 * R * R)); }
    alpha = Math.min(0.8, alpha + Math.max(0, w) * 0.45 + g * 0.09);
    if (alpha <= 0.003) return;
    c.fillStyle = 'rgba(' + ink[0] + ',' + ink[1] + ',' + ink[2] + ',' + alpha.toFixed(3) + ')';
    c.beginPath(); c.arc(x, yv, G.r * Math.max(0.6, 1 + w * 0.5 + g * 0.14), 0, 6.2832); c.fill();
  }
  function hidden(i, t){
    var x = G.ox + i * G.p;
    if (markOn && x + G.r > G.logoL && x - G.r < G.logoR) return true;
    for (var k = 0; k < G.caps.length; k++) { var c = G.caps[k]; if (i >= c.i0 && i <= c.i1 && t > c.at) return true; }
    return false;
  }

  function draw(){
    var t = now(), sy = window.scrollY, p = G.p, k, w;
    ripples = ripples.filter(function(rp){ return t - rp.t < 5000; });
    var sheet = reduce ? 1 : clamp((t - T0 - TL.sheet) / 450, 0, 1);
    var breathe = !reduce && sheet === 1;
    // dots fade a little as you scroll down to read
    var sc = clamp(sy / (CH * 0.9), 0, 1), fade = 1 - 0.45 * sc * sc * (3 - 2 * sc);
    var iMin = Math.floor(-G.ox / p) - 1, iMax = Math.ceil((G.W - G.ox) / p) + 1;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    var jMin = Math.floor((sy + G.barH - G.base) / p) - 1, jMax = Math.ceil((sy + CH - G.base) / p) + 1;
    for (var j = jMin; j <= jMax; j++) {
      var y = G.base + j * p, yv = y - sy;
      for (var i = iMin; i <= iMax; i++) {
        var x = G.ox + i * p, a = 0.055 * sheet * fade;
        for (w = 0, k = 0; k < ripples.length; k++) w += wave(ripples[k], x, yv, t, sy);
        if (breathe) a *= 1 + 0.24 * Math.sin(t * 0.0012 - (x + y) * 0.0035);
        if (i >= 0 && i < 12 && j >= G.j0 && j < G.j0 + 3) a = letterAlpha(x, y, t, a);
        dot(ctx, x, yv, a, w, yv);
      }
    }
    if (G.nav) {
      hctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      hctx.clearRect(0, 0, G.W, p);
      var barV = Math.max(0, G.barTop - sy), hy = G.barTop + p / 2;
      for (i = iMin; i <= iMax; i++) {
        if (hidden(i, t)) continue;
        x = G.ox + i * p; a = 0.055 * sheet;
        for (w = 0, k = 0; k < ripples.length; k++) w += wave(ripples[k], x, barV + p / 2, t, sy);
        if (breathe) a *= 1 + 0.24 * Math.sin(t * 0.0012 - (x + hy) * 0.0035);
        dot(hctx, x, p / 2, a, w, barV + p / 2);
      }
    }
  }
  function loop(){ updateMark(); draw(); requestAnimationFrame(loop); }

  // ---------- wordmark strokes (the opening) ----------
  // Each stroke: points [column, row, corner radius in wordmark units]
  var LOGO = [
    [[0,2,0],[0,0,34],[1,0,0]],            // R stem and top
    [[1,1,0],[2,2,0]],                     // R leg
    [[2,0,0],[2,0,0]],                     // dot after R (red, presses)
    [[2,1,0],[2,1,0]],                     // dot after R
    [[3,0,0],[4,1,46],[5,0,0]],            // Y arms
    [[4,1,0],[4,2,0]],                     // Y stem
    [[6,0,0],[7,2,60],[8,0,0]],            // V
    [[9,0,0],[11,0,0]],                    // E top
    [[11,1,0],[9,1,20],[9,2,20],[10,2,0]], // E middle, side, bottom
    [[11,2,0],[11,2,0]]                    // E dot (red)
  ];
  var SHARP = LOGO.map(function(st){ return st.map(function(q){ return [q[0], q[1], 0]; }); });
  var MITER = {0: true, 8: true};

  function pathFor(st){
    var P = st.map(function(q){ return [U(q[0]), U(q[1]), q[2] || 0]; });
    var total = 0, i;
    for (i = 1; i < P.length; i++) total += Math.hypot(P[i][0] - P[i-1][0], P[i][1] - P[i-1][1]);
    if (total < 0.5) return 'M' + P[0][0].toFixed(1) + ' ' + P[0][1].toFixed(1) + 'h0.01';
    var d = 'M' + P[0][0].toFixed(1) + ' ' + P[0][1].toFixed(1);
    for (i = 1; i < P.length - 1; i++) {
      var a = P[i-1], q = P[i], b = P[i+1];
      var l1 = Math.hypot(q[0] - a[0], q[1] - a[1]), l2 = Math.hypot(b[0] - q[0], b[1] - q[1]);
      if (l1 < 0.5 || l2 < 0.5 || q[2] < 0.5) { d += 'L' + q[0].toFixed(1) + ' ' + q[1].toFixed(1); continue; }
      var cut = Math.min(q[2], i === 1 ? l1 : l1 / 2, i === P.length - 2 ? l2 : l2 / 2);
      var p1 = [q[0] + (a[0] - q[0]) * cut / l1, q[1] + (a[1] - q[1]) * cut / l1];
      var p2 = [q[0] + (b[0] - q[0]) * cut / l2, q[1] + (b[1] - q[1]) * cut / l2];
      d += 'L' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + 'Q' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    var z = P[P.length - 1];
    return d + 'L' + z[0].toFixed(1) + ' ' + z[1].toFixed(1);
  }
  function ease(x){ return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function shuffle(a){ a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // ---------- living wordmark ----------
  // A form is a set of connections between neighbouring dots of the 12 x 3 block. New forms
  // only ever appear by a connection growing from one dot to the next, or withdrawing into
  // its dot. Corners straighten before a joint changes and round off again after it.
  function nk(c, r){ return c + ',' + r; }
  function ek(a, b){ return a < b ? a + '|' + b : b + '|' + a; }
  function pt(k){ var q = k.split(','); return [+q[0], +q[1]]; }
  function ends(k){ return k.split('|'); }
  var RED_N = {'2,0': true, '11,2': true};
  var LOGO_E = [['0,2','0,1'],['0,1','0,0'],['0,0','1,0'],['1,1','2,2'],
    ['3,0','4,1'],['5,0','4,1'],['4,1','4,2'],['6,0','7,2'],['8,0','7,2'],
    ['9,0','10,0'],['10,0','11,0'],['11,1','10,1'],['10,1','9,1'],['9,1','9,2'],['9,2','10,2']].map(function(e){ return ek(e[0], e[1]); });
  var LOGO_P = ['2,1'];
  var CAND = [];
  (function(){
    var seen = {};
    for (var c = 0; c < 12; c++) for (var r = 0; r < 3; r++) for (var dc = -1; dc <= 1; dc++) for (var dr = -1; dr <= 1; dr++) {
      var c2 = c + dc, r2 = r + dr;
      if ((!dc && !dr) || c2 < 0 || c2 > 11 || r2 < 0 || r2 > 2) continue;
      var x = nk(c, r), y = nk(c2, r2);
      if (RED_N[x] || RED_N[y]) continue;
      var k = ek(x, y); if (!seen[k]) { seen[k] = 1; CAND.push(k); }
    }
  })();
  function crosses(k1, k2){
    var a = ends(k1), b = ends(k2);
    if (a[0] === b[0] || a[0] === b[1] || a[1] === b[0] || a[1] === b[1]) return false;
    var p1 = pt(a[0]), p2 = pt(a[1]), p3 = pt(b[0]), p4 = pt(b[1]);
    function o(p, q, r){ return Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); }
    return o(p1, p2, p3) * o(p1, p2, p4) < 0 && o(p3, p4, p1) * o(p3, p4, p2) < 0;
  }

  var S = {}, P = {}, rad = {}, frozen = {}, parts = [];
  var ROUND = 60;
  function degrees(){
    var d = {};
    Object.keys(S).forEach(function(k){ var e = ends(k); d[e[0]] = (d[e[0]] || 0) + 1; d[e[1]] = (d[e[1]] || 0) + 1; });
    return d;
  }
  function chains(){
    var adj = {}, used = {}, out = [];
    Object.keys(S).forEach(function(k){ var e = ends(k); (adj[e[0]] = adj[e[0]] || []).push(e[1]); (adj[e[1]] = adj[e[1]] || []).push(e[0]); });
    function walk(start, next){
      var seq = [start, next], prev = start, cur = next;
      used[ek(start, next)] = 1;
      while (adj[cur].length === 2 && cur !== start) {
        var nx = adj[cur][0] === prev ? adj[cur][1] : adj[cur][0];
        if (used[ek(cur, nx)]) break;
        used[ek(cur, nx)] = 1; seq.push(nx); prev = cur; cur = nx;
      }
      return seq;
    }
    Object.keys(adj).forEach(function(n){ if (adj[n].length !== 2) adj[n].forEach(function(m){ if (!used[ek(n, m)]) out.push(walk(n, m)); }); });
    Object.keys(adj).forEach(function(n){ adj[n].forEach(function(m){ if (!used[ek(n, m)]) out.push(walk(n, m)); }); });
    return out;
  }
  function stepRad(dt){
    var dg = degrees(), k = 1 - Math.exp(-dt / 160), nodes = {};
    Object.keys(dg).forEach(function(n){ nodes[n] = 1; });
    Object.keys(rad).forEach(function(n){ nodes[n] = 1; });
    Object.keys(nodes).forEach(function(n){
      var target = !frozen[n] && dg[n] === 2 ? ROUND : 0, v = rad[n] || 0;
      v += (target - v) * k; if (Math.abs(target - v) < 0.3) v = target;
      rad[n] = v;
    });
  }
  function renderLive(){
    var d = '';
    chains().forEach(function(seq){ d += pathFor(seq.map(function(n){ var q = pt(n); return [q[0], q[1], rad[n] || 0]; })); });
    parts.forEach(function(q){
      if (q.f <= 0.002) return;
      var a = pt(q.a), b = pt(q.b);
      d += 'M' + U(a[0]).toFixed(1) + ' ' + U(a[1]).toFixed(1) + 'L' + U(a[0] + (b[0] - a[0]) * q.f).toFixed(1) + ' ' + U(a[1] + (b[1] - a[1]) * q.f).toFixed(1);
    });
    inkPath.setAttribute('d', d || 'M0 0');
    var c = '';
    Object.keys(P).forEach(function(k){ var q = pt(k); if (P[k] > 0.01) c += '<circle cx="' + U(q[0]) + '" cy="' + U(q[1]) + '" r="' + (24 * P[k]).toFixed(2) + '"/>'; });
    ptsG.innerHTML = c;
  }
  function phase(ms, fn, done){
    var t0 = now(), last = t0;
    (function step(){
      var t = now(), k = Math.min(1, (t - t0) / ms);
      if (fn) fn(k);
      stepRad(t - last); last = t; renderLive();
      if (k < 1) requestAnimationFrame(step); else done();
    })();
  }
  // Straighten the joints that will change, grow and withdraw connections, then round off.
  function transition(rem, add, addP, remP, done){
    frozen = {};
    rem.concat(add).forEach(function(k){ var e = ends(k); frozen[e[0]] = frozen[e[1]] = 1; });
    phase(520, null, function(){
      rem.forEach(function(k){ delete S[k]; });
      var dg = degrees();
      parts = rem.map(function(k){
        var e = ends(k), keep = dg[e[0]] ? e[0] : dg[e[1]] ? e[1] : e[rnd(2)];
        return {a: keep, b: keep === e[0] ? e[1] : e[0], grow: false, f: 1};
      }).concat(add.map(function(k){
        var e = ends(k), from = dg[e[0]] || P[e[0]] ? e[0] : dg[e[1]] || P[e[1]] ? e[1] : e[rnd(2)];
        return {a: from, b: from === e[0] ? e[1] : e[0], grow: true, f: 0};
      }));
      addP.forEach(function(k){ P[k] = 0; });
      phase(1100, function(t){
        var e = ease(t);
        parts.forEach(function(q){ q.f = q.grow ? e : 1 - e; });
        addP.forEach(function(k){ P[k] = e; });
        remP.forEach(function(k){ P[k] = 1 - e; });
      }, function(){
        parts = [];
        add.forEach(function(k){ S[k] = 1; });
        remP.forEach(function(k){ delete P[k]; });
        frozen = {};
        phase(900, null, done);
      });
    });
  }
  function nextStep(){
    var keys = Object.keys(S), n = keys.length;
    var rem = shuffle(keys).slice(0, n > 19 ? 3 : n < 9 ? 0 : rnd(3));
    var left = keys.filter(function(k){ return rem.indexOf(k) < 0; });
    var nodes = {};
    left.forEach(function(k){ var e = ends(k); nodes[e[0]] = nodes[e[1]] = 1; });
    Object.keys(P).forEach(function(k){ nodes[k] = 1; });
    var want = n < 9 ? 3 : 1 + rnd(3), add = [];
    shuffle(CAND).forEach(function(k){
      if (add.length >= want || S[k]) return;
      var e = ends(k), grows = nodes[e[0]] || nodes[e[1]];
      if (!grows && Math.random() > 0.15) return;
      var all = left.concat(add);
      for (var i = 0; i < all.length; i++) if (crosses(k, all[i])) return;
      add.push(k);
    });
    var addP = [], remP = [];
    if (Math.random() < 0.3) {
      var pk = Object.keys(P);
      if (pk.length && Math.random() < 0.5) remP.push(pick(pk));
      else {
        var free = [];
        for (var c = 0; c < 12; c++) for (var r = 0; r < 3; r++) { var k = nk(c, r); if (!nodes[k] && !RED_N[k]) free.push(k); }
        if (free.length) addP.push(pick(free));
      }
    }
    return {rem: rem, add: add, addP: addP, remP: remP};
  }
  function toLogo(done){
    transition(Object.keys(S).filter(function(k){ return LOGO_E.indexOf(k) < 0; }),
               LOGO_E.filter(function(k){ return !S[k]; }),
               LOGO_P.filter(function(k){ return !(k in P); }),
               Object.keys(P).filter(function(k){ return LOGO_P.indexOf(k) < 0; }), done);
  }
  function setLogo(){
    S = {}; P = {}; rad = {}; frozen = {}; parts = [];
    LOGO_E.forEach(function(k){ S[k] = 1; });
    LOGO_P.forEach(function(k){ P[k] = 1; });
    var dg = degrees();
    Object.keys(dg).forEach(function(n){ rad[n] = dg[n] === 2 ? ROUND : 0; });
  }

  // ---------- svg layer ----------
  var inkPath, ptsG;
  function buildSvg(){
    field.textContent = '';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 884 201');
    var g = document.createElementNS(NS, 'g');
    var sk = document.createElementNS(NS, 'g'); sk.setAttribute('class', 'sk');
    SHARP.forEach(function(st, i){
      var path = document.createElementNS(NS, 'path'), len = 0;
      for (var k = 1; k < st.length; k++) len += Math.hypot(U(st[k][0]) - U(st[k-1][0]), U(st[k][1]) - U(st[k-1][1]));
      path.setAttribute('d', pathFor(st));
      if (MITER[i]) path.setAttribute('stroke-linejoin', 'miter');
      path.style.setProperty('--len', Math.max(1, len).toFixed(1));
      path.style.setProperty('--sd', (i * 105) + 'ms');
      sk.appendChild(path);
    });
    var lg = document.createElementNS(NS, 'g'); lg.setAttribute('class', 'lg');
    lg.innerHTML = logo.innerHTML + '<circle class="red-dot rd0" cx="' + U(2) + '" cy="' + U(0) + '" r="24.5"/>';
    var mo = document.createElementNS(NS, 'g'); mo.setAttribute('class', 'mo');
    mo.innerHTML = '<path class="ink"/><g class="pts"></g><circle class="red rd0" cx="' + U(2) + '" cy="' + U(0) + '" r="24"/><circle class="red" cx="' + U(11) + '" cy="' + U(2) + '" r="24"/>';
    inkPath = mo.querySelector('.ink'); ptsG = mo.querySelector('.pts');
    g.appendChild(sk); g.appendChild(lg); g.appendChild(mo);
    svg.appendChild(g);
    field.appendChild(svg);
    renderLive();
  }

  // ---------- run ----------
  setLogo();
  layout(); buildSvg(); draw();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ layoutNav(); });
  // The red dot on the R presses in, and the grid feels it.
  function press(){
    field.querySelectorAll('.rd0').forEach(function(el){ el.classList.remove('press'); void el.getBoundingClientRect(); el.classList.add('press'); });
    setTimeout(function(){ drop(G.x0 + U(2) * G.s, G.y0 + U(0) * G.s, 0.35); }, 260);
  }
  function joinNav(){
    var t = now();
    G.caps.forEach(function(c){ c.at = t + c.k * 110 + 380; c.a.classList.add('j'); });
  }

  if (reduce) {
    field.classList.add('connect', 'curve', 'dot', 'still');
    bar.classList.add('still');
    lettersLight = 1; joinNav(); G.caps.forEach(function(c){ c.at = 0; });
    draw();
    window.addEventListener('scroll', function(){ updateMark(); draw(); }, {passive: true});
  } else {
    requestAnimationFrame(loop);
    setTimeout(function(){ drop(G.cx, G.cy, 1.15); lettersDark = now(); }, TL.drop);
    setTimeout(joinNav, TL.join);
    setTimeout(function(){ field.classList.add('connect'); }, TL.connect);
    setTimeout(function(){ field.classList.add('curve'); lettersLight = now(); }, TL.curve);
    setTimeout(function(){ field.classList.add('dot'); }, TL.dot);
    setTimeout(startLife, TL.dot + 2400);
  }

  // After the opening: the red dot presses every 3 to 5 seconds, and new forms grow out of the logo.
  var visible = true;
  if ('IntersectionObserver' in window) new IntersectionObserver(function(es){ visible = es[0].isIntersecting; }).observe(field);
  function startLife(){
    (function nextPress(){
      if (visible && !document.hidden) press();
      setTimeout(nextPress, 3000 + Math.random() * 2000);
    })();
    cycle();
  }
  function cycle(){
    if (!visible || document.hidden) { setTimeout(cycle, 1000); return; }
    setLogo(); renderLive();
    field.classList.add('play');                              // the drawn logo hands over to live strokes
    var n = 0, steps = 4 + rnd(3);
    setTimeout(function next(){
      if (n++ < steps) {
        var st = nextStep();
        transition(st.rem, st.add, st.addP, st.remP, function(){ setTimeout(next, 1200 + rnd(800)); });
      } else {
        toLogo(function(){
          setTimeout(function(){ field.classList.remove('play'); setTimeout(cycle, 5000); }, 400);
        });
      }
    }, 700);
  }

  // Rebuild at a new size, in the finished state
  var lastW = document.documentElement.clientWidth, timer;
  window.addEventListener('resize', function(){
    clearTimeout(timer); timer = setTimeout(function(){
      var W = document.documentElement.clientWidth;
      layout();
      if (W !== lastW) { lastW = W; buildSvg(); field.classList.add('still'); bar.classList.add('still'); }
      if (reduce) draw();
    }, 120);
  });

  // Click any empty part of the page to drop another one; dots lean towards the pointer
  document.addEventListener('click', function(e){
    if (e.target.closest('a,button,input,select,textarea,summary,details,figure,table,label')) return;
    if (window.getSelection && String(window.getSelection())) return;
    drop(e.clientX, e.clientY + window.scrollY, 0.8);
  });
  if (!reduce && window.matchMedia('(hover: hover)').matches) {
    document.addEventListener('pointermove', function(e){ mouse = [e.clientX, e.clientY]; }, {passive: true});
    document.documentElement.addEventListener('pointerleave', function(){ mouse = null; });
  }
})();
