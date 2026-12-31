/* Scene engine: drifting x-ray specimens, the "developing" scan, the live preview and small product art. */
(function () {
  "use strict";
  const INK = ["#00a0dc", "#ee3d8b", "#ffd400"];
  /* one motion setting for the whole site: it follows the device's reduce-motion preference */
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  window.Motion = { paused: reduce.matches };
  const still = () => window.Motion.paused;
  const showMotion = () => document.documentElement.classList.toggle("still", still());
  reduce.addEventListener("change", () => { window.Motion.paused = reduce.matches; showMotion(); dispatchEvent(new Event("motionchange")); });
  showMotion();
  const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const make = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

  /* ---------- drifting specimens and the two large ones (art.js) ---------- */
  function creature(g, c, t) {
    const S = window.Specimen, sway = still() ? 0 : Math.sin(t * .6 + c.seed) * (c.big ? .012 : .1);
    g.save();
    if (c.big) {
      const k = c.scale, base = c.y + 370 * k;
      g.translate(c.x, base); g.rotate(sway); g.scale(c.flip, 1);
      g.drawImage(S.tree(c.big), -300 * k, -740 * k, 600 * k, 740 * k);
    } else {
      g.translate(c.x, c.y); g.rotate(sway);
      S.place(g, S.specimen(c.kind, Math.round(c.r / 4) * 4, Math.round((c.a || 0) / .5236) * .5236, 0), 0, 0);
    }
    g.restore();
  }
  /* what sits under the surface: three see-through sheets of onion-skin cells, seen through the lens.
     Ink colours over the paper, warm ones over the blue illustration so they stand apart from it. */
  const SKINS = {
    paper: { ground: "#fbf6f0", wall: ["#00a0dc", "#ee3d8b", "#1d5f9e"], film: ["rgba(134,208,238,.22)", "rgba(246,150,192,.2)", "rgba(255,212,0,.16)"], core: "#ee3d8b" },
    blue: { ground: "#4a0d2c", wall: ["#ffd400", "#ff8a3d", "#ffffff"], film: ["rgba(238,61,139,.34)", "rgba(255,138,61,.24)", "rgba(255,212,0,.14)"], core: "#ffd400" }
  };
  function sheet(W, H, skin, n) {
    const c = make(W, H), g = c.getContext("2d"), R = rng(53 + n * 31);
    const L = 30 - n * 3, T = 13 - n, reach = Math.hypot(c.width, c.height);
    g.translate(c.width / 2, c.height / 2); g.rotate([-.16, .12, .42][n]); g.lineJoin = "round"; g.lineWidth = [1.6, 1.2, .9][n];
    /* long brick-like cells in staggered rows, each with a thin double wall and a small nucleus */
    for (let row = -Math.ceil(reach / T / 2); row <= reach / T / 2; row++) {
      let x = -reach / 2 - R() * L;
      while (x < reach / 2) {
        const w = L * (.7 + R() * .7), y = row * T, k = T * .38, bulge = (R() - .5) * 2.5;
        g.beginPath(); g.moveTo(x + k, y); g.quadraticCurveTo(x + w / 2, y + bulge, x + w - k, y); g.lineTo(x + w, y + T / 2); g.lineTo(x + w - k, y + T);
        g.quadraticCurveTo(x + w / 2, y + T + bulge, x + k, y + T); g.lineTo(x, y + T / 2); g.closePath();
        g.fillStyle = skin.film[Math.floor(R() * 3)]; g.fill(); g.strokeStyle = skin.wall[n]; g.stroke();
        if (R() < .7) { g.fillStyle = skin.core; g.beginPath(); g.ellipse(x + w * (.25 + R() * .5), y + T * (.35 + R() * .3), 2.6 - n * .4, 2 - n * .3, R() * 3, 0, 7); g.fill(); }
        x += w;
      }
    }
    return c;
  }
  function swarm(canvas) {
    const g = canvas.getContext("2d"), R = rng(17), list = [], pointer = { x: -999, y: -999, held: null };
    const fine = matchMedia("(hover: hover) and (pointer: fine)"), LENS = 52, trail = [], rings = [];
    let under = {}, lens = false, press = null;
    const scanning = () => document.body.dataset.step === "scan" && !document.body.classList.contains("developing");
    let bred = 0, W = 0, H = 0, t = 0, last = 0, running = !still();
    const born = (x, y) => ({ x, y, vx: (R() - .5) * 16, vy: (R() - .5) * 16, a: (R() - .5) * 2.4, r: 27 + R() * 15, kind: bred++ % window.Specimen.names.length, col: Math.floor(R() * 3), seed: R() * 9 });
    function resize() {
      /* the canvas is as tall as the largest viewport (100lvh), so a phone's address bar sliding
         in or out does not change its size, and the illustration is not redrawn mid-scroll */
      /* some in-app browsers resize the whole frame instead, so on touch screens a small change
         of height alone is ignored, and the first drawing has room to spare below */
      const d = Math.min(2, devicePixelRatio || 1), w = innerWidth, touch = matchMedia("(pointer: coarse)").matches;
      canvas.style.height = "";
      let h = canvas.clientHeight || innerHeight;
      if (touch && w === W && Math.abs(h + 140 - H) < 200) { canvas.style.height = H + "px"; return; }
      if (touch) h += 140;
      canvas.style.height = h + "px";
      if (w === W && h === H) return;
      W = w; H = h; under = {}; canvas.width = W * d; canvas.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
      const wide = W > 900, want = wide ? 10 : 6;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].big) list.splice(i, 1);
      while (list.length < want) { const n = list.length, left = n % 2 === 0; const c = born(wide ? (left ? R() * W * .28 : W * (.72 + R() * .28)) : R() * W, wide ? R() * H : H * (.7 + R() * .3)); if (!wide) c.r *= .7; list.push(c); }
      paint();
    }
    function glass() {
      const x = pointer.x, y = pointer.y;
      const tone = x < window.Scene.stripWidth(W) ? "blue" : "paper", skin = SKINS[tone];
      const sheets = under[tone] || (under[tone] = [0, 1, 2].map(n => sheet(W, H, skin, n)));
      g.save(); g.beginPath(); g.arc(x, y, LENS, 0, 7); g.clip();
      g.fillStyle = skin.ground; g.fillRect(x - LENS, y - LENS, LENS * 2, LENS * 2);
      /* deepest sheet first; each is magnified a different amount, so they slide over one another */
      [2, 1, 0].forEach(n => { const k = [1.3, 1.15, 1][n]; g.globalAlpha = [1, .7, .5][n]; g.drawImage(sheets[n], x - x * k, y - y * k, W * k, H * k); });
      g.globalAlpha = 1;
      list.forEach(c => { if (Math.hypot(c.x - x, c.y - y) < LENS + c.r) { g.save(); g.translate(x, y); g.scale(1.6, 1.6); g.translate(-x, -y); creature(g, c, t); g.restore(); } });
      g.restore();
      g.lineWidth = 3;
      [["#00a0dc", -3], ["#ee3d8b", 3], ["#141418", 0]].forEach(([col, o]) => { g.strokeStyle = col; g.beginPath(); g.arc(x + o, y, LENS, 0, 7); g.stroke(); });
      g.font = '700 12px "Livvic", sans-serif'; g.textAlign = "center";
      const text = "under the surface", tw = g.measureText(text).width + 16, ly = y + LENS + 8 + 22 > H ? y - LENS - 30 : y + LENS + 8;
      g.fillStyle = "#141418"; g.fillRect(x - tw / 2, ly, tw, 20); g.fillStyle = "#fff"; g.fillText(text, x, ly + 14);
    }
    function effects() {
      const now = performance.now();
      while (trail.length && now - trail[0].born > 600) trail.shift();
      while (rings.length && now - rings[0].born > 500) rings.shift();
      trail.forEach(p => { const k = 1 - (now - p.born) / 600, s = Math.ceil(k * 3) * 3; g.fillStyle = INK[p.i % 3]; g.fillRect(p.x - s / 2, p.y - s / 2, s, s); });
      rings.forEach(p => { const k = (now - p.born) / 500; for (let n = 0; n < 24; n++) { const a = n / 24 * 6.283; g.fillStyle = INK[n % 3]; g.fillRect(p.x + Math.cos(a) * (14 + k * 70) - 3, p.y + Math.sin(a) * (14 + k * 70) - 3, 6 * (1 - k) + 1, 6 * (1 - k) + 1); } });
    }
    function paint() { g.clearRect(0, 0, W, H); window.Scene.backdrop(g, W, H, document.body.dataset.step === "scan"); list.forEach(c => creature(g, c, t)); if (scanning()) { effects(); if (lens) glass(); } }
    function step(dt) {
      list.forEach(c => {
        if (c === pointer.held || c.big) return;
        /* near the lens, specimens are drawn in and circle it; very close, they make room */
        const dx = c.x - pointer.x, dy = c.y - pointer.y, d = Math.hypot(dx, dy);
        if (lens && d < 260 && d > 1) { const pull = d > LENS + 30 ? -.35 : 1.6, ux = dx / d, uy = dy / d; c.vx += (ux * pull - uy * .8) * dt * 120; c.vy += (uy * pull + ux * .8) * dt * 120; }
        c.vx += Math.cos(t * .7 + c.seed * 3) * dt * 7; c.vy += Math.sin(t * .9 + c.seed * 5) * dt * 7;
        c.vx *= .985; c.vy *= .985; c.x += c.vx * dt; c.y += c.vy * dt;
        
        const m = 90; if (c.x < -m) c.x = W + m; if (c.x > W + m) c.x = -m; if (c.y < -m) c.y = H + m; if (c.y > H + m) c.y = -m;
      });
    }
    function loop(now) { requestAnimationFrame(loop); if (!running || !scanning() || now - last < (lens ? 15 : 32)) return; const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt; step(dt); paint(); }
    const onControl = e => e.target.closest && e.target.closest("button, input, label, a, select, dialog, .viewer, .bar");
    addEventListener("pointermove", e => {
      const far = Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y);
      pointer.x = e.clientX; pointer.y = e.clientY;
      const c = pointer.held; if (c) { c.vx = (e.clientX - c.x) * 8; c.vy = (e.clientY - c.y) * 8; c.x = e.clientX; c.y = e.clientY; }
      /* the lens is for a mouse or trackpad; on touch, a swipe is left to scroll the page */
      lens = fine.matches && e.pointerType !== "touch" && scanning() && !onControl(e);
      if (lens && running && far > 6) trail.push({ x: e.clientX, y: e.clientY, i: trail.length, born: performance.now() });
      if (!running && (c || lens || e.pointerType !== "touch")) paint();
    });
    document.documentElement.addEventListener("pointerleave", () => { lens = false; pointer.x = pointer.y = -999; if (!running) paint(); });
    canvas.addEventListener("pointerdown", e => {
      press = { x: e.clientX, y: e.clientY };
      if (e.pointerType !== "touch") pointer.held = list.slice().reverse().find(c => Math.hypot(c.x - e.clientX, c.y - e.clientY) < c.r * 1.2) || null;
    });
    /* a tap or click (not a swipe) releases three new specimens */
    canvas.addEventListener("pointerup", e => {
      if (!press || pointer.held || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) return;
      for (let k = 0; k < 3; k++) list.push(born(e.clientX + (R() - .5) * 30, e.clientY + (R() - .5) * 30));
      while (list.length > (W > 900 ? 22 : 12)) list.shift();
      if (running) rings.push({ x: e.clientX, y: e.clientY, born: performance.now() }); else paint();
    });
    const drop = () => { pointer.held = null; press = null; }; addEventListener("pointerup", drop);
    addEventListener("pointercancel", () => { drop(); lens = false; pointer.x = pointer.y = -999; });
    addEventListener("resize", resize);
    addEventListener("motionchange", () => { running = !still(); });
    new MutationObserver(paint).observe(document.body, { attributes: true, attributeFilter: ["data-step"] });
    resize(); requestAnimationFrame(loop);
  }

  /* ---------- developing the scan: the portrait sharpens from coarse dots to fine ones, behind a dithered scan band ---------- */
  function develop(canvas, set, duration, onFrame, onDone) {
    const g = canvas.getContext("2d");
    const start = performance.now(), total = duration;
    const full = make(1, 1), small = make(1, 1), bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    let dead = false;
    function frame(now) {
      if (dead) return;
      const p = total ? Math.min(1, (now - start) / total) : 1, t = (now - start) / 1000;
      window.Onion.draw(canvas, set);
      if (p < 1 && !still()) {
        const W = canvas.width, H = canvas.height, dot = Math.max(3, Math.round(W / 140));
        /* dot size falls in steps, from a few big blocks to the finished print */
        const block = Math.max(1, Math.round(dot * 9 * Math.pow(1 - p, 2)));
        full.width = W; full.height = H; full.getContext("2d").drawImage(canvas, 0, 0);
        small.width = Math.ceil(W / block); small.height = Math.ceil(H / block); small.getContext("2d").drawImage(full, 0, 0, small.width, small.height);
        g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, small.width * block, small.height * block); g.imageSmoothingEnabled = true;
        /* the band is dots too: dense at its leading edge, thinning behind */
        const lead = ((t * .5) % 1) * (H * 1.3), tail = H * .22;
        for (let y = Math.floor(Math.max(0, lead - tail) / dot); y * dot < Math.min(H, lead); y++) {
          const d = 1 - (lead - y * dot) / tail;
          for (let x = 0; x * dot < W; x++) if (d * d * 16 > bayer[(y & 3) * 4 + (x & 3)]) { g.fillStyle = INK[(x + y) % INK.length]; g.fillRect(x * dot, y * dot, dot, dot); }
        }
      }
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      onFrame(p);
      if (p < 1) requestAnimationFrame(frame); else setTimeout(() => { if (!dead) onDone(); }, total ? 250 : 0);
    }
    requestAnimationFrame(frame);
    return () => { dead = true; };
  }
  /* live camera, mirrored and toned like the portrait so the scan reads the same before and after capture */
  function live(video, canvas) {
    const W = 360, H = 480, low = make(W, H), lg = low.getContext("2d", { willReadFrequently: true });
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext("2d"), out = g.createImageData(W, H);
    let last = 0, dead = false;
    function frame(now) {
      if (dead) return; requestAnimationFrame(frame);
      const vw = video.videoWidth, vh = video.videoHeight; if (!vw || now - last < 66) return; last = now;
      const cw = Math.min(vw, vh * .75), ch = cw / .75;
      lg.setTransform(-1, 0, 0, 1, W, 0); lg.drawImage(video, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, W, H);
      tone(lg.getImageData(0, 0, W, H).data, out.data, W, 3);
      g.putImageData(out, 0, 0);
      const y = Math.floor(now / 8) % H; g.fillStyle = "rgba(255,212,0,.9)"; g.fillRect(0, y, W, 2);
    }
    requestAnimationFrame(frame);
    return () => { dead = true; };
  }
  const tone = (src, dst, width, cell) => window.Bitmap.tone(src, dst, width, cell);
  /* stand-in picture when no photo is used: an original head outline in a flat skin tone */
  function sample(tone) {
    const c = make(600, 800), g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 600, 800);
    g.fillStyle = tone; g.beginPath(); g.ellipse(300, 370, 185, 250, 0, 0, 7); g.fill(); g.fillRect(228, 560, 144, 150); g.beginPath(); g.ellipse(300, 830, 260, 150, 0, 0, 7); g.fill();
    g.fillStyle = "rgba(60,30,30,.5)"; [[232, 340], [368, 340]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 34, 14, 0, 0, 7); g.fill(); });
    g.strokeStyle = "rgba(90,40,40,.55)"; g.lineWidth = 8; g.beginPath(); g.moveTo(302, 360); g.quadraticCurveTo(268, 450, 312, 458); g.moveTo(250, 510); g.quadraticCurveTo(300, 535, 350, 510); g.stroke();
    return c;
  }
  window.Riso = { INK, swarm, develop, live, tone, sample, creature, make };

  /* ---------- small art: the same overlapping films, for product layers ---------- */
  const SHAPES = { Cleanse: "M22 36q0-8 10-9v-8h-4v-6h22v4h-10v2h-4v8q14 1 14 9v48q0 8-8 8H30q-8 0-8-8z", Treat: "M26 40q0-7 9-9v-6h-4v-9q9-16 18 0v9h-4v6q9 2 9 9v44q0 8-8 8H34q-8 0-8-8z", Moisturise: "M14 46h52v10q6 2 6 8v18q0 10-12 10H20q-12 0-12-10V64q0-6 6-8z", Seal: "M40 12C52 34 64 50 64 66a24 24 0 0 1-48 0c0-16 12-32 24-54z", Protect: "M20 14h40l-6 62v4h-4v12H30V80h-4v-4z" };
  const COL = { Cleanse: 0, Treat: 1, Hydrate: 0, Moisturise: 2, Seal: 1, Protect: 2 };
  /* drawn like the scan: pixel x-ray with a dense rim, a see-through middle and one ink out of register */
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], drawn = {};
  function pixels(step) {
    if (drawn[step]) return drawn[step];
    const W = 44, H = 54, path = new Path2D(SHAPES[step] || SHAPES.Treat), i = COL[step] || 0, main = INK[i], echo = INK[(i + 1) % 3];
    const c = make(W, H), g = c.getContext("2d", { willReadFrequently: true });
    g.setTransform(.5, 0, 0, .5, 2, 2); g.fill(path);
    const a = g.getImageData(0, 0, W, H).data, inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && a[(y * W + x) * 4 + 3] > 127;
    const depth = (x, y) => { for (let r = 1; r < 7; r++) if (!inside(x - r, y) || !inside(x + r, y) || !inside(x, y - r) || !inside(x, y + r)) return r; return 7; };
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    const dot = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!inside(x, y)) { if (inside(x - 2, y - 2)) dot(x, y, echo); continue; }
      const d = depth(x, y), t = (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16;
      if (d === 1) dot(x, y, "#141418");
      else if (t < 1 - d / 6) dot(x, y, main);
      else dot(x, y, y > 29 && t > .65 ? echo : "#ffffff");
    }
    /* what an x-ray would pick up: the dip tube and the liquid line */
    if (step !== "Seal") for (let y = 8; y < 47; y++) if (inside(22, y)) dot(22, y, "#141418");
    for (let x = 0; x < W; x += 2) if (inside(x, 29)) dot(x, 29, "#141418");
    return (drawn[step] = c.toDataURL());
  }
  function product(step) {
    return `<svg class="ax ax-product" viewBox="0 0 44 54" aria-hidden="true" focusable="false"><image href="${pixels(step)}" width="44" height="54" style="image-rendering:pixelated"/></svg>`;
  }
  window.Art = { product };
})();
