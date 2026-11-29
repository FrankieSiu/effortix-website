/* Apple-style scroll effects (home page)
   1. Hero shrinks into a rounded card as it scrolls away; the headline drifts up and fades.
   2. Service cards stack (CSS position: sticky); cards underneath shrink and dim as new ones land.
      Each card's CAD drawing plots itself in when the card arrives.
   Everything is scroll-linked via CSS custom properties, read/write batched in one rAF.
   Reduced motion: no transforms (cards still stack, drawings appear without animation). */
(function () {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = matchMedia("(max-width: 900px)");
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- 2b. CAD drawings plot in when a card arrives (works without scroll math) ---------- */
  const cards = [...document.querySelectorAll(".scard")];
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((ents) => ents.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("drawn"); io.unobserve(e.target); }
    }), { threshold: 0.45 });
    cards.forEach((c) => io.observe(c));
  } else cards.forEach((c) => c.classList.add("drawn"));

  if (reduce) return;

  /* ---------- 1. hero → card ---------- */
  const hero = document.querySelector(".hero-full");
  const fig = hero && hero.querySelector(".c2p");

  /* ---------- 2a. stacking decks ---------- */
  const decks = [...document.querySelectorAll(".stack")].map((s) => ({ cards: [...s.querySelectorAll(".scard")], tops: [], hs: [] }));
  function measure() {
    decks.forEach((d) => {
      d.tops = d.cards.map((c) => parseFloat(getComputedStyle(c).top) || 0);
      d.hs = d.cards.map((c) => c.offsetHeight);
    });
  }

  let ticking = false;
  function frame() {
    ticking = false;
    const vh = innerHeight;

    // ---- reads ----
    let hp = 0;
    if (hero) {
      if (mobile.matches) {                 // stacked layout: shrink while the image passes the upper screen
        const r = fig.getBoundingClientRect();
        hp = clamp((vh * 0.35 - r.top) / (vh * 0.6), 0, 1);
      } else {                              // full-bleed: shrink over the first ~80% of the hero's height
        const r = hero.getBoundingClientRect();
        hp = clamp(-r.top / (r.height * 0.8), 0, 1);
      }
    }
    const deckRects = decks.map((d) => d.cards.map((c) => c.getBoundingClientRect().top));

    // ---- writes ----
    if (hero) {
      const e = 1 - (1 - hp) * (1 - hp);    // ease-out
      hero.style.setProperty("--hp", hp.toFixed(4));
      hero.style.setProperty("--hs", (1 - 0.1 * e).toFixed(4));
      hero.style.setProperty("--hr", (30 * e).toFixed(1) + "px");
      hero.style.setProperty("--ht", (-80 * hp).toFixed(1) + "px");
      hero.style.setProperty("--ho", clamp(1 - hp * 1.7, 0, 1).toFixed(3));
    }
    decks.forEach((d, di) => {
      const tops = deckRects[di], n = d.cards.length;
      for (let i = 0; i < n; i++) {
        let cover = 0;                      // how many cards (fractionally) have landed on top of card i
        for (let j = i + 1; j < n; j++) cover += clamp(1 - (tops[j] - d.tops[j]) / d.hs[i], 0, 1);
        cover = Math.min(cover, 3);
        const c = d.cards[i];
        c.style.transform = cover > 0.001 ? `scale(${(1 - 0.05 * cover).toFixed(4)})` : "";
        c.style.setProperty("--dim", (Math.min(0.55, 0.2 * cover)).toFixed(3));
      }
    });
  }
  const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };

  measure(); frame();
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", () => { measure(); queue(); });
  mobile.addEventListener("change", () => { measure(); queue(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); queue(); });
})();
