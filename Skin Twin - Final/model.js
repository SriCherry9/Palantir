/* Skin Twin rules model. Illustrative only: hand-set weights, not clinical data. */
(function () {
  "use strict";
  const LAYERS = [
    { id: "sc", name: "Stratum corneum", short: "Barrier", job: "Keeps water in and irritants out" },
    { id: "epi", name: "Living epidermis", short: "Epidermis", job: "Renews the surface, makes pigment" },
    { id: "der", name: "Dermis", short: "Dermis", job: "Collagen, elastin, blood supply" },
    { id: "hyp", name: "Hypodermis", short: "Hypodermis", job: "Fat cushion and volume" }
  ];
  const FOODS = [
    { id: "veg", name: "Fruit and veg", fx: { epi: 3, der: 2 } },
    { id: "omega", name: "Omega-3 foods", fx: { sc: 3, epi: 1 } },
    { id: "protein", name: "Enough protein", fx: { der: 3, hyp: 1 } },
    { id: "sugar", name: "High sugar", fx: { der: -5, epi: -2 } },
    { id: "fried", name: "Fried or processed", fx: { epi: -3, der: -2 } },
    { id: "dairy", name: "Lots of dairy", fx: { epi: -1 } },
    { id: "spicy", name: "Spicy food", fx: { epi: -1 } },
    { id: "caffeine", name: "High caffeine", fx: { sc: -1 } },
    { id: "alcohol", name: "Alcohol", fx: { sc: -3, der: -2 } }
  ];
  /* depth: deepest layer the product mainly acts on (0 to 2). No cosmetic is shown reaching the fat layer. */
  const P = (id, name, step, depth, fx, rule, extra) => Object.assign({ id, name, step, depth, fx, rule }, extra || {});
  const ok = () => ({ eff: 1 });
  const weak = (eff, why, harm) => ({ eff, why, harm });
  const PRODUCTS = [
    P("clFoam", "Foaming cleanser", "Cleanse", 0, { epi: 2 }, e => e.hum < 40 || e.temp < 5 ? weak(.4, "Strips lipids when the air is dry or cold", { sc: 7 }) : ok()),
    P("clCream", "Cream cleanser", "Cleanse", 0, { sc: 3 }, (e, c) => e.hum > 75 && c.oily ? weak(.5, "Can leave residue on oily skin in humid weather", { epi: 3 }) : ok()),
    P("vitc", "Vitamin C serum", "Treat", 2, { epi: 7, der: 6 }, e => e.temp > 30 ? weak(.45, "Heat speeds up oxidation") : e.uv >= 8 ? weak(.65, "Strong light degrades it faster") : ok(), { antiox: .35 }),
    P("ha", "Hyaluronic acid serum", "Hydrate", 0, { sc: 9, epi: 3 }, (e, c) => e.hum < 35 && !c.sealed ? weak(.3, "Dry air with nothing on top to seal it in", { sc: 4 }) : ok()),
    P("nia", "Niacinamide serum", "Treat", 1, { sc: 6, epi: 6 }, () => ok()),
    P("pep", "Peptide serum", "Treat", 1, { epi: 3, der: 5 }, () => ok()),
    P("aze", "Azelaic acid", "Treat", 1, { epi: 6 }, (e, c) => e.hum < 30 && c.sensitive ? weak(.7, "May sting reactive skin in very dry air", { sc: 3 }) : ok()),
    P("ret", "Retinol", "Treat", 2, { epi: 7, der: 12 }, (e, c) => c.when === "AM" && e.uv >= 3 ? weak(.35, "Used in daylight: breaks down and raises sun sensitivity", { epi: 6 }) : e.hum < 35 || c.sensitive ? weak(.75, c.sensitive ? "Reactive skin: irritation likely" : "Dry air makes irritation likely", { sc: 7 }) : ok()),
    P("aha", "AHA exfoliant", "Treat", 1, { epi: 8, der: 2 }, (e, c) => e.uv >= 6 && !c.spf ? weak(.5, "Fresh skin with no sunscreen in strong sun", { epi: 9, der: 3 }) : e.hum < 35 || c.sensitive ? weak(.6, "Exfoliates a stressed barrier too much", { sc: 8 }) : ok()),
    P("bha", "BHA exfoliant", "Treat", 1, { epi: 6 }, (e, c) => e.hum < 35 && !c.oily ? weak(.6, "Too drying for this skin in dry air", { sc: 7 }) : ok()),
    P("gel", "Gel moisturiser", "Moisturise", 0, { sc: 8 }, e => e.hum < 40 || e.temp < 5 ? weak(.45, "Too light to hold water in cold or dry air") : ok(), { seals: true }),
    P("cer", "Ceramide cream", "Moisturise", 0, { sc: 13, epi: 3 }, (e, c) => e.hum > 75 && e.temp > 27 && c.oily ? weak(.6, "Heavy for hot, humid days on oily skin", { epi: 4 }) : ok(), { seals: true }),
    P("oil", "Facial oil", "Seal", 0, { sc: 7 }, (e, c) => e.hum > 70 && c.oily ? weak(.4, "Can clog pores on oily skin when humid", { epi: 6 }) : ok(), { seals: true }),
    P("spfC", "Sunscreen, organic filters", "Protect", 1, {}, e => e.uv >= 7 && e.outdoor > 2 ? weak(.55, "The protection wears off, so reapply every 2 hours") : e.temp > 30 && e.hum > 65 ? weak(.7, "Sweat breaks up the film") : ok(), { spf: .9 }),
    P("spfM", "Sunscreen, mineral", "Protect", 0, {}, e => e.temp > 30 && e.hum > 65 ? weak(.6, "Sweat moves the mineral layer") : e.uv >= 8 && e.outdoor > 3 ? weak(.7, "Needs reapplying over a long day outside") : ok(), { spf: .85 })
  ];
  const BY = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* product types that often irritate eczema-prone skin: hand-set, like the other rules */
  const ECZEMA = { clFoam: weak(.5, "Foaming washes can strip skin that gets eczema", { sc: 7 }), aha: weak(.4, "Acids often sting and flare eczema", { sc: 9 }), bha: weak(.5, "Acids often dry and irritate eczema", { sc: 8 }), ret: weak(.55, "Retinol commonly irritates eczema", { sc: 8 }) };
  function context(routine, skin) {
    return { sealed: routine.some(r => BY[r.id].seals), spf: routine.some(r => BY[r.id].spf), oily: skin.type === "Oily" || skin.type === "Combination", sensitive: skin.type === "Sensitive" || skin.redness > 18 };
  }
  function productState(r, env, routine, skin) {
    const p = BY[r.id], c = Object.assign(context(routine, skin), { when: r.when });
    let s = p.rule(env, c);
    const ecz = skin.eczema && ECZEMA[r.id];
    if (ecz && ecz.eff < s.eff) s = ecz;
    return { eff: s.eff, why: s.why || "", harm: s.harm || {}, level: s.eff >= .99 ? "holds" : s.eff >= .6 ? "weak" : "fails" };
  }
  /* state = { age, routine:[{id,when}], env:{temp,hum,uv,aqi,outdoor}, inner:{sleep,water,stress,foods:[]}, skin:{type,redness} } */
  function health(state, atAge) {
    const { env, inner, skin, routine } = state;
    const yrs = Math.max(0, atAge - state.age), used = 1 - Math.exp(-(yrs + .6) / 2.5);
    const h = { sc: 94 - .22 * (atAge - 18), epi: 94 - .28 * (atAge - 18), der: 96 - .68 * (atAge - 18), hyp: 95 - .36 * (atAge - 18) };
    const dry = clamp((45 - env.hum) / 35, 0, 1), cold = clamp((10 - env.temp) / 20, 0, 1), hot = clamp((env.temp - 28) / 15, 0, 1), pol = clamp((env.aqi - 40) / 160, 0, 1);
    h.sc -= 14 * dry + 7 * cold + 3 * hot + 3 * pol;
    h.epi -= 5 * dry + 4 * hot + 6 * pol;
    /* some areas start drier or get more wear than the face */
    const area = { Neck: { der: 3 }, Arm: { sc: 4 }, Hand: { sc: 6, epi: 3, der: 2 } }[skin.area] || {};
    Object.entries(area).forEach(([k, v]) => { h[k] -= v; });
    if (skin.eczema) h.sc -= 8;
    let shield = 0, antiox = 0;
    const gain = { sc: 0, epi: 0, der: 0, hyp: 0 };
    routine.forEach(r => {
      const p = BY[r.id], s = productState(r, env, routine, skin);
      if (p.spf && r.when !== "PM") shield = Math.max(shield, p.spf * s.eff);
      if (p.antiox) antiox = Math.max(antiox, p.antiox * s.eff);
      Object.entries(p.fx).forEach(([k, v]) => { gain[k] += v * s.eff * (k === "der" || k === "epi" ? used : 1); });
      Object.entries(s.harm).forEach(([k, v]) => { h[k] -= v * (1 + Math.min(yrs, 10) / 20); });
    });
    /* diminishing returns: stacking products cannot push a layer past a ceiling */
    Object.keys(gain).forEach(k => { h[k] += 18 * (1 - Math.exp(-gain[k] / 18)); });
    const uv = clamp(env.uv / 11, 0, 1) * clamp(env.outdoor / 4, .15, 1.5) * (1 - shield);
    const sun = uv * (8 + 1.5 * Math.min(yrs, 30));
    h.der -= sun; h.epi -= sun * .6; h.sc -= uv * 4;
    h.der -= pol * (1 - antiox) * Math.min(yrs, 30) * .25;
    const sleepGap = clamp((7.5 - inner.sleep) / 3.5, 0, 1), waterGap = clamp((2 - inner.water) / 1.5, 0, 1), st = inner.stress / 10;
    h.sc -= 7 * sleepGap + 5 * st + 3 * waterGap;
    h.epi -= 5 * sleepGap + 4 * st;
    h.der -= (4 * sleepGap + 4 * st) * (1 + Math.min(yrs, 20) / 20);
    h.hyp -= 3 * st + 2 * sleepGap;
    inner.foods.forEach(id => { const f = FOODS.find(x => x.id === id); Object.entries(f.fx).forEach(([k, v]) => { h[k] += v * (1 + Math.min(yrs, 15) / 30); }); });
    Object.keys(h).forEach(k => { h[k] = Math.round(clamp(h[k], 5, 100)); });
    return h;
  }
  /* what each product adds or takes away: model with it minus model without it */
  function contribution(state, index, atAge) {
    const a = health(state, atAge), b = health(Object.assign({}, state, { routine: state.routine.filter((_, i) => i !== index) }), atAge);
    return Object.fromEntries(LAYERS.map(l => [l.id, a[l.id] - b[l.id]]));
  }
  const TESTS = [
    { id: "cold", name: "Cold and dry", env: { temp: -2, hum: 25, uv: 2, aqi: 40, outdoor: 1 } },
    { id: "humid", name: "Hot and humid", env: { temp: 33, hum: 82, uv: 6, aqi: 60, outdoor: 2 } },
    { id: "sun", name: "Strong sun", env: { temp: 27, hum: 50, uv: 10, aqi: 40, outdoor: 4 } },
    { id: "smog", name: "Polluted city", env: { temp: 24, hum: 55, uv: 5, aqi: 180, outdoor: 2 } }
  ];
  window.Model = { LAYERS, FOODS, PRODUCTS, BY, TESTS, health, contribution, productState };
})();
