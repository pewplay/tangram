// ================================================================
//  TANGRAM — PewPlay (originale revisionato)
//  Il rompicapo dei sette pezzi: due triangoli grandi, uno medio, due
//  piccoli, un quadrato e un parallelogramma riempiono la sagoma a
//  inchiostro sul cartoncino. Geometria, 60 sagome (levels.js), legni
//  e controllo esatto a quarti di cella sono quelli originali; la
//  rifacimento: zero barre, modalita' alto sinistra, copertura/tempo
//  grandi alto centro, fullscreen rosso anche in menu, tavolo di noce
//  con sigillo vermiglio e vassoio di feltro verde.
//  Vecchie chiavi localStorage preservate: tangram:pack, played,
//  total, solved0/1/2, cur0/1/2, muted (stessi formati JSON).
//  15/12/2026: modalita' Endless infinita (sagome generate da seme,
//  componibili per costruzione) con chiavi separate endlessBest /
//  endlessSave; campagna e vecchie chiavi intatte.
// ================================================================
(function () {
  'use strict';
  var PACKS = window.TANGRAMS, PACK_NAMES = ['Easy', 'Medium', 'Hard'];
  var BASE = { T1: [[0, 0], [4, 0], [2, 2]], T2: [[0, 0], [4, 0], [2, 2]], M: [[0, 0], [2, 0], [0, 2]], S1: [[0, 0], [2, 0], [1, 1]], S2: [[0, 0], [2, 0], [1, 1]], Q: [[1, 0], [2, 1], [1, 2], [0, 1]], P: [[0, 0], [2, 0], [3, 1], [1, 1]] };
  var WOOD = { T1: '#b8743a', T2: '#7a4a2a', M: '#c89a5a', S1: '#9a5a32', S2: '#d8b07a', Q: '#5a3420', P: '#a8683a' };
  var NAMES = { T1: 'Large triangle A', T2: 'Large triangle B', M: 'Medium triangle', S1: 'Small triangle A', S2: 'Small triangle B', Q: 'Square', P: 'Parallelogram' };
  var TRAY = { T1: [0, 0], T2: [4.6, 0], M: [0, 2.6], Q: [2.5, 2.6], P: [5, 3.1], S1: [0, 5.2], S2: [2.6, 5.2] };
  var ORDER = ['T1', 'T2', 'M', 'Q', 'P', 'S1', 'S2'];

  function $(id) { return document.getElementById(id); }
  var canvas = $('game'), ctx = canvas.getContext('2d');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── storage (vecchie chiavi, stessi formati) ────────────────────
  var store = {
    get: function (key, fallback) {
      try { var v = localStorage.getItem('tangram:' + key); return v === null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set: function (key, value) { try { localStorage.setItem('tangram:' + key, JSON.stringify(value)); } catch (e) { /* pieno/bloccato */ } },
    del: function (key) { try { localStorage.removeItem('tangram:' + key); } catch (e) { /* ignore */ } }
  };

  // ── audio da codice ─────────────────────────────────────────────
  var ac = null, muted = !!store.get('muted', false);
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(freq, dur, type, vol, delay) {
    if (muted) return; var a = audio(); if (!a) return;
    var t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function knock(vol) { // legno su legno
    if (muted) return; var a = audio(); if (!a) return;
    var t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(95, t + 0.07);
    g.gain.setValueAtTime(vol || 0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.11);
  }
  var sfx = {
    pick: function () { tone(420, 0.05, 'triangle', 0.05); },
    rotate: function () { tone(520, 0.05, 'triangle', 0.06); },
    snap: function () { knock(0.18); },
    loose: function () { knock(0.07); },
    bad: function () { tone(150, 0.12, 'sine', 0.07); },
    hint: function () { tone(700, 0.12, 'triangle', 0.08); tone(1050, 0.14, 'triangle', 0.06, 0.08); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.09, i * 0.11); }); }
  };

  // ── geometria originale ─────────────────────────────────────────
  function shape(k, fl, r) {
    var pts = BASE[k].map(function (p) { return [fl ? -p[0] : p[0], p[1]]; });
    for (var i = 0; i < r; i++) pts = pts.map(function (p) { return [-p[1], p[0]]; });
    var mx = Math.min.apply(null, pts.map(function (p) { return p[0]; }));
    var my = Math.min.apply(null, pts.map(function (p) { return p[1]; }));
    return pts.map(function (p) { return [p[0] - mx, p[1] - my]; });
  }
  function inPoly(x, y, P) {
    var ins = false;
    for (var i = 0, j = P.length - 1; i < P.length; j = i++) {
      var x1 = P[i][0], y1 = P[i][1], x2 = P[j][0], y2 = P[j][1];
      if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) ins = !ins;
    }
    return ins;
  }
  var QC = [[0.5, 0.17], [0.83, 0.5], [0.5, 0.83], [0.17, 0.5]];
  function quarters(P, out) {
    var xs = P.map(function (p) { return p[0]; }), ys = P.map(function (p) { return p[1]; });
    for (var x = Math.floor(Math.min.apply(null, xs)); x < Math.max.apply(null, xs); x++)
      for (var y = Math.floor(Math.min.apply(null, ys)); y < Math.max.apply(null, ys); y++)
        for (var q = 0; q < 4; q++)
          if (inPoly(x + QC[q][0], y + QC[q][1], P)) out.add(x + ',' + y + ',' + q);
    return out;
  }
  function centroid(P) {
    return [P.reduce(function (s, q) { return s + q[0]; }, 0) / P.length,
            P.reduce(function (s, q) { return s + q[1]; }, 0) / P.length];
  }

  // ── stato ───────────────────────────────────────────────────────
  var pack = Math.min(2, Math.max(0, store.get('pack', 0) | 0));
  var G = null, geo = {}, drag = null;
  var screen = 'start'; // start | playing | paused | over
  var frozen = false, labels = !!store.get('labels', false);
  var history = [], particles = [], msgTimer = 0;

  // ── generatore Endless: piazzamenti casuali validi dei sette pezzi,
  //    sagoma = unione, quindi sempre componibile per costruzione ──
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  var NB = [[], [], [], []];
  for (var nq = 0; nq < 4; nq++) for (var ndx = -1; ndx <= 1; ndx++) for (var ndy = -1; ndy <= 1; ndy++) for (var nq2 = 0; nq2 < 4; nq2++) {
    if (!ndx && !ndy && nq2 === nq) continue;
    if (Math.hypot(ndx + QC[nq2][0] - QC[nq][0], ndy + QC[nq2][1] - QC[nq][1]) < 0.78) NB[nq].push([ndx, ndy, nq2]);
  }
  function qkey(x, y, q) { return (x + 16) * 128 + (y + 16) * 4 + q; }
  var PLACE = null, campaignSigs = null;
  function buildPlace() {
    PLACE = {};
    ORDER.forEach(function (k) {
      var seen = {}, list = [];
      [0, 1].forEach(function (fl) {
        for (var r = 0; r < 4; r++) {
          var P = shape(k, fl, r), qs = [];
          quarters(P, new Set()).forEach(function (s) { qs.push(s.split(',').map(Number)); });
          var sig = qs.map(function (s) { return s.join(','); }).sort().join('|');
          if (seen[sig]) continue; seen[sig] = true;
          list.push({ fl: fl, r: r, w: Math.max.apply(null, P.map(function (p) { return p[0]; })), h: Math.max.apply(null, P.map(function (p) { return p[1]; })), qs: qs });
        }
      });
      PLACE[k] = list;
    });
    campaignSigs = {};
    PACKS.forEach(function (pk) {
      pk.forEach(function (L) {
        var u = new Set();
        L.sol.forEach(function (s) { quarters(shape(s[0], s[1], s[2]).map(function (p) { return [p[0] + s[3], p[1] + s[4]]; }), u); });
        var pts = []; u.forEach(function (s) { pts.push(s.split(',').map(Number)); });
        var mx = Math.min.apply(null, pts.map(function (p) { return p[0]; })), my = Math.min.apply(null, pts.map(function (p) { return p[1]; }));
        campaignSigs[pts.map(function (p) { return (p[0] - mx) + ',' + (p[1] - my) + ',' + p[2]; }).sort().join('|')] = true;
      });
    });
  }
  function genEndless(seed, n) {
    if (!PLACE) buildPlace();
    var rnd = mulberry32(seed);
    // difficolta' crescente: sagome piu' allungate (bbox) e frastagliate (perimetro)
    var maxSide = n < 4 ? 8 : 9;
    var maxArea = Math.min(66, 44 + (n - 1) * 2), minArea = Math.min(46, 30 + (n - 1) * 2);
    var minPer = Math.min(16, 8 + Math.floor((n - 1) * 0.8));
    var order = ['T1', 'T2', 'M', 'P', 'Q', 'S1', 'S2'];
    for (var attempt = 0; attempt < 300; attempt++) {
      var placed = [], union = new Set(), bx0 = 0, by0 = 0, bx1 = 0, by1 = 0, ok = true;
      for (var oi = 0; oi < order.length; oi++) {
        var k = order[oi], cands = [];
        PLACE[k].forEach(function (o) {
          var x0 = placed.length ? bx0 - o.w + 1 : 0, x1 = placed.length ? bx1 - 1 : 0;
          var y0 = placed.length ? by0 - o.h + 1 : 0, y1 = placed.length ? by1 - 1 : 0;
          for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) cands.push([o, x, y]);
        });
        for (var ci = cands.length - 1; ci > 0; ci--) {
          var cj = (rnd() * (ci + 1)) | 0, tmp = cands[ci]; cands[ci] = cands[cj]; cands[cj] = tmp;
        }
        var done = false;
        for (var di = 0; di < cands.length && !done; di++) {
          var o = cands[di][0], px = cands[di][1], py = cands[di][2];
          var nbx0 = Math.min(bx0, px), nby0 = Math.min(by0, py), nbx1 = Math.max(bx1, px + o.w), nby1 = Math.max(by1, py + o.h);
          if (placed.length && (nbx1 - nbx0 > maxSide || nby1 - nby0 > maxSide)) continue;
          if (placed.length && (nbx1 - nbx0) * (nby1 - nby0) > maxArea + 16) continue;
          var bad = false, touch = !placed.length;
          for (var qi = 0; qi < o.qs.length; qi++) if (union.has(qkey(o.qs[qi][0] + px, o.qs[qi][1] + py, o.qs[qi][2]))) { bad = true; break; }
          if (bad) continue;
          if (!touch) {
            outer: for (var qj = 0; qj < o.qs.length; qj++) {
              var nb = NB[o.qs[qj][2]];
              for (var ni = 0; ni < nb.length; ni++) {
                if (union.has(qkey(o.qs[qj][0] + px + nb[ni][0], o.qs[qj][1] + py + nb[ni][1], nb[ni][2]))) { touch = true; break outer; }
              }
            }
            if (!touch) continue;
          }
          o.qs.forEach(function (s) { union.add(qkey(s[0] + px, s[1] + py, s[2])); });
          placed.push([k, o.fl, o.r, px, py]);
          if (placed.length === 1) { bx0 = px; by0 = py; bx1 = px + o.w; by1 = py + o.h; }
          else { bx0 = nbx0; by0 = nby0; bx1 = nbx1; by1 = nby1; }
          done = true;
        }
        if (!done) { ok = false; break; }
      }
      if (!ok || union.size !== 64) continue;
      var bw = bx1 - bx0, bh = by1 - by0;
      if (bw * bh > maxArea || bw * bh < minArea) continue;
      var per = 0;
      union.forEach(function (s) {
        var q = s % 4, y = ((s / 4) | 0) % 32 - 16, x = ((s / 128) | 0) - 16, nb2 = 0;
        NB[q].forEach(function (d) { if (union.has(qkey(x + d[0], y + d[1], d[2]))) nb2++; });
        per += Math.max(0, 4 - nb2);
      });
      if (per < minPer) continue;
      // niente buchi chiusi nella sagoma: allaga l'esterno del bbox
      var seenOut = new Set(), stack = [[bx0 - 1, by0 - 1, 0]];
      while (stack.length) {
        var cur = stack.pop(), ck = qkey(cur[0], cur[1], cur[2]);
        if (seenOut.has(ck) || union.has(ck)) continue;
        if (cur[0] < bx0 - 1 || cur[0] > bx1 || cur[1] < by0 - 1 || cur[1] > by1) continue;
        seenOut.add(ck);
        NB[cur[2]].forEach(function (d) { stack.push([cur[0] + d[0], cur[1] + d[1], d[2]]); });
        for (var qq = 0; qq < 4; qq++) if (qq !== cur[2]) stack.push([cur[0], cur[1], qq]);
      }
      var hole = false;
      for (var hx = bx0; hx < bx1 && !hole; hx++) for (var hy = by0; hy < by1 && !hole; hy++) for (var hq = 0; hq < 4; hq++) {
        if (!union.has(qkey(hx, hy, hq)) && !seenOut.has(qkey(hx, hy, hq))) hole = true;
      }
      if (hole) continue;
      var sigParts = [];
      union.forEach(function (s) {
        var q = s % 4, y = ((s / 4) | 0) % 32 - 16, x = ((s / 128) | 0) - 16;
        sigParts.push((x - bx0) + ',' + (y - by0) + ',' + q);
      });
      if (campaignSigs[sigParts.sort().join('|')]) continue; // non ripetere una sagoma della campagna
      return placed.map(function (s) { return [s[0], s[1], s[2], s[3] - bx0, s[4] - by0]; });
    }
    return null;
  }

  function load(idx) { loadShape(PACKS[pack][idx].sol, PACKS[pack][idx].name || null, idx, null); }
  function loadShape(sol, name, idx, endless) {
    var L = { sol: sol, name: name };
    var polys = L.sol.map(function (s) { return shape(s[0], s[1], s[2]).map(function (p) { return [p[0] + s[3], p[1] + s[4]]; }); });
    var mx = Math.min.apply(null, polys.flat().map(function (p) { return p[0]; }));
    var my = Math.min.apply(null, polys.flat().map(function (p) { return p[1]; }));
    polys = polys.map(function (P) { return P.map(function (p) { return [p[0] - mx, p[1] - my]; }); });
    var tw = Math.max.apply(null, polys.flat().map(function (p) { return p[0]; }));
    var th = Math.max.apply(null, polys.flat().map(function (p) { return p[1]; }));
    var target = new Set(); polys.forEach(function (P) { quarters(P, target); });
    var pieces = ORDER.map(function (k) { return { k: k, fl: 0, r: 0, x: 0, y: 0, home: true, snapped: false, locked: false }; });
    G = {
      idx: idx, polys: polys, tw: tw, th: th, target: target, pieces: pieces,
      moves: 0, time: 0, hints: 0, hinted: [], done: false, sel: null, flash: 0,
      sol: L.sol.map(function (s) { return { k: s[0], fl: s[1], r: s[2], x: s[3] - mx, y: s[4] - my }; }),
      name: L.name || null, endless: endless || null
    };
    history = []; drag = null;
    layout(); home(); refresh();
  }
  function home() {
    for (var i = 0; i < G.pieces.length; i++) {
      var p = G.pieces[i];
      if (p.home) { var t = TRAY[p.k]; p.x = geo.trayX + t[0]; p.y = geo.trayY + t[1]; }
    }
  }
  function nextIdx() {
    var solved = store.get('solved' + pack, []), i = 0;
    while (i < PACKS[pack].length - 1 && solved.indexOf(i) >= 0) i++;
    var cur = store.get('cur' + pack, i);
    return (typeof cur === 'number' && cur >= 0 && cur < PACKS[pack].length) ? cur : i;
  }

  // ── layout ──────────────────────────────────────────────────────
  var W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    if (G) { layout(); if (!drag) home(); }
  }
  function layout() {
    if (!G) return;
    var land = W > H;
    var top = H <= 520 ? 88 : (W <= 640 ? 152 : 122);
    var bottom = H <= 520 ? 72 : 96;
    var bw = G.tw + 1.5, bh = G.th + 1.5, trw = 8.6, trh = 6.8;
    var u = land
      ? Math.min((W - 76) / (bw + trw + 1), (H - top - bottom) / Math.max(bh, trh))
      : Math.min((W - 48) / Math.max(bw, trw), (H - top - bottom) / (bh + trh + 0.6));
    u = Math.max(14, u);
    var ox, oy, trayX, trayY;
    if (land) {
      var totalW = (bw + trw + 1) * u;
      ox = (W - totalW) / 2 + 0.75 * u;
      oy = top + (H - top - bottom - bh * u) / 2 + 0.75 * u;
      trayX = G.tw + 1.6; trayY = (G.th - trh) / 2;
    } else {
      ox = (W - G.tw * u) / 2;
      oy = top + 0.75 * u;
      trayX = ((W - trw * u) / 2 - ox) / u + 0.2;
      trayY = G.th + 1.4;
    }
    geo = { land: land, u: u, ox: ox, oy: oy, trayX: trayX, trayY: trayY, trw: trw, trh: trh };
  }
  function toPx(x, y) { return { x: geo.ox + x * geo.u, y: geo.oy + y * geo.u }; }
  function toU(px, py) { return { x: (px - geo.ox) / geo.u, y: (py - geo.oy) / geo.u }; }

  // ── logica ──────────────────────────────────────────────────────
  function polyOf(p) { return shape(p.k, p.fl, p.r).map(function (q) { return [q[0] + p.x, q[1] + p.y]; }); }
  function trySnap(p) {
    var rx = Math.round(p.x), ry = Math.round(p.y);
    var P = shape(p.k, p.fl, p.r);
    var w = Math.max.apply(null, P.map(function (q) { return q[0]; }));
    var h = Math.max.apply(null, P.map(function (q) { return q[1]; }));
    if (rx >= -1 && ry >= -1 && rx + w <= G.tw + 1 && ry + h <= G.th + 1) { p.x = rx; p.y = ry; p.snapped = true; }
    else p.snapped = false;
  }
  function clampPiece(p) {
    var P = shape(p.k, p.fl, p.r);
    var w = Math.max.apply(null, P.map(function (q) { return q[0]; }));
    var h = Math.max.apply(null, P.map(function (q) { return q[1]; }));
    var minX = Math.min(-1.6, geo.trayX - 0.4), maxX = Math.max(G.tw + 0.6, geo.trayX + geo.trw - 0.4);
    var minY = Math.min(-1.6, geo.trayY - 0.4), maxY = Math.max(G.th + 0.6, geo.trayY + geo.trh - 0.4);
    p.x = Math.min(Math.max(p.x, minX), maxX - w + 0.8);
    p.y = Math.min(Math.max(p.y, minY), maxY - h + 0.8);
  }
  function analysis() {
    // quarti coperti, sovrapposizioni e pezzi che sporgono dalla sagoma
    var seen = new Set(), covered = 0, problem = {};
    var per = G.pieces.map(function (p) { return p.snapped ? quarters(polyOf(p), new Set()) : null; });
    per.forEach(function (q, i) {
      if (!q) return;
      q.forEach(function (v) {
        if (G.target.has(v) && !seen.has(v)) covered++;
        if (seen.has(v) || !G.target.has(v)) problem[G.pieces[i].k] = true;
        seen.add(v);
      });
    });
    // un pezzo coperto da uno successivo e' in problema anche lui
    per.forEach(function (q, i) {
      if (!q) return;
      per.forEach(function (q2, j) {
        if (i === j || !q2) return;
        q.forEach(function (v) { if (q2.has(v)) problem[G.pieces[i].k] = true; });
      });
    });
    return { covered: covered, total: G.target.size, pct: Math.round(100 * covered / G.target.size), problem: problem };
  }
  function check() {
    if (G.done || G.pieces.some(function (p) { return !p.snapped; })) return false;
    var S = new Set(), overlap = false;
    for (var i = 0; i < G.pieces.length; i++) {
      var before = S.size, q = quarters(polyOf(G.pieces[i]), new Set());
      q.forEach(function (v) { S.add(v); });
      if (S.size - before !== q.size) overlap = true;
    }
    if (overlap || S.size !== G.target.size) return false;
    var ok = true;
    G.target.forEach(function (v) { if (!S.has(v)) ok = false; });
    if (ok) win();
    return ok;
  }
  function snapshot() {
    return JSON.stringify({
      pieces: G.pieces.map(function (p) { return { k: p.k, fl: p.fl, r: p.r, x: p.x, y: p.y, home: p.home, snapped: p.snapped, locked: p.locked }; }),
      moves: G.moves, hints: G.hints, hinted: G.hinted.slice(), sel: G.sel ? G.sel.k : null
    });
  }
  function pushHistory() {
    history.push(snapshot());
    if (history.length > 80) history.shift();
  }
  function restore(snap) {
    var s = JSON.parse(snap);
    G.pieces = s.pieces; G.moves = s.moves; G.hints = s.hints; G.hinted = s.hinted;
    G.sel = s.sel ? G.pieces.filter(function (p) { return p.k === s.sel; })[0] : null;
    home();
  }
  function undo() {
    if (screen !== 'playing' || G.done || !history.length) { if (!history.length) announce('Nothing to undo'); return; }
    restore(history.pop());
    sfx.rotate(); announce('Undone — ' + analysis().pct + '% covered');
    save(); refresh();
  }
  function save() {
    if (frozen || !G || G.done) return;
    if (G.endless) {
      store.set('endlessSave', {
        n: G.endless.n, seed: G.endless.seed, score: G.endless.score,
        moves: G.moves, time: Math.round(G.time * 10) / 10,
        hints: G.hints, hinted: G.hinted,
        pieces: G.pieces.map(function (p) { return { k: p.k, fl: p.fl, r: p.r, x: p.x, y: p.y, home: p.home, snapped: p.snapped, locked: p.locked }; })
      });
      return;
    }
    store.set('save', {
      pack: pack, idx: G.idx, moves: G.moves, time: Math.round(G.time * 10) / 10,
      hints: G.hints, hinted: G.hinted,
      pieces: G.pieces.map(function (p) { return { k: p.k, fl: p.fl, r: p.r, x: p.x, y: p.y, home: p.home, snapped: p.snapped, locked: p.locked }; })
    });
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function win() {
    G.done = true; G.flash = 1; sfx.win();
    if (G.endless) {
      var e = G.endless;
      var pts = Math.max(100, 500 + (e.n - 1) * 25 - G.hints * 75 - Math.max(0, G.moves - 25) * 5);
      e.score += pts; e.pts = pts;
      var ebest = store.get('endlessBest', null), eIsBest = false;
      if (!ebest || e.score > ebest.score || (e.score === ebest.score && e.n > ebest.shapes)) {
        store.set('endlessBest', { score: e.score, shapes: e.n }); eIsBest = true;
      }
      // l'autosave punta gia' alla sagoma successiva della run
      store.set('endlessSave', { n: e.n + 1, seed: nextSeed(e), score: e.score, moves: 0, time: 0, hints: 0, hinted: [], pieces: null });
      if (!reduced) burst();
      announce('Shape ' + e.n + ' solved — +' + pts + ' points, score ' + e.score + (eIsBest ? ' — new best!' : ''));
      setTimeout(function () { if (G && G.done && G.endless) showWinEndless(eIsBest); }, reduced ? 250 : 1100);
      refresh();
      return;
    }
    store.del('save');
    var solved = store.get('solved' + pack, []);
    if (solved.indexOf(G.idx) < 0) {
      solved.push(G.idx); store.set('solved' + pack, solved);
      store.set('total', store.get('total', 0) + 1);
    }
    var next = G.idx + 1 < PACKS[pack].length ? G.idx + 1 : null;
    if (next !== null) store.set('cur' + pack, next);
    var best = store.get('best', {}), key = pack + '-' + G.idx, t = Math.round(G.time), isBest = false;
    if (!best[key] || t < best[key]) { best[key] = t; store.set('best', best); isBest = true; }
    if (!reduced) burst();
    announce('Puzzle ' + (G.idx + 1) + ' solved in ' + fmtTime(t) + (isBest ? ' — new best time!' : ''));
    setTimeout(function () { if (G && G.done) showWin(next, t, isBest); }, reduced ? 250 : 1100);
    refresh();
  }
  function burst() {
    var cols = ['#d9a441', '#fff3d0', '#b8743a', '#7a4a2a'];
    for (var i = 0; i < 60; i++) {
      var a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * 280;
      particles.push({ x: W / 2, y: H / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: 1.1, col: cols[i % cols.length], r: 2 + Math.random() * 3 });
    }
  }
  function hint() {
    if (screen !== 'playing' || G.done) return;
    var before = snapshot(), hintedBefore = G.hinted.length;
    // primo pezzo della soluzione non gia' al suo posto (o equivalente)
    for (var i = 0; i < G.sol.length; i++) {
      if (G.hinted.indexOf(i) >= 0) continue;
      var s = G.sol[i];
      var want = quarters(shape(s.k, s.fl, s.r).map(function (q) { return [q[0] + s.x, q[1] + s.y]; }), new Set());
      var already = G.pieces.some(function (p) {
        if (!p.snapped || p.k[0] !== s.k[0]) return false;
        var q = quarters(polyOf(p), new Set());
        if (q.size !== want.size) return false;
        var same = true; want.forEach(function (v) { if (!q.has(v)) same = false; });
        return same;
      });
      if (already) { G.hinted.push(i); continue; }
      var p = G.pieces.filter(function (q) { return q.k === s.k && !q.locked; })[0]
           || G.pieces.filter(function (q) { return q.k[0] === s.k[0] && !q.locked; })[0];
      if (!p) continue;
      history.push(before); if (history.length > 80) history.shift();
      G.hinted.push(i); G.hints++;
      p.fl = s.fl; p.r = s.r; p.x = s.x; p.y = s.y; p.snapped = true; p.home = false; p.locked = true;
      G.sel = null;
      sfx.hint();
      announce(NAMES[p.k] + ' placed for you — ' + analysis().pct + '% covered');
      save(); refresh();
      check();
      return;
    }
    if (G.hinted.length !== hintedBefore) { history.push(before); if (history.length > 80) history.shift(); save(); refresh(); }
    announce('No more hints — every piece is already placed');
    sfx.bad();
  }
  function pruneHinted() {
    // tieni solo gli indici hint il cui pezzo e' davvero bloccato al suo posto:
    // un hint "gia' piazzato" non deve sopravvivere a Undo/Reset/Continue
    G.hinted = G.hinted.filter(function (i) {
      var sol = G.sol[i];
      var want = quarters(shape(sol.k, sol.fl, sol.r).map(function (q) { return [q[0] + sol.x, q[1] + sol.y]; }), new Set());
      return G.pieces.some(function (pc) {
        if (!pc.locked || !pc.snapped) return false;
        var q = quarters(polyOf(pc), new Set());
        if (q.size !== want.size) return false;
        var same = true; want.forEach(function (v) { if (!q.has(v)) same = false; });
        return same;
      });
    });
  }
  function resetPieces() {
    if (screen !== 'playing' || G.done) return;
    pushHistory();
    G.pieces.forEach(function (p) { if (!p.locked) { p.home = true; p.snapped = false; p.r = 0; p.fl = 0; } });
    G.sel = null; home(); pruneHinted();
    sfx.loose(); announce('Pieces back on the mat' + (G.hints ? ' — hinted pieces stay put' : ''));
    save(); refresh();
  }
  function rotateAbout(p, dr, flip) {
    var c0 = centroid(polyOf(p));
    if (flip) p.fl ^= 1;
    p.r = (p.r + dr) % 4;
    var c1 = centroid(shape(p.k, p.fl, p.r));
    p.x = c0[0] - c1[0]; p.y = c0[1] - c1[1];
    p.home = false;
    clampPiece(p); trySnap(p);
  }
  function act(a) {
    if (screen !== 'playing' || !G || G.done) return;
    if (a === 'hint') return hint();
    if (a === 'reset') return resetPieces();
    if (a === 'undo') return undo();
    var p = G.sel;
    if (!p) { announce('Pick a piece first — tap it, or press N'); sfx.bad(); return; }
    if (p.locked) { announce(NAMES[p.k] + ' was placed by a hint and stays put'); sfx.bad(); return; }
    pushHistory();
    rotateAbout(p, a === 'rot' ? 1 : 0, a === 'flip');
    G.moves++;
    sfx.rotate();
    announce(NAMES[p.k] + (a === 'flip' ? ' flipped' : ' rotated') + ' — ' + analysis().pct + '% covered');
    save(); refresh(); check();
  }

  // ── messaggi / HUD ──────────────────────────────────────────────
  function announce(text) {
    $('sr-status').textContent = text;
    var m = $('msg'); m.textContent = text; m.classList.remove('hidden');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(function () { m.classList.add('hidden'); }, 2600);
  }
  function refresh() {
    if (!G) return;
    var a = analysis();
    $('hud-mode-name').textContent = G.endless
      ? '∞ Endless · Shape ' + G.endless.n
      : PACK_NAMES[pack] + ' · ' + (G.idx + 1) + '/' + PACKS[pack].length + (G.name ? ' · ' + G.name : '');
    $('hud-mode-sub').textContent = (G.endless ? 'Score ' + G.endless.score + ' · ' : '') +
      'Moves ' + G.moves + (G.hints ? ' · Hints ' + G.hints : '') + ' · all 7 pieces';
    $('sb-cover').textContent = a.pct + '%';
    $('sb-progress-fill').style.width = a.pct + '%';
    $('sb-time').textContent = fmtTime(G.time);
    $('btn-rotate').disabled = !G.sel || G.done;
    $('btn-flip').disabled = !G.sel || G.done;
    $('btn-hint').disabled = G.done || G.hinted.length >= 7;
    $('btn-undo').disabled = !history.length || G.done;
    $('btn-reset').disabled = G.done;
  }

  // ── disegno ─────────────────────────────────────────────────────
  function dark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }
  function pathOf(P) {
    ctx.beginPath();
    P.forEach(function (q, i) { var s = toPx(q[0], q[1]); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); });
    ctx.closePath();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawPiece(p, lifted, problem) {
    var P = polyOf(p), col = WOOD[p.k], u = geo.u;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = lifted ? 18 : 5; ctx.shadowOffsetY = lifted ? 10 : 3;
    pathOf(P); ctx.fillStyle = col; ctx.fill();
    ctx.restore();
    // venature del legno: linee ondulate con angolo proprio del pezzo
    ctx.save(); pathOf(P); ctx.clip();
    var c = toPx(p.x, p.y), ang = (p.k.charCodeAt(0) * 37 + p.k.length * 53) % 180 * Math.PI / 180;
    ctx.translate(c.x + u * 1.5, c.y + u * 1.5); ctx.rotate(ang);
    ctx.strokeStyle = 'rgba(60,32,10,.28)'; ctx.lineWidth = Math.max(1, u * 0.035);
    for (var i = -6; i <= 6; i++) {
      ctx.beginPath();
      for (var x = -u * 3.4; x <= u * 3.4; x += u * 0.4) {
        var y = i * u * 0.34 + Math.sin(x / u * 1.7 + i * 1.3) * u * 0.05;
        if (x === -u * 3.4) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.save(); pathOf(P); ctx.clip();
    var g = ctx.createLinearGradient(c.x, c.y, c.x + u * 3, c.y + u * 3);
    g.addColorStop(0, 'rgba(255,240,210,.20)'); g.addColorStop(1, 'rgba(0,0,0,.16)');
    ctx.fillStyle = g; ctx.fill();
    if (problem) { // tratteggio: sovrappone o sporge
      ctx.strokeStyle = 'rgba(190,40,30,.75)'; ctx.lineWidth = Math.max(2, u * 0.06);
      var bb = P.reduce(function (b, q) { var s = toPx(q[0], q[1]); return [Math.min(b[0], s.x), Math.min(b[1], s.y), Math.max(b[2], s.x), Math.max(b[3], s.y)]; }, [1e9, 1e9, -1e9, -1e9]);
      for (var d = -bb[3] + bb[1]; d < bb[2] - bb[0]; d += u * 0.42) {
        ctx.beginPath(); ctx.moveTo(bb[0] + d, bb[3]); ctx.lineTo(bb[0] + d + (bb[3] - bb[1]), bb[1]); ctx.stroke();
      }
    }
    ctx.restore();
    // smusso
    ctx.save(); pathOf(P); ctx.clip();
    ctx.lineWidth = Math.max(2, u * 0.07);
    ctx.strokeStyle = 'rgba(255,230,190,.35)'; ctx.translate(1, 1); pathOf(P); ctx.stroke();
    ctx.translate(-2, -2); ctx.strokeStyle = 'rgba(40,20,5,.45)'; pathOf(P); ctx.stroke();
    ctx.restore();
    pathOf(P); ctx.strokeStyle = 'rgba(40,20,5,.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    // marchio intagliato: distingue i pezzi gemelli senza il colore
    var cen = centroid(P), s = toPx(cen[0], cen[1]);
    ctx.fillStyle = 'rgba(255,240,200,.55)';
    var pips = { T1: 1, T2: 2, M: 3, S1: 1, S2: 2, Q: 0, P: 0 }[p.k];
    for (var j = 0; j < pips; j++) {
      ctx.beginPath(); ctx.arc(s.x + (j - (pips - 1) / 2) * u * 0.24, s.y, u * 0.07, 0, 7); ctx.fill();
    }
    if (p.k === 'Q') { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.PI / 4); ctx.fillRect(-u * 0.09, -u * 0.09, u * 0.18, u * 0.18); ctx.restore(); }
    if (p.k === 'P') { ctx.fillRect(s.x - u * 0.22, s.y - u * 0.035, u * 0.44, u * 0.07); }
    if (p.locked) {
      ctx.strokeStyle = 'rgba(255,240,200,.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(s.x, s.y, u * 0.2, 0, 7); ctx.stroke();
    }
    if (labels) {
      ctx.fillStyle = 'rgba(255,248,230,.95)'; ctx.font = '800 ' + Math.max(11, u * 0.34) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(p.k, s.x, s.y - u * 0.34);
    }
  }
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var dk = dark();
    // tavolo di noce laccato: assi, venature, vignetta
    var table = ctx.createLinearGradient(0, 0, 0, H);
    if (dk) { table.addColorStop(0, '#3a2716'); table.addColorStop(1, '#241708'); }
    else { table.addColorStop(0, '#6b4a2c'); table.addColorStop(1, '#4a3220'); }
    ctx.fillStyle = table; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(20,10,2,.45)'; ctx.lineWidth = 2;
    for (var y = 46; y < H; y += 92) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,220,170,.10)'; ctx.lineWidth = 1;
    for (var y2 = 48; y2 < H; y2 += 92) { ctx.beginPath(); ctx.moveTo(0, y2); ctx.lineTo(W, y2); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(30,16,4,.20)';
    for (var gy = 18; gy < H; gy += 23) {
      ctx.beginPath();
      for (var gx2 = 0; gx2 <= W; gx2 += 46) {
        var yy = gy + Math.sin(gx2 / 130 + gy) * 2.4;
        if (gx2 === 0) ctx.moveTo(gx2, yy); else ctx.lineTo(gx2, yy);
      }
      ctx.stroke();
    }
    var vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .42, W / 2, H / 2, Math.max(W, H) * .78);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(12,5,0,.42)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
    if (!G) return;
    var u = geo.u;
    // tappetino dei pezzi
    var t0 = toPx(geo.trayX - 0.35, geo.trayY - 0.35);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
    roundRect(t0.x, t0.y, (geo.trw + 0.7) * u, (geo.trh + 0.7) * u, 14);
    ctx.fillStyle = dk ? '#1e3a2a' : '#2e5240'; ctx.fill(); // feltro verde
    ctx.restore();
    roundRect(t0.x + 6, t0.y + 6, (geo.trw + 0.7) * u - 12, (geo.trh + 0.7) * u - 12, 10);
    ctx.strokeStyle = 'rgba(217,164,65,.65)'; // filo ottone
    ctx.setLineDash([6, 5]); ctx.lineWidth = 1.6; ctx.stroke(); ctx.setLineDash([]);
    // cartoncino con la sagoma a inchiostro
    var a = toPx(-0.75, -0.75);
    ctx.save();
    ctx.translate(a.x + (G.tw + 1.5) * u / 2, a.y + (G.th + 1.5) * u / 2); ctx.rotate(-0.012);
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
    ctx.fillStyle = dk ? '#efe4c8' : '#fffaf0';
    ctx.fillRect(-(G.tw + 1.5) * u / 2, -(G.th + 1.5) * u / 2, (G.tw + 1.5) * u, (G.th + 1.5) * u);
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(122,84,36,.35)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(-(G.tw + 1.5) * u / 2 + 7, -(G.th + 1.5) * u / 2 + 7, (G.tw + 1.5) * u - 14, (G.th + 1.5) * u - 14);
    // sigillo vermiglio nell'angolo del cartoncino
    var seal = Math.max(16, u * .52), sx = (G.tw + 1.5) * u / 2 - seal - 12, sy = (G.th + 1.5) * u / 2 - seal - 12;
    ctx.fillStyle = '#c0392b';
    roundRect(sx, sy, seal, seal, 3); ctx.fill();
    ctx.fillStyle = '#efe4c8';
    ctx.beginPath();
    ctx.moveTo(sx + seal * .28, sy + seal * .72);
    ctx.lineTo(sx + seal * .5, sy + seal * .28);
    ctx.lineTo(sx + seal * .72, sy + seal * .72);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    // puntini di griglia sul cartoncino
    ctx.fillStyle = 'rgba(122,84,36,.30)';
    for (var gx = 0; gx <= G.tw; gx++) for (var gy = 0; gy <= G.th; gy++) {
      var gp = toPx(gx, gy); ctx.beginPath(); ctx.arc(gp.x, gp.y, Math.max(1.2, u * 0.03), 0, 7); ctx.fill();
    }
    ctx.fillStyle = G.flash > 0 ? 'rgba(217,164,65,' + (0.55 + G.flash * 0.45) + ')' : (dk ? '#2a2420' : '#3a2c1e');
    G.polys.forEach(function (P) {
      pathOf(P); ctx.fill();
      ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.2; ctx.stroke();
    });
    var problem = analysis().problem;
    G.pieces.forEach(function (p) { if (!drag || drag.p !== p) drawPiece(p, false, !!problem[p.k]); });
    if (drag) drawPiece(drag.p, true, false);
    if (G.sel && screen === 'playing') {
      ctx.strokeStyle = dk ? 'rgba(255,230,160,.95)' : 'rgba(154,95,20,.95)';
      ctx.lineWidth = 2.4; ctx.setLineDash([6, 4]);
      pathOf(polyOf(G.sel)); ctx.stroke(); ctx.setLineDash([]);
    }
    if (G.moves === 0 && G.idx === 0 && screen === 'playing' && !frozen) {
      ctx.fillStyle = 'rgba(255,232,192,.95)';
      ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Drag the pieces into the shape · tap a piece to rotate it', W / 2, H - (H <= 520 ? 66 : 88));
    }
    // particelle vittoria
    particles.forEach(function (pt) {
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.col;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  // ── input ───────────────────────────────────────────────────────
  function pieceAt(px, py) {
    var q = toU(px, py);
    for (var i = G.pieces.length - 1; i >= 0; i--) {
      var pc = G.pieces[i];
      if (!pc.locked && inPoly(q.x, q.y, polyOf(pc))) return pc;
    }
    return null;
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'playing' || !G || G.done) return;
    e.preventDefault();
    var pc = pieceAt(e.clientX, e.clientY);
    if (!pc) { G.sel = null; refresh(); return; }
    var q = toU(e.clientX, e.clientY);
    drag = { p: pc, ox: q.x - pc.x, oy: q.y - pc.y, sx: e.clientX, sy: e.clientY, moved: false, before: snapshot() };
    G.pieces.splice(G.pieces.indexOf(pc), 1); G.pieces.push(pc);
    G.sel = pc;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    sfx.pick(); refresh();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true;
    if (!drag.moved) return;
    var q = toU(e.clientX, e.clientY);
    drag.p.x = q.x - drag.ox; drag.p.y = q.y - drag.oy;
    drag.p.home = false; drag.p.snapped = false;
    clampPiece(drag.p);
  });
  function pointerEnd(e, cancelled) {
    if (!drag) return;
    var d = drag; drag = null;
    if (cancelled) { restore(d.before); refresh(); return; }
    history.push(d.before); if (history.length > 80) history.shift();
    if (!d.moved) { // tap: ruota di un quarto
      rotateAbout(d.p, 1, false); G.moves++; sfx.rotate();
      announce(NAMES[d.p.k] + ' rotated — ' + analysis().pct + '% covered');
    } else {
      trySnap(d.p); G.moves++;
      if (d.p.snapped) {
        sfx.snap();
        var a = analysis();
        announce(a.problem[d.p.k]
          ? NAMES[d.p.k] + ' overlaps or sticks out — ' + a.pct + '% covered'
          : NAMES[d.p.k] + ' set — ' + a.pct + '% covered');
      } else { sfx.loose(); announce(NAMES[d.p.k] + ' left loose — drag it onto the card to set it'); }
    }
    save(); refresh(); check();
  }
  canvas.addEventListener('pointerup', function (e) { pointerEnd(e, false); });
  canvas.addEventListener('pointercancel', function (e) { pointerEnd(e, true); });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && fsElement()) return; // Esc esce dal fullscreen, niente pausa
    if (e.key === 'm' || e.key === 'M') { toggleSound(); return; }
    if (screen === 'start') return;
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (screen === 'playing') pauseGame();
      else if (screen === 'paused') resumeGame();
      return;
    }
    if (screen !== 'playing' || !G || G.done) return;
    var k = e.key;
    if (k === 'r' || k === 'R') act('rot');
    else if (k === 'f' || k === 'F') act('flip');
    else if (k === 'h' || k === 'H') act('hint');
    else if (k === 'u' || k === 'U' || ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'Z'))) { e.preventDefault(); undo(); }
    else if (k === 'l' || k === 'L') {
      labels = !labels; store.set('labels', labels);
      announce(labels ? 'Piece labels on' : 'Piece labels off');
    } else if (k === 'n' || k === 'N') {
      var free = ORDER.map(function (key) { return G.pieces.filter(function (p) { return p.k === key; })[0]; })
        .filter(function (p) { return p && !p.locked; });
      if (!free.length) { announce('Every piece is placed by a hint'); return; }
      var i = free.indexOf(G.sel);
      G.sel = free[(i + (e.shiftKey ? free.length - 1 : 1)) % free.length];
      sfx.pick();
      announce(NAMES[G.sel.k] + ' selected — arrows nudge, R rotates, F flips');
      refresh();
    } else if (/^Arrow/.test(k)) {
      e.preventDefault();
      if (!G.sel) { announce('Pick a piece first — tap it, or press N'); return; }
      if (G.sel.locked) { announce(NAMES[G.sel.k] + ' was placed by a hint and stays put'); return; }
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
      pushHistory();
      G.sel.x = Math.round(G.sel.x) + d[0]; G.sel.y = Math.round(G.sel.y) + d[1];
      G.sel.home = false; clampPiece(G.sel); trySnap(G.sel); G.moves++;
      sfx.rotate();
      announce(NAMES[G.sel.k] + ' nudged — ' + analysis().pct + '% covered');
      save(); refresh(); check();
    }
  });

  // ── schermate ───────────────────────────────────────────────────
  function show(id, on) { $(id).classList.toggle('hidden', !on); }
  function setScreen(s) {
    screen = s;
    show('start', s === 'start');
    var inGame = s !== 'start';
    show('hud-mode', inGame); show('scoreboard', inGame); show('btn-pause', inGame); show('toolbar', inGame); show('keys-hint', s === 'playing');
    show('overlay', s === 'paused' || s === 'over');
  }
  function refreshStart() {
    for (var i = 0; i < 3; i++) $('pack-' + i).setAttribute('aria-pressed', i === pack ? 'true' : 'false');
    var idx = nextIdx(), solved = store.get('solved' + pack, []);
    $('btn-play').textContent = 'Play — ' + PACK_NAMES[pack] + ' ' + (idx + 1) + (solved.length >= 20 ? ' (again)' : '');
    var sv = store.get('save', null);
    var cont = $('btn-continue');
    if (sv && sv.pieces) {
      cont.classList.remove('hidden');
      cont.textContent = 'Continue — ' + PACK_NAMES[sv.pack] + ' ' + (sv.idx + 1) + ' · ' + fmtTime(sv.time || 0);
    } else cont.classList.add('hidden');
    var picker = $('picker'); picker.innerHTML = '';
    PACKS[pack].forEach(function (_, i) {
      var b = document.createElement('button');
      b.type = 'button';
      var done = solved.indexOf(i) >= 0;
      b.textContent = (i + 1) + (done ? ' ✓' : '');
      b.className = (done ? 'solved' : '') + (i === idx ? ' current' : '');
      b.setAttribute('aria-label', PACK_NAMES[pack] + ' puzzle ' + (i + 1) + (done ? ', solved' : ''));
      b.addEventListener('click', function () { startPuzzle(pack, i); });
      picker.appendChild(b);
    });
    $('picker-title').textContent = PACK_NAMES[pack] + ' puzzles · ' + solved.length + '/20 solved';
    var counts = [0, 1, 2].map(function (i) { return store.get('solved' + i, []).length; });
    var ebest = store.get('endlessBest', null);
    $('record').textContent = 'Solved ' + store.get('total', 0) + ' of 60 · Easy ' + counts[0] + '/20 · Medium ' + counts[1] + '/20 · Hard ' + counts[2] + '/20'
      + (ebest ? ' · ∞ best ' + ebest.score + ' (' + ebest.shapes + ' shapes)' : '');
    var esv = store.get('endlessSave', null), econt = $('btn-continue-endless');
    if (esv && esv.n) {
      econt.classList.remove('hidden');
      econt.textContent = 'Continue Endless — shape ' + esv.n + ' · score ' + (esv.score || 0);
    } else econt.classList.add('hidden');
    $('btn-endless').textContent = 'Endless ∞ — new run' + (ebest ? ' · best ' + ebest.score : '');
  }
  function nextSeed(e) { return (e.seed ^ 0x9e3779b9) + e.n * 2654435761 | 0; }
  function startEndless(n, seed, score, restore) {
    frozen = false;
    var sol = genEndless(seed, n);
    if (!sol) { announce('Could not carve a new silhouette — try again'); sfx.bad(); return; }
    loadShape(sol, null, -1, { n: n, seed: seed, score: score || 0 });
    if (restore && restore.pieces) {
      G.pieces = restore.pieces; G.moves = restore.moves || 0; G.time = restore.time || 0;
      G.hints = restore.hints || 0; G.hinted = restore.hinted || [];
      history = []; home(); pruneHinted();
    }
    store.set('played', store.get('played', 0) + 1);
    setScreen('playing');
    save(); refresh();
    announce('Endless shape ' + n + ' — score ' + G.endless.score + '. A fresh silhouette, carved just now.');
  }
  function continueEndless() {
    var sv = store.get('endlessSave', null);
    if (!sv || !sv.n) return;
    startEndless(sv.n, sv.seed, sv.score || 0, sv.pieces ? sv : null);
  }
  function startPuzzle(pk, idx) {
    pack = pk; store.set('pack', pack);
    frozen = false;
    load(idx);
    store.set('played', store.get('played', 0) + 1);
    setScreen('playing');
    save(); refresh();
    announce(PACK_NAMES[pack] + ' puzzle ' + (idx + 1) + (G.name ? ' — ' + G.name : '') + '. Drag the pieces into the silhouette.');
  }
  function continuePuzzle() {
    var sv = store.get('save', null);
    if (!sv || !sv.pieces) return;
    pack = sv.pack; store.set('pack', pack);
    frozen = false;
    load(sv.idx);
    G.pieces = sv.pieces; G.moves = sv.moves || 0; G.time = sv.time || 0;
    G.hints = sv.hints || 0; G.hinted = sv.hinted || [];
    history = []; home(); pruneHinted();
    setScreen('playing'); refresh();
    announce('Back to ' + PACK_NAMES[pack] + ' puzzle ' + (G.idx + 1) + ' — ' + analysis().pct + '% covered');
  }
  function pauseGame() {
    if (screen !== 'playing') return;
    save();
    setScreen('paused');
    $('ov-title').textContent = 'Paused';
    $('ov-name').textContent = G.endless ? '∞ Endless · Shape ' + G.endless.n : PACK_NAMES[pack] + ' · ' + (G.idx + 1) + '/20';
    $('ov-text').textContent = analysis().pct + '% of the silhouette is covered. The clock is stopped.'
      + (G.endless ? ' Run score so far: ' + G.endless.score + '.' : '');
    $('ov-stats').innerHTML = '';
    $('ov-primary').textContent = 'Resume';
    $('ov-secondary').textContent = 'Main menu';
    $('ov-primary').onclick = resumeGame;
    $('ov-secondary').onclick = toMenu;
    $('ov-primary').focus();
  }
  function resumeGame() { setScreen('playing'); refresh(); }
  function toMenu() { save(); refreshStart(); setScreen('start'); }
  function showWin(next, t, isBest) {
    setScreen('over');
    $('ov-title').textContent = PACK_NAMES[pack] + ' pack';
    $('ov-name').textContent = 'Puzzle ' + (G.idx + 1) + ' solved!';
    var solved = store.get('solved' + pack, []).length;
    $('ov-text').textContent = solved >= 20
      ? 'That completes the ' + PACK_NAMES[pack] + ' pack — all twenty silhouettes filled.'
      : 'The silhouette is filled exactly. ' + solved + ' of 20 ' + PACK_NAMES[pack] + ' puzzles solved.';
    $('ov-stats').innerHTML =
      '<div class="ov-stat"><b>' + fmtTime(t) + '</b><span>' + (isBest ? 'New best' : 'Time') + '</span></div>' +
      '<div class="ov-stat"><b>' + G.moves + '</b><span>Moves</span></div>' +
      '<div class="ov-stat"><b>' + G.hints + '</b><span>Hints</span></div>' +
      '<div class="ov-stat"><b>' + solved + '/20</b><span>Solved</span></div>';
    if (next !== null) {
      $('ov-primary').textContent = 'Next puzzle';
      $('ov-primary').onclick = function () { startPuzzle(pack, next); };
    } else if (pack < 2) {
      $('ov-primary').textContent = 'Play ' + PACK_NAMES[pack + 1];
      $('ov-primary').onclick = function () { pack++; store.set('pack', pack); startPuzzle(pack, nextIdx()); };
    } else {
      $('ov-primary').textContent = 'Play again';
      $('ov-primary').onclick = function () { startPuzzle(pack, G.idx); };
    }
    $('ov-secondary').textContent = 'Main menu';
    $('ov-secondary').onclick = toMenu;
    $('ov-primary').focus();
  }
  function showWinEndless(isBest) {
    var e = G.endless;
    setScreen('over');
    $('ov-title').textContent = '∞ Endless';
    $('ov-name').textContent = 'Shape ' + e.n + ' solved!';
    $('ov-text').textContent = 'The silhouette is filled exactly. The next one is already carved — longer arms, sharper points.';
    $('ov-stats').innerHTML =
      '<div class="ov-stat"><b>+' + e.pts + '</b><span>Points</span></div>' +
      '<div class="ov-stat"><b>' + e.score + '</b><span>' + (isBest ? 'New best' : 'Score') + '</span></div>' +
      '<div class="ov-stat"><b>' + fmtTime(G.time) + '</b><span>Time</span></div>' +
      '<div class="ov-stat"><b>' + G.moves + '</b><span>Moves</span></div>';
    $('ov-primary').textContent = 'Next shape ∞';
    $('ov-primary').onclick = function () { startEndless(e.n + 1, nextSeed(e), e.score, null); };
    $('ov-secondary').textContent = 'Main menu';
    $('ov-secondary').onclick = toMenu;
    $('ov-primary').focus();
  }
  function toggleSound() {
    muted = !muted; store.set('muted', muted);
    var b = $('btn-sound');
    b.setAttribute('aria-pressed', muted ? 'false' : 'true');
    b.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
    if (!muted) sfx.pick();
    announce(muted ? 'Sound off' : 'Sound on');
  }

  // ── fullscreen: pulsante rosso dentro il gioco, anche in menu ──
  // Safari iPhone non ha il fullscreen degli elementi: pulsante nascosto.
  // Se la richiesta viene rifiutata (iframe senza allowfullscreen) si nasconde.
  var btnFs = $('btn-fullscreen');
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsSupported() {
    var el = document.documentElement;
    return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
              (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  function syncFs() { btnFs.setAttribute('aria-label', fsElement() ? 'Exit fullscreen' : 'Enter fullscreen'); }
  if (!fsSupported()) btnFs.classList.add('hidden');
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  btnFs.addEventListener('click', function () {
    try {
      var pr;
      if (fsElement()) pr = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();
      else {
        var el = document.documentElement;
        pr = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen();
      }
      if (pr && pr.catch) pr.catch(function () { btnFs.classList.add('hidden'); });
    } catch (err) { btnFs.classList.add('hidden'); }
  });

  // ── pulsanti ────────────────────────────────────────────────────
  [0, 1, 2].forEach(function (i) {
    $('pack-' + i).addEventListener('click', function () { pack = i; store.set('pack', pack); refreshStart(); });
  });
  $('btn-play').addEventListener('click', function () { startPuzzle(pack, nextIdx()); });
  $('btn-continue').addEventListener('click', continuePuzzle);
  $('btn-endless').addEventListener('click', function () { startEndless(1, (Math.random() * 2147483647) | 0, 0, null); });
  $('btn-continue-endless').addEventListener('click', continueEndless);
  $('btn-pause').addEventListener('click', function () { if (screen === 'playing') pauseGame(); else if (screen === 'paused') resumeGame(); });
  $('btn-sound').addEventListener('click', toggleSound);
  $('btn-rotate').addEventListener('click', function () { act('rot'); });
  $('btn-flip').addEventListener('click', function () { act('flip'); });
  $('btn-hint').addEventListener('click', function () { act('hint'); });
  $('btn-undo').addEventListener('click', undo);
  $('btn-reset').addEventListener('click', function () { act('reset'); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && screen === 'playing') { save(); pauseGame(); }
  });
  window.addEventListener('resize', resize);
  window.addEventListener('pewplay-theme', function () { /* il disegno segue data-theme */ });

  // ── ciclo ───────────────────────────────────────────────────────
  var last = performance.now(), shownSec = -1;
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (screen === 'playing' && G && !G.done && !frozen) {
      G.time += dt;
      var sec = Math.floor(G.time);
      if (sec !== shownSec) { shownSec = sec; $('sb-time').textContent = fmtTime(G.time); }
    }
    if (G) G.flash = Math.max(0, G.flash - dt * 0.7);
    particles = particles.filter(function (pt) {
      pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 420 * dt;
      return pt.life > 0;
    });
    draw();
    requestAnimationFrame(frame);
  }

  // ── scene per screenshot / prove ───────────────────────────────
  function arrange(n) {
    var conf = [null, [0, 0, 3], [1, 3, 4], [2, 0, 6]][n];
    if (!conf) return;
    pack = conf[0];
    load(conf[1]);
    frozen = true;
    G.sol.slice(0, conf[2]).forEach(function (s) {
      var p = G.pieces.filter(function (q) { return q.k === s.k; })[0];
      p.fl = s.fl; p.r = s.r; p.x = s.x; p.y = s.y; p.snapped = true; p.home = false;
    });
    if (n === 2) {
      var s = G.sol[conf[2]], p = G.pieces.filter(function (q) { return q.k === s.k; })[0];
      p.fl = s.fl; p.r = (s.r + 1) % 4; p.x = s.x + 0.6; p.y = s.y - 0.9; p.home = false; p.snapped = false;
      G.sel = p;
    }
    G.moves = [0, 9, 17, 26][n]; G.time = [0, 48, 132, 301][n];
    clearTimeout(msgTimer); $('msg').classList.add('hidden');
    setScreen('playing'); refresh();
  }

  // ── avvio ───────────────────────────────────────────────────────
  resize();
  load(nextIdx());
  if (muted) { $('btn-sound').setAttribute('aria-pressed', 'false'); $('btn-sound').setAttribute('aria-label', 'Sound off'); }
  refreshStart();
  setScreen('start');
  requestAnimationFrame(frame);

  window.__tangram = {
    arrange: arrange,
    snapshot: function () {
      var a = G ? analysis() : null;
      return {
        screen: screen, pack: pack, idx: G ? G.idx : null, moves: G ? G.moves : 0,
        time: G ? Math.round(G.time * 10) / 10 : 0, hints: G ? G.hints : 0,
        done: G ? G.done : false, pct: a ? a.pct : 0, covered: a ? a.covered : 0,
        problem: a ? Object.keys(a.problem) : [], sel: G && G.sel ? G.sel.k : null,
        history: history.length,
        pieces: G ? G.pieces.map(function (p) { return { k: p.k, x: p.x, y: p.y, r: p.r, fl: p.fl, snapped: p.snapped, locked: p.locked, home: p.home }; }) : [],
        geo: { u: geo.u, ox: geo.ox, oy: geo.oy, land: geo.land, trayX: geo.trayX, trayY: geo.trayY },
        tw: G ? G.tw : 0, th: G ? G.th : 0,
        endless: G && G.endless ? { n: G.endless.n, seed: G.endless.seed, score: G.endless.score } : null
      };
    },
    genEndless: function (seed, n) { return genEndless(seed, n); },
    piecePx: function (k) {
      var p = G.pieces.filter(function (q) { return q.k === k; })[0];
      var c = centroid(polyOf(p)), s = toPx(c[0], c[1]);
      return { x: s.x, y: s.y };
    },
    solPx: function (i) {
      var s = G.sol[i];
      var c = centroid(shape(s.k, s.fl, s.r).map(function (q) { return [q[0] + s.x, q[1] + s.y]; }));
      var px = toPx(c[0], c[1]);
      return { x: px.x, y: px.y, k: s.k, r: s.r, fl: s.fl };
    }
  };
})();
