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
    let hit = null;
    for (let p = 0; p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50;) {
      const n = dir.getUint16(p + 28, true), name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, n));
      const entry = { method: dir.getUint16(p + 10, true), size: dir.getUint32(p + 20, true), off: dir.getUint32(p + 42, true) };
      if (/(^|\/)export\.xml$/i.test(name)) { hit = entry; break; }
      if (/\.xml$/i.test(name) && !/cda/i.test(name)) hit = hit || entry;
      p += 46 + n + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
    }
    if (!hit || hit.size === 0xffffffff) throw new Error("zip");
    const head = await view(hit.off, hit.off + 30), start = hit.off + 30 + head.getUint16(26, true) + head.getUint16(28, true);
    const body = file.slice(start, start + hit.size).stream();
    return hit.method === 0 ? body : body.pipeThrough(new DecompressionStream("deflate-raw"));
  }
  const when = s => Date.parse(String(s).replace(" ", "T").replace(" ", "").replace(/(\d\d)(\d\d)$/, "$1:$2"));
  const LITRES = { L: 1, mL: .001, fl_oz_us: .0295735, fl_oz_imp: .0284131, cup_us: .236588 };
  /* averages over the latest 30 days that have data */
  const recent = (days, total) => { const keys = Object.keys(days).sort((a, b) => a - b).slice(-30); return keys.length ? { value: keys.reduce((s, k) => s + total(days[k]), 0) / keys.length, days: keys.length } : null; };
  async function read(file) {
    const reader = (await xmlStream(file)).pipeThrough(new TextDecoderStream()).getReader();
    const sleep = {}, water = {}, day = t => new Date(t).setHours(0, 0, 0, 0);
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += value;
      const re = /<Record\s(?:[^>"]|"[^"]*")*>/g; let m, end = 0;
      while ((m = re.exec(buf))) {
        end = re.lastIndex;
        const tag = m[0], isSleep = tag.includes("SleepAnalysis");
        if (!isSleep && !tag.includes("DietaryWater")) continue;
        const get = k => (tag.match(new RegExp("\\s" + k + '="([^"]*)"')) || [])[1];
        const a = when(get("startDate")), b = when(get("endDate"));
        if (isNaN(a) || isNaN(b)) continue;
        if (isSleep) {
          /* time asleep only, not time in bed; a night counts towards the morning it ends */
          if (/Asleep/.test(get("value"))) (sleep[day(b + 216e5)] = sleep[day(b + 216e5)] || []).push([a, b]);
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
    return { sleep: recent(sleep, hours), water: recent(water, d => Math.max(...Object.values(d))) };
  }
  window.AppleHealth = { read };
})();
