/* Object labels around the main UI blocks. Decorative only. */
(function () {
  "use strict";
  function build() {
    var targets = [["#s-scan .viewer", "Capture skin details"], [".plate", "Your skin, up close"]];
    targets.forEach(function (t, i) {
      var el = document.querySelector(t[0]);
      if (!el) return;
      var box = document.createElement("div");
      box.className = "xr"; box.setAttribute("aria-hidden", "true");
      box.innerHTML = '<span class="xr-tag">' + t[1] + '</span>';
      var host = document.createElement("div");
      host.className = "xr-host" + (el.matches(".plate") ? " xr-plate" : el.matches(".setup.one") ? " xr-one" : "");
      el.parentNode.insertBefore(host, el);
      host.appendChild(box); host.appendChild(el);
      if (el.matches(".setup.one")) {
        new MutationObserver(function () { host.hidden = el.hidden; }).observe(el, { attributes: true, attributeFilter: ["hidden"] });
        host.hidden = el.hidden;
      }
    });
  }
  /* the set-up steps always sit above the whole panel of the current screen */
  function placeSteps() {
    var steps = document.getElementById("steps"), step = document.body.dataset.step;
    var panel = document.querySelector(step === "products" ? "#s-products" : step === "twin" ? "#s-twin .story" : "#viewer");
    (panel.closest(".xr-host") || panel).before(steps);
  }
  function followSteps() {
    var watch = new MutationObserver(placeSteps);
    watch.observe(document.body, { attributes: true, attributeFilter: ["data-step"] });
    placeSteps();
  }
  /* a dropdown never runs off the screen: make room above the fold, then cap it and let it scroll */
  /* the add-product matches float over the page: under the box, or above it when there is more room there */
  function float(list) {
    if (list.hidden) return;
    var r = document.getElementById("dockQ").getBoundingClientRect(), below = innerHeight - r.bottom - 12, above = r.top - 12;
    var up = below < 260 && above > below, w = Math.min(384, innerWidth - 16), s = list.style;
    s.position = "fixed"; s.zIndex = 40; s.margin = "0"; s.width = w + "px"; s.overflowY = "auto"; s.overscrollBehavior = "contain";
    s.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
    s.top = up ? "auto" : r.bottom + 4 + "px"; s.bottom = up ? innerHeight - r.top + 4 + "px" : "auto";
    s.maxHeight = Math.max(96, Math.min(420, up ? above : below)) + "px";
    s.boxShadow = "var(--offset)";
  }
  var dockList = document.getElementById("dockResults"), dockBox = document.getElementById("dockQ"), finder = dockBox.closest(".finder");
  addEventListener("scroll", function (e) { if (e.target !== dockList) float(dockList); }, true);
  addEventListener("resize", function () { float(dockList); });
  dockList.addEventListener("mousedown", function (e) { e.preventDefault(); });
  finder.addEventListener("focusout", function (e) { if (!finder.contains(e.relatedTarget)) dockList.hidden = true; });
  finder.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); dockBox.focus(); dockList.hidden = true; } });
  dockBox.addEventListener("focus", function () { if (dockBox.value.trim()) dockBox.dispatchEvent(new Event("input")); });
  function fit(list) {
    if (list.id === "dockResults") return float(list);
    list.style.maxHeight = "";
    if (list.hidden || !list.offsetParent) return;
    var want = Math.min(list.scrollHeight, 288), box = list.closest(".controls");
    if (box && getComputedStyle(box).overflowY === "visible") box = null;
    function room() { return Math.min(innerHeight, box ? box.getBoundingClientRect().bottom : innerHeight) - list.getBoundingClientRect().top - 8; }
    var left = list.closest(".left");
    if (room() < want && left && getComputedStyle(left).position !== "fixed") { var above = left.getBoundingClientRect().top; if (above > 0) scrollBy(0, Math.min(above, want - room())); }
    if (room() < want && box) box.scrollTop += Math.max(0, Math.min(want - room(), list.getBoundingClientRect().top - box.getBoundingClientRect().top - 56));
    list.style.maxHeight = Math.max(96, Math.min(want, room())) + "px";
    list.style.overflowY = "auto";
  }
  var toggle = document.getElementById("dockToggle");
  var dock = toggle.closest(".dock"), panel = dock.closest(".controls");
  /* a closed panel opens only on click, never on hover */
  toggle.addEventListener("click", function () {
    setClosed(!dock.classList.contains("closed"));
  });
  function setClosed(closed) {
    dock.classList.toggle("closed", closed);
    var label = closed ? "Open routine" : "Close routine";
    toggle.setAttribute("aria-expanded", String(!closed));
    toggle.setAttribute("aria-label", label);
    toggle.querySelector(".dock-toggle-text").textContent = closed ? "Show routine" : "Hide";
    toggle.closest(".left").classList.toggle("dock-shut", closed);
    dispatchEvent(new Event("resize"));
  }
  var main = document.getElementById("main");
  new MutationObserver(function (changes) {
    var lists = new Set();
    changes.forEach(function (c) {
      var el = c.target;
      if (el.closest(".results")) lists.add(el.closest(".results"));
      else if (el.closest("#dock")) el.closest("#dock").querySelectorAll(".opts").forEach(function (o) { lists.add(o); });
    });
    lists.forEach(fit);
  }).observe(main, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden"] });

  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(build, build);
})();
