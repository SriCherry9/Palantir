/* Specimen illustrations: translucent x-ray micro-organisms. Sage and coral films that darken where they overlap,
   dense cores, and fine measurement lines. Everything is drawn in code, so it stays sharp at any size. */
(function () {
  "use strict";
  const INKS = { sage: "0,160,220", green: "29,95,158", deep: "20,20,24", coral: "238,61,139", blush: "255,212,0", line: "20,20,24" };
  const ink = (k, a) => `rgba(${INKS[k]},${a})`;
  const rng = s => { s = (Math.abs(Math.round(s)) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
  const TAU = Math.PI * 2;
  const at = (p, t) => { const u = 1 - t; return [u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0], u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1]]; };

  /* a tapered, faintly knotted stem: one film plus a darker rim, like tissue on a light table */
  function stem(g, p, w0, w1, col, a, R) {
    const L = [], Rr = [], n = 34, ph = R() * 9;
    for (let i = 0; i <= n; i++) {
      const t = i / n, c = at(p, t), d = at(p, Math.min(1, t + .01)), b = at(p, Math.max(0, t - .01));
      const dx = d[0] - b[0], dy = d[1] - b[1], m = Math.hypot(dx, dy) || 1, nx = -dy / m, ny = dx / m;
      const w = (w0 + (w1 - w0) * t) * (1 + .13 * Math.sin(t * 17 + ph) + .08 * Math.sin(t * 41 + ph)) / 2;
      L.push([c[0] + nx * w, c[1] + ny * w]); Rr.push([c[0] - nx * w, c[1] - ny * w]);
    }
    g.beginPath(); L.forEach(q => g.lineTo(q[0], q[1])); Rr.reverse().forEach(q => g.lineTo(q[0], q[1])); g.closePath();
    g.fillStyle = ink(col, a); g.fill(); g.strokeStyle = ink(col, a * .8); g.lineWidth = .8; g.stroke();
  }
  function petal(g, x, y, ang, len, wid, col, a, curl) {
    g.save(); g.translate(x, y); g.rotate(ang);
    const fill = g.createLinearGradient(0, 0, len, 0); fill.addColorStop(0, ink(col, a * 1.25)); fill.addColorStop(.65, ink(col, a * .8)); fill.addColorStop(1, ink(col, a * .35));
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(len * .3, -wid * .35 + curl, len * .62, -wid + curl, len * .92, -wid * .38 + curl);
    g.quadraticCurveTo(len * 1.08, curl, len * .9, wid * .34 + curl);
    g.bezierCurveTo(len * .6, wid * .85 + curl, len * .3, wid * .25, 0, 0);
    g.fillStyle = fill; g.fill(); g.strokeStyle = ink(col, a * .55); g.lineWidth = .7; g.stroke();
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * .45, curl * .4, len * .82, curl); g.strokeStyle = ink(col, a * .5); g.stroke();
    g.restore();
  }
  /* a branching coral sprig */
  function sprig(g, x, y, ang, len, w, col, a, R, depth) {
    const bend = (R() - .5) * .8, ex = x + Math.cos(ang + bend * .5) * len, ey = y + Math.sin(ang + bend * .5) * len;
    stem(g, [[x, y], [x + Math.cos(ang) * len * .35, y + Math.sin(ang) * len * .35], [x + Math.cos(ang + bend) * len * .7, y + Math.sin(ang + bend) * len * .7], [ex, ey]], w, w * .68, col, a, R);
    if (depth <= 0) { g.beginPath(); g.arc(ex, ey, w * .5, 0, TAU); g.fillStyle = ink(col, a); g.fill(); return; }
    sprig(g, ex, ey, ang + bend * .5 - .35 - R() * .45, len * (.68 + R() * .16), w * .68, col, a, R, depth - 1);
    sprig(g, ex, ey, ang + bend * .5 + .3 + R() * .45, len * (.62 + R() * .2), w * .68, col, a, R, depth - 1);
  }
  function cross(g, x, y, s, turn) { g.save(); g.translate(x, y); g.rotate(turn || 0); g.strokeStyle = ink("line", .75); g.lineWidth = .8; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.moveTo(0, -s); g.lineTo(0, s); g.stroke(); g.restore(); }
  function leader(g, a, b) { g.strokeStyle = ink("line", .6); g.lineWidth = .7; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); cross(g, b[0], b[1], 4, Math.PI / 4); g.beginPath(); g.arc(a[0], a[1], 1.6, 0, TAU); g.fillStyle = ink("line", .8); g.fill(); }

  const surface = (w, h, d) => { const c = document.createElement("canvas"); c.width = Math.ceil(w * d); c.height = Math.ceil(h * d); const g = c.getContext("2d"); g.scale(d, d); g.lineCap = g.lineJoin = "round"; g.globalCompositeOperation = "multiply"; return [c, g]; };
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);

  /* ---------- the micro-organisms: each drawn centred, "up" is -y, roughly within 1.4r ----------
     Fine print linework: one dark ink for every edge, a second ink as halftone dots that gather away from the light
     (upper left), and a third for nuclei. A hairline of the second ink sits slightly out of register behind each edge. */
  const WAYS = [
    { line: "#1d5f9e", tone: "#00a0dc", wash: "#e3f5fc", accent: "#ee3d8b", ghost: "#ffd400" },
    { line: "#a81f66", tone: "#ee3d8b", wash: "#fdebf3", accent: "#00a0dc", ghost: "#86d0ee" },
    { line: "#1d5f9e", tone: "#f0a800", wash: "#fff6c9", accent: "#ee3d8b", ghost: "#ffd400" }
  ];
  let W = WAYS[0], LW = 1, LIT = .18;   /* the current creature's inks and hairline width */
  const inkOf = k => k === "coral" ? W.accent : k === "sage" ? W.tone : W.line;
  const ring = (rx, ry, wob, n, ph, cx, cy) => Array.from({ length: 65 }, (_, i) => { const t = i / 64 * TAU, q = 1 + (wob || 0) * Math.sin(t * (n || 5) + (ph || 0)) + (wob || 0) * .5 * Math.sin(t * ((n || 5) + 3)); return [(cx || 0) + Math.cos(t) * rx * q, (cy || 0) + Math.sin(t) * ry * q]; });
  const trace = (g, pts) => { g.beginPath(); pts.forEach(p => g.lineTo(p[0], p[1])); g.closePath(); };
  /* light from the upper left: a ramp from paper to ink, which the pixel pass turns into an ordered dither */
  function shade(g, x0, y0, x1, y1, paper, col) {
    const f = g.createLinearGradient(x0, y0, x1, y1); f.addColorStop(LIT, paper); f.addColorStop(1, col); g.fillStyle = f; g.fill();
  }
  function edge(g, draw, width, col) {
    g.save(); g.translate(LW * 1.3, LW * 1.1); draw(); g.strokeStyle = W.ghost; g.lineWidth = width * .8; g.stroke(); g.restore();
    draw(); g.strokeStyle = col || W.line; g.lineWidth = width; g.stroke();
  }
  function film(g, pts, col, a) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const small = Math.max(x1 - x0, y1 - y0) < LW * 13, accent = col === "coral";
    edge(g, () => trace(g, pts), LW * (small ? .8 : 1.15), accent && small ? W.accent : W.line);
    trace(g, pts); if (accent && small) { g.fillStyle = W.accent; g.fill(); } else shade(g, x0, y0, x1, y1, "#ffffff", accent ? W.accent : W.tone);
    trace(g, pts); g.strokeStyle = W.line; g.lineWidth = LW * (small ? .8 : 1.15); g.stroke();
  }
  /* a nucleus or dense body: solid third ink, dark rim, one highlight */
  function core(g, x, y, r) {
    const q = r * .72; g.beginPath(); g.arc(x, y, q, 0, TAU); g.fillStyle = W.accent; g.fill(); shade(g, x - q * .3, y - q * .3, x + q, y + q, W.accent, W.line); g.strokeStyle = W.line; g.lineWidth = LW * .9; g.stroke();
    if (q > LW * 2.5) { g.beginPath(); g.arc(x - q * .34, y - q * .36, q * .2, 0, TAU); g.fillStyle = "#ffffff"; g.fill(); }
  }
  function dot(g, x, y, r, col) { g.fillStyle = inkOf(col); g.beginPath(); g.arc(x, y, Math.max(LW * .65, r * .8), 0, TAU); g.fill(); }
  function line(g, a, b, c, col, al, w) { g.strokeStyle = col === "coral" ? W.accent : W.line; g.lineWidth = Math.max(LW * .9, (w || 0) > 1 ? w * LW * .75 : 0); g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(b[0], b[1], c[0], c[1]); g.stroke(); }
  /* short curved hairs around an outline */
  function hairs(g, pts, len, col, a, R) { for (let i = 0; i < pts.length - 1; i += 2) for (let k = 0; k < 1; k++) { const p = pts[i], q = pts[i + 1], t = .5, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, m = Math.hypot(x, y) || 1, l = len * (.7 + R() * .5); line(g, [x, y], [x + x / m * l * .75 + l * .2, y + y / m * l * .75], [x + x / m * l, y + y / m * l + l * .35], col, .3); } }
  /* a round-ended rod or limb along a curve: edge, pale body, shaded flank, highlight */
  function tube(g, p, w, col) {
    const path = () => { g.beginPath(); g.moveTo(p[0][0], p[0][1]); g.bezierCurveTo(p[1][0], p[1][1], p[2][0], p[2][1], p[3][0], p[3][1]); };
    const paint = (lw, c, dx, dy) => { g.save(); g.translate(dx || 0, dy || 0); path(); g.strokeStyle = c; g.lineWidth = lw; g.stroke(); g.restore(); };
    const accent = col === "coral", inner = Math.max(LW, w - LW * 2);
    paint(w, W.ghost, LW * 1.3, LW * 1.1); paint(w, W.line); paint(inner, accent ? "#ffffff" : W.wash);
    paint(inner * .5, accent ? W.accent : W.tone, inner * .2, inner * .2);
    if (inner > LW * 3) { g.setLineDash([0, LW * 2.6]); paint(LW * 1.2, accent ? W.accent : W.tone, -inner * .04, -inner * .04); paint(LW * 1.1, "#ffffff", -inner * .25, -inner * .25); g.setLineDash([]); }
  }
  /* a rod bacterium: capsule with pili, a coiled nucleoid, ribosomes and a waving flagellum */
  function rod(g, x, y, ang, len, w, R, tail) {
    g.save(); g.translate(x, y); g.rotate(ang);
    const h = len / 2 - w / 2, cap = q => { const pts = []; for (let i = 0; i <= 40; i++) { const t = -Math.PI / 2 + i / 40 * Math.PI; pts.push([h + Math.cos(t) * w / 2 * q, Math.sin(t) * w / 2 * q]); } for (let i = 0; i <= 40; i++) { const t = Math.PI / 2 + i / 40 * Math.PI; pts.push([-h + Math.cos(t) * w / 2 * q, Math.sin(t) * w / 2 * q]); } return pts; };
    if (tail) { g.strokeStyle = W.line; g.lineWidth = LW * .85; g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40; g.lineTo(-len / 2 - t * len * .5, Math.sin(t * TAU * 1.7) * w * .34 * t); } g.stroke(); }
    const outer = cap(1.16), body = cap(1);
    g.strokeStyle = W.line; g.lineWidth = LW * .85; for (let i = 0; i < outer.length; i += 4) { const a = outer[i], b = body[i]; g.beginPath(); g.moveTo(b[0], b[1]); g.quadraticCurveTo(a[0] + (a[0] - b[0]) * .6, a[1] + (a[1] - b[1]) * .6, a[0] + (a[0] - b[0]) * 1.5 + LW * 2, a[1] + (a[1] - b[1]) * 1.5 + LW); g.stroke(); }
    film(g, body, "sage");
    g.setLineDash([LW * .2, LW * 2]); trace(g, cap(.76)); g.strokeStyle = W.line; g.lineWidth = LW * .8; g.stroke(); g.setLineDash([]);
    g.strokeStyle = W.accent; g.lineWidth = LW * 1.1; g.beginPath(); for (let i = 0; i <= 90; i++) { const t = i / 90; g.lineTo(-h + t * 2 * h + Math.sin(t * 31) * w * .07, Math.sin(t * 19 + x) * w * .17); } g.stroke();
    for (let i = 0; i < 9; i++) dot(g, (R() - .5) * len * .7, (R() - .5) * w * .55, LW * .8, "green");
    g.restore();
  }
  const DRAW = [
    ["Centric diatom", (g, r, R) => { film(g, ring(r, r), "sage", .22); film(g, ring(r * .84, r * .84), "sage", .16); film(g, ring(r * .42, r * .42), "coral", .3); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; line(g, [Math.cos(a) * r * .42, Math.sin(a) * r * .42], [Math.cos(a + .06) * r * .63, Math.sin(a + .06) * r * .63], [Math.cos(a) * r * .84, Math.sin(a) * r * .84], "green", .5); dot(g, Math.cos(a) * r * .92, Math.sin(a) * r * .92, r * .035, "deep", .6); } for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; dot(g, Math.cos(a) * r * .24, Math.sin(a) * r * .24, r * .06, "coral", .7); } core(g, 0, 0, r * .18); }],
    ["Pennate diatom", (g, r, R) => { const hull = w => Array.from({ length: 64 }, (_, i) => { const t = i / 63 * TAU; return [Math.sin(t) * w * Math.abs(Math.sin(t)), -Math.cos(t) * r * 1.35]; }); film(g, hull(r * .48), "sage", .24); film(g, hull(r * .3), "coral", .24); for (let i = -11; i <= 11; i++) { const y = i * r * .105, w = r * .46 * Math.sqrt(Math.max(0, 1 - (y / (r * 1.3)) ** 2)); line(g, [-w, y - 2], [0, y + 2], [w, y - 2], "green", .5); } line(g, [0, -r * 1.3], [r * .06, 0], [0, r * 1.3], "deep", .65, 1); core(g, 0, 0, r * .22); }],
    ["Radiolarian", (g, r, R) => { for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + R() * .12, l = r * (1.15 + R() * .35); line(g, [0, 0], [Math.cos(a) * l * .5, Math.sin(a) * l * .5], [Math.cos(a) * l, Math.sin(a) * l], "green", .55, i % 3 ? .7 : 1.4); dot(g, Math.cos(a) * l, Math.sin(a) * l, r * .04, "coral", .8); } film(g, ring(r * .76, r * .76, .02, 9), "sage", .24); film(g, ring(r * .5, r * .5, .03, 7), "coral", .2); for (let k = 0; k < 3; k++) for (let i = 0; i < 6 + k * 5; i++) { const a = i / (6 + k * 5) * TAU + k; g.strokeStyle = W.line; g.lineWidth = LW * .7; g.beginPath(); g.arc(Math.cos(a) * r * (.17 + k * .22), Math.sin(a) * r * (.17 + k * .22), r * .085, 0, TAU); g.stroke(); } core(g, 0, 0, r * .28); }],
    ["Ciliate", (g, r, R) => { const body = ring(r * .58, r * 1.12, .04, 2, 1); hairs(g, body, r * .2, "green", .55, R); film(g, body, "sage", .28); film(g, ring(r * .4, r * .9, .06, 3), "sage", .18); line(g, [r * .5, -r * .5], [-r * .1, 0], [r * .08, r * .35], "coral", .8, r * .12); for (let i = 0; i < 30; i++) dot(g, (R() - .5) * r * .7, (R() - .5) * r * 1.7, r * (.025 + R() * .06), i % 3 ? "coral" : "green", .5); core(g, -r * .05, -r * .2, r * .34); core(g, r * .08, r * .55, r * .16, .7); }],
    ["Amoeba", (g, r, R) => { const body = Array.from({ length: 90 }, (_, i) => { const t = i / 89 * TAU, q = .72 + .55 * Math.pow(Math.max(0, Math.sin(t * 2.5 + 1)), 3) + .28 * Math.pow(Math.max(0, Math.sin(t * 4 + 3)), 4); return [Math.cos(t) * r * q, Math.sin(t) * r * q]; }); film(g, body, "sage", .26); film(g, body.map(p => [p[0] * .72, p[1] * .72]), "coral", .2); for (let i = 0; i < 46; i++) dot(g, (R() - .5) * r, (R() - .5) * r, r * (.02 + R() * .05), i % 2 ? "green" : "coral", .55); [[-.28, .2], [.3, .24]].forEach(([x, y]) => film(g, ring(r * .15, r * .15, 0, 0, 0, x * r, y * r), "coral", .3)); core(g, r * .08, -r * .14, r * .3); }],
    ["Euglena", (g, r, R) => { const body = Array.from({ length: 64 }, (_, i) => { const t = i / 63 * TAU, y = -Math.cos(t) * r * 1.05; return [Math.sin(t) * r * .42 * (1 - .35 * y / r), y + r * .2]; }); line(g, [0, -r * .85], [r * .8, -r * 1.5], [r * .15, -r * 1.75], "green", .7, 1.2); film(g, body, "sage", .34); for (let i = 0; i < 14; i++) film(g, ring(r * .07, r * .13, 0, 0, 0, (R() - .5) * r * .45, r * .2 + (R() - .5) * r * 1.3), "green", .34); dot(g, -r * .12, -r * .55, r * .11, "coral", .95); core(g, 0, r * .35, r * .26); }],
    ["Volvox", (g, r, R) => { film(g, ring(r * 1.1, r * 1.1), "sage", .18); for (let i = 1; i < 90; i++) { const d = Math.sqrt(i / 90) * r * 1.03, a = i * 2.39996, x = Math.cos(a) * d, y = Math.sin(a) * d; dot(g, x, y, r * .035, "green", .65); line(g, [x, y], [x + 4, y - 2], [x + 6, y + 1], "green", .25, .5); } [[-.35, -.25, .27], [.4, .05, .22], [-.05, .45, .24]].forEach(([x, y, q]) => { film(g, ring(r * q, r * q, 0, 0, 0, x * r, y * r), "coral", .3); core(g, x * r, y * r, r * q * .8, .65); }); }],
    ["Hydra", (g, r, R) => { for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * .42; tube(g, [[0, -r * .1], [Math.cos(a) * r * .6, Math.sin(a) * r * .6 - r * .1], [Math.cos(a + .35) * r, Math.sin(a + .35) * r], [Math.cos(a - .1) * r * 1.35, Math.sin(a - .1) * r * 1.35]], r * .11, i % 2 ? "coral" : "sage", .6); } tube(g, [[0, -r * .12], [r * .18, r * .3], [-r * .2, r * .7], [0, r * 1.15]], r * .38, "sage", .6); film(g, ring(r * .25, r * .1, 0, 0, 0, 0, r * 1.2), "green", .35); core(g, 0, -r * .08, r * .3); }],
    ["Coral polyp", (g, r, R) => { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .2, l = r * (.9 + R() * .4); tube(g, [[0, 0], [Math.cos(a - .3) * l * .5, Math.sin(a - .3) * l * .5], [Math.cos(a) * l * .8, Math.sin(a) * l * .8], [Math.cos(a + .12) * l, Math.sin(a + .12) * l]], r * .24, "coral", .55); dot(g, Math.cos(a + .12) * l, Math.sin(a + .12) * l, r * .07, "coral", .7); } film(g, ring(r * .48, r * .48, .05, 6), "sage", .34); film(g, ring(r * .2, r * .14, .1, 3), "coral", .5); core(g, 0, 0, r * .34, .75); }],
    ["Ringed cell", (g, r, R) => { [1, .78, .56].forEach((q, k) => film(g, ring(r * q, r * q * .92, .03, 4 + k, k), k === 1 ? "coral" : "sage", .22)); for (let i = 0; i < 34; i++) { const a = R() * TAU, d = r * (.6 + R() * .34); dot(g, Math.cos(a) * d, Math.sin(a) * d * .92, r * .03, "green", .6); } core(g, -r * .08, r * .04, r * .4); }],
    ["Dividing cell", (g, r, R) => { [-1, 1].forEach(s => { film(g, ring(r * .72, r * .76, .02, 7, s, s * r * .48, 0), "sage", .25); film(g, ring(r * .5, r * .54, .05, 5, s, s * r * .5, 0), "coral", .2); core(g, s * r * .56, 0, r * .28); for (let i = -3; i <= 3; i++) line(g, [s * r * .5, i * r * .03], [0, i * r * .17], [-s * r * .5, i * r * .03], "green", .28, .6); }); }],
    ["Spirochete", (g, r, R) => { const pts = Array.from({ length: 140 }, (_, i) => { const t = i / 139; return [Math.sin(t * TAU * 3.5) * r * .34 * Math.sin(Math.PI * t) ** .5, (t - .5) * r * 2.6]; }); const path = () => { g.beginPath(); pts.forEach(p => g.lineTo(p[0], p[1])); }; edge(g, path, r * .25); path(); g.strokeStyle = W.wash; g.lineWidth = Math.max(LW, r * .25 - LW * 2); g.stroke(); g.save(); g.translate(r * .03, r * .03); path(); g.strokeStyle = W.tone; g.lineWidth = r * .08; g.stroke(); g.restore(); path(); g.setLineDash([LW * 3, LW * 2]); g.strokeStyle = W.accent; g.lineWidth = LW; g.stroke(); g.setLineDash([]); }],
    ["Fungal spore", (g, r, R) => { for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; line(g, [Math.cos(a) * r * .7, Math.sin(a) * r * .7], [Math.cos(a) * r * .9, Math.sin(a) * r * .9], [Math.cos(a + .08) * r, Math.sin(a + .08) * r], "coral", .65, 1); dot(g, Math.cos(a + .08) * r, Math.sin(a + .08) * r, r * .055, "coral", .75); } film(g, ring(r * .72, r * .72, .03, 11), "coral", .28); film(g, ring(r * .48, r * .48, .04, 8), "sage", .3); for (let i = 0; i < 40; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r * .42; dot(g, Math.cos(a) * d, Math.sin(a) * d, r * .04, "deep", .4); } core(g, 0, 0, r * .28); }],
    ["Bacilli", (g, r, R) => { [[-.3, -.62, .35, 1.25], [.34, .02, -.95, 1.3], [-.36, .66, -.2, 1.15]].forEach(([x, y, a, l], i) => rod(g, x * r, y * r, a, r * l, r * .46, R, i !== 1)); }],
    ["Cocci chain", (g, r, R) => { for (let i = 0; i < 8; i++) { const t = i / 7, x = Math.sin(t * 4.4) * r * .55, y = (t - .5) * r * 2.3, q = r * .235; film(g, ring(q, q, 0, 0, 0, x, y), i % 3 ? "sage" : "coral"); g.strokeStyle = W.line; g.lineWidth = LW * .85; g.beginPath(); g.arc(x, y, q * .72, .15, Math.PI - .15); g.stroke(); line(g, [x - q * .6, y], [x, y + q * .22], [x + q * .6, y], "green", .3); core(g, x + q * .12, y - q * .12, q * .42); } }],
    ["Tardigrade", (g, r, R) => { [-.62, -.18, .26, .68].forEach(y => [-1, 1].forEach(s => { tube(g, [[s * r * .35, y * r], [s * r * .65, y * r], [s * r * .78, y * r + r * .08], [s * r * .82, y * r + r * .2]], r * .24, "sage", .55); for (let k = -1; k <= 1; k++) line(g, [s * r * .82, y * r + r * .2], [s * r * .92, y * r + r * .24], [s * r * .9 + k * 3, y * r + r * .36], "deep", .7); })); film(g, ring(r * .52, r * 1.02, .05, 8, 0), "sage", .34); film(g, ring(r * .34, r * .3, 0, 0, 0, 0, -r * .95), "sage", .3); [-.45, -.05, .35, .7].forEach(y => line(g, [-r * .48, y * r], [0, y * r + r * .16], [r * .48, y * r], "green", .45)); tube(g, [[0, -r * 1.1], [r * .1, -r * .4], [-r * .15, r * .2], [0, r * .6]], r * .2, "coral", .6); [-1, 1].forEach(s => dot(g, s * r * .14, -r * 1.02, r * .055, "deep", .9)); core(g, 0, r * .1, r * .26, .6); }],
    ["Rotifer", (g, r, R) => { [-1, 1].forEach(s => { const c = ring(r * .36, r * .36, 0, 0, 0, s * r * .36, -r * .82); film(g, c, "coral", .24); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; line(g, [s * r * .36 + Math.cos(a) * r * .36, -r * .82 + Math.sin(a) * r * .36], [s * r * .36 + Math.cos(a + .2) * r * .5, -r * .82 + Math.sin(a + .2) * r * .5], [s * r * .36 + Math.cos(a + .4) * r * .52, -r * .82 + Math.sin(a + .4) * r * .52], "coral", .6); } }); film(g, [[-r * .55, -r * .65], [r * .55, -r * .65], [r * .4, r * .15], [r * .12, r * .7], [-r * .12, r * .7], [-r * .4, r * .15]], "sage", .32); tube(g, [[0, r * .65], [r * .1, r * .9], [-r * .1, r * 1.05], [0, r * 1.25]], r * .18, "sage", .6); [-1, 1].forEach(s => line(g, [0, r * 1.22], [s * r * .1, r * 1.36], [s * r * .24, r * 1.45], "green", .7, 1.4)); core(g, 0, -r * .28, r * .32); core(g, 0, r * .18, r * .2, .65); }],
    ["Stentor", (g, r, R) => { const mouth = ring(r * .72, r * .26, .03, 9, 0, 0, -r * .85); for (let i = 0; i < 44; i++) { const a = i / 44 * TAU, x = Math.cos(a) * r * .72, y = -r * .85 + Math.sin(a) * r * .26; line(g, [x, y], [x * 1.12, y - r * .16], [x * 1.24, y - r * .2 + Math.sin(a) * 4], "green", .6); } film(g, [[-r * .72, -r * .85], [-r * .34, -r * .1], [-r * .14, r * .7], [-r * .2, r * 1.2], [r * .2, r * 1.2], [r * .14, r * .7], [r * .34, -r * .1], [r * .72, -r * .85]], "sage", .3); film(g, mouth, "coral", .3); for (let k = -3; k <= 3; k++) line(g, [k * r * .2, -r * .8], [k * r * .08, 0], [k * r * .04, r * 1.1], "green", .35); for (let i = 0; i < 9; i++) core(g, Math.sin(i) * r * .1, -r * .5 + i * r * .14, r * .1, .8); }],
    ["Bacteriophage", (g, r, R) => { const head = [[0, -r * 1.35], [r * .55, -r * 1.02], [r * .55, -r * .42], [0, -r * .12], [-r * .55, -r * .42], [-r * .55, -r * 1.02]]; film(g, head, "coral", .3); head.forEach((p, i) => { line(g, p, [0, -r * .74], [0, -r * .74], "green", .4); const q = head[(i + 2) % 6]; line(g, p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], q, "green", .25); }); core(g, 0, -r * .74, r * .42); tube(g, [[0, -r * .12], [0, r * .2], [0, r * .4], [0, r * .65]], r * .2, "sage", .65); for (let i = 0; i < 6; i++) line(g, [-r * .13, i * r * .11], [0, i * r * .11 + 3], [r * .13, i * r * .11], "deep", .55); film(g, ring(r * .28, r * .09, 0, 0, 0, 0, r * .68), "green", .45); [-1, 1].forEach(s => [.35, .7, 1].forEach(k => { g.strokeStyle = W.line; g.lineWidth = LW * 1.2; g.beginPath(); g.moveTo(0, r * .68); g.lineTo(s * r * k * .7, r * (.5 + (1 - k) * .2)); g.lineTo(s * r * k, r * (1.15 + (1 - k) * .25)); g.stroke(); })); }],
    ["Budding yeast", (g, r, R) => { [[0, .15, .72], [.56, -.5, .44], [.78, -.98, .24]].forEach(([x, y, q], i) => { film(g, ring(r * q, r * q * 1.08, .015, 3, i, x * r, y * r), "sage", .28); film(g, ring(r * q * .72, r * q * .76, .03, 4, i, x * r, y * r), "coral", .18); core(g, x * r - r * q * .12, y * r, r * q * .55, .75); }); for (let i = 0; i < 22; i++) dot(g, (R() - .5) * r * .9, r * .15 + (R() - .5) * r, r * .035, "green", .55); }],
    ["Dividing bacterium", (g, r, R) => { [-1, 1].forEach(s => rod(g, s * r * .6, 0, s < 0 ? 0 : Math.PI, r * 1.2, r * .72, R, true)); line(g, [0, -r * .36], [r * .07, 0], [0, r * .36], "coral", .9, 2); }],
    ["Vibrio", (g, r, R) => { g.strokeStyle = W.line; g.lineWidth = LW; g.beginPath(); for (let i = 0; i <= 50; i++) { const t = i / 50; g.lineTo(r * .02 - t * r * .75 + Math.sin(t * TAU * 2) * r * .14 * t, r * .7 + t * r * .7); } g.stroke(); const curve = [[-r * .55, -r * .5], [r * .35, -r * .75], [r * .62, r * .15], [r * .05, r * .66]]; tube(g, curve, r * .54, "sage"); g.strokeStyle = W.accent; g.lineWidth = LW * 1.1; g.beginPath(); for (let i = 0; i <= 80; i++) { const t = .12 + i / 80 * .74, p = at(curve, t); g.lineTo(p[0] + Math.sin(i * .55) * r * .07, p[1] + Math.cos(i * .8) * r * .05); } g.stroke(); for (let i = 0; i < 12; i++) { const p = at(curve, .08 + R() * .84); dot(g, p[0] + (R() - .5) * r * .28, p[1] + (R() - .5) * r * .28, LW * .8, "green"); } }],
    ["Cyanobacteria", (g, r, R) => { for (let i = 0; i < 11; i++) { const t = i / 10, x = Math.sin(t * 3.6 + .5) * r * .5, y = (t - .5) * r * 2.4, big = i === 6, ang = Math.atan2(r * 2.4, Math.cos(t * 3.6 + .5) * 3.6 * r * .5); g.save(); g.translate(x, y); g.rotate(ang - Math.PI / 2); film(g, ring(r * (big ? .26 : .22), r * (big ? .24 : .145)), big ? "coral" : "sage"); if (!big) [-.07, .02, .1].forEach((o, k) => line(g, [-r * .14, o * r * .8], [0, o * r * .8 + (k - 1) * r * .03], [r * .14, o * r * .8], "green", .3)); else core(g, 0, 0, r * .11); g.restore(); } }],
    ["Methanosarcina", (g, r, R) => { film(g, ring(r * 1.02, r * .96, .09, 6), "sage", .18); [[-.42, -.36], [.34, -.44], [-.5, .34], [.08, .02], [.52, .18], [.02, .56], [-.08, -.6]].forEach(([x, y], i) => { film(g, ring(r * .36, r * .34, .08, 4, i, x * r, y * r), i % 3 ? "sage" : "coral", .34); core(g, x * r, y * r, r * .18, .65); }); }],
    ["Square archaeon", (g, r, R) => { const sq = q => [[-r * q, -r * q * .94], [-r * q * .1, -r * q], [r * q, -r * q * .9], [r * q * .96, r * q * .1], [r * q, r * q], [r * q * .05, r * q * .94], [-r * q * .96, r * q], [-r * q, r * q * .05]]; film(g, sq(.95), "coral", .2); film(g, sq(.82), "sage", .2); for (let i = 0; i < 20; i++) film(g, ring(r * .11, r * .055, 0, 0, 0, (R() - .5) * r * 1.3, (R() - .5) * r * 1.3), "green", .3); for (let i = 0; i < 26; i++) dot(g, (R() - .5) * r * 1.5, (R() - .5) * r * 1.5, r * .022, "deep", .45); core(g, -r * .1, r * .08, r * .34, .6); }],
    ["Sulfolobus", (g, r, R) => { const body = ring(r * .82, r * .8, .16, 4, 2); film(g, body, "coral", .28); film(g, body.map(p => [p[0] * .86, p[1] * .86]), "sage", .26); for (let a = 0; a < TAU; a += TAU / 34) dot(g, Math.cos(a) * r * .63, Math.sin(a) * r * .62, r * .032, "green", .7); [2.3, 3.6].forEach(a => line(g, [Math.cos(a) * r * .8, Math.sin(a) * r * .8], [Math.cos(a + .5) * r * 1.5, Math.sin(a + .5) * r * 1.5], [Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6], "green", .65, 1)); core(g, r * .06, -r * .04, r * .42); }],
    ["Pyrococcus", (g, r, R) => { for (let i = 0; i < 13; i++) { const a = -1.9 + i * .1; line(g, [Math.cos(a) * r * .65, Math.sin(a) * r * .65], [Math.cos(a - .35) * r * 1.25, Math.sin(a - .35) * r * 1.25], [Math.cos(a + .18) * r * (1.45 + R() * .3), Math.sin(a + .18) * r * (1.45 + R() * .3)], i % 2 ? "coral" : "green", .65, .9); } film(g, ring(r * .7, r * .7, .02, 5), "sage", .3); film(g, ring(r * .54, r * .54, .03, 8), "coral", .24); core(g, -r * .1, r * .1, r * .4); }],
    ["Bread mould", (g, r, R) => { [[-.6, -.75], [.05, -1.15], [.65, -.65]].forEach(([x, y], i) => { tube(g, [[x * r * .25, r * .75], [x * r * .2, r * .2], [x * r * .8, y * r * .3], [x * r, y * r]], r * .1, "sage", .7); film(g, ring(r * .3, r * .3, 0, 0, 0, x * r, y * r), i % 2 ? "coral" : "sage", .3); for (let k = 0; k < 24; k++) { const a = R() * TAU, d = Math.sqrt(R()) * r * .29; dot(g, x * r + Math.cos(a) * d, y * r + Math.sin(a) * d, r * .04, "deep", .55); } }); [[-1, 1.15], [-.45, 1.35], [.3, 1.3], [1, 1.05]].forEach(([x, y]) => line(g, [0, r * .75], [x * r * .5, r * .8], [x * r, y * r], "green", .6, 1.6)); core(g, 0, r * .75, r * .2); }],
    ["Penicillium", (g, r, R) => { tube(g, [[0, r * 1.3], [r * .1, r * .8], [-r * .1, r * .4], [0, r * .05]], r * .16, "sage", .65); [-.62, -.2, .22, .62].forEach((x, i) => { tube(g, [[0, r * .08], [x * r * .5, -r * .05], [x * r * .8, -r * .25], [x * r, -r * .45]], r * .11, "green", .5); for (let k = 0; k < 6; k++) { const px = x * r * (1 + k * .09), py = -r * (.52 + k * .16); film(g, ring(r * .09, r * .09, 0, 0, 0, px, py), (i + k) % 4 ? "sage" : "coral", .45); dot(g, px, py, r * .035, "deep", .6); } }); core(g, 0, r * .08, r * .18, .7); }],
    ["Desmid", (g, r, R) => { [-1, 1].forEach(s => { const half = Array.from({ length: 50 }, (_, i) => { const t = i / 49 * Math.PI, q = 1 + .09 * Math.sin(t * 9) ** 2; return [Math.cos(t) * r * .82 * q, s * (r * .1 + Math.sin(t) * r * 1.02 * q)]; }); film(g, half, "sage", .28); film(g, half.map(p => [p[0] * .66, p[1] * .7 + s * r * .08]), "green", .2); for (let k = -2; k <= 2; k++) line(g, [0, s * r * .2], [k * r * .18, s * r * .5], [k * r * .26, s * r * .86], "green", .5); core(g, 0, s * r * .5, r * .24, .65); }); core(g, 0, 0, r * .2); }],
    ["Enveloped virus", (g, r, R) => { for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; line(g, [Math.cos(a) * r * .75, Math.sin(a) * r * .75], [Math.cos(a) * r * .9, Math.sin(a) * r * .9], [Math.cos(a) * r * 1.04, Math.sin(a) * r * 1.04], "coral", .8, 1.6); film(g, ring(r * .1, r * .08, 0, 0, 0, Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1), "coral", .5); } film(g, ring(r * .76, r * .76, .02, 6), "sage", .3); film(g, ring(r * .6, r * .6, .02, 9), "sage", .18); for (let k = 0; k < 5; k++) line(g, [-r * .4, (k - 2) * r * .16], [0, (k - 2) * r * .16 + (k % 2 ? 8 : -8)], [r * .4, (k - 2) * r * .14], "deep", .55, 1.3); core(g, 0, 0, r * .4, .55); }],
    ["Helical virus", (g, r, R) => { g.save(); g.rotate(.5); const w = r * .34; film(g, [[-w, -r * 1.3], [w, -r * 1.3], [w, r * 1.3], [-w, r * 1.3]], "sage", .24); for (let y = -r * 1.26; y < r * 1.24; y += r * .13) { film(g, ring(w * 1.04, r * .06, 0, 0, 0, 0, y + r * .03), "green", .2); dot(g, -w, y, r * .045, "coral", .75); dot(g, w, y + r * .06, r * .045, "coral", .75); } line(g, [0, -r * 1.3], [r * .05, 0], [0, r * 1.3], "deep", .7, 2); g.restore(); }],
    ["Adenovirus", (g, r, R) => { const v = Array.from({ length: 6 }, (_, i) => [Math.cos(i / 6 * TAU - Math.PI / 2) * r * .82, Math.sin(i / 6 * TAU - Math.PI / 2) * r * .82]); v.forEach(p => { line(g, p, [p[0] * 1.2, p[1] * 1.2], [p[0] * 1.5, p[1] * 1.5], "green", .7, 1.1); dot(g, p[0] * 1.5, p[1] * 1.5, r * .085, "coral", .75); }); film(g, v, "coral", .26); film(g, v.map(p => [p[0] * .72, p[1] * .72]), "sage", .26); v.forEach((p, i) => { const q = v[(i + 1) % 6]; line(g, [0, 0], [p[0] / 2, p[1] / 2], p, "green", .4); for (let k = 0; k < 4; k++) dot(g, p[0] + (q[0] - p[0]) * k / 4, p[1] + (q[1] - p[1]) * k / 4, r * .05, "green", .6); }); core(g, 0, 0, r * .45, .7); }]
  ];
  /* grouped by the kinds of microbe; microscopic animals are kept as their own group */
  const GROUPS = [
    ["Bacteria", ["Bacilli", "Cocci chain", "Spirochete", "Vibrio", "Cyanobacteria", "Dividing bacterium"]],
    ["Archaea", ["Methanosarcina", "Square archaeon", "Sulfolobus", "Pyrococcus"]],
    ["Fungi", ["Budding yeast", "Bread mould", "Penicillium", "Fungal spore"]],
    ["Protists and microalgae", ["Centric diatom", "Pennate diatom", "Radiolarian", "Ciliate", "Amoeba", "Euglena", "Volvox", "Stentor", "Desmid"]],
    ["Viruses", ["Bacteriophage", "Enveloped virus", "Helical virus", "Adenovirus"]],
    ["Microscopic animals", ["Tardigrade", "Rotifer"]]
  ];
  /* dealt one group at a time, so even a handful on screen shows every type */
  const ORGANISMS = [];
  for (let i = 0; i < 9; i++) GROUPS.forEach(([, list]) => { if (list[i]) ORGANISMS.push(DRAW.find(o => o[0] === list[i])); });
  const KINDS = ORGANISMS.length;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16 - .5);
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  /* every pixel is either empty or one of the creature's inks; in-between values become a 4x4 ordered dither */
  function pixels(c, way) {
    const g = c.getContext("2d"), img = g.getImageData(0, 0, c.width, c.height), d = img.data, inks = ["#ffffff", way.line, way.tone, way.accent, way.ghost].map(rgb);
    for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) {
      if (d[i + 3] < 105) { d[i + 3] = 0; continue; }
      const off = BAYER[(y & 3) * 4 + (x & 3)] * 120; let best = 1e12, col = inks[0];
      for (const p of inks) { const e = (p[0] - d[i] - off) ** 2 * 3 + (p[1] - d[i + 1] - off) ** 2 * 4 + (p[2] - d[i + 2] - off) ** 2 * 2; if (e < best) { best = e; col = p; } }
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  function organism(g, k, x, y, r, turn, R) {
    const m = g.getTransform(), sc = Math.hypot(m.a, m.b) || 1, n = ((k % KINDS) + KINDS) % KINDS;
    /* one art pixel is a whole number of screen pixels, so the grid stays crisp */
    const cell = Math.max(2, Math.round(Math.max(1.5, r / 34) * sc)) / sc, N = Math.ceil(r * 4.2 / cell), c = document.createElement("canvas"); c.width = c.height = N;
    const t = c.getContext("2d", { willReadFrequently: true }); t.lineCap = t.lineJoin = "round"; t.scale(1 / cell, 1 / cell);
    W = WAYS[n % 3]; LW = cell * 1.05; LIT = r < 46 ? .5 : .18; t.translate(N * cell / 2, N * cell / 2); t.rotate(turn || 0); ORGANISMS[n][1](t, r, R); pixels(c, W);
    g.save(); g.globalCompositeOperation = "source-over"; g.imageSmoothingEnabled = false; g.drawImage(c, x - N * cell / 2, y - N * cell / 2, N * cell, N * cell); g.restore();
  }
  /* which organisms live on which large specimen: together they hold every kind */
  const HOSTS = { 5: Array.from({ length: 15 }, (_, i) => i), 9: Array.from({ length: 15 }, (_, i) => (i + 15) % KINDS) };

  /* the large specimen: a twisting stem of several films, blooms at the tips, coral behind, measurements in front */
  const trees = {};
  function tree(seed) {
    if (trees[seed]) return trees[seed];
    const [c, g] = surface(600, 740, dpr()), R = rng(seed);
    /* coral behind */
    [[292, 610, -2.75, 66], [318, 590, -.35, 68], [285, 470, -2.55, 74], [330, 430, -.6, 80], [300, 340, -2.0, 76], [322, 300, -1.1, 82], [300, 380, -3.05, 70], [340, 385, -.05, 66], [308, 245, -1.65, 60], [296, 665, -2.9, 40], [320, 660, -.2, 46]]
      .forEach(([x, y, a, l]) => sprig(g, x, y, a, l, 8, "coral", .3, R, 3));
    /* pale tissue around the middle */
    [[300, 520, 60, 110], [340, 420, 44, 80], [285, 330, 34, 66]].forEach(([x, y, rx, ry]) => { g.beginPath(); for (let k = 0; k <= 40; k++) { const t = k / 40 * TAU, q = 1 + .22 * Math.sin(t * 5 + x); g.lineTo(x + Math.cos(t) * rx * q, y + Math.sin(t) * ry * q); } g.fillStyle = ink("sage", .14); g.fill(); g.strokeStyle = ink("sage", .3); g.lineWidth = .7; g.stroke(); });
    /* trunk */
    for (let i = 0; i < 5; i++) stem(g, [[292 + i * 14, 728], [190 + i * 20, 610], [440 - i * 20, 575 - i * 12], [296 + i * 8, 420 - i * 14]], 44 - i * 6, 18 - i, i < 2 ? "sage" : "green", .36, R);
    stem(g, [[322, 735], [285, 690], [262, 660], [268, 615]], 108, 52, "sage", .34, R);
    for (let i = 0; i < 4; i++) stem(g, [[300 + i * 7, 560], [390 - i * 30, 470], [230 + i * 20, 400], [285 + i * 10, 230 + i * 20]], 22 - i * 3, 9, i % 2 ? "green" : "sage", .42, R);
    /* limbs and blooms */
    const limbs = [
      [[[296, 300], [300, 215], [262, 190], [268, 96]], 24, 70, -1.65],
      [[[288, 395], [235, 330], [220, 300], [168, 228]], 17, 52, -2.45],
      [[[286, 440], [215, 400], [170, 395], [96, 366]], 18, 58, 3.35],
      [[[292, 490], [240, 480], [215, 525], [134, 540]], 15, 48, 2.9],
      [[[316, 560], [260, 530], [250, 600], [220, 606]], 13, 40, 2.6],
      [[[326, 470], [380, 350], [430, 345], [500, 350]], 19, 64, -.05],
      [[[336, 520], [350, 470], [410, 490], [462, 514]], 15, 48, .12]
    ];
    const host = HOSTS[seed] || HOSTS[5], tips = [];
    limbs.forEach(([p, w, r, dir]) => { stem(g, p, w, w * .4, "sage", .42, R); stem(g, p, w * .42, w * .14, "green", .3, R); tips.push([p[3][0], p[3][1], r * .8, dir]); });
    [[[318, 350], [330, 260], [400, 230], [462, 120]], [[322, 380], [370, 300], [430, 300], [530, 215]], [[312, 330], [330, 270], [340, 250], [372, 190]], [[316, 640], [380, 640], [420, 660], [466, 668]], [[300, 640], [240, 650], [200, 680], [132, 672]], [[318, 450], [380, 470], [450, 430], [530, 430]], [[290, 340], [230, 290], [170, 310], [96, 270]], [[300, 250], [270, 180], [200, 170], [166, 128]]]
      .forEach(p => { stem(g, p, 12, 5, "sage", .46, R); tips.push([p[3][0], p[3][1], 31, Math.atan2(p[3][1] - p[2][1], p[3][0] - p[2][0])]); });
    window.Bitmap.dither(c, Math.max(2, Math.round(2.5 * dpr())));
    tips.forEach(([x, y, r, dir], i) => organism(g, host[i], x, y, r, Math.max(-1, Math.min(1, Math.atan2(Math.sin(dir + Math.PI / 2), Math.cos(dir + Math.PI / 2)))), R));
    /* dense cores where the films cross */
    for (let i = 0; i < 46; i++) { const t = R(), q = at([[318, 700], [240, 580], [380, 500], [300, 320]], t), r = 3 + R() * 11; g.beginPath(); g.ellipse(q[0] + (R() - .5) * 34, q[1] + (R() - .5) * 30, r * .55, r, (R() - .5) * 1.6, 0, TAU); g.fillStyle = ink("deep", .2); g.fill(); }
    /* measurements */
    [[[270, 70], [268, 22]], [[268, 100], [430, 262]], [[176, 232], [70, 92]], [[330, 362], [486, 92]], [[318, 440], [560, 440]], [[290, 372], [436, 344]], [[96, 368], [44, 494]], [[462, 516], [356, 612]], [[356, 690], [524, 618]]].forEach(([a, b]) => leader(g, a, b));
    [[268, 22], [556, 70], [34, 326], [570, 376], [42, 570], [520, 560], [548, 636]].forEach(([x, y]) => cross(g, x, y, 7));
    return (trees[seed] = c);
  }

  /* small drifting micro-organisms */
  const cache = new Map();
  function specimen(kind, r, turn, seed) {
    const key = [kind, r, turn.toFixed(2)].join(); if (cache.has(key)) return cache.get(key);
    const S = Math.ceil(r * 3.8), [c, g] = surface(S, S, dpr());
    organism(g, kind, S / 2, S / 2, r, turn, rng(kind * 97 + 11));
    if (cache.size > 220) cache.clear();
    cache.set(key, c); return c;
  }
  /* draw centred at x, y in the caller's units */
  function place(g, c, x, y, scale) { const d = dpr(), w = c.width / d * (scale || 1), h = c.height / d * (scale || 1); g.imageSmoothingEnabled = false; g.drawImage(c, x - w / 2, y - h / 2, w, h); }
  window.Specimen = { tree, specimen, organism, names: ORGANISMS.map(o => o[0]), groups: GROUPS, place, sprig, stem, leader, cross, surface, rng, INKS };
})();
