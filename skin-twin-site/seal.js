/* <seal-sticker>: the NEA Seal of Acceptance as a peelable sticker. Drag or tap to peel; tap again to stick it back.
   The seal artwork (img/nea-seal.png) is the association's mark, drawn unaltered. */
(function () {
  "use strict";
  const art = new Image();
  const ready = new Promise((done, fail) => { art.onload = done; art.onerror = fail; });
  art.src = "img/nea-seal.png";
  const off = new Set(), live = new Set();
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

  /* the die-cut: the artwork's own outline, grown by a white rim */
  function cut(W, H, rim) {
    const k = Math.min((W - rim * 2) / art.width, (H - rim * 2) / art.height);
    const w = art.width * k, h = art.height * k, x = (W - w) / 2, y = (H - h) / 2;
    /* the file has a white background: clear only the white that touches the edge */
    const src = canvas(art.width, art.height), s = src.getContext("2d"); s.drawImage(art, 0, 0);
    const d = s.getImageData(0, 0, src.width, src.height), p = d.data, todo = [], seen = new Uint8Array(src.width * src.height);
    for (let i = 0; i < src.width; i++) todo.push(i, i + src.width * (src.height - 1));
    for (let j = 0; j < src.height; j++) todo.push(j * src.width, j * src.width + src.width - 1);
    while (todo.length) {
      const n = todo.pop(); if (seen[n]) continue; seen[n] = 1;
      if (Math.min(p[n * 4], p[n * 4 + 1], p[n * 4 + 2]) < 235) continue;
      p[n * 4 + 3] = 0;
      const i = n % src.width;
      if (i) todo.push(n - 1); if (i < src.width - 1) todo.push(n + 1);
      if (n >= src.width) todo.push(n - src.width); if (n < seen.length - src.width) todo.push(n + src.width);
    }
    s.putImageData(d, 0, 0);
    const shape = colour => {
      const c = canvas(W, H), g = c.getContext("2d");
      for (let a = 0; a < 32; a++) g.drawImage(src, x + Math.cos(a / 32 * Math.PI * 2) * rim, y + Math.sin(a / 32 * Math.PI * 2) * rim, w, h);
      g.drawImage(src, x, y, w, h);
      g.globalCompositeOperation = "source-in"; g.fillStyle = colour; g.fillRect(0, 0, W, H);
      return c;
    };
    const front = shape("#fff"); front.getContext("2d").drawImage(src, x, y, w, h);
    return { front, back: shape("#e4e4ea"), ghost: shape("#8b8b96") };
  }

  class Sticker extends HTMLElement {
    connectedCallback() {
      if (!this.firstChild) {
        this.innerHTML = '<button type="button"><canvas aria-hidden="true"></canvas></button>';
        this.btn = this.firstChild; this.cv = this.btn.firstChild;
        this.btn.addEventListener("pointerdown", e => this.down(e));
        this.btn.addEventListener("pointermove", e => this.move(e));
        this.btn.addEventListener("pointerup", e => this.up(e));
        this.btn.addEventListener("pointercancel", () => { this.drag = null; this.to(this.off ? 1 : 0); });
        /* keyboard and screen reader presses arrive as clicks with no pointer */
        this.btn.addEventListener("click", e => { if (!e.detail) this.set(!this.off); });
      }
      live.add(this);
      this.off = off.has(this.key); this.t = this.off ? 1 : 0; this.label();
      ready.then(() => { if (this.isConnected) { this.build(); this.draw(); } }).catch(() => { this.btn.textContent = "NEA Seal"; });
    }
    disconnectedCallback() { live.delete(this); cancelAnimationFrame(this.raf); }
    get key() { return this.getAttribute("data-key"); }
    build() {
      const size = +this.getAttribute("size") || 96, dpr = Math.min(2, devicePixelRatio || 1);
      this.w = size; this.h = Math.round(size * 1.14); this.pad = Math.round(size * .12); this.dpr = dpr;
      this.cv.width = (this.w + this.pad * 2) * dpr; this.cv.height = (this.h + this.pad * 2) * dpr;
      Object.assign(this.cv.style, { width: this.w + this.pad * 2 + "px", height: this.h + this.pad * 2 + "px", margin: -this.pad + "px" });
      this.img = cut(Math.round(this.w * dpr), Math.round(this.h * dpr), Math.max(3, Math.round(size * .045 * dpr)));
    }
    label() {
      this.btn.setAttribute("aria-label", this.off ? "Stick the NEA Seal back on" : "NEA Seal of Acceptance sticker. Peel it off");
      this.btn.setAttribute("aria-pressed", String(this.off));
      const note = this.hasAttribute("data-note") && this.parentNode.querySelector(".seal-note");
      if (note) note.hidden = !this.off;
    }
    /* t 0 = stuck down, 1 = peeled right off. The fold runs across from the top right corner. */
    draw() {
      if (!this.img) return;
      const g = this.cv.getContext("2d"), { front, back, ghost } = this.img, W = front.width, H = front.height, P = this.pad * this.dpr;
      const nx = Math.SQRT1_2, ny = -Math.SQRT1_2, R = (W + H) * Math.SQRT1_2 / 2;
      const lift = this.off ? this.t : Math.max(this.t, this.hover ? .2 : .11), d = R * (1 - 2 * lift);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height);
      const home = () => g.setTransform(1, 0, 0, 1, P + W / 2, P + H / 2);
      const half = sign => { /* sign -1: still stuck, +1: lifted */
        const L = W + H, fx = nx * d, fy = ny * d, tx = -ny * L, ty = nx * L;
        g.beginPath(); g.moveTo(fx + tx, fy + ty); g.lineTo(fx - tx, fy - ty);
        g.lineTo(fx - tx + sign * nx * L, fy - ty + sign * ny * L); g.lineTo(fx + tx + sign * nx * L, fy + ty + sign * ny * L); g.clip();
      };
      /* the mark it leaves on the surface */
      home(); g.save(); half(1); g.globalAlpha = .16; g.drawImage(ghost, -W / 2, -H / 2); g.restore();
      g.save(); half(-1); g.shadowColor = "rgba(20,20,40,.35)"; g.shadowBlur = 4 * this.dpr; g.shadowOffsetY = this.dpr; g.drawImage(front, -W / 2, -H / 2); g.restore();
      /* the lifted part, folded over along the line, showing its back */
      g.save();
      g.translate(2 * d * nx, 2 * d * ny); g.transform(1 - 2 * nx * nx, -2 * nx * ny, -2 * nx * ny, 1 - 2 * ny * ny, 0, 0);
      g.globalAlpha = this.t > .8 ? Math.max(0, (1 - this.t) * 5) : 1;
      half(1); g.shadowColor = "rgba(20,20,40,.4)"; g.shadowBlur = 10 * this.dpr; g.shadowOffsetX = -2 * this.dpr; g.shadowOffsetY = 4 * this.dpr;
      g.drawImage(back, -W / 2, -H / 2); g.restore();
    }
    to(end) {
      cancelAnimationFrame(this.raf);
      if (still()) { this.t = end; return this.draw(); }
      const from = this.t, at = performance.now();
      const step = now => { const k = Math.min(1, (now - at) / 420); this.t = from + (end - from) * (1 - Math.pow(1 - k, 3)); this.draw(); if (k < 1) this.raf = requestAnimationFrame(step); };
      this.raf = requestAnimationFrame(step);
    }
    set(peeled) {
      live.forEach(s => { if (s.key === this.key) { s.off = peeled; s.label(); s.to(peeled ? 1 : 0); } });
      peeled ? off.add(this.key) : off.delete(this.key);
    }
    down(e) { if (e.button) return; this.drag = { x: e.clientX, y: e.clientY, moved: 0 }; this.btn.setPointerCapture(e.pointerId); }
    move(e) {
      if (!this.drag || this.off) return;
      /* only travel towards the bottom left peels */
      const along = ((this.drag.x - e.clientX) + (e.clientY - this.drag.y)) * Math.SQRT1_2;
      this.drag.moved = Math.max(this.drag.moved, Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y));
      cancelAnimationFrame(this.raf); this.t = Math.max(0, Math.min(.9, along / (this.w * 1.3))); this.draw();
    }
    up(e) {
      const drag = this.drag; this.drag = null; if (!drag) return;
      if (drag.moved < 6) return this.set(!this.off);
      this.set(!this.off && this.t > .35);
    }
  }
  customElements.define("seal-sticker", Sticker);
  document.addEventListener("pointerover", e => hover(e, true));
  document.addEventListener("pointerout", e => hover(e, false));
  function hover(e, on) { const s = e.target.closest && e.target.closest("seal-sticker"); if (s && !s.off && !s.drag) { s.hover = on; s.draw(); } }
})();
