// ================================================================
//  TANGRAM — PewPlay
//  @bg #2a2018
//  @accent #d9a441
//  @files art.js levels.js
//  Il rompicapo cinese dei sette pezzi: con due triangoli grandi, uno
//  medio, due piccoli, un quadrato e un parallelogramma si riempie la
//  sagoma. Pezzi in legni diversi, sagoma a inchiostro su cartoncino.
//  Il controllo è esatto: la figura è divisa in quarti di cella.
// ================================================================
(function () {
  'use strict';
  const { clamp, sfx, store, lerp } = PP;
  const A = PP.art;
  const GAME_ID = 'tangram';
  const PACKS = window.TANGRAMS, PACK_NAMES = ['Easy', 'Medium', 'Hard'];
  const BASE = { T1: [[0, 0], [4, 0], [2, 2]], T2: [[0, 0], [4, 0], [2, 2]], M: [[0, 0], [2, 0], [0, 2]], S1: [[0, 0], [2, 0], [1, 1]], S2: [[0, 0], [2, 0], [1, 1]], Q: [[1, 0], [2, 1], [1, 2], [0, 1]], P: [[0, 0], [2, 0], [3, 1], [1, 1]] };
  const WOOD = { T1: '#b8743a', T2: '#7a4a2a', M: '#c89a5a', S1: '#9a5a32', S2: '#d8b07a', Q: '#5a3420', P: '#a8683a' };
  const TRAY = { T1: [0, 0], T2: [4.6, 0], M: [0, 2.6], Q: [2.5, 2.6], P: [5, 3.1], S1: [0, 5.2], S2: [2.6, 5.2] };

  let pack = 0, frozen = false;
  let G = null, geo = {}, drag = null;

  function shape(k, fl, r) {
    let pts = BASE[k].map(([x, y]) => [fl ? -x : x, y]);
    for (let i = 0; i < r; i++) pts = pts.map(([x, y]) => [-y, x]);
    const mx = Math.min(...pts.map(p => p[0])), my = Math.min(...pts.map(p => p[1]));
    return pts.map(([x, y]) => [x - mx, y - my]);
  }
  function inPoly(x, y, P) { let ins = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [x1, y1] = P[i], [x2, y2] = P[j]; if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) ins = !ins; } return ins; }
  const QC = [[0.5, 0.17], [0.83, 0.5], [0.5, 0.83], [0.17, 0.5]];
  function quarters(P, out) { const xs = P.map(p => p[0]), ys = P.map(p => p[1]); for (let x = Math.floor(Math.min(...xs)); x < Math.max(...xs); x++) for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++) for (let q = 0; q < 4; q++) if (inPoly(x + QC[q][0], y + QC[q][1], P)) out.add(`${x},${y},${q}`); return out; }

  function load(idx) {
    const L = PACKS[pack][idx];
    let polys = L.sol.map(([k, fl, r, dx, dy]) => shape(k, fl, r).map(([x, y]) => [x + dx, y + dy]));
    const mx = Math.min(...polys.flat().map(p => p[0])), my = Math.min(...polys.flat().map(p => p[1]));
    polys = polys.map(P => P.map(([x, y]) => [x - mx, y - my]));
    const tw = Math.max(...polys.flat().map(p => p[0])), th = Math.max(...polys.flat().map(p => p[1]));
    const target = new Set(); polys.forEach(P => quarters(P, target));
    const pieces = Object.keys(BASE).map(k => ({ k, fl: 0, r: 0, x: 0, y: 0, home: true, snapped: false }));
    G = { idx, polys, tw, th, target, pieces, moves: 0, time: 0, hints: 0, hinted: [], done: false, sol: L.sol.map(([k, fl, r, dx, dy]) => ({ k, fl, r, x: dx - mx, y: dy - my })), name: L.name, flash: 0 };
    layout(); home();
  }
  function home() { for (const p of G.pieces) if (p.home) { const [tx, ty] = TRAY[p.k]; p.x = geo.trayX + tx; p.y = geo.trayY + ty; } }
  function prep() { const solved = store.get(`solved${pack}`, []); let i = 0; while (i < PACKS[pack].length - 1 && solved.includes(i)) i++; load(store.get(`cur${pack}`, i)); }
  function start() { prep(); store.set('played', store.get('played', 0) + 1); }

  // ── LAYOUT (tutto in unità di griglia relative all'origine della sagoma) ──
  function layout() {
    const W = PP.W, H = PP.H, land = W > H;
    const bw = G.tw + 1.5, bh = G.th + 1.5, trw = 8.6, trh = 6.8;
    const u = land ? Math.min((W - 40) / (bw + trw + 1), (H - 90) / Math.max(bh, trh)) : Math.min((W - 24) / Math.max(bw, trw), (H - 100) / (bh + trh + 0.6));
    const totalW = land ? (bw + trw + 1) * u : Math.max(bw, trw) * u;
    const ox = land ? (W - totalW) / 2 + 0.75 * u : (W - G.tw * u) / 2, oy = land ? 70 + (H - 80 - bh * u) / 2 + 0.75 * u : 74 + 0.75 * u;
    geo = { W, H, land, u, ox, oy, trayX: land ? G.tw + 1.6 : (Math.max(bw, trw) - trw) / 2 - (ox - (W - Math.max(bw, trw) * u) / 2) / u, trayY: land ? (G.th - trh) / 2 : G.th + 1.4 };
    if (!land) geo.trayX = ((W - trw * u) / 2 - ox) / u + 0.2;
  }
  const toPx = (x, y) => ({ x: geo.ox + x * geo.u, y: geo.oy + y * geo.u });

  // ── LOGICA ──────────────────────────────────────
  function polyOf(p) { return shape(p.k, p.fl, p.r).map(([x, y]) => [x + p.x, y + p.y]); }
  function trySnap(p) {
    const rx = Math.round(p.x), ry = Math.round(p.y);
    const P = shape(p.k, p.fl, p.r), w = Math.max(...P.map(q => q[0])), h = Math.max(...P.map(q => q[1]));
    if (rx >= -1 && ry >= -1 && rx + w <= G.tw + 1 && ry + h <= G.th + 1) { p.x = rx; p.y = ry; p.snapped = true; } else p.snapped = false;
  }
  function check() {
    if (G.pieces.some(p => !p.snapped)) return;
    const S = new Set(); let overlap = false;
    for (const p of G.pieces) { const before = S.size, q = quarters(polyOf(p), new Set()); q.forEach(v => S.add(v)); if (S.size - before !== q.size) overlap = true; }
    if (overlap || S.size !== G.target.size) return;
    for (const v of G.target) if (!S.has(v)) return;
    win();
  }
  function win() {
    G.done = true; G.flash = 1; sfx.win();
    PP.burst(PP.W / 2, PP.H / 2, ['#d9a441', '#fff3d0', '#b8743a'], 50, 320, 4, 1.2, 300);
    const solved = store.get(`solved${pack}`, []); if (!solved.includes(G.idx)) { solved.push(G.idx); store.set(`solved${pack}`, solved); store.set('total', store.get('total', 0) + 1); }
    const next = G.idx + 1 < PACKS[pack].length ? G.idx + 1 : null; if (next !== null) store.set(`cur${pack}`, next);
    PP.game.overDelay = 1300;
    const t = Math.round(G.time);
    PP.result({ title: `Puzzle ${G.idx + 1} solved!`, score: `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, label: `${PACK_NAMES[pack]} pack`, record: false,
      stats: [{ label: 'Moves', value: G.moves }, { label: 'Hints', value: G.hints }, { label: 'Solved', value: `${store.get(`solved${pack}`, []).length}/${PACKS[pack].length}` }],
      buttons: next !== null ? [{ label: 'Next puzzle', onClick: () => { PP.hideMenu(); PP.state = 'playing'; load(next); } }] : [] });
  }
  function hint() {
    const left = G.sol.filter((s, i) => !G.hinted.includes(i)); if (!left.length) return;
    // il pezzo suggerito viene messo al suo posto
    const i = G.sol.indexOf(left[0]), s = G.sol[i]; G.hinted.push(i); G.hints++;
    const p = G.pieces.find(p => p.k === s.k && !p.locked) || G.pieces.find(p => p.k[0] === s.k[0] && !p.locked);
    Object.assign(p, { fl: s.fl, r: s.r, x: s.x, y: s.y, snapped: true, home: false, locked: true });
    sfx.tone(700, 0.1, 'triangle', 0.08); check();
  }
  function update(dt) { if (!G) return; G.flash = Math.max(0, G.flash - dt); if (!frozen && !G.done) G.time += dt; }

  // ── DISEGNO ─────────────────────────────────────
  function pathOf(ctx, P) { ctx.beginPath(); P.forEach(([x, y], i) => { const q = toPx(x, y); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.closePath(); }
  function drawPiece(ctx, p, lifted) {
    const P = polyOf(p), col = WOOD[p.k];
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = lifted ? 18 : 5; ctx.shadowOffsetY = lifted ? 10 : 3;
    pathOf(ctx, P); ctx.fillStyle = col; ctx.fill(); ctx.restore();
    ctx.save(); pathOf(ctx, P); ctx.clip();
    ctx.fillStyle = A.pat(ctx, 'wood', { color: col, scale: 0.5, rings: 0.2, warp: 0.5, seed: p.k.charCodeAt(0) + p.k.length * 7 }); ctx.fill();
    const c = toPx(p.x, p.y), g = ctx.createLinearGradient(c.x, c.y, c.x + geo.u * 3, c.y + geo.u * 3); g.addColorStop(0, 'rgba(255,240,210,.22)'); g.addColorStop(1, 'rgba(0,0,0,.18)'); ctx.fillStyle = g; ctx.fill();
    ctx.restore();
    // smusso
    ctx.save(); pathOf(ctx, P); ctx.clip(); ctx.lineWidth = Math.max(2, geo.u * 0.07); ctx.strokeStyle = 'rgba(255,230,190,.35)'; ctx.translate(1, 1); pathOf(ctx, P); ctx.stroke(); ctx.translate(-2, -2); ctx.strokeStyle = 'rgba(40,20,5,.45)'; pathOf(ctx, P); ctx.stroke(); ctx.restore();
    if (p.locked) { const cx = P.reduce((s, q) => s + q[0], 0) / P.length, cy = P.reduce((s, q) => s + q[1], 0) / P.length, q = toPx(cx, cy); ctx.fillStyle = 'rgba(255,240,200,.5)'; ctx.beginPath(); ctx.arc(q.x, q.y, geo.u * 0.08, 0, 7); ctx.fill(); }
  }
  function draw(ctx, W, H) {
    if (!G) prep();
    layout(); if (!drag) home();
    ctx.fillStyle = '#2a2018'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = A.pat(ctx, 'wood', { color: '#4a3424', scale: 1.2, rings: 0.3 }); ctx.fillRect(0, 0, W, H);
    A.vignette(ctx, W, H, 0.55);
    // cartoncino con la sagoma a inchiostro
    const u = geo.u, a = toPx(-0.75, -0.75);
    ctx.save(); ctx.translate(a.x + (G.tw + 1.5) * u / 2, a.y + (G.th + 1.5) * u / 2); ctx.rotate(-0.012);
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6; ctx.fillStyle = '#efe4c8'; ctx.fillRect(-(G.tw + 1.5) * u / 2, -(G.th + 1.5) * u / 2, (G.tw + 1.5) * u, (G.th + 1.5) * u); ctx.shadowColor = 'transparent';
    ctx.fillStyle = A.pat(ctx, 'paper', { color: '#eadcbc', scale: 0.7 }); ctx.fillRect(-(G.tw + 1.5) * u / 2, -(G.th + 1.5) * u / 2, (G.tw + 1.5) * u, (G.th + 1.5) * u);
    ctx.restore();
    ctx.fillStyle = G.flash > 0 ? `rgba(217,164,65,${0.6 + G.flash * 0.4})` : '#2a2420';
    for (const P of G.polys) { pathOf(ctx, P); ctx.fill(); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.2; ctx.stroke(); }
    // pezzi: quelli fermi, poi quello trascinato
    for (const p of G.pieces) if (!drag || drag.p !== p) drawPiece(ctx, p, false);
    if (drag) drawPiece(ctx, drag.p, true);
    // intestazione e pulsanti
    const t = Math.floor(G.time);
    PP.text(`${PACK_NAMES[pack]} · ${G.idx + 1}/${PACKS[pack].length}`, 14, 26, 15, '#ffe8c0', 'left', 900);
    PP.text(`${G.name ? G.name + ' · ' : ''}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 14, 44, 11, 'rgba(255,240,210,.65)', 'left', 750);
    const bw = geo.land ? 92 : Math.min(92, (W - 28 - 24) / 4), bx = geo.land ? W / 2 - bw * 1.5 - 8 : 14, by = geo.land ? 10 : H - 50;
    G.btns = [['↻ Rotate', 'rot'], ['⇋ Flip', 'flip'], ['Hint', 'hint']].map(([l, a2], i) => ({ ...A.button(ctx, bx + i * (bw + 8), by, bw, 36, l, { size: 12, disabled: (a2 !== 'hint' && !G.sel) || (a2 === 'hint' && G.hinted.length >= 7) }), a: a2 }));
    if (!geo.land) G.btns.push({ ...A.button(ctx, bx + 3 * (bw + 8), by, bw, 36, 'Reset', { size: 12 }), a: 'reset' }); else G.btns.push({ ...A.button(ctx, bx + 3 * (bw + 8), by, bw, 36, 'Reset', { size: 12 }), a: 'reset' });
    if (G.sel) { ctx.strokeStyle = 'rgba(255,230,160,.9)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); pathOf(ctx, polyOf(G.sel)); ctx.stroke(); ctx.setLineDash([]); }
    if (G.moves === 0 && G.idx === 0 && !frozen) PP.text('Drag the pieces into the shape · tap a piece to rotate it', W / 2, H - (geo.land ? 16 : 64), 13, '#ffe8c0', 'center', 800);
    PP.drawFx();
  }

  // ── INPUT ───────────────────────────────────────
  const toU = p => ({ x: (p.x - geo.ox) / geo.u, y: (p.y - geo.oy) / geo.u });
  function pieceAt(p) { const q = toU(p); for (let i = G.pieces.length - 1; i >= 0; i--) { const pc = G.pieces[i]; if (!pc.locked && inPoly(q.x, q.y, polyOf(pc))) return pc; } return null; }
  function act(a) {
    const p = G.sel;
    if (a === 'hint') return hint();
    if (a === 'reset') { G.pieces.forEach(p2 => { if (!p2.locked) Object.assign(p2, { home: true, snapped: false, r: 0, fl: 0 }); }); G.sel = null; return; }
    if (!p) return;
    rotateAbout(p, a === 'rot' ? 1 : 0, a === 'flip');
  }
  function rotateAbout(p, dr, flip) {
    const P0 = polyOf(p), cx0 = P0.reduce((s, q) => s + q[0], 0) / P0.length, cy0 = P0.reduce((s, q) => s + q[1], 0) / P0.length;
    if (flip) p.fl ^= 1; p.r = (p.r + dr) % 4;
    const P1 = shape(p.k, p.fl, p.r), cx1 = P1.reduce((s, q) => s + q[0], 0) / P1.length, cy1 = P1.reduce((s, q) => s + q[1], 0) / P1.length;
    p.x = cx0 - cx1; p.y = cy0 - cy1; p.home = false; trySnap(p); G.moves++; sfx.tone(520, 0.04, 'triangle', 0.06); check();
  }
  function pointerDown(p) {
    if (!G || G.done || frozen) return;
    for (const b of G.btns || []) if (A.hit(p, b)) return act(b.a);
    const pc = pieceAt(p); if (!pc) { G.sel = null; return; }
    const q = toU(p); drag = { p: pc, ox: q.x - pc.x, oy: q.y - pc.y, sx: p.x, sy: p.y, moved: false };
    G.pieces.splice(G.pieces.indexOf(pc), 1); G.pieces.push(pc); G.sel = pc;
  }
  function pointerMove(p) {
    if (!drag) return;
    if (Math.hypot(p.x - drag.sx, p.y - drag.sy) > 6) drag.moved = true;
    if (!drag.moved) return;
    const q = toU(p); drag.p.x = q.x - drag.ox; drag.p.y = q.y - drag.oy; drag.p.home = false; drag.p.snapped = false;
  }
  function pointerUp() {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved) { rotateAbout(d.p, 1, false); return; }
    trySnap(d.p); G.moves++;
    if (d.p.snapped) sfx.noise(0.04, 0.08, 1400); else sfx.noise(0.03, 0.03, 700);
    check();
  }
  function keyDown(code) {
    if (!G) return;
    if (code === 'KeyR') act('rot'); if (code === 'KeyF') act('flip'); if (code === 'KeyH') act('hint');
    if (G.sel && /^Arrow/.test(code)) { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code]; G.sel.x = Math.round(G.sel.x) + d[0]; G.sel.y = Math.round(G.sel.y) + d[1]; G.sel.home = false; trySnap(G.sel); G.moves++; check(); }
  }

  function demo(n) {
    pack = n - 1; start(); frozen = true; load([0, 3, 0, 5][n]);
    const placed = [0, 3, 5, 6][n];
    G.sol.slice(0, placed).forEach((s, i) => { const p = G.pieces.find(p => p.k === s.k); Object.assign(p, { fl: s.fl, r: s.r, x: s.x, y: s.y, snapped: true, home: false }); });
    if (n === 2) { const s = G.sol[placed], p = G.pieces.find(p => p.k === s.k); Object.assign(p, { fl: s.fl, r: (s.r + 1) % 4, x: s.x + 0.6, y: s.y - 0.9, home: false }); G.sel = p; }
    G.time = [0, 48, 132, 301][n];
  }
  function icon(c, S) {
    c.fillStyle = '#efe4c8'; c.fillRect(0, 0, S, S);
    const g2 = geo; geo = { ox: S * 0.1, oy: S * 0.1, u: S * 0.2 };
    const sq = [['T1', 0, 0, 0, 0], ['T2', 0, 3, 0, 0], ['S1', 0, 1, 3, 0], ['Q', 0, 0, 2, 1], ['S2', 0, 2, 1, 2], ['P', 1, 0, 0, 3], ['M', 0, 2, 2, 2]];
    sq.forEach(([k, fl, r, x, y]) => drawPiece(c, { k, fl, r, x, y }, false));
    geo = g2;
  }

  PP.run({
    id: GAME_ID,
    title: 'Tangram',
    intro: 'Seven wooden pieces, one silhouette. Fill the shape exactly, with no overlaps.\nDrag to move, tap to rotate, and flip the parallelogram when needed.',
    stats: () => [{ label: 'Solved', value: store.get('total', 0), hi: true }, { label: PACK_NAMES[pack], value: `${store.get(`solved${pack}`, []).length}/${PACKS[pack].length}` }],
    choices: () => [{ label: 'Pack', style: 'cards', value: pack, onChange: i => { pack = i; PP.showMain(); }, options: [{ label: 'Easy', desc: 'Compact shapes to learn the pieces', badge: `${store.get('solved0', []).length}/20` }, { label: 'Medium', desc: 'Figures with arms and points', badge: `${store.get('solved1', []).length}/20` }, { label: 'Hard', desc: 'Spread-out shapes and the classic square', badge: `${store.get('solved2', []).length}/20` }] }],
    playLabel: 'Play',
    pauseText: () => `${PACK_NAMES[pack]} puzzle ${G.idx + 1}`,
    init() { pack = store.get('pack', 0); },
    start() { frozen = false; store.set('pack', pack); start(); },
    update, draw, pointerDown, pointerMove, pointerUp, keyDown, demo, icon,
  });
})();
