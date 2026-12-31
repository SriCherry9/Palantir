/* Product catalogue (Open Beauty Facts). Data: catalog/products.json, photos: catalog/s0..jpg, 10x10 sheets. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id), M = window.Model, S = window.Stack;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fold = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’.]/g, "").replace(/-/g, " ");
  /* three rows per page: two columns on a phone, four elsewhere */
  const perPage = () => matchMedia("(max-width: 40rem)").matches ? 6 : 12;
  let rows = [], by = new Map(), page = 1, failed = false;

  const full = p => fold(p[1]).startsWith(fold(p[0])) ? p[1] : p[0] + " " + p[1];
  function thumb(code, name) {
    const p = by.get(code); if (!p) return "";
    const i = p[5], c = i % 10, r = Math.floor(i % 100 / 10);
    return `<span class="shot" ${name ? `role="img" aria-label="Photo of ${esc(name)}"` : 'aria-hidden="true"'} style="background-image:url(catalog/s${Math.floor(i / 100)}.jpg);background-position:${c * 100 / 9}% ${r * 100 / 9}%"></span>`;
  }
  const have = code => S.list().some(r => r.code === code);
  function matches() {
    const words = fold($("catQ").value).split(/\s+/).filter(Boolean), type = $("catType").value;
    return rows.filter(p => (!type || p[2] === type) && words.every(w => p.hay.includes(w)));
  }
  function count() {
    $("catMine").innerHTML = S.list().map((r, i) => `<li><span>${esc(S.name(r))}</span><button type="button" data-out="${i}" aria-label="Remove ${esc(S.name(r))}">✕</button></li>`).join("");
    $("catCount").textContent = `${S.list().length} of 9 layers in your routine`;
    $("catList").querySelectorAll("[data-add]").forEach(b => { const on = have(b.dataset.add); b.textContent = on ? "Remove" : "Add"; b.classList.toggle("is-remove", on); b.disabled = !on && S.list().length >= 9; const p = by.get(b.dataset.add); if (p) b.setAttribute("aria-label", `${on ? "Remove" : "Add"} ${full(p)}`); });
  }
  function results() {
    if (!rows.length) { $("catStatus").textContent = failed ? "The catalogue didn’t load. Close this and try again, or pick a product type." : "Loading products…"; return; }
    const m = matches(), size = perPage(), pages = Math.max(1, Math.ceil(m.length / size));
    page = Math.min(page, pages);
    const from = (page - 1) * size, to = Math.min(page * size, m.length);
    $("catStatus").textContent = m.length ? `${m.length.toLocaleString()} products. Showing ${(from + 1).toLocaleString()} to ${to.toLocaleString()}, page ${page} of ${pages}.` : "No match yet. Try fewer words, or add it by product type and type its name.";
    $("catList").innerHTML = m.slice(from, to).map(p => `<li>${window.Seal.has(p[3]) ? `<div class="stuck">${thumb(p[3], full(p))}${window.Seal.sticker(p[3], "", 56)}</div>` : thumb(p[3], full(p))}<p class="hint">${esc(p[0])}</p><p class="shopname">${esc(p[1])}</p><p class="hint">${esc(M.BY[p[2]].name)}</p><div class="chips"><button type="button" class="btn btn-secondary btn-sm" data-add="${esc(p[3])}" aria-label="Add ${esc(full(p))}">Add</button><a class="btn btn-ghost btn-sm" href="https://world.openbeautyfacts.org/product/${encodeURIComponent(p[3])}" target="_blank" rel="noopener noreferrer" aria-label="Details for ${esc(full(p))}, opens in a new tab">Details</a></div></li>`).join("");
    pager(pages);
    count();
  }
  /* first, last and the pages either side of this one; the rest fold into an ellipsis */
  function pager(pages) {
    const nums = [...new Set([1, page - 1, page, page + 1, pages])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
    const button = (n, text, label, off) => `<button type="button" class="btn btn-sm ${n === page && !label ? "btn-primary" : "btn-secondary"}" data-page="${n}" aria-label="${label || "Page " + n}"${n === page && !label ? ' aria-current="page"' : ""}${off ? " disabled" : ""}>${text}</button>`;
    $("catPages").hidden = pages < 2;
    $("catPages").innerHTML = button(page - 1, "‹", "Previous page", page === 1) + nums.map((n, i) => (i && n - nums[i - 1] > 1 ? '<span aria-hidden="true">…</span>' : "") + button(n, n)).join("") + button(page + 1, "›", "Next page", page === pages);
  }
  function load() {
    failed = false;
    return fetch("catalog/products.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
      rows = d.filter(p => M.BY[p[2]]);
      rows.forEach(p => { p.hay = fold(p[0] + " " + p[1] + " " + M.BY[p[2]].name + " " + p[3]); by.set(p[3], p); });
      document.querySelectorAll("[data-total]").forEach(e => e.textContent = rows.length.toLocaleString());
      S.redraw(); if ($("catdlg").open) results();
    }).catch(() => { failed = true; if ($("catdlg").open) results(); });
  }

  $("catType").innerHTML = '<option value="">All types</option>' + M.PRODUCTS.map(p => `<option value="${p.id}">${p.name}</option>`).join("");
  document.querySelectorAll("[data-browse]").forEach(b => b.onclick = () => { $("catdlg").showModal(); page = 1; if (failed) load(); results(); $("catQ").focus(); });
  $("catClose").onclick = () => $("catdlg").close();
  ["catQ", "catType"].forEach(id => $(id).addEventListener("input", () => { page = 1; results(); }));
  $("catPages").onclick = e => {
    const b = e.target.closest("[data-page]"); if (!b) return;
    page = +b.dataset.page; results();
    $("catList").scrollIntoView({ block: "nearest" });
    const first = $("catList").querySelector("button:not(:disabled), a"); if (first) first.focus({ preventScroll: true });
  };
  $("catList").onclick = e => {
    const b = e.target.closest("[data-add]"); if (!b) return;
    const at = S.list().findIndex(r => r.code === b.dataset.add);
    if (at >= 0) { const gone = S.name(S.list()[at]); S.remove(at); count(); $("catStatus").textContent = `Removed ${gone}.`; return; }
    const p = by.get(b.dataset.add), name = full(p), when = $("catWhen").value || (M.BY[p[2]].spf || p[2] === "vitc" ? "AM" : p[2] === "ret" ? "PM" : "Both");
    if (!S.add(p[2], when, name, p[3])) return;
    count(); $("catStatus").textContent = `Added ${name}.`;
  };
  $("catMine").onclick = e => {
    const b = e.target.closest("[data-out]"); if (!b) return;
    const i = +b.dataset.out, gone = S.name(S.list()[i]); S.remove(i); count(); $("catStatus").textContent = `Removed ${gone}.`;
    ($("catMine").querySelector("button") || $("catQ")).focus();
  };
  /* for the search box on the set-up screen */
  const lookup = (words, max, type) => rows.filter(p => (!type || p[2] === type) && words.every(w => p.hay.includes(w))).slice(0, max).map(p => ({ id: p[2], name: full(p), code: p[3] }));
  window.Catalog = { thumb, lookup };
  load();
})();
