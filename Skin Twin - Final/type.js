/* Print kit: the dithered colour bitmap treatment for the artwork and the portrait. */
(function () {
  "use strict";
  const make = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

  /* ---- colour bitmap ---- */
  const PAL = { white: [255, 255, 255], ink: [20, 20, 24], blue: [29, 95, 158], green: [0, 160, 220], yellow: [255, 212, 0], orange: [238, 61, 139], red: [163, 48, 43], sky: [134, 208, 238], peach: [246, 150, 192] };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
  const bay = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
  /* shrink so each block of `cell` pixels becomes one pixel */
  function low(src, cell) {
    const w = Math.ceil(src.width / cell), h = Math.ceil(src.height / cell), c = make(w, h), g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(src, 0, 0, src.width / cell, src.height / cell);
    return { c, g, w, h, img: g.getImageData(0, 0, w, h) };
  }
  function blocks(l, cell, w, h) {
    l.g.putImageData(l.img, 0, 0);
    const out = make(w, h), g = out.getContext("2d"); g.imageSmoothingEnabled = false;
    g.drawImage(l.c, 0, 0, l.w * cell, l.h * cell); return out;
  }
  const put = (d, i, col, a) => { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = a == null ? 255 : a; };
  /* redraw a canvas in place with the palette, pale areas thinning out to white */
  function dither(canvas, cell) {
    if (!canvas.width || !canvas.height) return;
    const l = low(canvas, cell), d = l.img.data, list = Object.values(PAL);
    for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
      const i = (y * l.w + x) * 4, a = d[i + 3] / 255; if (a < .04) { d[i + 3] = 0; continue; }
      const off = (bay(x, y) - .5) * 70, v = [0, 1, 2].map(k => d[i + k] * a + 255 * (1 - a) + off);
      let best = 1e12, col = list[0];
      for (const p of list) { const dist = (p[0] - v[0]) ** 2 * 3 + (p[1] - v[1]) ** 2 * 4 + (p[2] - v[2]) ** 2 * 2; if (dist < best) { best = dist; col = p; } }
      put(d, i, col, col === PAL.white ? 0 : 255);
    }
    const out = blocks(l, cell, canvas.width, canvas.height), g = canvas.getContext("2d");
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "copy"; g.drawImage(out, 0, 0); g.restore();
  }
  /* an organism as pixel contour lines: its edge, the edges inside it, and a few stray pixels around */
  const WAYS = [["green", "yellow"], ["blue", "peach"], ["green", "sky"]];
  function sticker(src, cell, way) {
    const l = low(src, cell), d = l.img.data, W = l.w, H = l.h, lv = new Uint8Array(W * H), w = WAYS[way % 3];
    for (let p = 0; p < W * H; p++) {
      const i = p * 4, a = d[i + 3] / 255;
      lv[p] = a <= .09 ? 0 : 1 + Math.min(2, Math.floor(Math.min(1, a * (1.25 - (d[i] * 3 + d[i + 1] * 6 + d[i + 2]) / 2550)) * 3));
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = y * W + x, i = p * 4, v = lv[p], n = [x ? lv[p - 1] : 0, x < W - 1 ? lv[p + 1] : 0, y ? lv[p - W] : 0, y < H - 1 ? lv[p + W] : 0];
      if (v && n.includes(0)) put(d, i, PAL[w[0]]);
      else if (v && n.some(q => q < v)) put(d, i, PAL[w[1]]);
      else if (v) put(d, i, PAL.white, 190);
      else if (n.some(q => q) && bay(x, y) < .3) put(d, i, PAL[w[1]]);
      else d[i + 3] = 0;
    }
    return blocks(l, cell, src.width, src.height);
  }
  /* photograph to bitmap: shadows to light through ink, blue, green, orange, yellow, white */
  const RAMP = ["ink", "blue", "green", "orange", "yellow", "white"], AT = [0, .3, .52, .7, .85, .97];
  function tone(src, dst, width, cell) {
    const c = cell || 2;
    for (let i = 0; i < src.length; i += 4) {
      const p = i / 4, x = p % width, y = p / width | 0;
      /* sample the top-left pixel of the block, so dst may be src */
      const j = ((y - y % c) * width + (x - x % c)) * 4, v = (src[j] * 3 + src[j + 1] * 6 + src[j + 2]) / 2550;
      let k = 0; while (k < AT.length - 2 && v > AT[k + 1]) k++;
      const f = Math.max(0, Math.min(1, (v - AT[k]) / (AT[k + 1] - AT[k])));
      const col = PAL[RAMP[f > bay(x / c | 0, y / c | 0) ? k + 1 : k]];
      dst[i] = col[0]; dst[i + 1] = col[1]; dst[i + 2] = col[2]; dst[i + 3] = 255;
    }
  }
  window.Bitmap = { PAL, dither, sticker, tone };
})();
