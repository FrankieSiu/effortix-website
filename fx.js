/* Visual effects: scroll reveal, hero spotlight, chat-opening buttons. */
(function () {
  // Scroll reveal with stagger
  const groups = [".sec-head", ".grid-3 > *", ".grid-4 > *", ".tier-head", ".steps > *", ".proj-grid > *", ".kb-grid > *", ".values > *", ".policy-grid > *", ".prod-row > *", ".install-list > *", ".solar-banner .wrap > *", ".tip", ".redflags", ".about .wrap > *", ".quote .wrap > *"];
  const els = [];
  groups.forEach((sel) => document.querySelectorAll(sel).forEach((el, i) => { el.classList.add("reveal"); el.style.setProperty("--rd", (i % 6) * 0.08 + "s"); els.push(el); }));
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach((el) => io.observe(el));
    // Knowledge cards are re-rendered by filters — show new ones immediately
    const kb = document.getElementById("kbGrid");
    if (kb) new MutationObserver(() => kb.querySelectorAll(".kb").forEach((c) => c.classList.add("reveal", "in"))).observe(kb, { childList: true });
  } else els.forEach((el) => el.classList.add("in"));

  // Hero grid spotlight follows the cursor
  const hero = document.querySelector(".hero");
  if (hero && matchMedia("(pointer:fine)").matches) {
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      hero.style.setProperty("--mx", ((e.clientX - r.left) / r.width) * 100 + "%");
      hero.style.setProperty("--my", ((e.clientY - r.top) / r.height) * 100 + "%");
    });
  }

  // Any [data-open-chat] button opens the quote assistant
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-open-chat]");
    if (b && window.openQuoteChat) { e.preventDefault(); window.openQuoteChat(); }
  });
})();

/* Magnetic buttons: pull starts before the cursor reaches the button (RANGE px outside its edge),
   gets stronger as it gets closer; label drifts a bit further for a parallax feel. */
(function () {
  const fine = matchMedia("(pointer:fine)").matches && !matchMedia("(prefers-reduced-motion:reduce)").matches;
  const RANGE = 32;                 // px around the button where the magnet starts
  const MAX_X = 10, MAX_Y = 7;      // cap the drift so a pulled button never slides toward its neighbour
  const items = [];
  function prep(el) {
    if (el.dataset.mag) return; el.dataset.mag = "1";
    const label = document.createElement("span"); label.className = "btn-label";
    while (el.firstChild) label.appendChild(el.firstChild);
    if (el.classList.contains("btn") && !el.classList.contains("ghost")) {
      const a = document.createElement("span"); a.className = "btn-arrow"; a.setAttribute("aria-hidden", "true"); a.textContent = "→"; label.appendChild(a);
    }
    el.appendChild(label);
    items.push({ el, label, str: el.classList.contains("fab") ? 0.22 : 0.3, on: false });
  }
  const run = () => document.querySelectorAll(".btn, .fab").forEach(prep);
  run();
  new MutationObserver(run).observe(document.body, { childList: true });
  if (!fine) return;

  let px = -1e4, py = -1e4, ticking = false;
  function release(it) {
    if (!it.on) return;
    it.on = false; it.el.dataset.tx = 0; it.el.dataset.ty = 0;
    it.el.classList.remove("magnet-on"); it.el.style.transform = ""; it.label.style.transform = "";
  }
  function frame() {
    ticking = false;
    // measure every button (without our own transform) and keep only the single nearest one in range
    let best = null; const meas = [];
    for (const it of items) {
      const el = it.el, r = el.getBoundingClientRect();
      const tx = parseFloat(el.dataset.tx || 0), ty = parseFloat(el.dataset.ty || 0);
      const L = r.left - tx, T = r.top - ty, W = r.width, H = r.height;
      if (!W || T > innerHeight + RANGE || T + H < -RANGE) { release(it); continue; }
      const ox = Math.max(L - px, 0, px - (L + W)), oy = Math.max(T - py, 0, py - (T + H));
      const m = { it, L, T, W, H, edge: Math.hypot(ox, oy) };      // distance to the button's edge (0 inside)
      meas.push(m);
      if (m.edge < RANGE && (!best || m.edge < best.edge)) best = m;
    }
    for (const m of meas) {
      const it = m.it, el = it.el;
      if (m !== best) { release(it); continue; }
      const k = 1 - m.edge / RANGE;                                 // 0 at range edge → 1 on/inside
      const pull = it.str * (0.35 + 0.65 * k);
      const cx = m.L + m.W / 2, cy = m.T + m.H / 2;
      const dx = Math.max(-MAX_X, Math.min(MAX_X, (px - cx) * pull));
      const dy = Math.max(-MAX_Y, Math.min(MAX_Y, (py - cy) * pull));
      el.dataset.tx = dx; el.dataset.ty = dy;
      el.classList.add("magnet-on"); it.on = true;
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      it.label.style.transform = `translate(${dx * 0.5}px, ${dy * 0.5}px)`;
    }
  }
  const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener("pointermove", (e) => { px = e.clientX; py = e.clientY; queue(); }, { passive: true });
  addEventListener("scroll", queue, { passive: true });
  document.addEventListener("pointerleave", () => { px = py = -1e4; queue(); });
})();

/* About steel: one metallic glint when the section comes into view */
(function () {
  const sec = document.querySelector(".about");
  if (!sec || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((ents) => {
    if (ents.some((e) => e.isIntersecting)) { sec.classList.add("lit"); io.disconnect(); }
  }, { threshold: 0.35 });
  io.observe(sec);
})();
