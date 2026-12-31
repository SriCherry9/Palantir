/* Talk (or type) to change the routine. Phrases are matched in the page; nothing is sent to a model. */
(function () {
  "use strict";
  /* most specific first: the first match in a phrase wins and is cut out */
  const WORDS = [
    ["clFoam", /\b(foam(ing)?|gel)\s*(face\s*)?(cleanser|wash)|\bface\s*wash\b/], ["clCream", /\b(cream|creamy|milk|hydrating|gentle)\s*cleanser\b/],
    ["vitc", /\b(vitamin|vit)\.?\s*(c|see|sea)\b|ascorbic/], ["ha", /hyalur|\bha serum\b/], ["nia", /niacin\s*a?mide/], ["pep", /peptide/], ["aze", /azela/],
    ["ret", /retin(ol|al|oid)|tretinoin/], ["aha", /\baha\b|glycolic|lactic acid/], ["bha", /\bbha\b|salicylic/],
    ["gel", /\bgel\s*(moisturi[sz]er|cream)\b/], ["cer", /ceramide|\b(cream moisturi[sz]er|moisturi[sz](ing|er) cream|night cream)\b/], ["oil", /\b(face|facial|rosehip|squalane|argan|jojoba)\s*oil\b|squalane/],
    ["spfM", /\b(mineral|physical|zinc|titanium)\s*(sunscreen|sun\s*block|spf)\b/], ["spfC", /\b(chemical|organic)\s*(sunscreen|sun\s*block|spf)\b/]
  ];
  /* words that need one more question */
  const VAGUE = [
    [/sun\s*screen|sun\s*block|\bspf\b/, "Is your sunscreen mineral or chemical?", [["spfM", /mineral|physical|zinc/], ["spfC", /chemical|organic/]]],
    [/moisturi[sz]er/, "Is your moisturiser a gel or a cream?", [["gel", /\bgel\b/], ["cer", /cream/]]],
    [/cleanser/, "Is your cleanser foaming or creamy?", [["clFoam", /foam|gel/], ["clCream", /cream|milk/]]],
    [/exfoli|\bpeel\b|\btoner\b/, "Is that an AHA, such as glycolic acid, or a BHA, such as salicylic acid?", [["aha", /aha|glycolic|lactic|first/], ["bha", /bha|salicylic|second/]]]
  ];
  function timeOf(t) {
    if (/\b(both|twice|morning and (at )?night|am and pm|day and night)\b/.test(t)) return "Both";
    if (/\b(morning|a\.?m\.?|daytime)\b/.test(t) && !/\bi am\b/.test(t)) return "AM";
    if (/\b(night|evening|p\.?m\.?|before bed|bedtime)\b/.test(t.replace(/night cream/, ""))) return "PM";
    return null;
  }
  function find(t) {
    const found = [];
    WORDS.forEach(([id, re]) => { const m = t.match(re); if (m) { found.push({ id, at: m.index }); t = t.slice(0, m.index) + " ".repeat(m[0].length) + t.slice(m.index + m[0].length); } });
    const vague = VAGUE.filter(([re]) => re.test(t));
    return { found: found.sort((a, b) => a.at - b.at).map(f => f.id), vague };
  }
  let pending = [];
  /* returns { add:[{id,when}], remove:[id], reply } */
  function parse(raw, names, have) {
    let t = " " + raw.toLowerCase().replace(/[’']/g, "'") + " ";
    t = t.replace(/morning and (at )?night|am and pm|day and night/g, "both").replace(/sun protection/g, "sunscreen");
    const out = { add: [], remove: [], reply: "" }, said = [];
    if (pending.length) {
      const q = pending[0], hit = q.options.find(([, re]) => re.test(t));
      if (hit) { out.add.push({ id: hit[0], when: timeOf(t) || q.when }); pending.shift(); t = " "; }
      else if (/\b(skip|never ?mind|cancel|don't know|not sure)\b/.test(t)) { pending.shift(); said.push("Skipped."); t = " "; }
    }
    const swap = t.match(/\b(?:swap|switch|replace|change)\b(.*?)\b(?:with|for|to)\b(.*)/);
    if (swap) {
      const a = find(swap[1]).found[0], b = find(swap[2]).found[0];
      if (a && b && have.includes(a)) { out.remove.push(a); out.add.push({ id: b, when: timeOf(swap[2]) || "keep:" + a }); t = " "; }
    }
    const whole = [...new Set(t.split(/,|\.|;|\band\b|\bthen\b|\bplus\b/).map(timeOf).filter(Boolean))];
    let removing = false;
    t.split(/,|;|\. |\band\b|\bthen\b|\bplus\b|\balso\b|\bbut\b/).forEach(part => {
      if (/\b(remove|delete|drop|stop(ped)?|take (out|off)|no longer|don't use|do not use)\b/.test(part)) removing = true;
      else if (/\b(add|i use|i also|i apply|start)\b/.test(part)) removing = false;
      const { found, vague } = find(part), when = timeOf(part) || (whole.length === 1 ? whole[0] : null);
      if (removing) { found.forEach(id => out.remove.push(id)); vague.forEach(v => v[2].forEach(([id]) => { if (have.includes(id)) out.remove.push(id); })); return; }
      found.forEach(id => out.add.push({ id, when }));
      if (!found.length) vague.forEach(v => pending.push({ text: v[1], options: v[2], when }));
    });
    const word = w => ({ AM: "in the morning", PM: "at night", Both: "morning and night" })[w] || "";
    const gone = out.remove.filter(id => have.includes(id));
    if (gone.length) said.push("Removed " + gone.map(id => names[id].toLowerCase()).join(" and ") + ".");
    else if (out.remove.length) said.push("That one isn’t in your routine.");
    const low = id => names[id].replace(/^([A-Z])(?=[a-z])/, c => c.toLowerCase());
    const had = out.add.filter(a => !a.when && have.includes(a.id) && !out.remove.includes(a.id));
    out.add = out.add.filter(a => !had.includes(a));
    if (had.length) said.push(had.map(a => low(a.id)).join(" and ").replace(/^./, c => c.toUpperCase()) + " is already in your routine.");
    if (out.add.length) said.push("Added " + out.add.map(a => (low(a.id) + " " + word(a.when)).trim()).join(", ") + ".");
    if (pending.length) said.push(pending[0].text);
    if (!said.length) said.push("I didn’t catch a product. Try something like vitamin C serum, retinol or mineral sunscreen.");
    out.reply = said.join(" ");
    return out;
  }

  /* one panel: microphone, typed fallback, what was heard and the reply */
  let dictation = null, active = null, n = 0;
  const ready = window.claude && window.claude.use ? window.claude.use("dictation").then(d => { dictation = d; }).catch(() => {}) : Promise.resolve();
  const Native = window.SpeechRecognition || window.webkitSpeechRecognition;
  function mount(host, handle) {
    const id = "say" + (++n);
    host.innerHTML = `<div class="voice"><form><button type="button" class="btn btn-secondary mic" aria-pressed="false">Talk</button><label class="sr-only" for="${id}">Say or type what you use</label><input class="input" id="${id}" autocomplete="off" placeholder="Try: vitamin C in the morning and retinol at night"><button class="btn btn-primary" type="submit">Send</button></form><p class="hint voice-note">You can also say “remove the retinol” or “swap the gel moisturiser for ceramide cream”.</p><label class="check hint"><input type="checkbox" class="aloud" checked> Read replies aloud</label><p class="voice-log" role="status"></p></div>`;
    const mic = host.querySelector(".mic"), input = host.querySelector(".input"), log = host.querySelector(".voice-log"), note = host.querySelector(".voice-note");
    const show = (you, reply) => { log.textContent = ""; if (you) { const s = document.createElement("span"); s.className = "you"; s.textContent = "You: " + you; log.append(s); } log.append(reply); };
    function send(text) {
      text = text.trim(); if (!text) return;
      const reply = handle(text); input.value = ""; show(text, reply);
      if (host.querySelector(".aloud").checked && window.speechSynthesis) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(reply)); }
    }
    host.querySelector("form").onsubmit = e => { e.preventDefault(); send(input.value); };
    const listening = on => { mic.setAttribute("aria-pressed", on); mic.textContent = on ? "Stop" : "Talk"; if (on) show("", "Listening…"); };
    const unavailable = () => { active = null; listening(false); mic.disabled = true; show("", "Voice doesn’t work here, but you can type instead."); note.hidden = false; };
    mic.onclick = () => {
      if (active) { active(); return; }
      if (window.speechSynthesis) speechSynthesis.cancel();
      if (window.claude) {
        if (!dictation) return unavailable();
        let heard = "", offs = [];
        const finish = () => { offs.forEach(f => typeof f === "function" && f()); offs = []; active = null; listening(false); if (heard.trim()) send(heard); else show("", "I didn’t hear anything. Want to try again?"); };
        const started = dictation.start();
        offs = [dictation.onPartial(({ text }) => { input.value = (heard + " " + text).trim(); }), dictation.onFinal(({ text }) => { heard += " " + text; input.value = heard.trim(); }), dictation.onState(({ state }) => { if (state === "idle" && active) finish(); })];
        listening(true); active = () => dictation.stop();
        Promise.resolve(started).catch(() => { offs.forEach(f => typeof f === "function" && f()); unavailable(); });
      } else {
        if (!Native) return unavailable();
        const r = new Native(); let heard = "", failed = false;
        r.lang = "en-US"; r.interimResults = true; r.continuous = false;
        r.onresult = e => { heard = [...e.results].map(x => x[0].transcript).join(" "); input.value = heard; };
        r.onerror = e => { if (["not-allowed", "service-not-allowed", "audio-capture"].includes(e.error)) { failed = true; unavailable(); } };
        r.onend = () => { if (failed) return; active = null; listening(false); if (heard) send(heard); else show("", "I didn’t hear anything. Want to try again?"); };
        r.start(); listening(true); active = () => r.stop();
      }
    };
    return { stop() { if (active) active(); } };
  }
  window.Voice = { guess: t => find(" " + t.toLowerCase() + " ").found[0], parse, mount, ready, reset() { pending = []; } };
})();
