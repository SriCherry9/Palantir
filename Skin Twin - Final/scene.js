/* The poster scene and lettering: a drawn aerial forest strip with a sandy river, pixel contour lines on paper,
   loose outline flowers, and headlines with small dot-and-slit cuts. Everything here is drawn in code. */
(function () {
  "use strict";
  const make = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const stripWidth = W => W > 900 ? Math.min(W * .32, (W - 470) / 2) : Math.round(W * .09);

  function flower(g, x, y, r, ink, turn) {
    g.save(); g.translate(x, y); g.rotate(turn || 0); g.strokeStyle = ink; g.lineWidth = Math.max(1.2, r / 55); g.lineJoin = g.lineCap = "round";
    /* drawn by hand: uneven petals, gone over twice; the seed keeps each flower the same on every repaint */
    const R = rng(Math.round(r) * 7 + 3), at = (a, d) => [Math.cos(a) * d, Math.sin(a) * d];
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + (R() - .5) * .22, len = r * (.86 + R() * .26);
      g.beginPath(); g.moveTo(...at(a - .5, r * .17));
      g.bezierCurveTo(...at(a - .55 - R() * .12, len * .82), ...at(a - .24, len * 1.1), ...at(a + (R() - .5) * .14, len));
      g.bezierCurveTo(...at(a + .3, len * 1.06), ...at(a + .52 + R() * .12, len * .74), ...at(a + .48, r * .18));
      g.stroke();
    }
    g.beginPath(); g.ellipse(0, 0, r * .17, r * .15, .5, 0, 6.6); g.stroke(); g.restore();
  }
  /* aerial view: canopy made of thousands of little crowns, parted by a winding river */
  function forest(w, h, d) {
    const c = make(w * d, h * d), g = c.getContext("2d"), R = rng(91); g.scale(d, d);
    const river = y => w * .62 + Math.sin(y / h * 9.2 + .7) * w * .2 + Math.sin(y / h * 23) * w * .045;
    const half = y => Math.max(7, w * (.085 + .025 * Math.sin(y / h * 14 + 2)));
    g.fillStyle = "#141418"; g.fillRect(0, 0, w, h);
    g.beginPath(); for (let y = -10; y <= h + 10; y += 6) g.lineTo(river(y) - half(y), y); for (let y = h + 10; y >= -10; y -= 6) g.lineTo(river(y) + half(y), y); g.closePath();
    g.fillStyle = "#ffd400"; g.fill(); g.lineWidth = 7; g.strokeStyle = "rgba(122,80,0,.5)"; g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = "rgba(255,240,170,.6)"; g.stroke();
    for (let i = 0; i < w * h / 260; i++) { const y = R() * h; g.fillStyle = R() < .5 ? "rgba(255,240,170,.35)" : "rgba(238,61,139,.25)"; g.fillRect(river(y) + (R() - .5) * half(y) * 1.7, y, 2 + R() * 5, 1.5); }
    const GREENS = ["#0a2a44", "#0d3a5e", "#104a76", "#1d5f9e", "#0f7fb4", "#0f3350", "#00a0dc"];
    for (let i = 0; i < w * h / 62; i++) {
      const x = R() * w, y = R() * h, r = 2.5 + R() * R() * 8;
      if (Math.abs(x - river(y)) < half(y) + r * .55) continue;
      const patch = (Math.sin(x / 47 + y / 83) + Math.sin(y / 39 - x / 61) + 2) / 4;
      g.fillStyle = "rgba(8,8,20,.65)"; g.beginPath(); g.arc(x + r * .45, y + r * .55, r, 0, 7); g.fill();
      g.fillStyle = GREENS[Math.min(6, Math.floor(patch * 5 + R() * 2.4))]; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      for (let k = 0; k < r; k++) { g.fillStyle = R() < .08 ? "rgba(255,212,0,.55)" : "rgba(238,61,139,.45)"; g.fillRect(x - r * .7 + R() * r, y - r * .7 + R() * r, 1.6, 1.6); }
    }
    return c;
  }
  /* pixel contour lines: paint soft shapes small, keep only their edges, blow the pixels up */
  function contours(w, h, inks) {
    const cell = 3, W = Math.ceil(w / cell), H = Math.ceil(h / cell), m = make(W, H), g = m.getContext("2d", { willReadFrequently: true }), R = rng(7);
    g.strokeStyle = "#000"; g.lineCap = "round";
    const ribbon = (pts, width) => { g.lineWidth = width; g.beginPath(); g.moveTo(pts[0] * W, pts[1] * H); g.bezierCurveTo(pts[2] * W, pts[3] * H, pts[4] * W, pts[5] * H, pts[6] * W, pts[7] * H); g.stroke(); };
    ribbon([-.05, .64, .3, .5, .42, .02, .56, .2], W * .065);
    ribbon([.56, .2, .7, .42, .5, .72, .2, .86], W * .065);
    ribbon([.3, 1.05, .55, .72, .72, .98, .82, .62], W * .065);
    ribbon([.82, .62, .9, .36, .96, .6, 1.08, .74], W * .065);
    for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(R() * W, R() * H, 1 + R() * 4, 1 + R() * 3, R() * 3, 0, 7); g.fill(); }
    const src = g.getImageData(0, 0, W, H).data, out = g.createImageData(W, H), on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && src[(y * W + x) * 4 + 3] > 110;
    const INK = inks || [[0, 160, 220], [0, 160, 220], [238, 61, 139], [255, 212, 0], [29, 95, 158]];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const jx = x + Math.round(Math.sin(y * .23) * 1.2), jy = y + Math.round(Math.sin(x * .19) * 1.2);
      if (!on(jx, jy) || (on(jx - 1, jy) && on(jx + 1, jy) && on(jx, jy - 1) && on(jx, jy + 1))) continue;
      const col = INK[Math.floor(Math.abs(Math.sin(Math.floor(x / 22) * 12.9 + Math.floor(y / 22) * 78.2) * 997) % INK.length)], i = (y * W + x) * 4;
      out.data[i] = col[0]; out.data[i + 1] = col[1]; out.data[i + 2] = col[2]; out.data[i + 3] = 255;
    }
    /* a second, broken line runs just inside the first, as on the poster */
    const first = new Uint8ClampedArray(out.data);
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      if (!first[(y * W + x) * 4 + 3]) continue;
      const k = Math.abs(Math.sin(Math.floor(x / 14) * 4.1 + Math.floor(y / 14) * 9.7));
      if (k < .45) continue;
      const i = ((y + 2) * W + x + (k > .75 ? -2 : 2)) * 4, col = INK[k > .7 ? 3 : 2];
      if (!out.data[i + 3]) { out.data[i] = col[0]; out.data[i + 1] = col[1]; out.data[i + 2] = col[2]; out.data[i + 3] = 255; }
    }
    for (let i = 0; i < w * h / 9000; i++) {
      const x = 1 + Math.floor(R() * (W - 2)), y = 1 + Math.floor(R() * (H - 2)), col = INK[Math.floor(R() * 3)];
      [[0, -1], [-1, 0], [1, 0], [0, 1]].forEach(([a, b]) => { const j = ((y + b) * W + x + a) * 4; out.data[j] = col[0]; out.data[j + 1] = col[1]; out.data[j + 2] = col[2]; out.data[j + 3] = 255; });
    }
    g.putImageData(out, 0, 0); return { img: m, w: W * cell, h: H * cell };
  }
  let cache = null, strip = null;
  /* one drawing shared by the header and the page, so the river runs through both without a seam */
  function woods(w, h) {
    const d = Math.min(2, devicePixelRatio || 1);
    if (!strip || strip.w !== w || strip.h !== h) strip = { w, h, img: forest(w, h, d) };
    return strip.img;
  }
  function backdrop(g, W, H, scan) {
    const key = W + "x" + H;
    if (!cache || cache.key !== key) { const s = stripWidth(W); cache = { key, s, lines: contours(W - s, H) }; }
    const s = scan ? cache.s : 0;
    g.save(); g.imageSmoothingEnabled = false; g.globalAlpha = W > 900 ? 1 : .45; g.drawImage(cache.lines.img, cache.s, 0, cache.lines.w, cache.lines.h); g.imageSmoothingEnabled = true; g.globalAlpha = 1;
    if (s) {
      g.drawImage(woods(cache.s, H), 0, 0, s, H);
      if (W > 900) { flower(g, s * .34, H * .3, s * .26, "#ffffff", .25); }
    }
    if (s && W > 900) {
      {
        flower(g, 40, H - 48, 26, "#ffffff", .2);
      }
    }
    g.restore();
  }

  /* the header carries the landing theme: pixel contour lines, kept clear of the logo */
  function header() {
    const bar = document.querySelector(".bar"); if (!bar) return;
    const c = document.createElement("canvas"); c.setAttribute("aria-hidden", "true"); bar.prepend(c);
    const top = document.createElement("canvas"); top.setAttribute("aria-hidden", "true"); top.className = "woods"; c.after(top);
    new ResizeObserver(() => {
      const W = bar.clientWidth, H = bar.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!W || !H) return;
      c.width = Math.round(W * d); c.height = Math.round(H * d);
      const g = c.getContext("2d"), lines = contours(W, 240); g.scale(d, d);
      g.imageSmoothingEnabled = false; g.drawImage(lines.img, 0, (H - lines.h) / 2, lines.w, lines.h); g.imageSmoothingEnabled = true;
      /* a clear patch keeps the logo readable */
      const logo = bar.querySelector(".logo");
      if (logo) { const a = logo.getBoundingClientRect(), b = bar.getBoundingClientRect(); g.clearRect(a.left - b.left - 8, a.top - b.top - 4, a.width + 16, a.height + 8); }
      /* the blue illustration runs up behind the name, on a canvas that only the first page shows */
      top.width = c.width; top.height = c.height;
      const t = top.getContext("2d"); t.scale(d, d);
      const page = document.getElementById("swarm");
      const end = logo ? logo.offsetLeft + logo.offsetWidth + 16 : 0, s = stripWidth(innerWidth), full = (page && page.clientHeight) || innerHeight;
      const w = Math.max(s, end), art = woods(s, full);
      t.drawImage(art, 0, 0, art.width, Math.min(art.height, H * d), 0, 0, s, Math.min(full, H));
      /* where the name is wider than the strip (phones), the canopy carries on beside it */
      if (w > s) t.drawImage(art, 0, 0, art.width, Math.min(art.height, H * d), s, 0, w - s, Math.min(full, H));
    }).observe(bar);
  }
  addEventListener("load", () => document.fonts.ready.then(() => {
    header();
  }));
  window.Scene = { backdrop, flower, stripWidth };
})();
