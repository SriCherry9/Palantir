/* Skin block renderer: the layers are drawn, then dithered to the print palette. */
(function () {
  "use strict";
  const C = { mark: "20,20,24", muted: "#141418" };
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const HX = 1, HZ = .62;
  /* top depth of each layer boundary, with skin-like undulation */
  const BASE = [-.70, -.50, -.16, .42, .78];
  function edge(i, x, z) {
    let y = BASE[i];
    if (i === 0) y += .018 * Math.sin(x * 9 + z * 4) + .012 * Math.sin(z * 17 - x * 5);
    if (i === 1) y += .012 * Math.sin(x * 11 - z * 7);
    if (i === 2) y += .055 * Math.sin(x * 13) * Math.cos(z * 11);
    if (i === 3) y += .035 * Math.sin(x * 5 + z * 6);
    return y;
  }
  function create(canvas) {
    const ctx = canvas.getContext("2d"), cache = document.createElement("canvas"), bg = cache.getContext("2d");
    const view = { yaw: -.55, pitch: .38, explode: 0, selected: null, layer: null };
    let data = { health: { sc: 80, epi: 80, der: 80, hyp: 80 }, routine: [], patch: null, tone: "rgb(190,140,115)", showPhoto: true, uv: 0, pol: 0 };
    let W = 0, H = 0, S = 1, cx = 0, cy = 0;
    function project(x, y, z) {
      const c = Math.cos(view.yaw), s = Math.sin(view.yaw), rx = x * c - z * s, rz = x * s + z * c;
      return [cx + rx * S, cy + (y * Math.cos(view.pitch) + rz * Math.sin(view.pitch)) * S, rz];
    }
    const lift = i => view.explode * (i - 1.5) * .17;
    function line(g, pts, color, w, close, fill) {
      g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
      if (close) g.closePath();
      if (fill) { g.fillStyle = fill; g.fill(); }
      if (color) { g.strokeStyle = color; g.lineWidth = w; g.stroke(); }
    }
    function sheet(i, li) {
      const pts = [], N = 24;
      for (let k = 0; k <= N; k++) { const x = -HX + 2 * HX * k / N; pts.push(project(x, edge(i, x, -HZ) + lift(li), -HZ)); }
      for (let k = 0; k <= N; k++) { const z = -HZ + 2 * HZ * k / N; pts.push(project(HX, edge(i, HX, z) + lift(li), z)); }
      for (let k = N; k >= 0; k--) { const x = -HX + 2 * HX * k / N; pts.push(project(x, edge(i, x, HZ) + lift(li), HZ)); }
      for (let k = N; k >= 0; k--) { const z = -HZ + 2 * HZ * k / N; pts.push(project(-HX, edge(i, -HX, z) + lift(li), z)); }
      return pts;
    }
    function faces() {
      /* the two walls turned towards the viewer */
      const list = [
        { n: Math.cos(view.yaw), at: u => [-HX + 2 * HX * u, HZ] }, { n: -Math.cos(view.yaw), at: u => [HX - 2 * HX * u, -HZ] },
        { n: Math.sin(view.yaw), at: u => [HX, HZ - 2 * HZ * u] }, { n: -Math.sin(view.yaw), at: u => [-HX, -HZ + 2 * HZ * u] }];
      return list.filter(f => f.n > .02);
    }
    function wallPoint(f, i, li, u, v) {
      const [x, z] = f.at(u), a = edge(i, x, z), b = edge(i + 1, x, z);
      return project(x, a + (b - a) * v + lift(li), z);
    }
    /* Glass X-ray: translucent bodies lit from their edges, orange vessels, round cells, small blossoms. */
    const clip = (g, pts) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.clip(); };
    const unit = v => Math.max(0, Math.min(1, v));
    /* per layer: light rim colour, deep body colour */
    const GLASS = [["190,150,0", "255,212,0"], ["190,40,105", "238,61,139"], ["0,110,160", "0,160,220"], ["20,20,24", "29,95,158"]];
    function dot(g, p, r, fill, stroke) { g.beginPath(); g.arc(p[0], p[1], r, 0, 7); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = .9; g.stroke(); } }
    function blossom(g, p, r, colour) { for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.4; dot(g, [p[0] + Math.cos(a) * r * 1.5, p[1] + Math.sin(a) * r * 1.5], r, colour); } dot(g, p, r * .8, "#ffd400"); }
    function organelle(g, p, r, hue) { dot(g, p, r, `rgba(${hue},.3)`, "rgba(247,247,244,.85)"); dot(g, [p[0] + r * .2, p[1] - r * .15], r * .45, `rgba(${hue},.95)`); }
    function scales(g, f, h, R) {
      for (let r = 0; r < 4; r++) for (let c = 0; c < 17; c++) {
        const u = (c + (r % 2) * .5) / 17, v = .16 + r * .22 + R() * .06, pts = [];
        if (R() < (1 - h / 100) * .8) continue;
        for (let k = 0; k <= 8; k++) pts.push(wallPoint(f, 0, 0, unit(u + (k / 8 - .5) * .085), unit(v - Math.sin(k / 8 * Math.PI) * .13)));
        line(g, pts, "rgba(247,247,244,.7)", 1);
      }
    }
    function living(g, f, h, R) {
      const hues = ["0,160,220", "247,247,244", "255,212,0", "238,61,139"];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 19; c++) {
        const u = unit((c + (r % 2) * .5 + (R() - .5) * .4) / 19), v = .22 + r * .27 + (R() - .5) * .08, lost = R() < (1 - h / 100) * .7, big = R() < .08;
        if (!lost) organelle(g, wallPoint(f, 1, 1, u, unit(v)), big ? S * .032 : S * .017, hues[(c + r * 3) % 4]);
      }
    }
    function dermis(g, f, h, R) {
      /* healthy vessels run orange; as health falls they thin out and turn violet */
      const well = unit((h - 25) / 60), mix = (a, b) => a.map((v, i) => Math.round(b[i] + (v - b[i]) * well)).join();
      const main = mix([238, 61, 139], [110, 110, 140]), fine = mix([0, 160, 220], [140, 144, 160]);
      g.lineJoin = g.lineCap = "round";
      const branch = (u, v, ang, len, w, depth) => {
        const pts = []; let x = u, y = v;
        for (let t = 0; t < 5; t++) { pts.push(wallPoint(f, 2, 2, unit(x), unit(y))); x += Math.cos(ang) * len / 5; y += Math.sin(ang) * len / 2; ang += (R() - .5) * .55; }
        if (w > 1.6) line(g, pts, `rgba(${main},.22)`, w * 3.2);
        line(g, pts, `rgba(${w > 1.2 ? main : fine},${w > 1.2 ? .95 : .72})`, w);
        if (depth > 0) { branch(x, y, ang - .55 - R() * .45, len * .74, w * .62, depth - 1); if (h > 40 || R() < .4) branch(x, y, ang + .55 + R() * .45, len * .72, w * .6, depth - 1); }
      };
      branch(0, .72, -.16, .34, 4.2 * (.45 + h / 180), h > 65 ? 4 : 3);
      branch(1, .86, Math.PI + .3, .3, 3.2 * (.45 + h / 180), 3);
      branch(.34, .98, -1.25, .24, 2.8 * (.45 + h / 180), 3);
      branch(.72, .98, -1.9, .22, 2.4 * (.45 + h / 180), 3);
      for (let k = 0; k < Math.round(h * .5); k++) {
        const u = R(), v = .08 + R() * .84, pts = [];
        for (let t = 0; t <= 5; t++) pts.push(wallPoint(f, 2, 2, unit(u + t * .014), unit(v + (R() - .5) * .09)));
        line(g, pts, `rgba(${fine},.34)`, .7);
      }
      for (let k = 0; k < Math.round(h / 6); k++) blossom(g, wallPoint(f, 2, 2, .04 + R() * .92, .12 + R() * .76), 2, "rgba(247,247,244,.92)");
    }
    function fat(g, f, h, R) {
      for (let k = 0; k < 24; k++) {
        const u = .03 + R() * .94, v = .24 + R() * .52, r = S * (.026 + R() * .034) * (.45 + h / 180), keep = R() < .3 + h / 140, p = wallPoint(f, 3, 3, u, v);
        if (!keep) continue;
        const gr = g.createRadialGradient(p[0] - r * .3, p[1] - r * .35, 0, p[0], p[1], Math.max(0, r));
        gr.addColorStop(0, "rgba(247,247,244,.6)"); gr.addColorStop(.6, "rgba(95,154,166,.18)"); gr.addColorStop(1, "rgba(247,247,244,.7)");
        dot(g, p, r, gr, "rgba(247,247,244,.6)");
      }
    }
    /* weak areas lose their glow, like gaps in an exposure */
    function dim(g, f, i, h, R) {
      const n = Math.round(Math.max(0, 88 - h) / 9);
      for (let k = 0; k < n; k++) {
        const p = wallPoint(f, i, i, .05 + R() * .9, .25 + R() * .5), r = S * (.08 + R() * .1);
        const gr = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], Math.max(0, r));
        gr.addColorStop(0, "rgba(120,116,130,.62)"); gr.addColorStop(1, "rgba(120,116,130,0)");
        dot(g, p, r, gr);
      }
    }
    function rim(g, pts, colour, strength) {
      g.lineJoin = g.lineCap = "round";
      [[S * .13, .1], [S * .07, .16], [S * .032, .3], [2.5, .7]].forEach(([w, a]) => line(g, pts, `rgba(${colour},${a * strength})`, w, true));
    }
    function marks(g) { g.clearRect(0, 0, W, H); }
    function drawStatic() {
      bg.globalCompositeOperation = "source-over"; bg.globalAlpha = 1; bg.clearRect(0, 0, W, H); marks(bg);
      const h = data.health, ids = ["sc", "epi", "der", "hyp"], fs = faces();
      for (let i = 3; i >= 0; i--) {
        const v = h[ids[i]], R = rng(101 + i * 37), [light, deep] = GLASS[i], glow = .55 + .45 * unit((v - 30) / 55);
        bg.globalAlpha = view.layer === null || view.layer === i ? 1 : .22;
        fs.forEach((f, n) => {
          const top = [], bot = [];
          for (let k = 0; k <= 30; k++) { top.push(wallPoint(f, i, i, k / 30, 0)); bot.push(wallPoint(f, i, i, k / 30, 1)); }
          const pts = top.concat(bot.slice().reverse()), mid = wallPoint(f, i, i, .5, 0), low = wallPoint(f, i, i, .5, 1);
          const fill = bg.createLinearGradient(mid[0], mid[1], low[0], low[1]);
          fill.addColorStop(0, `rgba(${light},.5)`); fill.addColorStop(.35, `rgba(${deep},.68)`); fill.addColorStop(.75, `rgba(${deep},.46)`); fill.addColorStop(1, `rgba(${light},.34)`);
          bg.save(); clip(bg, pts); line(bg, pts, null, 0, true, "#fff"); line(bg, pts, null, 0, true, fill);
          rim(bg, pts, light, glow);
          if (i === 0) scales(bg, f, v, R);
          if (i === 1) living(bg, f, v, R);
          if (i === 2) dermis(bg, f, v, R);
          if (i === 3) fat(bg, f, v, R);
          dim(bg, f, i, v, R);
          if (n % 2) line(bg, pts, null, 0, true, "rgba(14,44,54,.14)");
          bg.restore();
          line(bg, top, `rgba(${light},${view.layer === i ? 1 : .85})`, view.layer === i ? 2.4 : 1.1);
          /* a single specular streak */
          const shine = []; for (let k = 3; k <= 14; k++) shine.push(wallPoint(f, i, i, k / 30, .14));
          line(bg, shine, "rgba(247,247,244,.55)", 1.6);
        });
      }
      bg.globalAlpha = 1;
      drawTop(h.sc);
      window.Bitmap.dither(cache, Math.max(2, Math.round(cache.dpr * 1.6)));
          }
    /* Same treatment as the face portrait: split into cyan, magenta and yellow line screens that bend with the tone, then add fine contours and onion-skin echoes. */
    const flat = document.createElement("canvas"), fg = flat.getContext("2d", { willReadFrequently: true });
    function lineArt() {
      const w = Math.round(W), h = Math.round(H); if (!w || !h) return;
      flat.width = w; flat.height = h; fg.fillStyle = "#fff"; fg.fillRect(0, 0, w, h); fg.drawImage(cache, 0, 0, w, h);
      const d = fg.getImageData(0, 0, w, h).data, lum = i => (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 10, inks = window.Riso.INK, half = Math.hypot(w, h) / 2;
      bg.save(); bg.setTransform(cache.dpr, 0, 0, cache.dpr, 0, 0); bg.clearRect(0, 0, W, H);
      bg.globalAlpha = 1; bg.globalCompositeOperation = "multiply"; bg.lineCap = "round";
      [-.26, .96, 1.5708].forEach((ang, ch) => {
        const c = Math.cos(ang), s = Math.sin(ang), paths = [[], [], [], [], []];
        for (let v = -half; v < half; v += 4) {
          let prev = null;
          for (let u = -half; u < half; u += 2.5) {
            const x = w / 2 + u * c - v * s, y = h / 2 + u * s + v * c;
            if (x < 0 || y < 0 || x >= w - 1 || y >= h - 1) { prev = null; continue; }
            const i = ((y | 0) * w + (x | 0)) * 4, off = (1 - lum(i) / 255) * 4.5, level = Math.min(4, Math.round((255 - d[i + ch]) / 255 * 4.4)), px = x - s * off, py = y + c * off;
            if (prev && level > 0) paths[level].push(prev[0], prev[1], px, py);
            prev = [px, py];
          }
        }
        bg.strokeStyle = inks[ch];
        paths.forEach((p, level) => { if (!level) return; bg.lineWidth = level * .7; bg.beginPath(); for (let j = 0; j < p.length; j += 4) { bg.moveTo(p[j], p[j + 1]); bg.lineTo(p[j + 2], p[j + 3]); } bg.stroke(); });
      });
      [["#1b3f8f", 0, 0], [inks[1], 1.6, .8]].forEach(([ink, dx, dy]) => {
        bg.fillStyle = ink;
        for (let y = 2; y < h - 2; y += 1.5 | 0 || 1) for (let x = 2; x < w - 2; x += 2) {
          const i = (y * w + x) * 4, m = Math.hypot(lum(i + 8) - lum(i - 8), lum(i + w * 8) - lum(i - w * 8));
          if (m > 34) bg.fillRect(x + dx, y + dy, Math.min(1.8, m / 60), Math.min(1.8, m / 60));
        }
      });
      /* stacked tracing sheets along every layer boundary */
      faces().forEach(f => [0, 1, 2, 3].forEach(i => [0, 1].forEach(edgeAt => {
        const pts = []; for (let k = 0; k <= 30; k++) pts.push(wallPoint(f, i, i, k / 30, edgeAt));
        bg.globalAlpha = view.layer === null || view.layer === i ? .85 : .25;
        [-1, 0, 1].forEach(n => line(bg, pts.map((p, k) => [p[0] + n * 3.5, p[1] + n * 2.5 + Math.sin(k * .5 + n * 2) * 1.2]), inks[(i + n + 3) % 3], n ? .9 : 1.6));
      })));
      bg.restore();
    }
    function drawTop(h) {
      const outline = sheet(0, 0), focus = view.layer === null || view.layer === 0;
      bg.save(); clip(bg, outline);
      const a = project(-HX, BASE[0] + lift(0), -HZ), b = project(HX, BASE[0] + lift(0), -HZ), c = project(-HX, BASE[0] + lift(0), HZ);
      bg.globalAlpha = focus ? 1 : .2;
      line(bg, outline, null, 0, true, "#fff");
      bg.setTransform(cache.dpr * (b[0] - a[0]) / 100, cache.dpr * (b[1] - a[1]) / 100, cache.dpr * (c[0] - a[0]) / 100, cache.dpr * (c[1] - a[1]) / 100, cache.dpr * a[0], cache.dpr * a[1]);
      bg.globalAlpha = focus ? .72 : .15;
      if (data.patch && data.showPhoto) bg.drawImage(data.patch, -4, -4, 108, 108); else { bg.fillStyle = data.tone; bg.fillRect(-4, -4, 108, 108); }
      bg.setTransform(cache.dpr, 0, 0, cache.dpr, 0, 0);
      bg.globalAlpha = focus ? .4 : .1; line(bg, outline, null, 0, true, "#00a0dc");
      bg.globalAlpha = focus ? 1 : .2; rim(bg, outline, GLASS[0][0], 1);
      bg.restore();
      bg.globalAlpha = focus ? 1 : .24;
      line(bg, outline, "rgba(20,20,24,.35)", 1, true);
      /* fine cracks as the barrier weakens */
      const R = rng(55), n = Math.round((100 - h) * .9);
      for (let k = 0; k < n; k++) {
        let x = -HX * .9 + R() * 1.8 * HX, z = -HZ * .85 + R() * 1.7 * HZ; const pts = [];
        for (let t = 0; t < 4; t++) { pts.push(project(x, edge(0, x, z) - .004 + lift(0), z)); x = Math.max(-HX, Math.min(HX, x + (R() - .5) * .14)); z = Math.max(-HZ, Math.min(HZ, z + (R() - .5) * .14)); }
        line(bg, pts, "rgba(163,48,43,.85)", 1);
      }
      bg.globalAlpha = 1;
    }
    /* Each product is a numbered tag with a straight path down to the deepest layer it acts on.
       The traced one also shows what it adds or takes away in every layer. */
    let tags = [];
    const STATUS = { holds: ["#00697a", [], "working", "●"], weak: ["#9a4d00", [8, 4], "weakened", "▲"], fails: ["#b51d63", [2, 4], "failing", "!"] };
    function box(x, y, w, h, fill, stroke) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h); }
    function drawProducts(t) {
      tags = [];
      const n = data.routine.length; if (!n) return;
      const f = faces().sort((a, b) => b.n - a.n)[0], sel = data.routine[view.selected] ? view.selected : null;
      const order = data.routine.map((r, i) => i).sort((a, b) => (a === sel) - (b === sel));
      ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle";
      order.forEach(i => {
        const r = data.routine[i], on = sel === i, [col, dash, word, mark] = STATUS[r.level];
        const u = n === 1 ? .5 : .08 + .84 * i / (n - 1), end = wallPoint(f, r.depth, r.depth, u, .55), x = end[0], y = 20 + (W < 560 && i % 2 ? 24 : 0);
        ctx.globalAlpha = sel === null || on ? 1 : .3;
        if (on) {
          const top = [], bot = [];
          for (let k = 0; k <= 30; k++) { top.push(wallPoint(f, r.depth, r.depth, k / 30, 0)); bot.push(wallPoint(f, r.depth, r.depth, k / 30, 1)); }
          const band = top.concat(bot.reverse());
          line(ctx, band, "#ffffff", 5, true); line(ctx, band, "#141418", 2, true);
        }
        line(ctx, [[x, y], end], "rgba(247,247,244,.95)", on ? 7 : 5);
        ctx.setLineDash(dash); line(ctx, [[x, y], end], "#141418", on ? 3 : 2); ctx.setLineDash([]);
        /* drops travel down the path; a failing product stops short */
        for (let k = 0; k < 3; k++) {
          const q = ((t * .00022 + k / 3 + i * .17) % 1) * (r.level === "fails" ? .45 : 1), s = on ? 7 : 5;
          box(x - s / 2, y + (end[1] - y) * q - s / 2, s, s, "#141418", "#ffffff");
        }
        box(end[0] - 6, end[1] - 6, 12, 12, "#141418", "#ffffff");
        if (on) window.Model.LAYERS.forEach((l, li) => {
          const v = r.gain[l.id]; if (!v) return;
          const p = wallPoint(f, li, li, u, .5), text = v > 0 ? "+" + v : "−" + -v, c = v > 0 ? "#00697a" : "#b51d63";
          ctx.font = '700 13px "Livvic", sans-serif'; const w = ctx.measureText(text).width + 12;
          box(p[0] + 8, p[1] - 10, w, 20, "#ffffff", c); ctx.fillStyle = c; ctx.fillText(text, p[0] + 8 + w / 2, p[1] + 1);
        });
        ctx.font = '700 12px "Livvic", sans-serif';
        const name = r.name.length > 28 ? r.name.slice(0, 27) + "…" : r.name, text = on ? `${mark} ${i + 1}  ${name} · ${word}` : `${i + 1} ${mark}`;
        const w = on ? Math.min(W - 8, ctx.measureText(text).width + 18) : 34, left = Math.max(4, Math.min(W - w - 4, x - w / 2));
        box(left, y - 11, w, 22, "#ffffff", "rgba(20,20,24,.45)");
        /* only the status mark is coloured */
        const before = on ? "" : `${i + 1} `, after = on ? text.slice(mark.length) : "", bw = ctx.measureText(before).width, mw = ctx.measureText(mark).width;
        let tx = left + Math.max(6, (w - ctx.measureText(text).width) / 2);
        ctx.textAlign = "left"; ctx.fillStyle = "#141418"; ctx.fillText(before, tx, y + 1); tx += bw;
        ctx.fillStyle = col; ctx.fillText(mark, tx, y + 1); tx += mw;
        if (after) { ctx.fillStyle = "#141418"; ctx.fillText(after, tx, y + 1, Math.max(1, left + w - 6 - tx)); }
        ctx.textAlign = "center";
        tags.push({ i, left, top: y - 11, w });
      });
      ctx.restore();
    }
    function drawLive(t) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(cache, 0, 0);
      ctx.setTransform(cache.dpr, 0, 0, cache.dpr, 0, 0);
      drawProducts(t);
  
      ctx.globalCompositeOperation = "source-over";
      /* sun rays and pollution specks from outside */
      for (let k = 0; k < Math.round(data.uv); k++) { const x = -HX + 2 * HX * ((k * .618) % 1), u = (t * .00025 + k * .29) % 1, p = project(x - .2 + u * .2, -1.05 + u * .34, HZ * (((k * .37) % 1) - .5)); ctx.strokeStyle = `rgba(255,212,0,${.8 * (1 - u * .5)})`; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] - 5, p[1] - 12); ctx.stroke(); }
      for (let k = 0; k < data.pol * 40; k++) { const p = project(-HX + 2 * HX * ((k * .618 + t * .00002) % 1), -.82 - ((k * .41) % 1) * .2, HZ * (((k * .73) % 1) * 2 - 1)); ctx.fillStyle = `rgba(${C.mark},.8)`; ctx.fillRect(p[0], p[1], 2.5, 2.5); }
      ctx.globalCompositeOperation = "source-over";
      if (view.layer !== null) {
        const pts = []; faces().forEach(f => [0, 1].forEach(u => [0, 1].forEach(v => pts.push(wallPoint(f, view.layer, view.layer, u, v)))));
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs) - 8, y0 = Math.min(...ys) - 8, w = Math.max(...xs) - x0 + 8, h = Math.max(...ys) - y0 + 8;
        ctx.strokeStyle = "rgba(20,20,24,.45)"; ctx.lineWidth = 1; ctx.strokeRect(x0, y0, w, h);
        ctx.fillStyle = "#141418"; [[x0, y0], [x0 + w, y0], [x0, y0 + h], [x0 + w, y0 + h]].forEach(([x, y]) => ctx.fillRect(x - 3, y - 3, 6, 6));
        ctx.font = '500 12px "Livvic", sans-serif'; ctx.textAlign = "left"; if (W >= 560) { const nm = window.Model.LAYERS[view.layer].name; ctx.fillStyle = "#ffffff"; ctx.fillRect(x0 - 3, y0 - 20, ctx.measureText(nm).width + 6, 16); ctx.fillStyle = "#141418"; ctx.fillText(nm, x0, y0 - 8); }
      }
      /* layer labels with leader lines */
      const names = window.Model.LAYERS, ids = ["sc", "epi", "der", "hyp"], fs = faces();
      let right = [-1e9, 0, 0];
      const narrow = W < 560;
      let lastY = -1e9;
      names.forEach((l, i) => {
        right = [-1e9, 0];
        fs.forEach(f => [0, 1].forEach(u => { const p = wallPoint(f, i, i, u, .5); if (p[0] > right[0]) right = p; }));
        const lx = W - (narrow ? 82 : 158), ly = Math.max(right[1], lastY + 34); lastY = ly;
        line(ctx, [right, [lx - 14, ly], [lx - 4, ly]], `rgba(${C.mark},.4)`, 1);
        const v = data.health[ids[i]];
        ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.font = '500 12px "Livvic", sans-serif';
        ctx.fillStyle = C.muted; ctx.fillText(narrow ? l.short : l.name, lx, ly - 3);
        ctx.fillStyle = v < 55 ? "#b51d63" : v < 72 ? "#9a4d00" : "#00697a"; ctx.fillText(v + (v < 55 ? " POOR" : v < 72 ? " STRAINED" : " GOOD"), lx, ly + 12);
      });
    }
    function resize() {
      const rect = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!rect.width) return false;
      W = rect.width; H = rect.height; canvas.width = cache.width = Math.round(W * dpr); canvas.height = cache.height = Math.round(H * dpr); cache.dpr = dpr;
      const pad = W < 560 ? 92 : 175;
      S = Math.min((W - pad - 24) / 2.45, (H - 76) / 2.3); cx = (W - pad) / 2 + 12; cy = H * .49;
      return true;
    }
    let raf = 0, playing = !matchMedia("(prefers-reduced-motion: reduce)").matches, clock = 1800, last = 0;
    function render() { if (!W && !resize()) return; bg.setTransform(cache.dpr, 0, 0, cache.dpr, 0, 0); drawStatic(); drawLive(clock); }
    function loop(now) { raf = requestAnimationFrame(loop); if (!playing || !W || now - last < 33) { return; } clock += Math.min(64, now - last); last = now; drawLive(clock); }
    raf = requestAnimationFrame(loop);
    new ResizeObserver(() => { if (resize()) render(); }).observe(canvas);
    let drag = null;
    canvas.addEventListener("pointerdown", e => {
      const rc = canvas.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top;
      const hit = tags.slice().reverse().find(g => x >= g.left - 3 && x <= g.left + g.w + 3 && y >= g.top - 6 && y <= g.top + 28);
      if (hit) { canvas.dispatchEvent(new CustomEvent("pick", { detail: hit.i })); return; }
      drag = [e.clientX, e.clientY, view.yaw, view.pitch]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", e => { if (!drag) return; view.yaw = drag[2] + (e.clientX - drag[0]) / 180; if (e.pointerType === "mouse") view.pitch = Math.max(.1, Math.min(.75, drag[3] + (e.clientY - drag[1]) / 300)); render(); });
    canvas.addEventListener("pointerup", () => { drag = null; }); canvas.addEventListener("pointercancel", () => { drag = null; });
    canvas.addEventListener("keydown", e => {
      const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.06], ArrowDown: [0, .06] }[e.key];
      if (!k) return; e.preventDefault(); view.yaw += k[0]; view.pitch = Math.max(.1, Math.min(.75, view.pitch + k[1])); render();
    });
    return {
      view, render,
      update(next) { data = Object.assign(data, next); render(); },
      set playing(v) { playing = v; last = performance.now(); }, get playing() { return playing; }
    };
  }
  window.SkinBlock = { create };
})();
