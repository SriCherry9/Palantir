/* Portrait: the whole captured picture, redrawn as a dithered colour bitmap. Nothing is cut out, moved or laid over it. */
(function () {
  "use strict";
  const make = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  function build(photo) { return { img: photo }; }
  function film(set) {
    if (set.film) return set.film;
    const W = set.img.width, H = set.img.height, c = make(W, H), g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.drawImage(set.img, 0, 0);
    const d = g.getImageData(0, 0, W, H), px = d.data, hist = new Uint32Array(256);
    for (let i = 0; i < px.length; i += 4) hist[(px[i] * 3 + px[i + 1] * 6 + px[i + 2]) / 10 | 0]++;
    /* gentle auto levels, so dim or flat photos still read */
    const at = q => { let n = 0, v = 0; while (v < 255 && (n += hist[v]) < q * W * H) v++; return v; };
    const lo = Math.min(at(.01), 70), hi = Math.max(at(.99), 190), k = 255 / (hi - lo);
    for (let i = 0; i < px.length; i += 4) for (let j = 0; j < 3; j++) px[i + j] = (px[i + j] - lo) * k;
    window.Riso.tone(px, px, W, 3);
    g.putImageData(d, 0, 0);
    return (set.film = c);
  }
  /* p is the progress of developing: the dithers arrive from the top down */
  function draw(canvas, set, p) {
    const src = film(set), W = src.width, H = src.height;
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext("2d");
    g.fillStyle = "#f0f0ee"; g.fillRect(0, 0, W, H);
    const h = p == null ? H : Math.round(H * Math.min(1, p * 1.15));
    if (h) g.drawImage(src, 0, 0, W, h, 0, 0, W, h);
  }
  window.Onion = { build, draw };
})();
