/* Glass "magnifier" nav: shrinks to a pill on scroll and magnifies what's behind it.
   Lens (true magnification) runs in Chromium browsers (Chrome / Edge) via an SVG displacement filter;
   Safari / Firefox fall back to frosted glass (blur). */
(function () {
  const header = document.querySelector("header");
  const nav = header && header.querySelector(".nav");
  if (!nav) return;

  const ZOOM = 1.18;          // magnification strength
  const THRESHOLD = 40;       // px scrolled before the pill appears

  /* ---- Lens filter (Chromium only) ---- */
  const isChromium = !!(navigator.userAgentData && navigator.userAgentData.brands.some((b) => /Chromium/.test(b.brand)));
  let feImg, feDisp, filterEl;
  if (isChromium) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", "0"); svg.setAttribute("height", "0"); svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    svg.innerHTML = `<filter id="navLens" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="0" y="0">
        <feImage result="map" preserveAspectRatio="none" x="0" y="0"/>
        <feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G"/>
        <feGaussianBlur stdDeviation="5"/>
        <feColorMatrix type="saturate" values="1.5"/>
      </filter>`;
    document.body.appendChild(svg);
    filterEl = svg.querySelector("filter"); feImg = svg.querySelector("feImage"); feDisp = svg.querySelector("feDisplacementMap");
  }

  // Displacement map: every pixel samples from a point nearer the centre → content looks magnified.
  function buildLens() {
    if (!feImg) return;
    const W = Math.round(nav.offsetWidth), H = Math.round(nav.offsetHeight);
    if (!W || !H) return;
    const k = 1 - 1 / ZOOM;
    const scale = Math.max(W, H) * k + 4;                 // max shift range (both directions)
    const s = 4, w = Math.ceil(W / s), h = Math.ceil(H / s);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const ctx = c.getContext("2d"), img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x + 0.5) * s - W / 2, dy = (y + 0.5) * s - H / 2;
      const i = (y * w + x) * 4;
      img.data[i]     = Math.max(0, Math.min(255, 127.5 - (dx * k / scale) * 255)); // R → x shift
      img.data[i + 1] = Math.max(0, Math.min(255, 127.5 - (dy * k / scale) * 255)); // G → y shift
      img.data[i + 2] = 128; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    feImg.setAttribute("href", c.toDataURL());
    feImg.setAttribute("width", W); feImg.setAttribute("height", H);
    filterEl.setAttribute("width", W); filterEl.setAttribute("height", H);
    feDisp.setAttribute("scale", scale);
    header.style.setProperty("--lens", "url(#navLens)");
  }

  /* ---- Light / dark text depending on what's behind the pill ---- */
  function checkBehind() {
    const r = nav.getBoundingClientRect();
    const els = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    for (const el of els) {
      if (header.contains(el)) continue;
      const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
      if (!m || (m[3] !== undefined && +m[3] < 0.5)) continue;
      const lum = (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255;
      header.classList.toggle("on-light", lum > 0.6);
      header.classList.toggle("on-steel", !!el.closest(".about-steel"));
      header.classList.toggle("on-gold", +m[0] > 200 && +m[1] > 140 && +m[2] < 90);   // gold banner / ticker
      return;
    }
  }

  let ticking = false;
  function update() {
    ticking = false;
    const on = window.scrollY > THRESHOLD;
    if (on !== header.classList.contains("scrolled")) header.classList.toggle("scrolled", on);
    if (on) checkBehind();
  }
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener("resize", () => { buildLens(); update(); });
  nav.addEventListener("transitionend", (e) => { if (e.propertyName === "max-width" || e.propertyName === "height") buildLens(); });
  update(); buildLens();
})();
