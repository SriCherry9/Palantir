/* Reads an Apple Health export (export.zip or export.xml) in the browser. Apple offers web pages no live connection. */
(function () {
  "use strict";
  async function xmlStream(file) {
    if (!/\.zip$/i.test(file.name)) return file.stream();
    const view = async (a, b) => new DataView(await file.slice(a, b).arrayBuffer());
    const from = Math.max(0, file.size - 66000), tail = await view(from, file.size);
    let e = tail.byteLength - 22; while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("zip");
    const size = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true), dir = await view(at, at + size);
    let hit = null, band = null;
    for (let p = 0; p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50;) {
      const n = dir.getUint16(p + 28, true), name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, n));
      const entry = { method: dir.getUint16(p + 10, true), size: dir.getUint32(p + 20, true), off: dir.getUint32(p + 42, true) };
      if (/(^|\/)export\.xml$/i.test(name)) { hit = entry; break; }
      if (/(^|\/)(sleeps|physiological_cycles)\.csv$/i.test(name) && (!band || /sleeps/i.test(name))) band = entry;
      if (/\.xml$/i.test(name) && !/cda/i.test(name)) hit = hit || entry;
      p += 46 + n + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
    }
    const whoop = !hit && !!band; hit = hit || band;
    if (!hit || hit.size === 0xffffffff) throw new Error("zip");
    const head = await view(hit.off, hit.off + 30), start = hit.off + 30 + head.getUint16(26, true) + head.getUint16(28, true);
    const body = file.slice(start, start + hit.size).stream();
    const out = hit.method === 0 ? body : body.pipeThrough(new DecompressionStream("deflate-raw"));
    return whoop ? { whoop: out } : out;
  }
  const when = s => Date.parse(String(s).replace(" ", "T").replace(" ", "").replace(/(\d\d)(\d\d)$/, "$1:$2"));
  const LITRES = { L: 1, mL: .001, fl_oz_us: .0295735, fl_oz_imp: .0284131, cup_us: .236588 };
  /* averages over the latest 30 days that have data */
  const recent = (days, total) => { const keys = Object.keys(days).sort((a, b) => a - b).slice(-30); return keys.length ? { value: keys.reduce((s, k) => s + total(days[k]), 0) / keys.length, days: keys.length } : null; };
  async function read(file) {
    const src = await xmlStream(file);
    if (src.whoop) { const text = await new Response(src.whoop).text(); return { whoop: true, sleep: nights(text), rhr: column(text, /^resting heart rate/i), hrv: column(text, /^heart rate variability/i) }; }
    const reader = src.pipeThrough(new TextDecoderStream()).getReader();
    const sleep = {}, water = {}, steps = {}, exercise = {}, rhr = {}, hrv = {}, flow = {}, day = t => new Date(t).setHours(0, 0, 0, 0);
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += value;
      const re = /<Record\s(?:[^>"]|"[^"]*")*>/g; let m, end = 0;
      while ((m = re.exec(buf))) {
        end = re.lastIndex;
        const tag = m[0], isSleep = tag.includes("SleepAnalysis");
        if (!isSleep && !/DietaryWater|StepCount|AppleExerciseTime|RestingHeartRate|HeartRateVariabilitySDNN|MenstrualFlow|VaginalBleeding/.test(tag)) continue;
        const get = k => (tag.match(new RegExp("\\s" + k + '="([^"]*)"')) || [])[1];
        const a = when(get("startDate")), b = when(get("endDate"));
        if (isNaN(a) || isNaN(b)) continue;
        if (isSleep) {
          /* time asleep only, not time in bed; a night counts towards the morning it ends */
          if (/Asleep/.test(get("value"))) (sleep[day(b + 216e5)] = sleep[day(b + 216e5)] || []).push([a, b]);
        } else if (/MenstrualFlow|VaginalBleeding/.test(tag)) {
          if (!/None$/.test(get("value") || "")) flow[day(a)] = 1;
        } else if (/StepCount|AppleExerciseTime/.test(tag)) {
          const v = parseFloat(get("value")); if (isNaN(v)) continue;
          const into = tag.includes("StepCount") ? steps : exercise, d = into[day(a)] = into[day(a)] || {}, src = get("sourceName") || "";
          d[src] = (d[src] || 0) + v;
        } else if (/RestingHeartRate|HeartRateVariability/.test(tag)) {
          const v = parseFloat(get("value")); if (isNaN(v)) continue;
          const into = tag.includes("RestingHeartRate") ? rhr : hrv; (into[day(a)] = into[day(a)] || []).push(v);
        } else {
          const litres = parseFloat(get("value")) * LITRES[get("unit")]; if (isNaN(litres)) continue;
          const d = water[day(a)] = water[day(a)] || {}, src = get("sourceName") || "";
          d[src] = (d[src] || 0) + litres;
        }
      }
      buf = buf.slice(end);
      const open = buf.indexOf("<Record"); buf = open >= 0 ? buf.slice(open) : buf.slice(-8);
    }
    /* watch and phone can log the same hours or drinks, so overlaps are counted once */
    const hours = spans => { let sum = 0, last = 0; spans.sort((x, y) => x[0] - y[0]).forEach(([a, b]) => { if (b > last) { sum += b - Math.max(a, last); last = b; } }); return sum / 36e5; };
    const most = d => Math.max(...Object.values(d)), mean = v => v.reduce((s, x) => s + x, 0) / v.length;
    return { sleep: recent(sleep, hours), water: recent(water, most), steps: recent(steps, most), exercise: recent(exercise, most), rhr: recent(rhr, mean), hrv: recent(hrv, mean), flow: Object.keys(flow).map(Number) };
  }
  /* average of one Whoop column over its latest 30 rows */
  function column(text, re) {
    const [head, ...body] = text.trim().split(/\r?\n/).map(l => l.split(",")), at = head.findIndex(h => re.test(h.trim()));
    const v = at < 0 ? [] : body.map(c => parseFloat(c[at])).filter(x => x > 0).slice(0, 30);
    return v.length ? { value: v.reduce((s, x) => s + x, 0) / v.length, days: v.length } : null;
  }
  /* Whoop's CSV: average time asleep over the latest 30 nights, naps left out */
  function nights(text) {
    const [head, ...body] = text.trim().split(/\r?\n/).map(l => l.split(","));
    const col = re => head.findIndex(h => re.test(h.trim())), mins = col(/^asleep duration/i), from = col(/^cycle start/i), nap = col(/^nap$/i);
    if (mins < 0) return null;
    const hours = body.filter(c => parseFloat(c[mins]) > 0 && !/true/i.test(c[nap] || "")).sort((a, b) => String(b[from]).localeCompare(String(a[from]))).slice(0, 30).map(c => parseFloat(c[mins]) / 60);
    return hours.length ? { value: hours.reduce((s, v) => s + v, 0) / hours.length, days: hours.length } : null;
  }
  window.AppleHealth = { read, whoop: nights, column };
})();
