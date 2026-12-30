(function () {
  "use strict";
  const M = window.Model, $ = id => document.getElementById(id), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KEY = "skin-twin-v1";
  /* typical values for a season, not live readings */
  const PLACES = {
    cp: ["College Park, winter", { temp: 3, hum: 52, uv: 2, aqi: 40, outdoor: 1.5 }],
    hyd: ["Hyderabad, summer", { temp: 38, hum: 35, uv: 10, aqi: 110, outdoor: 2 }],
    sin: ["Singapore", { temp: 31, hum: 80, uv: 9, aqi: 55, outdoor: 2 }],
    dxb: ["Dubai, summer", { temp: 42, hum: 45, uv: 11, aqi: 130, outdoor: 1 }],
    rey: ["Reykjavik, winter", { temp: -1, hum: 75, uv: 0, aqi: 20, outdoor: 1 }],
    den: ["Denver, winter", { temp: -3, hum: 30, uv: 4, aqi: 45, outdoor: 2 }]
  };
  const fresh = () => ({ age: 24, routine: [], env: Object.assign({}, PLACES.cp[1]), inner: { sleep: 7, water: 1.5, stress: 5, foods: [] }, skin: { type: "Normal", redness: 12, shine: 0, texture: 0, tone: "rgb(186,136,110)", area: "Face", source: "sample" }, place: "cp", done: false });
  let state = fresh();
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.done && s.routine.every(r => M.BY[r.id])) state = s; } catch (e) {}
  state.skin.area = "Face";
  /* the routine keeps its own order: cleanser, toner, serums and treatments, moisturiser, sunscreen, oils. Same step: order added. */
  function rank(r) {
    const p = M.BY[r.id], n = (r.name || "").toLowerCase();
    if (p.step === "Cleanse") return 0;
    if (p.spf) return 4;
    if (r.id === "oil" || /\bbody oil\b/.test(n)) return 5;
    if (p.step === "Moisturise") return 3;
    return /\b(toner|tonic|toning)\b/.test(n) ? 1 : 2;
  }
  const order = () => { state.routine.sort((a, b) => rank(a) - rank(b)); };
  const save = () => { order(); try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} syncTwin(); };

  let at = state.age, patch = null, stream = null, block = null, step = "scan";

  /* ---------- camera and skin reading ---------- */
  const video = $("video"), shot = $("shot");
  function stopCam() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; video.hidden = true; }
  async function startCam() {
    const msg = $("camMsg"); msg.hidden = false; msg.textContent = "Waiting for camera permission…";
    try {
      if (!navigator.mediaDevices) throw new Error("none");
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 960 } }, audio: false });
      if (step !== "scan") { s.getTracks().forEach(t => t.stop()); return; }
      stopCam(); stream = s; video.srcObject = s; await video.play();
      video.hidden = false; msg.hidden = true; shot.hidden = true; $("guide").hidden = false;
      $("camStart").hidden = true; $("capture").hidden = false;
    } catch (e) {
      msg.textContent = "The camera is not available here or permission was declined. Upload a photo instead.";
      $("camStart").hidden = false; $("capture").hidden = true;
    }
  }
  let photo = null, spot = [.5, .55];
  function takePhoto(source, w, h, mirror) {
    /* keep the whole picture: a camera frame as the viewer showed it (3:4), an uploaded file with nothing cropped */
    const cw = mirror ? Math.min(w, h * .75) : w, ch = mirror ? cw / .75 : h, k = 800 / Math.max(cw, ch);
    photo = document.createElement("canvas"); photo.width = Math.round(cw * k); photo.height = Math.round(ch * k);
    const g = photo.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, photo.width, photo.height);
    if (mirror) { g.translate(photo.width, 0); g.scale(-1, 1); }
    g.drawImage(source, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, photo.width, photo.height);
    stopCam(); spot = [.33, .56]; $("guide").hidden = true; $("camMsg").hidden = true; $("camStart").hidden = true;
    analyse(); developing(photo);
  }
  let cancel = null, sheets = null;
  function developing(picture) {
    shot.hidden = false; document.body.classList.add("developing"); window.scrollTo(0, 0); $("viewer").classList.add("developing"); $("viewer").classList.remove("empty"); $("scanActions").hidden = true;
    $("camMsg").hidden = true; $("camStart").hidden = true;
    /* dithered from the moment of capture, all through loading */
    sheets = window.Onion.build(picture); window.Onion.draw(shot, sheets);
    const say = msg => { if ($("progress").dataset.msg !== msg) { $("progress").dataset.msg = msg; $("progress").textContent = msg; } };
    say("Finding your face…");
    let dead = false, stop = null;
    cancel = () => { dead = true; if (stop) stop(); };
    window.Face.find(picture).then(pts => {
      if (dead) return;
      say("Dithering your picture…");
      /* let the message paint before the dithering starts */
      setTimeout(() => {
        if (dead) return;
        /* with a face found, read the skin from the cheek rather than a fixed spot */
        if (pts) { spot = [(pts[36][0] - 6) / picture.width, pts[33][1] / picture.height]; analyse(); }
        stop = window.Riso.develop(shot, sheets, 3000,
          p => say(p < 1 ? "Dithering your picture…" : "Ready"),
          () => { cancel = null; morph(() => { go("twin"); updateTwin(); resetScan(); }); });
      }, 30);
    });
  }
  /* from scan to skin layers in one dithered take: the page dissolves around the picture, we dive into the cheek where the skin was read, that surface falls back into the four layers, and the dots clear onto the model. Tap or press a key to skip. */
  const BAYER8 = (() => { let m = [[0]]; for (let n = 1; n < 8; n *= 2) m = [...m.map(r => [...r.map(v => 4 * v), ...r.map(v => 4 * v + 2)]), ...m.map(r => [...r.map(v => 4 * v + 3), ...r.map(v => 4 * v + 1)])]; return m.flat().map(v => (v + .5) / 64); })();
  const INKSET = [[255, 255, 255], [20, 20, 24], [29, 95, 158], [0, 160, 220], [238, 61, 139], [246, 150, 192], [255, 212, 0], [134, 208, 238]];
  let lut = null;
  function inkTable() {
    if (lut) return lut;
    lut = new Uint8Array(32768);
    for (let i = 0; i < 32768; i++) {
      const v = [(i >> 10) * 8 + 4, (i >> 5 & 31) * 8 + 4, (i & 31) * 8 + 4];
      let best = 1e12;
      INKSET.forEach((p, n) => { const d = 3 * (p[0] - v[0]) ** 2 + 4 * (p[1] - v[1]) ** 2 + 2 * (p[2] - v[2]) ** 2; if (d < best) { best = d; lut[i] = n; } });
    }
    return lut;
  }
  function morph(swap) {
    if (window.Motion.paused) return swap();
    const src = document.createElement("canvas"); src.width = shot.width; src.height = shot.height; src.getContext("2d").drawImage(shot, 0, 0);
    const r = shot.getBoundingClientRect(), k = Math.min(r.width / src.width, r.height / src.height);
    const from = { x: r.left + (r.width - src.width * k) / 2, y: r.top + (r.height - src.height * k) / 2, w: src.width * k, h: src.height * k };
    const W = innerWidth, H = innerHeight, cell = W < 700 ? 3 : 4, w = Math.ceil(W / cell), h = Math.ceil(H / cell);
    const c = document.createElement("canvas"); c.className = "morph"; c.setAttribute("aria-hidden", "true"); c.width = w; c.height = h;
    Object.assign(c.style, { left: "0px", top: "0px", width: w * cell + "px", height: h * cell + "px", imageRendering: "pixelated", pointerEvents: "auto" });
    const g = c.getContext("2d", { willReadFrequently: true }), table = inkTable();
    const note = document.createElement("p"); note.className = "morph-note"; note.setAttribute("aria-hidden", "true");
    const mix = (a, b, t) => a + (b - a) * t, ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const span = (t, a, b) => ease(Math.max(0, Math.min(1, (t - a) / (b - a))));
    /* the sampled square: in the raw photo, as fractions so it lines up with the dithered one */
    const side = Math.min(photo.width, photo.height) * .2;
    const sx = Math.max(0, Math.min(photo.width - side, spot[0] * photo.width - side / 2)), sy = Math.max(0, Math.min(photo.height - side, spot[1] * photo.height - side / 2));
    const u = (sx + side / 2) / photo.width, v = (sy + side / 2) / photo.height;
    const tile = document.createElement("canvas"); tile.width = tile.height = 96; tile.getContext("2d").drawImage(photo, sx, sy, side, side, 0, 0, 96, 96);
    const D = Math.max(W, H) * 1.5, k0 = from.w / src.width, k1 = D / (side * src.width / photo.width);
    const INKS = ["#00a0dc", "#ee3d8b", "#86d0ee", "#1d5f9e"];
    let to = null, swapped = false, done = false;
    const turn = () => { if (!swapped) { swapped = true; swap(); } };
    function paint(t) {
      const cover = span(t, 0, .15), dive = span(t, .14, .5), fall = span(t, .5, .74), split = span(t, .62, .82), clear = span(t, .82, 1);
      g.setTransform(1 / cell, 0, 0, 1 / cell, 0, 0); g.imageSmoothingEnabled = true; g.clearRect(0, 0, W, H);
      g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
      if (fall === 0) {
        /* one continuous exponential zoom toward the patch */
        const s = k0 * Math.pow(k1 / k0, dive), cx = mix(from.x + u * from.w, W / 2, dive), cy = mix(from.y + v * from.h, H / 2, dive);
        g.drawImage(src, cx - u * src.width * s, cy - v * src.height * s, src.width * s, src.height * s);
        g.globalAlpha = span(t, .26, .46); g.drawImage(photo, cx - u * src.width * s, cy - v * src.height * s, src.width * s, src.height * s); g.globalAlpha = 1;
      } else {
        /* land on the part of the model that is on screen */
        const b0 = to || { x: W / 2 - 200, y: H / 2 - 150, width: 400, height: 300 }, top = Math.max(0, b0.y), box = { x: b0.x, width: b0.width, y: top, height: Math.max(160, Math.min(H, b0.y + b0.height) - top) };
        const pad = box.width < 560 ? 92 : 175, S = Math.max(30, Math.min((box.width - pad - 24) / 2.45, (box.height - 76) / 2.3));
        const mx = box.x + (box.width - pad) / 2 + 12, my = box.y + box.height * .49, hw = S * 1.05, hh = hw * .42, th = hw * .16, gap = S * .6;
        for (let i = 3; i >= 0; i--) {
          const y = mix(H / 2, my + (i - 1.5) * gap * split, fall), x = mix(W / 2, mx, fall);
          const at = (ax, ay, bx, by) => [x + mix(ax * D / 2, bx * hw, fall), y + mix(ay * D / 2, by * hh, fall)];
          const a = at(-1, -1, 0, -1), b = at(1, -1, 1, 0), d = at(-1, 1, -1, 0), e = at(1, 1, 0, 1);
          if (i && !split) continue;
          const face = pts => { g.beginPath(); pts.forEach((q, n) => n ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); };
          const drop = q => [q[0], q[1] + th * fall];
          [[d, e, .1], [e, b, .35]].forEach(([p, q, shade]) => { face([p, q, drop(q), drop(p)]); g.fillStyle = INKS[i]; g.fill(); g.globalAlpha = shade; g.fillStyle = "#141418"; g.fill(); g.globalAlpha = 1; });
          g.save();
          g.transform((b[0] - a[0]) / 96, (b[1] - a[1]) / 96, (d[0] - a[0]) / 96, (d[1] - a[1]) / 96, a[0], a[1]);
          g.drawImage(tile, 0, 0);
          g.globalAlpha = (i ? .8 : .35) * split; g.fillStyle = INKS[i]; g.fillRect(0, 0, 96, 96);
          g.restore(); g.globalAlpha = 1;
          face([a, b, e, d]); g.strokeStyle = "#141418"; g.globalAlpha = fall; g.lineWidth = cell; g.stroke(); g.globalAlpha = 1;
        }
      }
      /* everything goes through the same ordered dither, and arrives and leaves dot by dot */
      const img = g.getImageData(0, 0, w, h), p = img.data;
      const x0 = from.x / cell, x1 = (from.x + from.w) / cell, y0 = from.y / cell, y1 = (from.y + from.h) / cell;
      const far = Math.hypot(w, h), ox = (from.x + from.w / 2) / cell, oy = (from.y + from.h / 2) / cell;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, b = BAYER8[(y & 7) * 8 + (x & 7)];
        const inside = dive === 0 && x >= x0 && x < x1 && y >= y0 && y < y1;
        const near = Math.hypot(x - ox, y - oy) / far;
        if (!inside && cover < 1 && b > cover * 2.2 - near * 1.2) { p[i + 3] = 0; continue; }
        if (clear && b < clear * 1.8 - (1 - Math.hypot(x - w / 2, y - h / 2) / far) * .8) { p[i + 3] = 0; continue; }
        const off = (b - .5) * 88;
        const n = table[(Math.max(0, Math.min(255, p[i] + off)) >> 3) << 10 | (Math.max(0, Math.min(255, p[i + 1] + off)) >> 3) << 5 | Math.max(0, Math.min(255, p[i + 2] + off)) >> 3];
        p[i] = INKSET[n][0]; p[i + 1] = INKSET[n][1]; p[i + 2] = INKSET[n][2]; p[i + 3] = 255;
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(img, 0, 0);
      const words = t < .14 ? "" : t < .5 ? "Reading your skin" : t < .84 ? "Into the four layers" : "";
      note.textContent = words && words + " · tap to skip"; note.hidden = !words;
    }
    const end = () => { if (done) return; done = true; turn(); c.remove(); note.remove(); removeEventListener("keydown", end); };
    paint(0); document.body.append(c, note);
    c.addEventListener("pointerdown", end); addEventListener("keydown", end);
    const start = performance.now();
    requestAnimationFrame(function frame(now) {
      if (done) return;
      const t = Math.max(0, Math.min(1, (now - start) / 4400));
      /* the screen is fully covered: change pages underneath and find where the model sits */
      if (t >= .2 && !swapped) turn();
      else if (swapped && !to) { const b = $("block").getBoundingClientRect(); if (b.width) to = b; }
      paint(t);
      if (t < 1) requestAnimationFrame(frame); else end();
    });
  }
  function paintSheets() {
    $("onion").hidden = !sheets; if (!sheets) return;
    window.Onion.draw($("print"), sheets);
    $("sheetNote").textContent = "Your whole photo, in colour dithers.";
  }
  function resetScan() {
    if (cancel) cancel(); cancel = null;
    shot.hidden = true; document.body.classList.remove("developing"); $("viewer").classList.remove("developing"); $("scanActions").hidden = false; $("progress").textContent = ""; $("progress").dataset.msg = "";
    $("camMsg").hidden = false; $("camMsg").textContent = "Camera is off."; $("camStart").hidden = false; $("capture").hidden = true; $("guide").hidden = true;
  }
  function lab(r, g, b) {
    const f = v => { v /= 255; return v > .04045 ? Math.pow((v + .055) / 1.055, 2.4) : v / 12.92; };
    const R = f(r), G = f(g), B = f(b), t = v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
    const x = t((R * .4124 + G * .3576 + B * .1805) / .95047), y = t(R * .2126 + G * .7152 + B * .0722), z = t((R * .0193 + G * .1192 + B * .9505) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  function analyse() {
    const size = 120, x = Math.round(spot[0] * photo.width - size / 2), y = Math.round(spot[1] * photo.height - size / 2);
    patch = document.createElement("canvas"); patch.width = patch.height = size;
    patch.getContext("2d").drawImage(photo, x, y, size, size, 0, 0, size, size);
    const d = patch.getContext("2d").getImageData(0, 0, size, size).data, L = [];
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; L.push(lab(d[i], d[i + 1], d[i + 2])[0]); }
    const n = L.length; r /= n; g /= n; b /= n;
    const c = lab(r, g, b), mean = L.reduce((a, v) => a + v, 0) / n;
    const shine = L.filter(v => v > mean + 12).length / n * 100;
    let tex = 0; for (let i = size + 1; i < n - size - 1; i++) tex += Math.abs(L[i] * 4 - L[i - 1] - L[i + 1] - L[i - size] - L[i + size]);
    const s = state.skin;
    Object.assign(s, { redness: Math.round(c[1]), shine: Math.round(shine), texture: +(tex / n).toFixed(1), tone: `rgb(${r | 0},${g | 0},${b | 0})`, source: "photo" });
    s.type = s.redness > 20 ? "Sensitive" : s.shine > 9 ? "Oily" : s.shine > 4 ? "Combination" : s.texture > 9 ? "Dry" : "Normal";
    save();
  }
  function showReading() {
    const s = state.skin;
    $("types").innerHTML = ["Normal", "Dry", "Oily", "Combination", "Sensitive"].map(t => `<button type="button" class="chip" data-type="${t}" aria-pressed="${s.type === t}">${t}</button>`).join("");
    paintSheets(); syncEczema();
  }
  $("types").addEventListener("click", e => { const b = e.target.closest("[data-type]"); if (!b) return; state.skin.type = b.dataset.type; $$("[data-type]").forEach(x => x.setAttribute("aria-pressed", x === b)); save(); if (step === "twin") refresh(); });
  /* skin conditions the person tells us about, as tags, each with product types to look at. Only eczema changes the scores (model.js). */
  const CONDITIONS = [
    ["eczema", "Eczema", [["clCream", "Cream cleansers"], ["cer", "Ceramide creams"], ["ha", "Hyaluronic acid"], ["spfM", "Mineral sunscreens"]], "foaming cleansers, AHA, BHA and retinol"],
    ["acne", "Acne", [["bha", "BHA exfoliants"], ["aze", "Azelaic acid"], ["nia", "Niacinamide"], ["gel", "Gel moisturisers"]], "facial oils and heavy creams"],
    ["rosacea", "Rosacea", [["clCream", "Cream cleansers"], ["aze", "Azelaic acid"], ["cer", "Ceramide creams"], ["spfM", "Mineral sunscreens"]], "AHA, BHA and retinol"],
    ["psoriasis", "Psoriasis", [["clCream", "Cream cleansers"], ["cer", "Ceramide creams"], ["oil", "Facial oils"]], "foaming cleansers and strong exfoliants"],
    ["spots", "Dark spots", [["spfM", "Mineral sunscreens"], ["vitc", "Vitamin C"], ["aze", "Azelaic acid"], ["nia", "Niacinamide"]], "harsh scrubs and unprotected sun"]
  ];
  const hasCondition = id => id === "eczema" ? !!state.skin.eczema : (state.skin.conditions || []).includes(id);
  function syncEczema() {
    $$(".ecz").forEach(box => {
      box.innerHTML = `<p class="label">Skin conditions</p><div class="chips" role="group" aria-label="Skin conditions">${CONDITIONS.map(([id, n]) => `<button type="button" class="chip" data-cond="${id}" aria-pressed="${hasCondition(id)}">${n}</button>`).join("")}</div>`;
    });
  }
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-cond], [data-ecz-type]"); if (!t) return;
    if (t.dataset.eczType) {
      document.querySelector("[data-browse]").click();
      $("catType").value = t.dataset.eczType; $("catType").dispatchEvent(new Event("input"));
      return;
    }
    const box = t.closest(".ecz");
    const id = t.dataset.cond;
    if (id === "eczema") state.skin.eczema = !state.skin.eczema;
    else state.skin.conditions = hasCondition(id) ? state.skin.conditions.filter(x => x !== id) : [...(state.skin.conditions || []), id];
    save(); syncEczema(); box.querySelector(`[data-cond="${id}"]`).focus();
    if (step === "twin") refresh();
  });
  $("camStart").onclick = startCam;
  $("capture").onclick = () => { if (video.videoWidth) takePhoto(video, video.videoWidth, video.videoHeight, true); };
  $("upload").onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image(), url = URL.createObjectURL(f);
    img.onload = () => { takePhoto(img, img.naturalWidth, img.naturalHeight, false); URL.revokeObjectURL(url); };
    img.onerror = () => { $("camMsg").hidden = false; $("camMsg").textContent = "That file could not be read as a photo. Try a JPG or PNG."; };
    img.src = url; e.target.value = "";
  };
  $("takePic").onchange = $("upload").onchange;

  /* ---------- routine set-up ---------- */
  const options = sel => ["Cleanse", "Treat", "Hydrate", "Moisturise", "Seal", "Protect"].map(s => `<optgroup label="${s}">` + M.PRODUCTS.filter(p => p.step === s).map(p => `<option value="${p.id}"${p.id === sel ? " selected" : ""}>${p.name}</option>`).join("") + "</optgroup>").join("");
  $("liveType").innerHTML = options();
  const typeOptions = () => '<option value="">Choose a type</option>' + options();
  const label = r => r.name || M.BY[r.id].name;
  function add(id, when, name) { state.routine.push({ id, when, name: name || "" }); }
  window.Riso.swarm($("swarm"));
  addEventListener("motionchange", () => { if (block) block.playing = !window.Motion.paused; });
  function renderPicked() {
    $$("#drafts [data-f=pos]").forEach(s => { s.innerHTML = positions(); s.value = state.routine.length + 1; });
    if (!$("picked")) return;
    $("picked").innerHTML = state.routine.map((r, i) => `<li>${art(r)}<span>${esc(label(r))}${window.Seal.tag(r.code, r.name)} <small class="hint">${r.name ? M.BY[r.id].name + ", " : ""}${r.when === "Both" ? "AM and PM" : r.when}, reaches ${M.LAYERS[M.BY[r.id].depth].name.toLowerCase()}</small></span><button type="button" class="btn btn-ghost btn-sm" data-move="${i}" aria-label="Move ${esc(label(r))} to an earlier layer"${i ? "" : " disabled"}>↑</button><button type="button" class="btn btn-ghost btn-sm" data-drop="${i}" aria-label="Remove ${esc(label(r))}">Remove</button></li>`).join("");
    $("pickedEmpty").hidden = state.routine.length > 0;
  }
  const art = r => r.img ? `<img class="ax thumb" src="${esc(r.img)}" alt="">` : (window.Catalog && window.Catalog.thumb(r.code)) || window.Art.product(M.BY[r.id].step);
  /* a starter list of well-known products; anything else is recognised from the words in its name */
  const CATALOG = Object.entries({
    clFoam: ["CeraVe Foaming Facial Cleanser", "La Roche-Posay Effaclar Purifying Foaming Gel"],
    clCream: ["CeraVe Hydrating Facial Cleanser", "Cetaphil Gentle Skin Cleanser", "La Roche-Posay Toleriane Hydrating Gentle Cleanser"],
    vitc: ["SkinCeuticals C E Ferulic", "Timeless 20% Vitamin C + E Ferulic Acid Serum", "The Ordinary Vitamin C Suspension 23% + HA Spheres 2%"],
    ha: ["The Ordinary Hyaluronic Acid 2% + B5", "Vichy Minéral 89"],
    nia: ["The Ordinary Niacinamide 10% + Zinc 1%"],
    pep: ["The Ordinary Multi-Peptide + HA Serum"],
    aze: ["The Ordinary Azelaic Acid Suspension 10%", "Paula's Choice 10% Azelaic Acid Booster"],
    ret: ["The Ordinary Retinol 0.5% in Squalane", "La Roche-Posay Retinol B3 Serum"],
    aha: ["The Ordinary Glycolic Acid 7% Toning Solution", "The Ordinary Lactic Acid 10% + HA", "Pixi Glow Tonic"],
    bha: ["Paula's Choice Skin Perfecting 2% BHA Liquid Exfoliant", "The Ordinary Salicylic Acid 2% Solution"],
    gel: ["Neutrogena Hydro Boost Water Gel", "Clinique Moisture Surge"],
    cer: ["CeraVe Moisturizing Cream", "CeraVe PM Facial Moisturizing Lotion"],
    oil: ["The Ordinary 100% Plant-Derived Squalane", "The Ordinary 100% Organic Cold-Pressed Rose Hip Seed Oil"],
    spfC: ["La Roche-Posay Anthelios UVMune 400 Invisible Fluid SPF50+", "Beauty of Joseon Relief Sun", "Neutrogena Ultra Sheer Dry-Touch Sunscreen"],
    spfM: ["CeraVe Hydrating Mineral Sunscreen SPF 50", "EltaMD UV Physical SPF 41"]
  }).flatMap(([id, names]) => names.map(name => ({ id, name })));
  const plain = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const detect = t => (CATALOG.find(c => plain(c.name) === plain(t)) || {}).id || window.Voice.guess(t) || "";
  const usualWhen = id => M.BY[id].spf || id === "vitc" ? "AM" : id === "ret" ? "PM" : "Both";
  const positions = () => Array.from({ length: state.routine.length + 1 }, (_, i) => `<option value="${i + 1}">${i + 1}${i ? "" : " (first on skin)"}</option>`).join("");
  $("catalog").innerHTML = CATALOG.map(c => `<option value="${esc(c.name)}"></option>`).join("");
  function recognise(text, type, when) {
    const id = detect(text); type.value = id; if (id) when.value = usualWhen(id);
    return id ? `Recognised as ${M.BY[id].name.toLowerCase()}.` : text.trim() ? "Not recognised yet. Choose what it is." : "";
  }
  function search(input, list) {
    const words = plain(input.value).split(" ").filter(Boolean);
    const own = words.length ? CATALOG.filter(c => words.every(w => plain(c.name).includes(w))) : [];
    const more = words.length && window.Catalog ? window.Catalog.lookup(words, 8) : [];
    const hits = own.slice(0, more.length ? 3 : 6).concat(more.filter(m => !own.some(c => plain(c.name) === plain(m.name))));
    list.innerHTML = hits.map(c => `<li><button type="button" data-name="${esc(c.name)}" data-id="${c.id}"${c.code ? ` data-code="${esc(c.code)}"` : ""}>${(c.code && window.Catalog.thumb(c.code)) || window.Art.product(M.BY[c.id].step)}<span>${esc(c.name)}${window.Seal.tag(c.code, c.name)}</span><small>${M.BY[c.id].name}</small></button></li>`).join("");
    list.hidden = !hits.length;
  }
  /* picking a match adds it as the last layer, at the usual time for its type */
  function choose(d, input, list, msg) {
    const when = usualWhen(d.id), problem = insert(d.id, when, d.name, state.routine.length + 1, "", d.code);
    msg.textContent = problem || `Added ${d.name}, ${when === "Both" ? "AM and PM" : when}.`;
    if (problem) return;
    input.value = ""; list.hidden = true;
    if (step === "twin") { block.view.selected = state.routine.length - 1; refresh(); }
  }
  /* one search and selection, used on the set-up screen and under the skin model */
  [["dockQ", "dockResults", "dockMsg"]].forEach(ids => {
  const [input, list, msg] = ids.map($);
  input.oninput = () => {
    search(input, list);
    const text = input.value.trim(), id = detect(text);
    msg.textContent = !text || !list.hidden ? "" : id ? `Press Enter to add it as ${M.BY[id].name.toLowerCase()}.` : "No match. Try the product type, such as retinol.";
  };
  input.onkeydown = e => {
    if (e.key !== "Enter") return; e.preventDefault();
    const first = list.querySelector("[data-name]"), name = input.value.trim();
    if (first && !list.hidden) choose(first.dataset, input, list, msg); else if (detect(name)) choose({ id: detect(name), name }, input, list, msg);
  };
  list.onclick = e => { const b = e.target.closest("[data-name]"); if (b) { choose(b.dataset, input, list, msg); input.focus(); } };
  });
  function insert(id, when, name, pos, img, code) {
    if (!id) return "Choose what this product is first.";
    if (state.routine.length >= 9) return "The routine is full at nine layers.";
    state.routine.splice(pos - 1, 0, Object.assign({ id, when, name }, img ? { img } : {}, code ? { code } : {})); save(); renderPicked();
    return "";
  }
  /* a product photo is shrunk before it is kept with the routine */
  function shrink(file, done, fail) {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement("canvas"), k = Math.min(1, 160 / Math.max(img.naturalWidth, img.naturalHeight));
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); done(c.toDataURL("image/jpeg", .8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail("That file could not be read as a photo. Try a JPG or PNG."); };
    img.src = url;
  }
  function drafts(files, list, msg) {
    [...files].forEach(file => {
      shrink(file, data => {
        const li = document.createElement("li"); li.dataset.img = data;
        li.innerHTML = `<img src="${li.dataset.img}" alt="Your product photo"><div class="adder"><label class="field"><span class="label">Product name</span><input class="input" data-f="name" list="catalog" autocomplete="off"></label><label class="field"><span class="label">What it is</span><select class="input" data-f="type">${typeOptions()}</select></label><label class="field"><span class="label">Order among similar products</span><select class="input" data-f="pos">${positions()}</select></label><label class="field"><span class="label">When</span><select class="input" data-f="when"><option>AM</option><option>PM</option><option value="Both">AM and PM</option></select></label><button type="button" class="btn btn-secondary" data-act="add">Add layer</button><button type="button" class="btn btn-ghost" data-act="discard">Discard</button></div><p class="hint" role="status"></p>`;
        li.querySelector("[data-f=pos]").value = state.routine.length + 1;
        list.append(li);
      }, problem => { msg.textContent = problem; });
    });
  }
  [["dockShots", "dockDrafts", "dockMsg"]].forEach(ids => {
  const [picker, list, msg] = ids.map($);
  picker.onchange = () => { drafts(picker.files, list, msg); picker.value = ""; };
  $("dockCam").onchange = e => { drafts(e.target.files, list, msg); e.target.value = ""; };
  list.oninput = e => {
    if (e.target.dataset.f !== "name") return; const li = e.target.closest("li");
    li.querySelector("[role=status]").textContent = recognise(e.target.value, li.querySelector("[data-f=type]"), li.querySelector("[data-f=when]"));
  };
  list.onclick = e => {
    const b = e.target.closest("[data-act]"); if (!b) return; const li = b.closest("li"), v = f => li.querySelector(`[data-f=${f}]`).value;
    const problem = b.dataset.act === "add" ? insert(v("type"), v("when"), v("name").trim(), +v("pos"), li.dataset.img) : "";
    if (problem) { li.querySelector("[role=status]").textContent = problem; return; }
    li.remove(); picker.focus();
    if (step === "twin" && b.dataset.act === "add") { block.view.selected = Math.min(+v("pos"), state.routine.length) - 1; refresh(); msg.textContent = "Added your product."; }
  };
  });
  /* a photo for a product already in the routine */
  let shotFor = null;
  $("rowShot").onchange = e => {
    const file = e.target.files[0]; e.target.value = ""; if (!file) return;
    shrink(file, data => {
      const i = state.routine.indexOf(shotFor); if (i < 0) return;
      shotFor.img = data; save(); refresh(); $("dockMsg").textContent = `Photo added to ${label(shotFor)}.`;
    }, problem => { $("dockMsg").textContent = problem; });
  };
  if ($("picked")) $("picked").onclick = e => {
    const up = e.target.closest("[data-move]");
    if (up) { const i = +up.dataset.move; [state.routine[i - 1], state.routine[i]] = [state.routine[i], state.routine[i - 1]]; renderPicked(); save(); $("picked").children[i - 1].querySelector("button:not(:disabled)").focus(); return; }
    const b = e.target.closest("[data-drop]"); if (!b) return; state.routine.splice(+b.dataset.drop, 1); renderPicked(); save(); $("addName").focus();
  };

  /* ---------- voice ---------- */
  const NAMES = Object.fromEntries(M.PRODUCTS.map(p => [p.id, p.name]));
  function heard(text) {
    const res = window.Voice.parse(text, NAMES, state.routine.map(r => r.id));
    let kept = null;
    res.remove.forEach(id => { const i = state.routine.findIndex(r => r.id === id); if (i >= 0) kept = { i, when: state.routine.splice(i, 1)[0].when }; });
    let full = false, last = null;
    res.add.forEach(a => {
      const swap = String(a.when || "").startsWith("keep:");
      const when = swap ? kept.when : a.when || (M.BY[a.id].spf || a.id === "vitc" ? "AM" : a.id === "ret" ? "PM" : "Both");
      const same = state.routine.findIndex(r => r.id === a.id);
      if (same >= 0) { state.routine[same].when = when; last = same; return; }
      if (state.routine.length >= 9) { full = true; return; }
      if (swap && kept) { state.routine.splice(kept.i, 0, { id: a.id, when, name: "" }); last = kept.i; }
      else { add(a.id, when); last = state.routine.length - 1; }
    });
    save();
    if (step === "twin") { block.view.selected = last; refresh(); } else renderPicked();
    return res.reply + (full ? " The routine is full at nine layers." : "");
  }
  const voices = [];
  $("block").addEventListener("pick", e => { block.view.selected = block.view.selected === e.detail ? null : e.detail; refresh(); });

  /* ---------- about you ---------- */
  const foodChips = () => M.FOODS.map(f => `<button type="button" class="chip" data-food="${f.id}" aria-pressed="${state.inner.foods.includes(f.id)}">${f.name}</button>`).join("");
  function onFood(e) {
    const b = e.target.closest("[data-food]"); if (!b) return;
    const i = state.inner.foods.indexOf(b.dataset.food); i < 0 ? state.inner.foods.push(b.dataset.food) : state.inner.foods.splice(i, 1);
    b.setAttribute("aria-pressed", i < 0); save(); if (step === "twin") refresh();
  }
  $("foodLive").onclick = onFood;
  function fillYou() { $("age").value = state.age; $("ageErr").hidden = true; $("age").removeAttribute("aria-invalid"); }
  $("age").onchange = () => {
    const a = Math.round(+$("age").value), bad = !(a >= 18 && a <= 70);
    $("ageErr").hidden = !bad; $("age").setAttribute("aria-invalid", bad);
    if (bad) return;
    state.age = at = a; $("when").min = a; $("when").value = a; save(); if (step === "twin") refresh();
  };
  /* imported health values go straight to the internal factor sliders */
  function setInner(k, v) { const [, , min, max] = INNER.find(x => x[0] === k); state.inner[k] = +Math.max(min, Math.min(max, v)).toFixed(1); buildControls(); save(); if (step === "twin") refresh(); }
  $("health").onchange = async e => {
    const f = e.target.files[0], msg = $("healthMsg"); if (!f) return;
    e.target.value = "";
    if (/\.(zip|xml)$/i.test(f.name)) {
      msg.textContent = "Reading your Apple Health export. Large files take a while…";
      try {
        const found = await window.AppleHealth.read(f), got = [];
        INNER.forEach(([k]) => { const r = found[k]; if (r) { setInner(k, r.value); got.push(`${k} (${r.days} ${r.days === 1 ? "day" : "days"})`); } });
        msg.textContent = got.length ? `From Apple Health, averaged ${got.join(" and ")}. Stress is unchanged.` : "No sleep or water records were found in that export.";
      } catch (err) { msg.textContent = "That export could not be read. Unzip it and choose export.xml instead."; }
      return;
    }
    try {
      const text = await f.text(); let rows;
      if (/\.json$/i.test(f.name)) { rows = JSON.parse(text); if (!Array.isArray(rows)) rows = [rows]; }
      else { const [head, ...body] = text.trim().split(/\r?\n/).map(l => l.split(",")); rows = body.map(c => Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), c[i]]))); }
      const got = [];
      INNER.forEach(([k]) => { const v = rows.map(r => parseFloat(r[k])).filter(x => !isNaN(x)); if (v.length) { setInner(k, v.reduce((a, b) => a + b, 0) / v.length); got.push(k); } });
      msg.textContent = got.length ? `Averaged ${got.join(", ")} from ${rows.length} rows.` : "No columns named sleep, water or stress were found.";
    } catch (err) { msg.textContent = "That file could not be read. Use CSV with a header row, or JSON."; }
  };

  /* ---------- main view ---------- */
  const ENV = [["temp", "Temperature", -15, 45, 1, v => `${v} °C`], ["hum", "Humidity", 5, 100, 1, v => `${v}%`], ["uv", "UV index", 0, 11, 1, v => v], ["aqi", "Air (AQI)", 0, 300, 5, v => v], ["outdoor", "Outdoors", 0, 8, .5, v => `${v} h`]];
  const INNER = [["sleep", "Sleep", 3, 11, .5, v => `${v} h`], ["water", "Water", 0, 5, .25, v => `${v} L`], ["stress", "Stress", 0, 10, 1, v => `${v} / 10`]];
  /* every slider wears the age ruler: ticks that ink in up to the value, and a pointer with the value */
  function rule(el, v, [, , a, b, , f]) {
    const span = b - a, ticks = 40, at_ = x => (x - a) / span;
    let html = "";
    for (let n = 0; n <= ticks; n++) {
      const x = a + span * n / ticks, end = (n === 0 || n === ticks) && Math.abs(at_(x) - at_(v)) > .2;
      html += `<i class="${x <= v ? "past " : ""}${end || n % 5 === 0 ? "long" : ""}" style="--f:${at_(x)}">${end ? `<b>${x}</b>` : ""}</i>`;
    }
    el.innerHTML = html + `<i class="now past long" style="--f:${at_(v)}"><b>${f(v)}</b></i>`;
  }
  function drag(host) {
    const move = (el, e) => {
      const input = el.previousElementSibling, r = el.getBoundingClientRect(), min = +input.min, max = +input.max, was = input.value;
      input.value = min + Math.max(0, Math.min(1, (e.clientX - r.left - 11) / (r.width - 22))) * (max - min);
      if (input.value !== was) input.dispatchEvent(new Event("input", { bubbles: true }));
    };
    host.onpointerdown = e => { const el = e.target.closest(".tl-ruler"); if (!el || e.button) return; e.preventDefault(); el.setPointerCapture(e.pointerId); move(el, e); };
    host.onpointermove = e => { const el = e.target.closest(".tl-ruler"); if (el && el.hasPointerCapture(e.pointerId)) move(el, e); };
  }
  function controls(host, list, obj, onChange) {
    host.innerHTML = list.map(([k, n, a, b, s, f]) => `<div class="control"><label for="c-${k}"><span>${n}</span><output class="sr-only" id="o-${k}">${f(obj[k])}</output></label><input class="range" type="range" id="c-${k}" min="${a}" max="${b}" step="${s}" value="${obj[k]}" data-k="${k}" aria-valuetext="${f(obj[k])}"><div class="tl-ruler" aria-hidden="true"></div></div>`).join("");
    host.querySelectorAll(".tl-ruler").forEach((el, i) => rule(el, obj[list[i][0]], list[i]));
    drag(host);
    host.oninput = e => { const k = e.target.dataset.k; if (!k) return; const item = list.find(x => x[0] === k), f = item[5]; obj[k] = +e.target.value; rule(e.target.nextElementSibling, obj[k], item); $("o-" + k).textContent = f(obj[k]); e.target.setAttribute("aria-valuetext", f(obj[k])); if (onChange) onChange(); save(); refresh(); };
  }
  function buildControls() {
    const own = () => { state.place = "custom"; $("place").value = "custom"; $("wxSource").textContent = "Your own values."; };
    controls($("envControls"), ENV.slice(0, 2), state.env, own);
    controls($("sunControls"), ENV.slice(2), state.env, own);
    controls($("innerControls"), INNER, state.inner);
    $("foodLive").innerHTML = foodChips(); syncEczema();
  }
  $("place").innerHTML = Object.entries(PLACES).map(([k, [n]]) => `<option value="${k}">${n} (typical)</option>`).join("") + '<option value="spot" disabled>Your pinned place</option><option value="custom">Custom</option>';
  function showSpot() {
    const o = $("place").querySelector('[value="spot"]');
    o.disabled = !state.spot; o.textContent = state.spot ? state.spot.name : "Your pinned place";
  }
  /* one box for the place: typical presets, any city by name, or latitude, longitude */
  function showPlace(force) {
    const q = $("placeQ"); if (!force && document.activeElement === q) return;
    q.value = PLACES[state.place] ? PLACES[state.place][0] : state.place === "spot" && state.spot ? state.spot.name : "Custom conditions";
  }
  let hits = [], looked = 0;
  async function suggest(text) {
    const mine = ++looked, list = $("placeList"), t = text.trim().toLowerCase();
    const presets = Object.entries(PLACES).filter(([, [n]]) => n.toLowerCase().includes(t)).map(([key, [n]]) => ({ key, name: n, note: "typical" }));
    const draw = (found, note) => {
      hits = presets.concat(found); list.hidden = false;
      list.innerHTML = hits.map((h, i) => `<li><button type="button" data-i="${i}"><span>${esc(h.name)}</span>${h.note ? `<small>${h.note}</small>` : ""}</button></li>`).join("") + (note ? `<li class="none">${note}</li>` : hits.length ? "" : '<li class="none">No place by that name.</li>');
    };
    if (t.length < 2) return draw([], t ? "" : "Type to search any city.");
    draw([], "Searching cities…");
    try { const found = await window.SkinPlace.search(text); if (mine === looked) draw(found); } catch (e) { if (mine === looked) draw([], "The city list could not be loaded."); }
  }
  const closePlaces = () => { looked++; $("placeList").hidden = true; };
  function takePlace(h) {
    if (!h) return; closePlaces();
    if (h.key) { $("place").value = h.key; $("place").onchange({ target: $("place") }); } else setSpot({ lat: h.lat, lon: h.lon, name: h.name });
    showPlace(true);
  }
  $("placeQ").onfocus = () => { $("placeQ").select(); suggest(""); };
  $("placeQ").onclick = () => { if ($("placeList").hidden) suggest(""); };
  $("placeQ").oninput = () => suggest($("placeQ").value);
  $("placeList").onmousedown = e => e.preventDefault();
  $("placeList").onclick = e => { const b = e.target.closest("[data-i]"); if (b) takePlace(hits[+b.dataset.i]); };
  $("placePick").onkeydown = e => {
    const items = [...$("placeList").querySelectorAll("button")], at_ = items.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); $("placeQ").focus(); closePlaces(); showPlace(true); }
    else if (e.key === "Enter" && e.target === $("placeQ")) { e.preventDefault(); if (!$("placeList").hidden) takePlace(hits[0]); }
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && items.length && e.target !== $("locate")) { e.preventDefault(); const n = at_ + (e.key === "ArrowDown" ? 1 : -1); (n < 0 ? $("placeQ") : items[Math.min(n, items.length - 1)]).focus(); }
  };
  $("placePick").addEventListener("focusout", e => { if (!$("placePick").contains(e.relatedTarget)) { closePlaces(); showPlace(true); } });
  $("place").onchange = e => {
    const k = e.target.value;
    if (k === "spot" && state.spot) return void setSpot(state.spot);
    if (!PLACES[k]) return; state.place = k; Object.assign(state.env, PLACES[k][1]); buildControls(); $("wxSource").textContent = "Typical values for this place, not a live reading."; save(); refresh();
  };
  /* the claude.ai page blocks outside requests, so live weather only loads in a hosted copy */
  const preview = !!window.claude;
  async function liveWeather({ lat, lon }) {
    const q = `latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}`;
    const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return (await r.json()).current; };
    const w = await get(`https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,relative_humidity_2m,uv_index`);
    const air = await get(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=us_aqi`).catch(() => null);
    const c = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
    const env = { temp: c(w.temperature_2m, -15, 45), hum: c(w.relative_humidity_2m, 5, 100), uv: c(w.uv_index, 0, 11) };
    if (air && air.us_aqi != null) env.aqi = c(air.us_aqi / 5, 0, 60) * 5;
    return env;
  }
  let asked = 0;
  async function setSpot(spot) {
    const out = $("wxSource"), mine = ++asked;
    state.spot = spot; state.place = "spot"; showSpot(); $("place").value = "spot"; out.textContent = `Getting conditions for ${spot.name}…`;
    let env = null, note = "";
    if (!preview) try { env = await liveWeather(spot); note = `Live from Open-Meteo at ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}${env.aqi == null ? "; air pollution unchanged" : ""}. UV is the current hour, so it reads 0 at night.`; } catch (e) {}
    if (!env) try { env = await window.SkinPlace.estimate(spot.lat, spot.lon); note = "Rough estimate from this point's climate type and the month, not live weather. UV is a midday figure. Air pollution is unchanged: set it yourself."; } catch (e) {}
    if (mine !== asked || state.place !== "spot") return;
    if (!env) { out.textContent = `Conditions for ${spot.name} could not be loaded. Move the sliders instead.`; return; }
    Object.assign(state.env, env); buildControls(); out.textContent = `${spot.name}. ${note}`; save(); refresh();
  }
  function locate() {
    const out = $("wxSource");
    const fail = async () => {
      const why = preview ? "This page is not allowed to read your exact location." : "Your exact location was not shared.";
      /* fallback: the city named in the device's time zone, which needs no permission or network */
      try {
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
        if (zone.includes("/") && !zone.startsWith("Etc/")) {
          const city = zone.split("/").pop().replace(/_/g, " ");
          const hit = (await window.SkinPlace.search(city)).find(h => h.name.toLowerCase().startsWith(city.toLowerCase()));
          if (hit) {
            const spot = { lat: hit.lat, lon: hit.lon, name: hit.name };
            await setSpot(spot); showPlace(true);
            if (state.spot === spot) out.textContent = `${why} ${spot.name} is a guess from your time zone: type your city if it's wrong. ${out.textContent.replace(spot.name + ". ", "")}`;
            return;
          }
        }
      } catch (e) {}
      out.textContent = `${why} Type your city instead.`;
    };
    if (!navigator.geolocation) return fail();
    out.textContent = "Finding your location…";
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const lat = coords.latitude, lon = coords.longitude;
      const name = await window.SkinPlace.name(lat, lon).catch(() => window.SkinPlace.coords(lat, lon));
      setSpot({ lat, lon, name });
    }, fail, { timeout: 8000, maximumAge: 600000 });
  }
  $("locate").onclick = locate;

  /* "AM and PM" is scored once: in daylight for sunscreen and retinol (the stricter case), at night for the rest */
  const modelState = (s = state) => Object.assign({}, s, { routine: s.routine.map(r => Object.assign({}, r, { when: r.when === "Both" ? (M.BY[r.id].spf ? "AM" : M.BY[r.id].id === "ret" ? "AM" : "PM") : r.when })) });

  /* ---------- scroll story ---------- */
  const CALM = { env: { temp: 20, hum: 55, uv: 0, aqi: 20, outdoor: 0 }, inner: { sleep: 8, water: 2.5, stress: 0, foods: [] } };
  let chapter = 0;
  /* chapters: conditions, one per product, time, recap */
  const count = () => state.routine.length;
  const timeAt = () => Math.max(1, count()) + 1;
  const productOf = n => n >= 1 && n <= count() ? n - 1 : null;
  const shownState = (ms, n) => n > count() ? ms : Object.assign({}, ms, { routine: ms.routine.slice(0, n) });
  const calmState = (ms, keys) => {
    const env = Object.assign({}, CALM.env), inner = Object.assign({}, CALM.inner);
    keys.forEach(k => { if (k in env) env[k] = ms.env[k]; else inner[k] = ms.inner[k]; });
    return Object.assign({}, ms, { env, inner, routine: [] });
  };
  const diff = (a, b) => Object.fromEntries(M.LAYERS.map(l => [l.id, a[l.id] - b[l.id]]));
  const tone_ = v => v > 0 ? "holds" : v < 0 ? "fails" : "";
  const cell = v => `<td class="${tone_(v)}">${v ? signed(v) : "0"}</td>`;
  const ABBR = { sc: "Barr.", epi: "Epid.", der: "Derm.", hyp: "Hypo" };
  const cols = `<thead><tr><th scope="col">Step</th>${M.LAYERS.map(l => `<th scope="col"><abbr title="${l.short}">${ABBR[l.id]}</abbr></th>`).join("")}</tr></thead>`;
  const tableOf = (label_, rows) => `<div class="scroll" tabindex="0" role="region" aria-label="${label_}, scrollable"><table class="matrix">${cols}<tbody>${rows}</tbody></table></div>`;
  const productName = r => r.name || M.BY[r.id].name;

  function conditionsChapter(ms) {
    const e = ms.env, n = ms.inner, place = PLACES[state.place] ? PLACES[state.place][0] : state.place === "spot" && state.spot ? state.spot.name : "your chosen weather";
    const groups = [["Weather", ["temp", "hum"], `${e.temp} °C, ${e.hum}% humidity`], ["Sun and air", ["uv", "aqi", "outdoor"], `UV ${e.uv}, AQI ${e.aqi}, ${e.outdoor} h out`], ["Sleep, water, stress", ["sleep", "water", "stress"], `${n.sleep} h, ${n.water} L, ${n.stress}/10`], ["Food", ["foods"], n.foods.length ? `${n.foods.length} habit${n.foods.length > 1 ? "s" : ""}` : "none picked"]];
    let keys = [], prev = M.health(calmState(ms, []), state.age);
    const rows = groups.map(([name, add_, what]) => { keys = keys.concat(add_); const h = M.health(calmState(ms, keys), state.age), d = diff(h, prev); prev = h; return `<tr><th scope="row"><span class="subhead">${name}</span><small>${esc(what)}</small></th>${M.LAYERS.map(l => cell(d[l.id])).join("")}</tr>`; }).join("");
    const d = diff(prev, M.health(calmState(ms, []), state.age)), w = M.LAYERS.slice().sort((x, y) => d[x.id] - d[y.id])[0];
    return `<h2 id="h-ch0">Your skin, before any product</h2>
      <p class="lede">In ${esc(place)}, ${d[w.id] < 0 ? `your conditions cost the ${w.short.toLowerCase()} ${-d[w.id]} point${d[w.id] === -1 ? "" : "s"}` : "your conditions take nothing from your layers"}. This is the bare skin every product below has to work on.</p>
      ${tableOf("What your conditions change", rows)}
      <p class="hint">Points against mild weather, good rest and no habits. Change any factor and the story rewrites itself.</p>`;
  }
  /* what adding product i, on top of the ones before it, does to every layer */
  function productChapter(ms, states, i) {
    const r = ms.routine[i], p = M.BY[r.id], s = states[i], name = productName(r), e = ms.env, later = Math.min(75, state.age + 10);
    const before = M.health(shownState(ms, i), state.age), after = M.health(shownState(ms, i + 1), state.age);
    const far = diff(M.health(shownState(ms, i + 1), later), M.health(shownState(ms, i), later));
        const rows = M.LAYERS.map((l, k) => {
      const d = after[l.id] - before[l.id], f = far[l.id];
      /* a layer the product cannot reach, and does not change, is left out of the description */
      if (!d && !f && !p.spf && k > p.depth) return "";
      const v = d || f, note = v ? `<b class="${tone_(v)}">${signed(v)}</b>${d ? "" : ` by ${later}`}` : "";
      const hit = d || f || s.harm.includes(l.id) || (p.spf && s.level !== "fails" && (l.id === "epi" || l.id === "der"));
      return `<li${hit ? ` data-hit="${k}"` : ""}${v ? "" : " hidden"}>${l.short} ${note}</li>`;
    }).join("");
    const when = r.when === "Both" ? "morning and night" : r.when === "PM" ? "at night" : "in the morning";
    return `<div class="status ${s.level}-bg"><p class="verdict big"><b class="subhead"><i class="mk ${s.level}" aria-hidden="true">${MARK[s.level]}</i> ${WORD[s.level]}</b></p>${window.Seal.has(r.code, r.name) ? `${window.Seal.sticker(r.code, r.name, 26, " data-note")}<p class="seal-note" hidden>On the National Eczema Association Seal of Acceptance list: reviewed for known eczema irritants. Checked 29 December 2026. Not a medical certification.</p>` : ""}</div>
      <p class="ch-no subhead">Product ${i + 1} of ${count()} · ${when}</p>
      <div class="ph-head">${art(r)}<h2 class="pname" id="h-ch${i + 1}">${esc(name)}</h2></div>
      <ul class="layers" aria-label="Effect on each layer">${rows}${/<b /.test(rows) ? "" : "<li>No change to layer scores.</li>"}</ul>
      ${reactions(ms, i)}
      ${conditionFit(ms, states, i)}
      ${s.level === "holds" ? "" : `<div class="fold"><h3 class="fold-title">What to change</h3>${fixes(s, i)}</div>`}
      ${buy(r)}`;
  }
  /* how each product type sits with a skin condition: 1 can help, 0 use with care, -1 can aggravate; unlisted types do neither. General guidance, hand-set. */
  const FIT = {
    eczema: { clCream: [1, "Cleanses without stripping much of the barrier"], cer: [1, "Ceramides help repair the barrier and hold water"], ha: [1, "Adds water; seal it with a cream"], spfM: [1, "Mineral filters tend to sting less"], gel: [0, "May be too light during dry patches"], nia: [0, "Can support the barrier, but may sting broken skin"], vitc: [0, "Acidic formulas can sting"], clFoam: [-1, "Foaming washes can strip the barrier"], aha: [-1, "Acids often sting and set off flares"], bha: [-1, "Acids often dry and irritate"], ret: [-1, "Retinol commonly irritates"] },
    acne: { bha: [1, "Salicylic acid helps clear clogged pores"], aze: [1, "Helps with breakouts and the marks they leave"], nia: [1, "Can calm redness and oiliness"], gel: [1, "Moisturises without much weight"], ret: [1, "Helps keep pores clear; start slowly"], clFoam: [1, "Lifts excess oil; avoid over-washing"], aha: [0, "Can smooth texture, but may irritate breakouts"], cer: [0, "Pick a non-comedogenic formula"], spfC: [0, "Pick a non-comedogenic formula"], oil: [-1, "Oils can clog pores"] },
    rosacea: { clCream: [1, "A gentle cleanse with less rubbing"], aze: [1, "Often used to calm redness and bumps"], cer: [1, "Supports a reactive barrier"], spfM: [1, "Sun is a common trigger, and mineral filters are usually gentle"], nia: [0, "Often calming, but patch test first"], vitc: [0, "Acidic formulas can sting"], spfC: [0, "Blocks a common trigger, but some filters sting"], aha: [-1, "Acids often set off redness"], bha: [-1, "Can dry and redden reactive skin"], ret: [-1, "Retinol can trigger flushing"] },
    psoriasis: { clCream: [1, "Cleanses without drying plaques further"], cer: [1, "Softens scale and holds water in"], oil: [1, "Helps soften dry plaques"], bha: [0, "Salicylic acid can soften scale, but may irritate"], ha: [0, "Adds water, but needs a cream on top"], spfM: [0, "Protects from burns, which can trigger new patches"], spfC: [0, "Protects from burns; some filters sting"], clFoam: [-1, "Foaming washes can dry plaques"], aha: [-1, "Strong exfoliation can inflame skin"], ret: [-1, "Over-the-counter retinol can irritate plaques"] },
    spots: { spfM: [1, "Daily sun protection stops spots darkening"], spfC: [1, "Daily sun protection stops spots darkening"], vitc: [1, "Helps even out pigment"], aze: [1, "Helps fade uneven pigment"], nia: [1, "Slows pigment reaching the surface"], ret: [1, "Speeds renewal; needs daytime sunscreen"], aha: [0, "Can fade marks, but needs daytime sunscreen"] }
  };
  /* one product's own effect, counted on top of the steps before it */
  function impact(p, d, s) {
    const list = (sign) => M.LAYERS.filter(l => d[l.id] * sign > 0).map(l => `${Math.abs(d[l.id])} ${sign > 0 ? "to" : "from"} your ${l.short.toLowerCase()}`).join(" and ");
    const parts = [list(1) ? `adds ${list(1)}` : "", list(-1) ? `takes ${list(-1)}` : ""].filter(Boolean).join(" but ");
    if (p.spf && s.level !== "fails") return `Shields your epidermis and dermis from UV${parts ? ", and " + parts : ""}.`;
    return parts ? parts.replace(/^./, c => c.toUpperCase()) + "." : "Changes no layer score today.";
  }
  /* how one product sits with the others in the routine; hand-set, general guidance. Silent when nothing applies. */
  function reactions(ms, i) {
    const a = ms.routine[i].id, acid = id => id === "aha" || id === "bha", active = id => id === "ret" || acid(id), seals = id => !!M.BY[id].seals, spf = id => !!M.BY[id].spf;
    const whenOf = j => state.routine[j].when, meets = j => whenOf(i) === "Both" || whenOf(j) === "Both" || whenOf(i) === whenOf(j);
    const names = test => state.routine.map((r, j) => j !== i && test(r.id, j) ? `<mark class="prod">${esc(productName(ms.routine[j]))}</mark>` : "").filter(Boolean).join(", ");
    const lines = [], add_ = (who, text) => { if (who) lines.push(text(who)); };
    if (a === "ret") add_(names((b, j) => acid(b) && meets(j)), n => `Used at the same time as ${n}, it can irritate. Alternate nights.`);
    if (acid(a)) {
      add_(names((b, j) => b === "ret" && meets(j)), n => `Used at the same time as ${n}, it can irritate. Alternate nights.`);
      add_(names((b, j) => acid(b) && b !== a && meets(j)), n => `With ${n}, it can over-exfoliate.`);
    }
    if (active(a)) add_(names((b, j) => seals(b) && meets(j)), n => `${n} can help soften any irritation from it.`);
    if (a === "ret" || a === "aha") add_(names((b, j) => spf(b) && whenOf(j) !== "PM"), n => `${n} protects the more sun-sensitive skin it leaves.`);
    if (seals(a)) {
      add_(names((b, j) => b === "ha" && meets(j)), n => `Seals in the water from ${n}.`);
      add_(names((b, j) => active(b) && meets(j)), n => `Can help soften irritation from ${n}.`);
    }
    if (a === "ha") add_(names((b, j) => seals(b) && meets(j)), n => `${n} seals its water in.`);
    if (spf(a) && whenOf(i) !== "PM") {
      add_(names(b => b === "ret" || b === "aha"), n => `Protects the skin that ${n} leaves more sun-sensitive.`);
      add_(names(b => b === "vitc"), n => `Pairs well with ${n} for daytime protection.`);
    }
    if (a === "vitc") add_(names((b, j) => spf(b) && whenOf(j) !== "PM"), n => `Pairs well with ${n} for daytime protection.`);
    return lines.length ? `<div class="fold"><h3 class="fold-title">With your other products</h3>${lines.map(t => `<p>${t}</p>`).join("")}</div>` : "";
  }
  /* this product only: nothing is shown for a condition it neither helps nor aggravates */
  function conditionFit(ms, states, i) {
    return CONDITIONS.filter(c => hasCondition(c[0]) && FIT[c[0]][ms.routine[i].id]).map(([id, title]) => {
      const here = FIT[id][ms.routine[i].id];
      const [level, label_] = here[0] < 0 ? ["fails", "Can aggravate it"] : !here[0] ? ["weak", "Use with care"] : states[i].level === "fails" ? ["weak", "Could help, but is failing now"] : ["holds", "Can help"];
      return `<div class="fold"><h3 class="fold-title">With ${id === "spots" ? "dark spots" : title.toLowerCase()}: <i class="mk ${level}" aria-hidden="true">${MARK[level]}</i> ${label_}</h3><p>${here[1]}.</p></div>`;
    }).join("");
  }
  /* one takeaway for the final verdict: every skin condition, the weather, habits and the routine weighed together */
  function takeaway(ms, items, sunless) {
    const mine = CONDITIONS.filter(c => hasCondition(c[0]));
    const called = call => items.filter(x => x.call[1] === call).map(x => `<mark class="prod">${x.name}</mark>`).join(", ");
    /* suggestions must not aggravate any condition; the ones that help most conditions come first */
    const helps = t => mine.filter(([id]) => FIT[id][t] && FIT[id][t][0] > 0).length;
    const safe = t => !ms.routine.some(r => r.id === t) && !mine.some(([id]) => FIT[id][t] && FIT[id][t][0] < 0);
    const ideas = [...new Set(mine.flatMap(c => c[2].map(t => t[0])))].filter(t => safe(t) && !M.BY[t].spf).sort((a, b) => helps(b) - helps(a));
    const sun = sunless ? ["spfM", "spfC"].filter(safe).sort((a, b) => helps(b) - helps(a))[0] : null;
    const add = (sunless ? [sun || "spfM"] : []).concat(ideas).slice(0, 2).map(t => `<mark class="prod new">${t.startsWith("spf") ? "a daytime sunscreen" : M.BY[t].name.toLowerCase()}</mark>`);
    const plan = [["keep", called("Buy")], ["hold off on", called("Hold off")], ["drop", called("Don't buy")], ["add", add.join(" and ")]].filter(x => x[1]).map(x => x.join(" ")).join("; ");
    const h = M.health(ms, state.age), weakest = M.LAYERS.slice().sort((a, b) => h[a.id] - h[b.id])[0], from = drags(ms, weakest.id, h);
    const named = mine.map(([id, title]) => id === "spots" ? "dark spots" : title.toLowerCase());
    const open = mine.filter(([id]) => !items.some(x => x.call[1] === "Buy" && FIT[id][x.r.id] && FIT[id][x.r.id][0] > 0)).map(([id, title]) => id === "spots" ? "dark spots" : title.toLowerCase());
    const list = a => a.length > 1 ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a[0];
    return `<div class="fold"><h3 class="fold-title">Your one takeaway</h3>
      <p><b>${plan.replace(/^./, c => c.toUpperCase())}.</b></p>
      <p>Your ${weakest.short.toLowerCase()} needs the most care, at ${h[weakest.id]} of 100${from ? `, with the most to win back${from}` : ""}.${open.length ? ` Nothing worth buying in your routine targets your ${list(open)} yet.` : ""}</p>
      ${mine.length ? `<p class="hint">Weighs your ${list(named)} together with your weather, habits and routine. General guidance by product type, not medical advice.</p>` : ""}</div>`;
  }
  function timeChapter(ms, states) {
    const lines = ms.routine.map((r, i) => {
      const s = states[i], now = s.runs.find(x => at >= x.from && at <= x.to) || s.runs[s.runs.length - 1];
      /* the line underneath only says what changes with age, so it never repeats the status above */
      const story_ = s.runs.length > 1 ? s.runs.slice(1).map(x => `<span class="run">${{ holds: "recovers", weak: "weakens", fails: "fails" }[x.level]} at ${x.from}</span>`).join(", ").replace(">" + "w", ">W").replace(">f", ">F").replace(">r", ">R") : `No change from ${state.age} to 75`;
      return `<li class="vrow">${art(r)}<div><b>${esc(productName(r))}</b>${window.Seal.tag(r.code, r.name)}<small>${story_}</small></div><span class="pill" title="${WORD[now.level]}"><i class="mk ${now.level}" aria-hidden="true">${MARK[now.level]}</i> ${WORD[now.level]}</span></li>`;
    }).join("");
    return `<h2 id="h-ch${timeAt()}">Then time passes</h2>
      <p class="lede">Scroll or use the age slider.</p>
      <p class="age-big">Age ${at}</p>
      ${lines ? `<ul class="timeline-list">${lines}</ul>` : `<p>No products yet, so this is bare skin ageing.</p>`}`;
  }
  function recapChapter(ms) {
    /* the verdict is always for today's age, whatever the age slider shows */
    const keep = at; at = state.age; const now = verdicts(ms); at = keep;
    const items = ms.routine.map((r, i) => {
      const s = now[i], run = s.runs[0], name = esc(productName(r));
      const clash = CONDITIONS.filter(c => hasCondition(c[0]) && FIT[c[0]][r.id] && FIT[c[0]][r.id][0] < 0).map(c => c[1].toLowerCase());
      const call = s.level === "fails" || clash.length ? ["fails", "Don't buy"] : s.level === "weak" ? ["weak", "Hold off"] : ["holds", "Buy"];
      const why = clash.length ? `It can aggravate ${clash.join(" and ")}.` : s.why.replace(/\.?$/, ".");
      const next = s.runs[1] && { holds: "recovers", weak: "weakens", fails: "fails" }[s.runs[1].level];
      const until = run.to >= 75 ? "Keeps working till age 75." : `Works until age ${run.to}, then ${next}.`;
      return { r, name, call, run, next, html: `<li class="vrow">${art(r)}<div><b>${name}</b><small>${call[1] === "Buy" ? until : esc(why)}</small></div><span class="pill"><i class="mk ${call[0]}" aria-hidden="true">${MARK[call[0]]}</i> ${call[1]}</span><div class="act">${call[1] === "Buy" ? buy(r) : `<button type="button" class="btn btn-ghost btn-sm" data-see="${i + 1}" aria-label="See what to change for ${name}">See what to change</button>`}</div></li>` };
    });
    const keepAge = at; at = state.age;
    const good = items.filter(x => x.call[1] === "Buy"), sunless = !ms.routine.some(r => M.BY[r.id].spf && r.when !== "PM");
    const first = good.slice().sort((a, b) => a.run.to - b.run.to)[0];
    const title = !items.length ? "No verdict yet" : !good.length ? "No, don't buy this stack yet" : good.length === items.length && !sunless ? "Yes, your stack is working" : "Only partly working";
    const ageLine = !first ? "" : first.run.to >= 75 ? `${good.length === items.length ? "Your stack" : "What's marked Buy"} keeps working till age 75.` : `Change your stack at age ${first.run.to + 1}, when <mark class="prod">${first.name}</mark> ${first.next}.`;
    const summary = items.length ? takeaway(ms, items, sunless) : ""; at = keepAge;
    return `<p class="ch-no subhead">Final verdict · age ${state.age}</p>
      <h2 class="subhead" id="h-ch${timeAt() + 1}">${title}</h2>
      ${items.length ? `<p class="verdict"><b class="subhead">${good.length} of ${items.length} worth buying now.</b> ${ageLine}</p>
      ${summary}
      <ul class="timeline-list recap">${items.map(x => x.html).join("")}</ul>` : `<p class="lede">Add a product under Routine to see whether to buy it.</p>`}
      <p class="hint">${esc(conditions())} Estimated by this prototype's rules, not clinical advice.</p>
      <p class="row"><button class="btn btn-secondary btn-sm" type="button" data-top>Back to the start</button></p>`;
  }
  const word = v => v >= 72 ? ["holds", "● good"] : v >= 55 ? ["weak", "▲ strained"] : ["fails", "! poor"];
  /* chapter shells are only rebuilt when the number of products changes, so scroll position holds */
  function shells() {
    const total = timeAt() + 2, box = $("chapters");
    if (box.children.length === total) return;
    box.innerHTML = Array.from({ length: total }, (_, n) => `<section class="chapter${n === timeAt() ? " long" : ""}" id="ch-${n}" aria-labelledby="h-ch${n}"${n ? "" : " hidden"}><div class="card"></div></section>`).join("");
    $("rail").innerHTML = `<ol>${Array.from({ length: total }, (_, n) => `<li><button type="button" data-go-ch="${n}"><span aria-hidden="true">${n + 1}</span></button></li>`).join("")}</ol>`;
    chapter = Math.min(chapter, total - 1);
  }
  const chapterName = (ms, n) => n === 0 ? "Your conditions" : n === timeAt() ? "Over time" : n > timeAt() ? "Final verdict" : ms.routine[n - 1] ? productName(ms.routine[n - 1]) : "No products yet";
  function story(ms, states, h) {
    const total = timeAt() + 2;
    /* product cards you are not reading stay at today's age: if scrolling resized them, the page jumped on the way back up */
    const reading = at; at = state.age; const today = verdicts(ms); at = reading;
    for (let n = 0; n < total; n++) {
      const own = n === chapter ? states : today;
      at = n !== chapter && n > 0 && n < timeAt() ? state.age : reading;
      const html = n === 0 ? "" : n === timeAt() ? timeChapter(ms, states) : n > timeAt() ? recapChapter(ms)
        : ms.routine[n - 1] ? productChapter(ms, own, n - 1) : `<h2 id="h-ch${n}">No products yet</h2><p class="lede">Add one under Routine and it gets its own chapter here.</p>`;
      at = reading;
      const card = $("ch-" + n).firstChild;
      if (card.html !== html) { const focus = card.contains(document.activeElement) && document.activeElement.textContent; const shut = [...card.querySelectorAll("details:not([open])")].map(d => d.dataset.k); const opened = !!card.querySelector("details[data-closed][open]"); card.innerHTML = card.html = html; card.querySelectorAll("details").forEach(d => { d.open = d.hasAttribute("data-closed") ? opened : !shut.includes(d.dataset.k); }); if (focus) { const again = $$("button, a, summary, [tabindex]").find(x => card.contains(x) && x.textContent === focus); if (again) again.focus({ preventScroll: true }); } }
      $("ch-" + n).classList.toggle("on", n === chapter);
    }
    $$("#rail button").forEach((b, n) => { const t = `Chapter ${n + 1}: ${chapterName(ms, n)}`; b.setAttribute("aria-label", t); b.title = t; n === chapter ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current"); });
    const before = chapter === 0 ? M.health(calmState(ms, []), state.age) : productOf(chapter) != null ? M.health(shownState(ms, chapter - 1), state.age) : chapter === timeAt() ? M.health(ms, state.age) : M.health(shownState(ms, 0), at);
    $("scores").innerHTML = M.LAYERS.map(l => { const v = h[l.id], [cls, label_] = word(v), d = v - before[l.id]; return `<li class="${d ? "moved" : ""}"><span class="sc-name">${l.short}</span><b>${v}</b><span class="sc-word"><i class="mk ${cls}" aria-hidden="true">${label_[0]}</i>${label_.slice(1)}</span><span class="sc-d ${tone_(d)}">${d ? signed(d) : ""}</span><i aria-hidden="true"><i style="width:${v}%"></i></i></li>`; }).join("");
    /* dated: today for the current age, the same day in a later year for a projected one */
    const on = new Date(); on.setFullYear(on.getFullYear() + at - state.age);
    $("stageTitle").textContent = `My skin twin ${at === state.age ? "as on" : "as it may be on"} ${on.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })} · age ${at}`;
  }
  /* announce once per chapter, not on every slider move */
  let said = "";
  function announce() {
    const card = $("ch-" + chapter), v = card && card.querySelector(".verdict");
    const head = card && card.querySelector("h2, h3, b");
    const text = head ? `${head.textContent}.${v ? " " + v.textContent : ""}` : "";
    if (text !== said) $("storyLive").textContent = said = text;
  }
  const still = () => window.Motion.paused || matchMedia("(prefers-reduced-motion: reduce)").matches;
  let tween = 0;
  function pose(n) {
    cancelAnimationFrame(tween);
    const i = productOf(n), v = block.view, from = [v.yaw, v.explode], to = [i == null ? -.55 : i % 2 ? -.4 : -.7, i == null ? 0 : 1];
    $("explode").setAttribute("aria-pressed", !!to[1]);
    const set = t => { v.yaw = from[0] + (to[0] - from[0]) * t; v.explode = from[1] + (to[1] - from[1]) * t; block.render(); };
    if (still()) return set(1);
    const start = performance.now();
    const run = now => { const t = Math.min(1, Math.max(0, (now - start) / 500)); set(t * (2 - t)); if (t < 1) tween = requestAnimationFrame(run); };
    tween = requestAnimationFrame(run);
  }
  function enter(n) {
    if (n === chapter) return;
    chapter = n;
    /* past the time chapter the labels stay as they are at 75; above it they show today */
    if (n !== timeAt()) at = n > timeAt() ? 75 : state.age;
    block.view.selected = productOf(n);
    refresh(); pose(n); announce();
  }
  const narrow = () => matchMedia("(max-width: 55.99rem)").matches;
  /* on a phone the model goes first, in the document too, so reading and tab order match what is on screen */
  const phone = matchMedia("(max-width: 55.99rem)");
  const arrange = () => { const left = document.querySelector("#s-twin .left"), fig = left.querySelector(".figure"); phone.matches ? left.prepend(fig) : left.append(fig); };
  phone.addEventListener("change", () => { arrange(); dispatchEvent(new Event("resize")); }); arrange();
  /* the line a chapter's top has to cross to take over */
  const trigger = () => innerHeight * (narrow() ? .8 : .55);
  let ticking = false, scrolled = -1;
  function onScroll() {
    if (ticking || step !== "twin" || !block) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      if (!count()) { enter(0); pickLayer(null); scrolled = -1; return; }
      const line = trigger(); let n = 1;
      $$(".chapter").forEach((c, i) => { if (!c.hidden && c.getBoundingClientRect().top < line) n = i; });
      enter(n);
      /* within a product chapter, the model selects each affected layer in turn; the story text stays as it is */
      let k = null;
      const hits = $$(`#ch-${n} [data-hit]`);
      if (hits.length) { const r = $("ch-" + n).getBoundingClientRect(), p = Math.min(.999, Math.max(0, (line - r.top) / r.height)); k = +hits[Math.floor(p * hits.length)].dataset.hit; }
      pickLayer(k);
      /* in the time chapter, scrolling moves the age */
      if (n === timeAt() && !still()) {
        const r = $("ch-" + n).getBoundingClientRect(), p = Math.min(1, Math.max(0, (line - r.top) / (r.height * .7)));
        const age = state.age + Math.round(p * (75 - state.age));
        if (age !== scrolled) { scrolled = age; if (age !== at) { at = age; refresh(); } }
      } else scrolled = -1;
    });
  }
  /* a layer chosen by hand stays until scrolling reaches the next one */
  let beat = "";
  function pickLayer(k) {
    const next = `${chapter}:${k}`; if (next === beat) return; beat = next;
    block.view.layer = k; block.render(); markLayer();
  }
  function markLayer() {
    const k = block.view.layer;
    $$("#layerpick [data-layer]").forEach(x => x.setAttribute("aria-pressed", x.dataset.layer === (k === null ? "" : String(k))));
    
    $$("#scores > li").forEach((li, n) => li.classList.toggle("now", n === k));
  }
  let jumping = 0;
  const jump = n => { clearTimeout(jumping); jumping = setTimeout(() => { jumping = 0; }, 1200); $("ch-" + n).scrollIntoView({ behavior: still() ? "auto" : "smooth", block: "start" }); };
  /* the age ruler scrubs too: press or drag anywhere on it (keyboard users have the slider) */
  const scrub = e => {
    const when = $("when"), r = $("ruler").getBoundingClientRect(), min = +when.min, max = +when.max;
    const age = Math.round(min + Math.max(0, Math.min(1, (e.clientX - r.left - 11) / (r.width - 22))) * (max - min));
    if (age !== +when.value) { when.value = age; when.dispatchEvent(new Event("input", { bubbles: true })); }
  };
  $("ruler").addEventListener("pointerdown", e => { if (e.button) return; e.preventDefault(); $("ruler").setPointerCapture(e.pointerId); scrub(e); });
  $("ruler").addEventListener("pointermove", e => { if ($("ruler").hasPointerCapture(e.pointerId)) scrub(e); });
  $("rail").onclick = e => { const b = e.target.closest("[data-go-ch]"); if (b) jump(+b.dataset.goCh); };
  $("toStory").onclick = () => { jump(1); const h = $("h-ch1"); h.tabIndex = -1; h.focus({ preventScroll: true }); };
  $("chapters").addEventListener("click", e => { if (e.target.closest("[data-top]")) jump(1); const see = e.target.closest("[data-see]"); if (see) jump(+see.dataset.see); });
  /* a product's number in the routine opens its chapter */
  $("dock").addEventListener("click", e => { const b = e.target.closest("[data-sel]"); if (b) jump(+b.dataset.sel + 1); });
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  /* keyboard users: focus in the story drives the model, and nothing hides under the pinned model on a phone */
  document.querySelector("#s-twin .story").addEventListener("focusin", e => {
    if (!e.target.matches(":focus-visible") || e.target.closest(".figure")) return;
    requestAnimationFrame(() => {
      const fig = document.querySelector(".figure").getBoundingClientRect(), top = e.target.getBoundingClientRect().top;
      if (narrow() && getComputedStyle(document.querySelector(".figure")).position === "sticky" && top < fig.bottom + 8) scrollBy({ top: top - fig.bottom - 8, behavior: "auto" });
      const c = e.target.closest(".chapter");
      if (c) enter($$(".chapter").indexOf(c));
    });
  });

  function refresh() {
    const ms = modelState(); shells(); const shown = shownState(ms, chapter), h = M.health(shown, at);
    /* cards above can change height with age: hold the chapter being read still, or scrolling up bounces */
    const pin = chapter > 1 && $("ch-" + chapter), was = pin ? pin.getBoundingClientRect().top : 0;
    const states = verdicts(ms);
    /* one product is always traced, so the model has its details to show */
    block.view.selected = productOf(chapter);
    block.update({ health: h, routine: shown.routine.map((r, i) => ({ depth: M.BY[r.id].depth, level: states[i].level, name: label(state.routine[i]), gain: M.contribution(ms, i, at) })), patch, tone: state.skin.tone, plate: [`plate.0${["Face", "Neck", "Arm", "Hand"].indexOf(state.skin.area) + 1}  ${state.skin.area.toLowerCase()}`, `exposure: age ${at}`], uv: shown.env.uv, pol: Math.max(0, (shown.env.aqi - 40) / 200) });
    $("block").setAttribute("aria-label", `Skin cross-section at age ${at}. ` + M.LAYERS.map(l => `${l.name} ${h[l.id]} of 100`).join(", "));
    $("when").value = at; const ahead = at === state.age ? "today" : `in ${at - state.age} ${at - state.age === 1 ? "year" : "years"}`;
    $("whenOut").innerHTML = `<b>${at}</b><span>${ahead}</span>`; rule($("ruler"), at, ["age", "Age", state.age, 75, 1, String]);
    $("when").setAttribute("aria-valuetext", `${at}, ${ahead}`);
    showPlace(); spark(); renderSets(); dock(states); routine(ms, states, h); table(ms, M.health(ms, at)); story(ms, states, h); markLayer();
    if (pin && !jumping) { const moved = pin.getBoundingClientRect().top - was; if (Math.abs(moved) >= 1) scrollBy({ top: moved, behavior: "instant" }); }
    /* no products, no story: the model and factors take the full width */
    const box = document.querySelector("#s-twin .story");
    if (box.classList.contains("bare") !== !count()) { box.classList.toggle("bare", !count()); requestAnimationFrame(() => dispatchEvent(new Event("resize"))); }
  }
  /* Verdict for one product at one age. Weather sets how well it performs; the health of the layer it mainly
     targets (age, sleep, water, stress, food, sun, pollution, routine) says whether that is enough. Hand-set rules. */
  const mainLayer = p => p.spf ? "der" : Object.keys(p.fx).sort((a, b) => p.fx[b] - p.fx[a])[0];
  const WORD = { holds: "Working", weak: "Weakened", fails: "Failing" }, MARK = { holds: "●", weak: "▲", fails: "!" };
  function verdicts(ms) {
    const ages = []; for (let a = state.age; a <= 75; a++) ages.push(a);
    const health = ages.map(a => M.health(ms, a)), now = health[at - state.age] || M.health(ms, at);
    return ms.routine.map((r, i) => {
      const p = M.BY[r.id], base = M.productState(r, ms.env, ms.routine, ms.skin), key = mainLayer(p), night = p.spf && r.when === "PM";
      const judge = h => night || base.level === "fails" || h[key] < 55 ? "fails" : base.level === "weak" || h[key] < 72 ? "weak" : "holds";
      const runs = [];
      health.forEach((h, n) => { const level = judge(h), last = runs[runs.length - 1]; if (last && last.level === level) last.to = ages[n]; else runs.push({ level, from: ages[n], to: ages[n] }); });
      const level = judge(now), layer = M.LAYERS.find(l => l.id === key).short.toLowerCase();
      let why = night ? "Worn only at night, so it blocks no sun." : base.why;
      if (!why) why = level === "holds" ? `Your ${layer} is in good shape.` : `Your ${layer} is ${level === "weak" ? "strained" : "poor"}${drags(ms, key, now)}.`;
      return { level, why, runs, key, harm: Object.keys(M.productState(r, ms.env, ms.routine, ms.skin).harm), base: night ? why : base.why, score: now[key], drag: now[key] < 72 ? drags(ms, key, now) : "", gain: M.contribution(ms, i, at) };
    });
  }
  /* the two factors pulling a layer down the most: what each would give back if it were ideal */
  function drags(ms, key, now) {
    const env = o => Object.assign({}, ms, { env: Object.assign({}, ms.env, o) }), inner = o => Object.assign({}, ms, { inner: Object.assign({}, ms.inner, o) });
    const good = ms.inner.foods.filter(id => Object.values(M.FOODS.find(f => f.id === id).fx).every(v => v > 0));
    const cases = [["age", ms, ms.age], ["short sleep", inner({ sleep: Math.max(8, ms.inner.sleep) })], ["stress", inner({ stress: 0 })], ["low water", inner({ water: Math.max(2.5, ms.inner.water) })], ["food", inner({ foods: good })], ["sun", env({ uv: 0 })], ["weather", env({ temp: 20, hum: 55 })], ["pollution", env({ aqi: Math.min(20, ms.env.aqi) })]];
    const top = cases.map(([name, s, a]) => [name, M.health(s, a || at)[key] - now[key]]).filter(c => c[1] >= 2).sort((a, b) => b[1] - a[1]).slice(0, 2);
    return top.length ? " from " + top.map(c => c[0]).join(" and ") : "";
  }
  /* try a changed copy of the set-up and score the product in position i the same way verdicts() does */
  const RANK = { fails: 0, weak: 1, holds: 2 };
  function evaluate(s, i) {
    const ms = modelState(s), r = ms.routine[i], p = M.BY[r.id], base = M.productState(r, ms.env, ms.routine, ms.skin), score = M.health(ms, at)[mainLayer(p)];
    return (p.spf && r.when === "PM") || base.level === "fails" || score < 55 ? "fails" : base.level === "weak" || score < 72 ? "weak" : "holds";
  }
  const then = level => `<span><i class="mk ${level}" aria-hidden="true">${MARK[level]}</i> then ${WORD[level].toLowerCase()}</span>`;
  const example = id => (CATALOG.find(c => c.id === id) || { name: M.BY[id].name }).name;
  function picture(id) {
    const hit = window.Catalog && window.Catalog.lookup(plain(example(id)).split(" "), 1, id)[0];
    return (hit && window.Catalog.thumb(hit.code)) || window.Art.product(M.BY[id].step);
  }
  function fixes(s, i) {
    if (s.level === "holds") return '<p class="fix">Nothing to change.</p>';
    const row = state.routine[i], p = M.BY[row.id], better = level => RANK[level] > RANK[s.level];
    const withRoutine = routine => Object.assign({}, state, { routine });
    const changed = o => withRoutine(state.routine.map((r, n) => n === i ? Object.assign({}, r, o) : r));
    const item = (text, level, button) => `<li><span>${text} ${then(level)}</span>${button || ""}</li>`;
    const todo = [];
    [["PM", "Use it at night only"], ["AM", "Use it in the morning"]].forEach(([when, text]) => {
      if (row.when === when) return;
      const level = evaluate(changed({ when }), i);
      if (better(level)) todo.push(item(text + ".", level, `<button type="button" class="btn btn-secondary btn-sm" data-when="${when}">Change</button>`));
    });
    const addOn = (ids, text) => {
      if (state.routine.length >= 9) return;
      const best = ids.filter(id => !state.routine.some(r => r.id === id)).map(id => ({ id, level: evaluate(withRoutine(state.routine.concat({ id, when: usualWhen(id), name: "" })), i) })).filter(c => better(c.level)).sort((a, b) => RANK[b.level] - RANK[a.level])[0];
      if (best) todo.push(item(`${text}: <mark class="prod new">${M.BY[best.id].name.toLowerCase()}</mark>.`, best.level, `<button type="button" class="btn btn-secondary btn-sm" data-plus="${best.id}" aria-label="Add ${M.BY[best.id].name}">Add</button>`));
    };
    if (!state.routine.some(r => M.BY[r.id].spf && r.when !== "PM")) addOn(["spfM", "spfC"], "Add a sunscreen");
    if (!state.routine.some(r => M.BY[r.id].seals)) addOn(["cer", "gel", "oil"], "Seal in water");
    const inner = state.inner, bad = inner.foods.filter(id => Object.values(M.FOODS.find(f => f.id === id).fx).some(v => v < 0));
    const habits = [];
    if (inner.sleep < 8) habits.push(["Sleep 8 hours", "inner", { sleep: 8 }]);
    if (inner.water < 2.5) habits.push(["Drink 2.5 L of water", "inner", { water: 2.5 }]);
    if (inner.stress > 2) habits.push(["Bring stress down to 2", "inner", { stress: 2 }]);
    if (bad.length) habits.push(["Cut " + bad.map(id => M.FOODS.find(f => f.id === id).name.toLowerCase()).join(", "), "inner", { foods: inner.foods.filter(id => !bad.includes(id)) }]);
    if (state.env.outdoor > 1) habits.push(["Spend 1 hour or less outdoors", "env", { outdoor: 1 }]);
    const apply = list => list.reduce((copy, [, group, o]) => Object.assign({}, copy, { [group]: Object.assign({}, copy[group], o) }), state);
    let helped = 0;
    habits.forEach(h => { const level = evaluate(apply([h]), i); if (better(level)) { helped++; todo.push(item(h[0] + ".", level)); } });
    if (!helped && habits.length > 1) { const level = evaluate(apply(habits), i); if (better(level)) todo.push(item("All together: " + habits.map(h => h[0].toLowerCase()).join(", ") + ".", level)); }
    const others = M.PRODUCTS.filter(q => q.id !== row.id && !!q.spf === !!p.spf && (p.spf || mainLayer(q) === mainLayer(p)) && !state.routine.some(r => r.id === q.id))
      .map(q => ({ q, level: evaluate(changed({ id: q.id, when: usualWhen(q.id), name: "" }), i) })).filter(c => better(c.level))
      .sort((a, b) => RANK[b.level] - RANK[a.level] || (b.q.step === p.step) - (a.q.step === p.step)).slice(0, 3);
    return `<div class="fix"><p><b>What to change</b></p>${todo.length ? `<ul>${todo.join("")}</ul>` : "<p>No change to timing, routine or habits lifts it at this age and in this weather.</p>"}
      <p class="subhead">Or switch the product</p>${others.length ? `<ul>${others.map(({ q, level }) => `<li>${picture(q.id)}<span>${esc(example(q.id))}${window.Seal.tag("", example(q.id))}<small>${q.name}</small> ${then(level)}</span><button type="button" class="btn btn-secondary btn-sm" data-alt="${q.id}" aria-label="Use instead: ${esc(example(q.id))}">Use instead</button></li>`).join("")}</ul>` : "<p>No other product type for this job does better here.</p>"}</div>`;
  }
  function conditions() {
    const e = state.env, n = state.inner, place = PLACES[state.place] ? PLACES[state.place][0] + " (typical)" : state.place === "spot" && state.spot ? state.spot.name : "Your weather values";
    const food = n.foods.map(id => M.FOODS.find(f => f.id === id).name.toLowerCase()).join(", ");
    return `${place}: ${e.temp} °C, ${e.hum}% humidity, UV ${e.uv}, AQI ${e.aqi}, ${e.outdoor} h outdoors. ${state.skin.type} skin, sleep ${n.sleep} h, water ${n.water} L, stress ${n.stress}/10${food ? ", " + food : ""}.`;
  }
  function glance(s, i) {
    const range = r => r.from === r.to ? r.from : r.to === 75 ? r.from + "+" : `${r.from}–${r.to}`;
    return `<div class="glance"><p class="verdict ${s.level}"><b>${MARK[s.level]} ${WORD[s.level]}</b> at age ${at}</p>
      <p class="cond">${esc(conditions())}</p>
      <dl class="hits">${M.LAYERS.map(l => { const v = s.gain[l.id]; return `<div class="${l.id === s.key ? "main" : ""}"><dt>${l.id === "hyp" ? "Hypo" : l.id === "epi" ? "Epid." : l.short}</dt><dd class="${v > 0 ? "holds" : v < 0 ? "fails" : ""}">${v ? signed(v) : "–"}</dd></div>`; }).join("")}</dl>
      <p class="ranges sr-only">${s.runs.map(r => `<span class="${r.level}">${MARK[r.level]} ${WORD[r.level]} ${range(r)}</span>`).join("")}</p>
      <p class="reason">${s.level === "holds" ? esc(s.why) : "<b>Why:</b> " + esc([s.base ? s.base.replace(/\.?$/, ".") : "", s.score < 72 ? `Your ${M.LAYERS.find(l => l.id === s.key).short.toLowerCase()} scores ${s.score} of 100 and needs 72${s.drag}.` : ""].filter(Boolean).join(" "))}</p>
      ${fixes(s, i)}</div>`;
  }
  function spark() {
    const ms = modelState(), a0 = state.age, x = a => 4 + (a - a0) / (75 - a0) * 592, styles = { sc: ["#141418", ""], epi: ["#ee3d8b", "7 4"], der: ["#00a0dc", ""], hyp: ["#1d5f9e", "2 4"] };
    const series = M.LAYERS.map(l => ({ id: l.id, pts: [] }));
    for (let a = a0; a <= 75; a++) { const h = M.health(ms, a); series.forEach(s => s.pts.push(`${x(a).toFixed(1)},${(88 - h[s.id] * .84).toFixed(1)}`)); }
    $("spark").innerHTML = [55, 72].map(v => `<line x1="0" x2="600" y1="${88 - v * .84}" y2="${88 - v * .84}" stroke="#d8d8de" vector-effect="non-scaling-stroke"/>`).join("") +
      series.map(s => `<polyline fill="none" stroke="${styles[s.id][0]}" stroke-dasharray="${styles[s.id][1]}" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${s.pts.join(" ")}"/>`).join("") +
      `<line x1="${x(at)}" x2="${x(at)}" y1="0" y2="90" stroke="#141418" vector-effect="non-scaling-stroke"/>`;
  }
  /* retailer search pages: no prices or stock are known here */
  const SHOPS = [["Amazon", "https://www.amazon.com/s?k="], ["Sephora", "https://www.sephora.com/search?keyword="], ["Nykaa", "https://www.nykaa.com/search/result/?q="]];
  const buy = r => `<p class="buy"><span>${r.name ? "Find it online" : "Shop this type"}:</span>${SHOPS.map(([shop, url]) => `<a href="${url + encodeURIComponent(label(r))}" target="_blank" rel="noopener noreferrer" aria-label="Search ${shop} for ${esc(label(r))}, opens in a new tab">${shop}</a>`).join("")}</p>`;
  const signed = v => v > 0 ? "+" + v : v < 0 ? "−" + -v : "0";
  function routine(ms, states) {
    const focus = document.activeElement && document.activeElement.id;
    $("routine").innerHTML = state.routine.length ? state.routine.map((r, i) => {
      const s = states[i], p = M.BY[r.id], c = M.contribution(ms, i, at), n = esc(label(r));
      return `<li class="${block.view.selected === i ? "on" : ""}"><div class="top">${art(r)}<button type="button" id="sel-${i}" class="btn btn-ghost btn-sm" data-sel="${i}" aria-pressed="${block.view.selected === i}">${i + 1}. ${n}${window.Seal.tag(r.code, r.name)}</button><button type="button" id="up-${i}" class="btn btn-ghost btn-sm" data-up="${i}" aria-label="Move ${n} earlier"${i ? "" : " disabled"}>↑</button><button type="button" id="rm-${i}" class="btn btn-ghost btn-sm" data-rm="${i}" aria-label="Remove ${n}">✕</button></div>
      <label class="field"><span class="sr-only">Switch ${n} for</span><select class="input" id="sw-${i}" data-swap="${i}">${options(r.id)}</select></label>
      <p class="state ${s.level}">${s.level === "holds" ? "● Working" : s.level === "weak" ? "▲ Weakened" : "✕ Failing"} <span class="hint">· ${r.when === "Both" ? "AM and PM" : r.when}</span></p>
      <p class="hint">${s.why || (p.spf ? "Shields the layers below from UV." : "Acts as expected in these conditions.")}</p>
      <dl class="fx">${M.LAYERS.map((l, k) => `<div class="${k <= p.depth ? "reach" : ""}"><dt>${l.id === "hyp" ? "Hypo" : l.id === "epi" ? "Epid." : l.short}</dt><dd class="${c[l.id] > 0 ? "holds" : c[l.id] < 0 ? "fails" : ""}">${signed(c[l.id])}</dd></div>`).join("")}</dl>
      <p class="hint">Acts down to: ${M.LAYERS[p.depth].name.toLowerCase()} (shaded).</p>${buy(r)}</li>`;
    }).join("") : "<li>Bare skin. Add a product below to see which layer it reaches.</li>";
    if (focus && $(focus) && $("routine").contains($(focus))) $(focus).focus({ preventScroll: true });
  }
  /* each layer's dropdown lists products like the search does; a removed layer can be undone in place */
  let picking = null, gone = null, cleared = null;
  /* "Remove all" can be undone while the routine it emptied is still empty */
  const canRestore = () => !!cleared && cleared.empty === state.routine && !state.routine.length;
  function choices(i) {
    const words = plain(picking.q).split(" ").filter(Boolean), type = words.length ? "" : state.routine[i].id;
    const own = CATALOG.filter(c => (!type || c.id === type) && words.every(w => plain(c.name).includes(w)));
    const more = window.Catalog ? window.Catalog.lookup(words, 30, type) : [];
    const hits = own.concat(more.filter(m => !own.some(c => plain(c.name) === plain(m.name))));
    return hits.length ? hits.map(c => `<li><button type="button" data-name="${esc(c.name)}" data-id="${c.id}"${c.code ? ` data-code="${esc(c.code)}"` : ""} aria-pressed="${state.routine[i].name === c.name}">${(c.code && window.Catalog.thumb(c.code)) || window.Art.product(M.BY[c.id].step)}<span>${esc(c.name)}${window.Seal.tag(c.code, c.name)}<small>${M.BY[c.id].name}</small></span></button></li>`).join("") : '<li class="none">No match. Try fewer words.</li>';
  }
  function dock(states) {
    const focus = document.activeElement && document.activeElement.id;
    const rows = state.routine.map((r, i) => {
      const s = states[i], word = s.level === "holds" ? "working" : s.level === "weak" ? "weakened" : "failing", type = M.BY[r.id].name, open = picking && picking.i === i;
      return `<li class="lay${block.view.selected === i ? " on" : ""}"><button type="button" id="ds-${i}" data-sel="${i}" aria-pressed="${block.view.selected === i}" aria-label="Trace layer ${i + 1}, ${word}" title="${esc(s.why || word)}"><span class="num">${i + 1}</span></button><button type="button" class="pick" id="dw-${i}" data-open="${i}" aria-expanded="${!!open}" title="${esc(r.name || type)}"><span class="pick-type">${type}<span aria-hidden="true">${open ? "▴" : "▾"}</span></span>${r.name ? `<small class="pick-name">${esc(r.name)}</small>` : ""}<span class="st ${s.level}" title="${WORD[s.level]}" aria-hidden="true"><i class="mk ${s.level}">${MARK[s.level]}</i> ${WORD[s.level]}</span>${window.Seal.tag(r.code, r.name)}<span class="sr-only">, layer ${i + 1}, ${word}. Switch product</span></button><button type="button" class="drop" id="dx-${i}" data-del="${i}" aria-label="Remove ${esc(label(r))}" title="Remove">✕</button>${open ? `<div class="panel"><button type="button" class="unshot" id="dp-${i}" data-shot="${i}">${r.img ? "Change" : "Add"} my photo</button> ${r.img ? `<button type="button" class="unshot" data-unshot="${i}">Remove my photo</button>` : ""}<input class="input" id="dockPick" type="search" autocomplete="off" aria-label="Search products" placeholder="Search all products" value="${esc(picking.q)}"><ul class="opts" id="dockOpts" aria-label="Products">${choices(i)}</ul></div>` : ""}</li>`;
    });
    if (gone) rows.splice(gone.i, 0, `<li class="removed"><span>Removed ${esc(label(gone.item))}</span><button type="button" id="dockUndo" data-undo>Undo</button></li>`);
    $("dock").innerHTML = rows.join("");
    $("dockClear").hidden = !state.routine.length && !canRestore();
    $("dockClear").textContent = canRestore() ? "Undo remove all" : "Remove all products";
    const sel = block.view.selected, why = sel != null && state.routine[sel] ? states[sel] : null;
    $("why").textContent = why ? `${label(state.routine[sel])}: ${why.why || "working as expected in these conditions."}` : "";
    if (focus && $(focus) && $("dock").contains($(focus))) $(focus).focus({ preventScroll: true });
  }
  $("dock").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.sel != null) select(+d.sel);
    else if (d.shot != null) { shotFor = state.routine[+d.shot]; $("rowShot").click(); }
    else if (d.unshot != null) { const i = +d.unshot; delete state.routine[i].img; save(); refresh(); $("dockMsg").textContent = "Photo removed."; ($("dp-" + i) || $("dw-" + i)).focus({ preventScroll: true }); }
    else if (d.open != null) { const i = +d.open; picking = picking && picking.i === i ? null : { i, q: "" }; block.view.selected = i; refresh(); $(picking ? "dockPick" : "dw-" + i).focus({ preventScroll: true }); }
    else if (d.del != null) { gone = { i: +d.del, item: state.routine.splice(+d.del, 1)[0] }; picking = null; block.view.selected = null; save(); refresh(); $("dockMsg").textContent = `Removed ${label(gone.item)}.`; $("dockUndo").focus({ preventScroll: true }); }
    else if (d.undo != null) { if (state.routine.length >= 9) { $("dockMsg").textContent = "The routine is full at nine layers."; return; } const i = Math.min(gone.i, state.routine.length); const item = gone.item; state.routine.splice(i, 0, item); $("dockMsg").textContent = `Restored ${label(item)}.`; gone = null; save(); refresh(); $("dw-" + state.routine.indexOf(item)).focus({ preventScroll: true }); }
    else if (d.name != null && picking) {
      const i = picking.i, old = state.routine[i];
      state.routine[i] = Object.assign({ id: d.id, when: d.id === old.id ? old.when : usualWhen(d.id), name: d.name }, d.code ? { code: d.code } : {});
      const item = state.routine[i]; picking = null; gone = null; save(); refresh(); $("dockMsg").textContent = `Switched to ${d.name}.`; $("dw-" + state.routine.indexOf(item)).focus({ preventScroll: true });
    }
  });
  $("dockClear").onclick = () => {
    let msg;
    if (canRestore()) { state.routine = cleared.items; cleared = null; msg = "Restored all products."; }
    else { cleared = { items: state.routine, empty: [] }; state.routine = cleared.empty; msg = "Removed all products."; }
    picking = null; gone = null; block.view.selected = null; save(); refresh(); $("dockMsg").textContent = msg; $("dockClear").focus({ preventScroll: true });
  };
  $("dock").addEventListener("input", e => { if (e.target.id !== "dockPick" || !picking) return; picking.q = e.target.value; $("dockOpts").innerHTML = choices(picking.i); });
  $("dock").addEventListener("keydown", e => {
    if (!picking) return;
    if (e.key === "Escape") { const i = picking.i; picking = null; refresh(); $("dw-" + i).focus(); }
    else if (e.key === "Enter" && e.target.id === "dockPick") { e.preventDefault(); const first = $("dockOpts").querySelector("button"); if (first) first.click(); }
  });
  document.addEventListener("click", e => { if (picking && !$("dock").contains(e.target)) { picking = null; refresh(); } }, true);
  function table(ms, h) {
    const bare = M.health(Object.assign({}, ms, { routine: [] }), at), now = M.health(ms, state.age);
    $("table").innerHTML = `<thead><tr><th scope="col">Layer</th><th scope="col">What it does</th><th scope="col">Today</th><th scope="col">At ${at}</th><th scope="col">At ${at}, bare skin</th></tr></thead><tbody>` + M.LAYERS.map(l => `<tr><th scope="row">${l.name}</th><td>${l.job}</td><td>${now[l.id]}</td><td>${h[l.id]}</td><td>${bare[l.id]}</td></tr>`).join("") + "</tbody>";
  }
  window.Stack = {
    list: () => state.routine,
    redraw() { if (step === "twin") refresh(); else renderPicked(); },
    add(id, when, name, code) { if (state.routine.length >= 9) return false; state.routine.push({ id, when, name, code }); if (step === "twin") block.view.selected = state.routine.length - 1; save(); this.redraw(); return true; }
  };
  const chapter_ = el => $$(".chapter").indexOf(el.closest(".chapter"));
  function select(i) { block.view.selected = i; refresh(); }
  $("chapters").addEventListener("click", e => {
    const b = e.target.closest("button"), i = productOf(chapter_(e.target)); if (!b || i == null || !(b.dataset.when || b.dataset.plus || b.dataset.alt)) return; const d = b.dataset;
    if (d.when) state.routine[i].when = d.when;
    else if (d.plus) { if (state.routine.length >= 9) return; add(d.plus, usualWhen(d.plus)); }
    else if (d.alt) state.routine[i] = { id: d.alt, when: usualWhen(d.alt), name: example(d.alt) };
    else return;
    const item = state.routine[i]; gone = null; save(); refresh(); $("dockMsg").textContent = d.plus ? `Added ${M.BY[d.plus].name}.` : d.alt ? `Switched to ${example(d.alt)}.` : "Timing changed."; $("dw-" + state.routine.indexOf(item)).focus({ preventScroll: true });
  });
  $("routine").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.sel != null) select(+d.sel);
    if (d.up != null) { const i = +d.up; [state.routine[i - 1], state.routine[i]] = [state.routine[i], state.routine[i - 1]]; block.view.selected = null; save(); refresh(); $("sel-" + (i - 1)).focus(); }
    if (d.rm != null) { state.routine.splice(+d.rm, 1); block.view.selected = null; save(); refresh(); $("liveType").focus({ preventScroll: true }); }
  });
  $("routine").addEventListener("change", e => { const i = e.target.dataset.swap; if (i == null) return; state.routine[i] = { id: e.target.value, when: state.routine[i].when, name: "" }; block.view.selected = +i; save(); refresh(); });
  $("liveAdd").onclick = () => { if (state.routine.length >= 9) return; add($("liveType").value, $("liveWhen").value); block.view.selected = state.routine.length - 1; save(); refresh(); };
  $("when").oninput = e => { at = +e.target.value; refresh(); };
  $("layerpick").innerHTML = ['<button type="button" class="chip" data-layer="" aria-pressed="true">All layers</button>'].concat(M.LAYERS.map((l, i) => `<button type="button" class="chip" data-layer="${i}" aria-pressed="false">${l.short}</button>`)).join("");
  $("layerpick").onclick = e => { const b = e.target.closest("[data-layer]"); if (!b) return; block.view.layer = b.dataset.layer === "" ? null : +b.dataset.layer; block.render(); markLayer(); };
  const toggle = (id, fn) => { $(id).onclick = () => { const on = $(id).getAttribute("aria-pressed") !== "true"; $(id).setAttribute("aria-pressed", on); fn(on); }; };
  toggle("explode", on => { block.view.explode = on ? 1 : 0; block.render(); });

  /* ---------- saved twins: named copies, kept apart from the working one so Start over leaves them ---------- */
  const SAVED = "skin-twin-saved-v1";
  let asking = null;
  function savedList() { try { const l = JSON.parse(localStorage.getItem(SAVED)); return Array.isArray(l) ? l.filter(t => t && t.state && t.state.routine.every(r => M.BY[r.id])) : []; } catch (e) { return []; } }
  function keep(list) { try { localStorage.setItem(SAVED, JSON.stringify(list)); return true; } catch (e) { return false; } }
  function syncSaved() { const on = step === "twin"; $("savedBtn").hidden = !on && !savedList().length; $("savedBtn").textContent = on ? "Save routine" : "Saved routine"; $("updateBtn").hidden = !on; }
  /* changes to the person (age, skin, habits) are written to the saved twin that is open */
  function updateTwin() {
    save(); if (!state.twin) return;
    const list = savedList(), t = list.find(x => x.name === state.twin); if (!t) return;
    Object.assign(t.state, JSON.parse(JSON.stringify({ age: state.age, skin: state.skin, inner: state.inner }))); t.when = Date.now(); keep(list);
  }
  $("updateBtn").onclick = () => { go("scan"); if (!window.claude) startCam(); };
  $("youClose").onclick = () => $("youdlg").close();
  $("youdlg").addEventListener("close", updateTwin);
  /* several routines per twin: state.routine is always the one in use, state.sets holds them all */
  function sets() {
    if (!Array.isArray(state.sets) || !state.sets[state.cur]) { state.sets = [{ name: "Routine 1" }]; state.cur = 0; }
    state.sets[state.cur].items = state.routine; return state.sets;
  }
  /* routine changes follow the saved twin that is open; its other settings stay as last saved */
  function syncTwin() {
    if (!state.twin) return;
    const list = savedList(), t = list.find(x => x.name === state.twin); if (!t) return;
    sets(); Object.assign(t.state, JSON.parse(JSON.stringify({ routine: state.routine, sets: state.sets, cur: state.cur }))); keep(list);
  }
  let dropping = false;
  function renderSets() {
    const all = sets(), box = $("sets"), focus = box.contains(document.activeElement) && document.activeElement.id;
    const html = all.length < 2 ? "" : `<div class="set-row" role="group" aria-label="Choose a routine">${all.map((s, i) => `<button type="button" class="chip" id="set-${i}" data-set="${i}" aria-pressed="${i === state.cur}">${esc(s.name)}</button>`).join("")}</div><div class="set-row"><input class="input" id="setName" maxlength="30" autocomplete="off" aria-label="Name of this routine" value="${esc(all[state.cur].name)}"><button type="button" class="btn btn-ghost btn-sm" id="setDel" data-delset>${dropping ? "Confirm delete" : "Delete"}</button></div><p class="hint">${state.twin ? `Routines are kept with “${esc(state.twin)}”.` : "Use Saved routine to keep these routines together."}</p>`;
    box.hidden = !html;
    if (box.html === html) return;
    box.innerHTML = box.html = html;
    if (focus && $(focus)) $(focus).focus({ preventScroll: true });
  }
  function useSet(i, msg) {
    state.cur = i; state.routine = state.sets[i].items || []; picking = null; gone = null; dropping = false; if (block) block.view.selected = null;
    save(); refresh(); $("dockMsg").textContent = msg;
  }
  $("sets").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.set != null) { if (+d.set !== state.cur) { sets(); useSet(+d.set, `Showing ${state.sets[+d.set].name}.`); } }
    else if (d.delset != null) {
      if (!dropping) { dropping = true; renderSets(); return; }
      const name = sets().splice(state.cur, 1)[0].name; useSet(Math.max(0, state.cur - 1), `Deleted ${name}.`); ($("set-" + state.cur) || $("dockQ")).focus({ preventScroll: true });
    }
  });
  $("sets").addEventListener("change", e => { if (e.target.id !== "setName") return; const all = sets(); all[state.cur].name = e.target.value.trim() || all[state.cur].name; e.target.value = all[state.cur].name; save(); renderSets(); });
  function showSaved() {
    const list = savedList();
    $("savedList").innerHTML = list.length ? list.map(t => { const n = t.state.routine.length, r = (t.state.sets || []).length || 1; return `<li><span>${esc(t.name)}<small>Saved ${esc(new Date(t.when).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }))} · age ${+t.state.age} ${r > 1 ? `· ${r} routines ` : ""}· ${n} product${n === 1 ? "" : "s"} in use</small></span><button type="button" class="btn btn-secondary btn-sm" data-open-twin="${+t.when}" aria-label="Open ${esc(t.name)}">Open</button><button type="button" class="btn btn-ghost btn-sm" data-del-twin="${+t.when}" aria-label="${asking === t.when ? "Confirm delete" : "Delete"} ${esc(t.name)}">${asking === t.when ? "Confirm delete" : "Delete"}</button></li>`; }).join("") : "<li>No saved routines yet.</li>";
  }
  $("savedBtn").onclick = () => { asking = null; $("saveForm").hidden = step !== "twin"; $("h-saved").textContent = "Saved routines"; $("saveName").value = state.twin || `My skin, ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" })}`; $("saveMsg").textContent = ""; showSaved(); $("saveddlg").showModal(); };
  $("savedClose").onclick = () => $("saveddlg").close();
  $("saveForm").onsubmit = e => {
    e.preventDefault();
    const list = savedList(), name = $("saveName").value.trim() || "My skin", old = list.findIndex(t => t.name === name);
    sets(); state.twin = name;
    const item = { name, when: Date.now(), state: JSON.parse(JSON.stringify(state)) };
    if (old >= 0) list.splice(old, 1);
    list.unshift(item); asking = null;
    $("saveMsg").textContent = keep(list) ? (old >= 0 ? `Updated ${name}.` : `Saved ${name}.`) : "This browser would not save it. Private browsing or full storage can cause that.";
    showSaved(); save(); renderSets();
  };
  $("savedList").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    const list = savedList(), when = +(b.dataset.openTwin || b.dataset.delTwin), i = list.findIndex(t => t.when === when); if (i < 0) return;
    if (b.dataset.delTwin) {
      if (asking !== when) { asking = when; showSaved(); $("savedList").querySelector(`[data-del-twin="${when}"]`).focus(); return; }
      const goneName = list.splice(i, 1)[0].name; asking = null; if (state.twin === goneName) { delete state.twin; save(); if (step === "twin") renderSets(); } keep(list); showSaved(); syncSaved(); $("saveMsg").textContent = `Deleted ${goneName}.`; $("savedClose").focus(); return;
    }
    $("saveddlg").close(); resetScan(); stopCam();
    state = Object.assign(fresh(), list[i].state, { twin: list[i].name }); photo = null; patch = null; sheets = null; print = ""; picking = null; gone = null; if (block) block.view.selected = null;
    step = "scan"; go("twin");
  };

  /* ---------- steps ---------- */
  function go(next) {
    if (next !== "scan") stopCam();
    voices.forEach(v => v.stop()); window.Voice.reset();
    step = next; ["scan", "twin"].forEach(s => { $("s-" + s).hidden = s !== next; });
    $$("#steps li").forEach(li => li.dataset.s === next ? li.setAttribute("aria-current", "step") : li.removeAttribute("aria-current"));
    if (next !== "scan" && cancel) resetScan();
    if (next === "twin") { fillYou(); showReading(); }
    document.body.dataset.step = next;
    syncSaved();
    if (next === "twin") {
      state.done = true; at = state.age; $("when").min = state.age; save();
      if (!block) { block = window.SkinBlock.create($("block")); block.playing = !window.Motion.paused; if (document.fonts) document.fonts.ready.then(() => block.render()); }
      buildControls(); showSpot(); $("place").value = state.place;
      $("wxSource").textContent = "";
      chapter = 1; scrolled = -1; beat = ""; block.view.layer = null;
      refresh(); pose(1); if (!preview && !state.spot) locate();
    }
    window.scrollTo(0, 0); $("main").focus({ preventScroll: true });
  }
  $$("[data-go]").forEach(b => { b.onclick = () => go(b.dataset.go); });
  $("restart").onclick = () => { try { localStorage.removeItem(KEY); } catch (e) {} stopCam(); state = fresh(); picking = null; gone = null; $("dockDrafts").innerHTML = ""; $("healthMsg").textContent = ""; $("dockQ").value = ""; $("dockMsg").textContent = ""; $("dockResults").hidden = true; photo = null; patch = null; print = ""; resetScan(); step = "scan"; go("scan"); if (!window.claude) startCam(); };

  /* a returning visitor with no working twin gets the most recently saved one */
  const last = !state.done && savedList()[0];
  if (last) { state = Object.assign(fresh(), last.state, { twin: last.name, done: true }); state.skin.area = "Face"; }
  /* the owner is 24: correct an age kept from before, once */
  if (!state.ageSet) { state.age = 24; state.ageSet = true; }
  if (state.done) go("twin");
  else {
    go("scan");
    /* first visit: open the camera as the page loads. Inside claude.ai it waits for a press. */
    if (!window.claude) startCam();
  }
})();
