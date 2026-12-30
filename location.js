/* Pick any point on Earth. Google Maps when a key is set in a hosted copy; otherwise a built-in offline map. */
(function () {
  "use strict";
  const cfg = window.SKIN_TWIN_CONFIG || {}, $ = id => document.getElementById(id);
  const plain = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rad = Math.PI / 180;
  const wrap = lon => ((lon + 540) % 360) - 180;
  const coords = (lat, lon) => `${Math.abs(lat).toFixed(2)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(2)}° ${lon < 0 ? "W" : "E"}`;

  const loaded = {};
  const script = src => loaded[src] || (loaded[src] = new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { delete loaded[src]; s.remove(); no(new Error(src)); }; document.head.appendChild(s); }));
  const data = () => Promise.all(["geo/land.js", "geo/cities.js", "geo/climate.js"].map(script));

  function nearest(lat, lon) {
    let best = null, d2 = Infinity; const k = Math.cos(lat * rad);
    for (const c of window.GEO_CITIES) { const dy = c[2] - lat, dx = wrap(c[3] - lon) * k, d = dx * dx + dy * dy; if (d < d2) { d2 = d; best = c; } }
    return { city: best, km: Math.sqrt(d2) * 111 };
  }
  function nameFor(lat, lon) {
    const n = nearest(lat, lon);
    return n.km < 15 ? `${n.city[0]}, ${n.city[1]}` : n.km < 300 ? `Near ${n.city[0]}, ${n.city[1]}` : coords(lat, lon);
  }

  /* Rough typical weather: [coldest month °C, warmest month °C, humidity then, humidity then] for each climate zone.
     These figures are hand-set approximations, not station records. */
  const ZONES = [null, [26,28,82,82], [25,29,70,85], [24,29,55,78], [24,29,55,80], [18,31,40,55], [0,24,62,42], [16,35,45,28], [-2,27,58,32], [6,27,66,70], [4,18,82,72], [1,12,82,78], [10,27,72,45], [9,20,80,62], [6,14,80,65], [13,29,55,78], [11,21,50,75], [6,13,50,75], [-6,24,68,65], [-9,19,76,68], [-18,15,78,70], [-38,16,75,62], [-4,24,68,35], [-7,19,72,45], [-15,14,75,55], [-35,15,72,55], [-10,25,50,74], [-15,20,55,72], [-22,16,60,70], [-40,16,70,62], [-45,-25,70,70], [-25,7,75,75]];
  let grid = null;
  function zoneAt(lat, lon) {
    if (!grid) { grid = new Uint8Array(1440 * 720); const r = window.GEO_KG; for (let i = 0, p = 0; i < r.length; i += 2) grid.fill(r[i], p, p += r[i + 1]); }
    const x = Math.floor((wrap(lon) + 180) * 4) % 1440, y = clamp(Math.floor((90 - lat) * 4), 0, 719);
    /* a coastal point can fall on a sea cell, so look up to about 75 km for land first */
    for (let r = 0; r <= 3; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const z = grid[clamp(y + j, 0, 719) * 1440 + ((x + i + 1440) % 1440)]; if (z && z < 32) return z; }
    return 32;
  }
  function estimate(lat, lon, date) {
    const d = date || new Date(), doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
    let warm = (1 + Math.cos(2 * Math.PI * (doy - 200) / 365)) / 2; if (lat < 0) warm = 1 - warm;
    const sea = 28 - lat * lat * .0062, z = ZONES[zoneAt(lat, lon)] || [sea - 4, sea + 1, 78, 78];
    const temp = z[0] + (z[1] - z[0]) * warm, hum = z[2] + (z[3] - z[2]) * warm;
    const decl = 23.44 * Math.sin(2 * Math.PI * (doy - 81) / 365), sun = Math.max(0, Math.cos((lat - decl) * rad));
    return { temp: Math.round(clamp(temp, -15, 45)), hum: Math.round(clamp(hum, 5, 100)), uv: Math.round(clamp(12.5 * Math.pow(sun, 2.4) * (1 - Math.max(0, hum - 60) / 150), 0, 11)) };
  }

  /* ---------- dialog ---------- */
  let dlg = null, mode = null, spot = null, done = null, view = { lat: 20, lon: 0, k: 0 }, google_ = null;
  function build() {
    dlg = document.createElement("dialog"); dlg.id = "mapdlg"; dlg.className = "mapdlg"; dlg.setAttribute("aria-labelledby", "h-map");
    dlg.innerHTML = `<div class="maphead"><h2 id="h-map">Choose a place</h2><button type="button" class="btn btn-ghost btn-sm" id="mapClose">Close</button></div>
      <form class="mapsearch" id="mapForm" role="search"><input class="input" id="mapQ" type="search" autocomplete="off" aria-label="Search a city or type latitude, longitude" placeholder="City, or latitude, longitude"><button class="btn btn-secondary" type="submit">Search</button></form>
      <ul class="mapresults" id="mapResults" aria-label="Search results" hidden></ul>
      <div class="mapwrap"><canvas id="mapCanvas" tabindex="0" role="application" aria-label="World map. Arrow keys move, plus and minus zoom, Enter drops a pin at the centre."></canvas><div id="gmap" hidden></div>
        <div class="mapzoom" id="mapZoom"><button type="button" class="btn btn-secondary btn-sm" data-zoom="1.6" aria-label="Zoom in">+</button><button type="button" class="btn btn-secondary btn-sm" data-zoom="0.625" aria-label="Zoom out">−</button></div></div>
      <p class="mappicked" id="mapPicked" role="status">Click or tap the map to drop a pin.</p>
      <div class="mapfoot"><button type="button" class="btn btn-secondary btn-sm" id="mapCentre">Pin the map centre</button><button type="button" class="btn btn-primary" id="mapUse" disabled>Use this place</button></div>
      <p class="hint" id="mapNote"></p>`;
    document.body.appendChild(dlg);
    $("mapClose").onclick = () => dlg.close();
    $("mapUse").onclick = () => { dlg.close(); if (done && spot) done(spot); };
    $("mapCentre").onclick = () => mode === "google" ? setSpot(google_.map.getCenter().lat(), google_.map.getCenter().lng()) : setSpot(view.lat, view.lon);
    $("mapForm").onsubmit = e => { e.preventDefault(); search($("mapQ").value.trim()); };
    $("mapQ").oninput = () => { if (mode !== "google") list($("mapQ").value.trim()); };
    $("mapResults").onclick = e => { const b = e.target.closest("button"); if (!b) return; $("mapResults").hidden = true; go(+b.dataset.lat, +b.dataset.lon, b.textContent); };
    $("mapZoom").onclick = e => { const b = e.target.closest("[data-zoom]"); if (b) zoom(+b.dataset.zoom); };
    canvasEvents();
  }
  function setSpot(lat, lon, name) {
    lat = clamp(lat, -89.9, 89.9); lon = wrap(lon);
    spot = { lat: +lat.toFixed(4), lon: +lon.toFixed(4), name: name || nameFor(lat, lon) };
    const show = () => { $("mapPicked").textContent = `Pinned: ${spot.name} (${coords(lat, lon)}).`; };
    show(); $("mapUse").disabled = false;
    if (mode === "google") {
      google_.pin.position = { lat, lng: lon };
      if (!name) { const mine = spot; google_.geocoder.geocode({ location: { lat, lng: lon } }).then(({ results }) => { const r = results.find(x => x.types.includes("locality")) || results.find(x => !x.types.includes("plus_code")); if (r && spot === mine) { spot.name = r.formatted_address; show(); } }).catch(() => {}); }
    } else draw();
  }
  function go(lat, lon, name) {
    if (mode === "google") { google_.map.setCenter({ lat, lng: lon }); google_.map.setZoom(10); }
    else { view.lat = lat; view.lon = lon; view.k = Math.max(view.k, minK() * 14); }
    setSpot(lat, lon, name);
  }
  const typed = q => { const m = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/); return m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180 ? [+m[1], +m[2]] : null; };
  function find(q) {
    const words = plain(q).split(" ").filter(Boolean); if (!words.length) return [];
    const first = [], rest = [];
    for (const c of window.GEO_CITIES) { const hay = c.hay || (c.hay = plain(`${c[0]} ${c[1]}`)); if (words.every(w => hay.includes(w))) (hay.startsWith(words[0]) ? first : rest).push(c); if (first.length >= 8) break; }
    return first.concat(rest).slice(0, 8);
  }
  function list(q) {
    const hits = typed(q) ? [] : find(q), ul = $("mapResults");
    ul.hidden = q.length < 2 || !!typed(q);
    ul.innerHTML = hits.length ? hits.map(c => `<li><button type="button" data-lat="${c[2]}" data-lon="${c[3]}">${c[0]}, ${c[1]}</button></li>`).join("") : "<li>No city by that name. Click the map instead.</li>";
  }
  function search(q) {
    if (!q) return;
    const t = typed(q); if (t) { $("mapResults").hidden = true; return go(t[0], t[1]); }
    if (mode === "google") return google_.geocoder.geocode({ address: q }).then(({ results }) => { const r = results[0]; go(r.geometry.location.lat(), r.geometry.location.lng(), r.formatted_address); }).catch(() => { $("mapPicked").textContent = "Google found no match for that search."; });
    const hit = find(q)[0]; list(q); if (hit) { $("mapResults").hidden = true; go(hit[2], hit[3], `${hit[0]}, ${hit[1]}`); }
  }

  /* ---------- built-in map (equirectangular) ---------- */
  const minK = () => { const c = $("mapCanvas"); return Math.max(c.clientWidth / 360, c.clientHeight / 180); };
  function fix() { const c = $("mapCanvas"), low = minK(); view.k = clamp(view.k || low, low, low * 80); const half = c.clientHeight / 2 / view.k; view.lat = clamp(view.lat, -90 + half, 90 - half); view.lon = wrap(view.lon); }
  function zoom(f, x, y) {
    if (mode === "google") return google_.map.setZoom(google_.map.getZoom() + (f > 1 ? 1 : -1));
    const c = $("mapCanvas"), dx = x == null ? 0 : x - c.clientWidth / 2, dy = y == null ? 0 : y - c.clientHeight / 2, lon = view.lon + dx / view.k, lat = view.lat - dy / view.k;
    view.k = clamp(view.k * f, minK(), minK() * 80); view.lon = lon - dx / view.k; view.lat = lat + dy / view.k; draw();
  }
  function draw() {
    const c = $("mapCanvas"); if (!c.clientWidth || !window.GEO_LAND) return; fix();
    const W = c.clientWidth, H = c.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1), g = c.getContext("2d");
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = "#cfeefb"; g.fillRect(0, 0, W, H);
    const k = view.k, sx = (lon, off) => W / 2 + (lon + off - view.lon) * k, sy = lat => H / 2 - (lat - view.lat) * k;
    g.fillStyle = "#fff"; g.strokeStyle = "#141418"; g.lineWidth = .8;
    for (const r of window.GEO_LAND) {
      if (!r.box) { let a = 1e9, b = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); } r.box = [a / 50, b / 50]; }
      for (const off of [-360, 0, 360]) {
        if (sx(r.box[1], off) < 0 || sx(r.box[0], off) > W) continue;
        g.beginPath(); let prev = null;
        for (let i = 0; i < r.length; i += 2) { const x = sx(r[i] / 50, off), y = sy(r[i + 1] / 50); if (prev == null || Math.abs(r[i] - prev) > 9000) g.moveTo(x, y); else g.lineTo(x, y); prev = r[i]; }
        g.fill(); g.stroke();
      }
    }
    g.font = "500 12px Livvic, sans-serif"; g.textBaseline = "middle";
    const boxes = [], most = k > minK() * 6 ? 60 : 24;
    for (const city of window.GEO_CITIES) {
      if (boxes.length >= most) break;
      const x = sx(wrap(city[3] - view.lon) + view.lon, 0), y = sy(city[2]); if (x < 4 || x > W - 4 || y < 8 || y > H - 8) continue;
      const w = g.measureText(city[0]).width + 10, box = [x - 4, y - 8, x + w, y + 8];
      if (boxes.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
      boxes.push(box); g.fillStyle = "#141418"; g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = "#fff"; g.strokeText(city[0], x + 6, y); g.fillText(city[0], x + 6, y);
    }
    if (document.activeElement === c) { g.strokeStyle = "#1d5f9e"; g.lineWidth = 2; g.beginPath(); g.moveTo(W / 2 - 10, H / 2); g.lineTo(W / 2 + 10, H / 2); g.moveTo(W / 2, H / 2 - 10); g.lineTo(W / 2, H / 2 + 10); g.stroke(); }
    if (spot) { const x = sx(wrap(spot.lon - view.lon) + view.lon, 0), y = sy(spot.lat); g.fillStyle = "#ee3d8b"; g.strokeStyle = "#141418"; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 16, y - 16, x - 10, y - 32, x, y - 32); g.bezierCurveTo(x + 10, y - 32, x + 16, y - 16, x, y); g.fill(); g.stroke(); g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y - 22, 4, 0, 7); g.fill(); }
  }
  function canvasEvents() {
    const c = $("mapCanvas"), points = new Map(); let moved = 0, gap = 0;
    const at = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); points.set(e.pointerId, at(e)); if (points.size === 1) moved = 0; gap = 0; };
    c.onpointermove = e => {
      const was = points.get(e.pointerId); if (!was) return; const now = at(e); points.set(e.pointerId, now);
      if (points.size === 2) { const [a, b] = [...points.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; moved = 99; return; }
      const dx = now[0] - was[0], dy = now[1] - was[1]; moved += Math.abs(dx) + Math.abs(dy); view.lon -= dx / view.k; view.lat += dy / view.k; draw();
    };
    c.onpointerup = e => { const p = at(e); points.delete(e.pointerId); gap = 0; if (!points.size && moved < 6) setSpot(view.lat - (p[1] - c.clientHeight / 2) / view.k, view.lon + (p[0] - c.clientWidth / 2) / view.k); };
    c.onpointercancel = e => { points.delete(e.pointerId); gap = 0; };
    c.addEventListener("wheel", e => { e.preventDefault(); const p = at(e); zoom(e.deltaY < 0 ? 1.25 : .8, p[0], p[1]); }, { passive: false });
    c.onkeydown = e => {
      const step = 40 / view.k, move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
      if (move) { view.lon += move[0]; view.lat += move[1]; draw(); }
      else if (e.key === "+" || e.key === "=") zoom(1.6); else if (e.key === "-") zoom(.625); else if (e.key === "Enter") setSpot(view.lat, view.lon); else return;
      e.preventDefault();
    };
    c.onfocus = c.onblur = draw;
    window.addEventListener("resize", () => { if (dlg.open && mode !== "google") draw(); });
  }

  /* ---------- Google Maps, hosted copies only ---------- */
  function googleMaps() {
    if (google_) return Promise.resolve(google_);
    return new Promise((ok, no) => {
      window.gm_authFailure = () => { useBuiltIn("Google rejected the key in config.js, so the built-in map is shown."); };
      window.__skinMaps = async () => {
        try {
          const [{ Map: GMap }, { AdvancedMarkerElement }, { Geocoder }] = await Promise.all(["maps", "marker", "geocoding"].map(n => window.google.maps.importLibrary(n)));
          const map = new GMap($("gmap"), { center: { lat: view.lat, lng: view.lon }, zoom: 3, mapId: cfg.googleMapId || "DEMO_MAP_ID", streetViewControl: false });
          google_ = { map, pin: new AdvancedMarkerElement({ map }), geocoder: new Geocoder() };
          map.addListener("click", e => setSpot(e.latLng.lat(), e.latLng.lng()));
          ok(google_);
        } catch (e) { no(e); }
      };
      script(`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(cfg.googleMapsKey)}&loading=async&callback=__skinMaps`).catch(no);
    });
  }
  function useBuiltIn(note) {
    mode = "built-in"; $("gmap").hidden = true; $("mapCanvas").hidden = false; $("mapZoom").hidden = false;
    $("mapNote").textContent = `${note} Map: Natural Earth. Places: GeoNames (CC BY 4.0).`; draw();
  }

  async function pick(current, onPick) {
    if (!dlg) build();
    done = onPick; spot = null; $("mapUse").disabled = true; $("mapQ").value = ""; $("mapResults").hidden = true;
    $("mapPicked").textContent = "Loading the map…"; dlg.showModal();
    try { await data(); } catch (e) { $("mapPicked").textContent = "The map could not be loaded. Close this and try again."; return; }
    $("mapPicked").textContent = "Click or tap the map to drop a pin.";
    if (current) { view.lat = current.lat; view.lon = current.lon; }
    if (cfg.googleMapsKey && !window.claude) {
      mode = "google"; $("gmap").hidden = false; $("mapCanvas").hidden = true; $("mapZoom").hidden = true; $("mapNote").textContent = "";
      try { await googleMaps(); } catch (e) { useBuiltIn("Google Maps could not be loaded, so the built-in map is shown."); }
    } else useBuiltIn(window.claude ? "Google Maps is blocked on this page, so this is the built-in map." : "Add a Google Maps key in config.js to use Google Maps.");
    if (current) { if (mode !== "google") view.k = minK() * 4; else google_.map.setCenter({ lat: current.lat, lng: current.lon }); setSpot(current.lat, current.lon, current.name); }
    else if (mode !== "google") { view.k = 0; draw(); }
  }

  async function lookUp(q) {
    await data();
    const t = typed(q); if (t) return [{ name: nameFor(t[0], t[1]), lat: t[0], lon: t[1] }];
    return find(q).map(c => ({ name: `${c[0]}, ${c[1]}`, lat: c[2], lon: c[3] }));
  }

  window.SkinPlace = { pick, search: lookUp, estimate: async (lat, lon) => { await data(); return estimate(lat, lon); }, name: async (lat, lon) => { await data(); return nameFor(lat, lon); }, coords };
})();
