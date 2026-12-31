/* Health imports: several files are kept side by side, combined by the days each one covers, and shown with what they change. Nothing leaves the browser. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id), DAY = 864e5;
  const METRICS = [
    ["sleep", "Sleep", v => v.toFixed(1) + " h", true], ["water", "Water", v => v.toFixed(1) + " L", true], ["stress", "Stress", v => Math.round(v) + " / 10", true],
    ["steps", "Steps", v => Math.round(v).toLocaleString() + " a day"], ["exercise", "Exercise", v => Math.round(v) + " min a day"],
    ["rhr", "Resting heart rate", v => Math.round(v) + " bpm"], ["hrv", "Heart rate variability", v => Math.round(v) + " ms"]
  ];
  const ALIAS = { sleep: ["sleep"], water: ["water"], stress: ["stress"], steps: ["steps"], exercise: ["exercise", "exercise_minutes"], rhr: ["resting_hr", "resting_heart_rate"], hrv: ["hrv"] };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const at = s => Date.parse(s + "T00:00"), nice = s => new Date(at(s)).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  let api = null, toastTimer = 0;
  /* a short confirmation that floats over the page and leaves on its own */
  const note = document.createElement("p"); note.className = "toast"; note.setAttribute("role", "status"); document.body.appendChild(note);
  const toast = t => { clearTimeout(toastTimer); note.textContent = t; toastTimer = setTimeout(() => { note.textContent = ""; }, 4000); };
  const data = () => { const s = api.state(); if (!s.health || !Array.isArray(s.health.files)) s.health = { files: [], base: null }; return s.health; };

  /* bleeding days become period start dates: a new period begins after a gap of more than ten days */
  function starts(days) { const out = []; let last = -Infinity; days.filter(t => !isNaN(t) && t <= Date.now()).sort((a, b) => a - b).forEach(t => { if (t - last > 10 * DAY) out.push(iso(t)); last = t; }); return out.slice(-13); }

  /* every recorded bleeding day, so the calendar can shade the period itself */
  const bleeding = days => [...new Set(days.filter(t => !isNaN(t) && t <= Date.now()).sort((a, b) => a - b).map(iso))].slice(-130);

  function table(text, json) {
    if (json) { const r = JSON.parse(text); return (Array.isArray(r) ? r : [r]).map(o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k.toLowerCase(), v]))); }
    const [head, ...body] = text.trim().split(/\r?\n/).map(l => l.split(","));
    return body.map(c => Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), (c[i] || "").trim()])));
  }
  async function parse(f) {
    const A = window.AppleHealth, metrics = {};
    if (/\.(zip|xml)$/i.test(f.name)) {
      const found = await A.read(f);
      METRICS.forEach(([k]) => { if (found[k]) metrics[k] = found[k]; });
      return { source: found.whoop ? "Whoop" : "Apple Health", metrics, periods: starts(found.flow || []), bleed: bleeding(found.flow || []) };
    }
    const text = await f.text(), band = /\.csv$/i.test(f.name) && A.whoop(text);
    if (band) {
      metrics.sleep = band;
      [["rhr", /^resting heart rate/i], ["hrv", /^heart rate variability/i]].forEach(([k, re]) => { const v = A.column(text, re); if (v) metrics[k] = v; });
      return { source: "Whoop", metrics, periods: [] };
    }
    const rows = table(text, /\.json$/i.test(f.name));
    METRICS.forEach(([k]) => { const v = rows.map(r => parseFloat(ALIAS[k].map(a => r[a]).find(x => x != null && x !== ""))).filter(x => x >= 0); if (v.length) metrics[k] = { value: v.reduce((a, b) => a + b, 0) / v.length, days: v.length }; });
    const bled = rows.map(r => { const d = r.period_start || (/^(?!(|0|no|none|false)$)/i.test(String(r.period ?? r.flow ?? "")) ? r.date : ""); return d ? at(String(d).slice(0, 10)) : NaN; });
    return { source: "File", metrics, periods: starts(bled), bleed: bleeding(bled) };
  }

  function combined() {
    const out = {};
    METRICS.forEach(([k]) => { const found = data().files.map(f => f.metrics[k]).filter(Boolean); if (found.length) { const days = found.reduce((s, m) => s + m.days, 0); out[k] = { value: found.reduce((s, m) => s + m.value * m.days, 0) / days, days, files: found.length }; } });
    return out;
  }
  function cycle() {
    const all = starts(data().files.flatMap(f => f.periods).map(at)); if (!all.length) return null;
    const gaps = all.slice(1).map((d, i) => Math.round((at(d) - at(all[i])) / DAY)).filter(g => g >= 18 && g <= 45).slice(-6);
    const typed = data().files.map(f => f.length).filter(Boolean).pop();
    const length = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : typed || 28;
    const last = all[all.length - 1], day = Math.floor((Date.now() - at(last)) / DAY) + 1;
    const c = { last, length, day, known: !!(gaps.length || typed) };
    if (day > length + 10) return Object.assign(c, { phase: "old", title: "Your dates are out of date", text: "Add your latest period to see where you are now." });
    if (day <= 6) return Object.assign(c, { phase: "period", title: "Period", text: "Skin can feel drier this week. Keep cleansing gentle and moisturise well." });
    if (day > length - 7) return Object.assign(c, { phase: "before", title: "Week before your period", text: "Your barrier may be a little weaker and more prone to burning. Breakouts, eczema or psoriasis can flare. Go easy on exfoliants and keep up sunscreen." });
    if (day > length - 13) return Object.assign(c, { phase: "oily", title: "After ovulation", text: "Skin may be oilier now. A light moisturiser and steady cleansing can help." });
    return Object.assign(c, { phase: "calm", title: "Mid cycle", text: "Often a calmer stretch for skin. A good time to patch test something new." });
  }

  /* sliders follow the imports, and go back to your own values when the last one is removed */
  function apply() {
    const h = data(), c = combined(), inner = api.state().inner;
    ["sleep", "water", "stress"].forEach(k => {
      if (c[k]) { if (!h.base) h.base = {}; if (h.base[k] == null) h.base[k] = inner[k]; api.set(k, c[k].value); }
      else if (h.base && h.base[k] != null) { api.set(k, h.base[k]); delete h.base[k]; }
    });
    api.changed(); render();
  }
  function add(entry) {
    const h = data(), same = h.files.findIndex(f => f.name === entry.name);
    if (same >= 0) h.files.splice(same, 1);
    h.files.push(entry);
  }
  const found = f => METRICS.filter(([k]) => f.metrics[k]).map(([k, n, show]) => `${n.toLowerCase()} ${show(f.metrics[k].value)}`).concat(f.periods.length ? `${f.periods.length} period ${f.periods.length === 1 ? "date" : "dates"}` : []).join(", ");
  /* the pop-up holds everything that was imported. Only averages and dates are kept from an import. */
  const full = s => new Date(at(s)).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const days = n => `${n} ${n === 1 ? "day" : "days"}`;
  const line = (name, value, note) => `<li><span>${name}${note ? `<small>${note}</small>` : ""}</span>${value ? `<b>${value}</b>` : ""}</li>`;
  const list = (label, rows) => `<h3 class="label">${label}</h3><ul class="saved-list">${rows.join("")}</ul>`;
  function popup(title, body) {
    let d = $("healthdlg");
    if (!d) {
      d = document.createElement("dialog"); d.id = "healthdlg"; d.className = "catalog saved"; d.setAttribute("aria-labelledby", "h-healthdlg");
      document.body.appendChild(d);
      d.onclick = e => { if (e.target === d || e.target.closest("[data-close]")) d.close(); };
    }
    d.innerHTML = `<div class="cat-head"><h2 id="h-healthdlg">${title}</h2><button class="btn btn-ghost" type="button" data-close>Done</button></div>${body}`;
    d.showModal();
  }
  const periodList = dates => dates.length ? '<div class="cal"><div class="cal-head"><button type="button" class="btn btn-secondary btn-sm" data-month="-1" aria-label="Previous month">‹</button><h3 class="label" aria-live="polite"></h3><button type="button" class="btn btn-secondary btn-sm" data-month="1" aria-label="Next month">›</button></div><table></table><p class="hint"><i aria-hidden="true"></i>Period start date and cycle length. Shaded days are your recorded period; ~ means expected.</p></div>' : "";
  /* a month at a time, weeks from Monday; opens on the latest period and pages from the first one to this month */
  function calendar(box, dates, cy) {
    if (!box) return;
    /* each start date carries the length of the cycle it began; the latest one is still running, so it shows the expected length */
    const lengths = new Map();
    dates.slice(1).forEach((d, i) => { const n = Math.round((at(d) - at(dates[i])) / DAY); if (n >= 18 && n <= 45) lengths.set(dates[i], [`${n}d`, `cycle of ${n} days`]); });
    if (cy && cy.known) lengths.set(dates[dates.length - 1], [`~${cy.length}d`, `expected cycle of about ${cy.length} days`]);
    const num = d => d.getFullYear() * 12 + d.getMonth(), first = num(new Date(at(dates[0]))), end = Math.max(num(new Date()), num(new Date(at(dates[dates.length - 1]))));
    /* only days with recorded bleeding are shaded, never the rest of the cycle or an estimate */
    const bled = new Set(data().files.flatMap(f => f.bleed || []));
    const marked = new Set(dates), today = iso(Date.now()), [prev, next] = box.querySelectorAll("[data-month]");
    let month = num(new Date(at(dates[dates.length - 1])));
    const draw = () => {
      const y = Math.floor(month / 12), m = month % 12, name = new Date(y, m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
      const cells = Array((new Date(y, m, 1).getDay() + 6) % 7).fill("<td></td>");
      for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
        const key = iso(new Date(y, m, d)), on = marked.has(key);
        const period = bled.has(key), edge = n => !bled.has(iso(new Date(y, m, d + n)));
        const cls = [period ? "in" : "", period && edge(-1) ? "from" : "", period && edge(1) ? "to" : "", key === today ? "today" : ""].filter(Boolean).join(" ");
        cells.push(`<td${cls ? ` class="${cls}"` : ""}${key === today ? ' aria-current="date"' : ""}><span${on ? ' class="on"' : ""}>${d}${on && lengths.has(key) ? `<small aria-hidden="true">${lengths.get(key)[0]}</small>` : ""}${on ? `<span class="sr-only">, period start${lengths.has(key) ? ", " + lengths.get(key)[1] : ""}</span>` : period ? '<span class="sr-only">, period day</span>' : ""}</span></td>`);
      }
      const weeks = []; while (cells.length) weeks.push(`<tr>${cells.splice(0, 7).join("")}</tr>`);
      box.querySelector("h3").textContent = name;
      box.querySelector("table").innerHTML = `<caption class="sr-only">${name}</caption><thead><tr>${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => `<th scope="col">${d}</th>`).join("")}</tr></thead><tbody>${weeks.join("")}</tbody>`;
      prev.disabled = month <= first; next.disabled = month >= end;
    };
    [prev, next].forEach(b => b.onclick = () => { month += +b.dataset.month; draw(); });
    draw();
  }
  function details() {
    const h = data(), c = combined(), cy = cycle();
    /* what each scored figure does, matching the rules in model.js */
    const effect = { sleep: v => v < 7.5 ? "Under 7.5 h lowers all four layers" : "7.5 h or more: nothing taken off", water: v => v < 2 ? "Under 2 L lowers the barrier" : "2 L or more: nothing taken off", stress: v => v > 0 ? "Lowers all four layers; more stress, more effect" : "No stress: nothing taken off" };
    const tiles = scored => METRICS.filter(m => c[m[0]] && !!m[3] === scored).map(([k, n, show]) => `<div><dt>${n}</dt><dd><b>${show(c[k].value)}</b>${scored ? `<small>${effect[k](c[k].value)}</small>` : ""}<small>Average of ${days(c[k].days)}</small></dd></div>`).join("");
    const group = (title, note, body) => `<h3 class="label">${title}</h3><p class="hint">${note}</p>${body}`;
    const used = tiles(true), unused = tiles(false);
    const cyc = cy ? `<div class="cycle"><p><b>${cy.phase === "old" ? "" : `Cycle day ${cy.day} · `}${cy.title}</b></p><p class="hint">${cy.text}</p><p class="hint">Last period ${nice(cy.last)}${cy.known ? `, about ${cy.length} days per cycle` : ", assuming 28 days per cycle"}. An estimate, not for contraception or medical use.</p></div>` : "";
    const files = h.files.map((f, i) => `<li><span>${esc(f.source)}<small>${esc(f.name)}</small>${METRICS.filter(([k]) => f.metrics[k]).map(([k, n, show]) => `<small>${n}: ${show(f.metrics[k].value)} over ${days(f.metrics[k].days)}</small>`).join("")}${f.periods.length ? `<small>${f.periods.length} period ${f.periods.length === 1 ? "date" : "dates"}</small>` : ""}</span><button type="button" class="btn btn-ghost btn-sm" data-unimport="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></li>`).join("");
    const scores = used ? group("Used in your skin scores", "These set your sliders. If you move a slider, your value is used instead.", `<dl class="health-values">${used}</dl>`) : group("Used in your skin scores", "Nothing here yet. Only sleep, water and stress change your scores.", "");
    const period = cy ? group("Used in your final verdict", "Your period dates feed the cycle advice. They don’t change your scores.", cyc + periodList(starts(h.files.flatMap(f => f.periods).map(at)))) : "";
    const extra = unused ? group("Not used in this analysis", "Imported and shown for your information only.", `<dl class="health-values">${unused}</dl>`) : "";
    const wasOpen = $("healthdlg") && $("healthdlg").open && $("healthdlg").querySelector("details[open]");
    popup("Your health data", `${scores}${period}${extra}<details class="more"${wasOpen ? " open" : ""}><summary>Imported files (${h.files.length})</summary><div class="health-files"><ul>${files}</ul></div></details>`);
    calendar($("healthdlg").querySelector(".cal"), starts(h.files.flatMap(f => f.periods).map(at)), cy);
    $("healthdlg").querySelectorAll("[data-unimport]").forEach(b => b.onclick = () => {
      const f = data().files.splice(+b.dataset.unimport, 1)[0]; apply(); $("healthMsg").textContent = `Removed ${f.name}.`;
      if (data().files.length) { details(); $("healthdlg").querySelector("[data-close]").focus(); } else $("healthdlg").close();
    });
  }
  /* the panel only offers the pop-up */
  function render() {
    const box = $("healthResults"); if (!box) return;
    box.innerHTML = data().files.length ? '<button type="button" class="btn btn-ghost btn-sm" data-details aria-haspopup="dialog" aria-label="View health data">View</button>' : "";
  }

  window.Health = {
    init(hooks) {
      api = hooks;
      const msg = t => { $("healthMsg").textContent = t; };
      $("health").onchange = async e => {
        const picked = [...e.target.files]; e.target.value = ""; if (!picked.length) return;
        msg(picked.length > 1 ? `Reading ${picked.length} files…` : "Reading your file. Big files can take a little while…");
        const bad = []; let good = 0;
        for (const f of picked) {
          try {
            const r = await parse(f);
            if (!Object.keys(r.metrics).length && !r.periods.length) bad.push(`${f.name} had nothing we could use.`);
            else { add(Object.assign({ name: f.name }, r)); good++; }
          } catch (err) { bad.push(`We couldn’t read ${f.name}.`); }
        }
        if (good) apply();
        msg(bad.join(" "));
        if (good) toast("Health data has been imported.");
      };
      $("healthResults").onclick = e => { if (e.target.closest("[data-details]")) details(); };
      render();
    },
    render: () => api && render(),
    /* for the verdict: where you are in your cycle and what to ease off in this routine */
    verdict(ids) {
      if (!api) return "";
      const c = cycle(), now = c && c.phase !== "old" ? c : null, length = c ? c.length : 28;
      /* hand-set by product type, like the other rules: [phase, name, first day, last day, what skin does, can help, can make it worse] */
      const phases = [
        ["period", "Period", 1, 6, "Dry, sensitive.", ["clCream", "ha", "nia", "gel", "cer", "oil", "spfM", "spfC"], ["clFoam", "ret", "aha", "bha"]],
        ["calm", "Mid cycle", 7, length - 13, "Calm. Good for actives.", ["vitc", "ret", "aha", "pep", "ha", "spfM", "spfC"], []],
        ["oily", "After ovulation", Math.max(7, length - 12), length - 7, "Oily, clogs easily.", ["clFoam", "bha", "nia", "aze", "gel", "spfM", "spfC"], ["oil", "clCream"]],
        ["before", "Week before your period", length - 6, length, "Flare-prone, weaker barrier.", ["nia", "aze", "ha", "cer", "spfM", "spfC"], ["ret", "aha", "bha", "oil"]]
      ].filter(p => p[3] >= p[2]);
      const mine = [...new Set(ids)].filter(id => !window.Model.BY[id].spf), sunny = ids.some(id => window.Model.BY[id].spf), names = types => mine.filter(id => types.includes(id)).map(id => window.Model.BY[id].name.toLowerCase()).join(", ");
      const row = (level, mark, label, found) => found ? `<br><i class="mk ${level}" aria-hidden="true">${mark}</i> ${label}: ${found}` : "";
      const body = phases.map(([key, title, from, to, skin, good, bad]) => {
        return `<p><b>${title} · days ${from}–${to}${now && now.phase === key ? " · now" : ""}</b><br>${skin}${row("holds", "●", "Use", names(good))}${row("fails", "!", "Ease off", names(bad))}</p>`;
      }).join("");
      const intro = now ? `Today is day ${now.day}.` : `Add ${c ? "your latest period" : "period dates"} under Health data to see your day.`;
      return `<div class="fold"><h3 class="fold-title">Your skin through your cycle</h3><p>${intro}</p>${body}<p class="hint">${sunny ? "Sunscreen daily, all cycle. " : ""}Estimated on a ${length}-day cycle. Not medical advice.</p></div>`;
    }
  };
})();
