/* Hero: CAD drawing → finished building (same camera).
   Desktop: full-bleed wide shot behind the headline. Mobile: framed card shot below the headline.
   Each framing has its own render + CAD linework exported from the identical 3D camera.
   1. lines plot in from the ground up  2. dimensions + labels  3. a scan line "renders" the photo
   4. afterwards, hover/touch x-rays the CAD back in. */
(function () {
  const root = document.getElementById("c2p");
  if (!root) return;
  root.classList.add("js");

  const stage = root.querySelector(".c2p-stage");
  const cadLayer = root.querySelector(".c2p-cad");
  const cv = cadLayer.querySelector("canvas");
  const ctx = cv.getContext("2d");
  const annot = root.querySelector(".c2p-annot");
  const img = root.querySelector(".c2p-photo img");
  const bar = document.querySelector(".build-progress");
  const barFill = bar && bar.querySelector(".bp-fill");
  const barTrack = bar && bar.querySelector(".bp-track");
  const barStage = bar && bar.querySelector(".bp-stage");
  const barPct = bar && bar.querySelector(".bp-pct");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = matchMedia("(pointer: coarse)").matches;
  const mobile = matchMedia("(max-width: 900px)");

  const DATA = { wide: ["cad-wide.js", "EFFORTIX_CAD_WIDE"], card: ["cad-card.js", "EFFORTIX_CAD_CARD"] };
  const ORDER = ["site", "structure", "glazing", "interior", "solar"];
  const COLOR = { site: "#7f9c8d", structure: "#e7f0ea", glazing: "#7fd5ec", interior: "#a5baae", solar: "#f5b700" };
  const DRAW_MS = 2100, WIPE_AT = 3700, WIPE_MS = 1700;

  let D = null, W = 1, H = 1, segs = [], N = 0, DRAW_END = 1;

  function loadData(kind) {
    const [src, key] = DATA[kind];
    if (window[key]) return Promise.resolve(window[key]);
    return new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = src; s.async = true;
      s.onload = () => (window[key] ? res(window[key]) : rej()); s.onerror = rej; document.head.appendChild(s);
    });
  }

  function setData(d) {
    D = d; W = d.w; H = d.h; segs = [];
    ORDER.forEach((k, li) => (d[k] || []).forEach((s) => {
      let [x1, y1, x2, y2, z] = s;
      const vertical = Math.abs(y2 - y1) > Math.abs(x2 - x1);       // grow upward / left-to-right
      if ((vertical && y2 > y1) || (!vertical && x2 < x1)) { [x1, y1, x2, y2] = [x2, y2, x1, y1]; }
      segs.push({ l: li, x1, y1, x2, y2, z, len: Math.hypot(x2 - x1, y2 - y1) });
    }));
    segs.sort((a, b) => (a.z - b.z) || (a.x1 - b.x1));                // build from the ground up
    N = segs.length;
    const unit = W / 1600;
    segs.forEach((s, i) => {
      s.t0 = DRAW_MS * (1 - Math.pow(1 - i / N, 1.6));
      s.dur = 260 + Math.min(s.len / unit, 700) / 700 * 520;
    });
    DRAW_END = Math.max(...segs.map((s) => s.t0 + s.dur));
  }

  /* ---------- canvas: same cover-fit as the photo's object-fit ---------- */
  let sc = 1, ox = 0, oy = 0, dpr = 1;
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = stage.clientWidth, h = stage.clientHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    sc = Math.max(w / W, h / H);
    const op = getComputedStyle(img).objectPosition.split(" ").map((v) => parseFloat(v) / 100);
    const px = isNaN(op[0]) ? 0.5 : op[0], py = isNaN(op[1]) ? 0.5 : op[1];
    ox = (w - W * sc) * px; oy = (h - H * sc) * py;
  }

  function draw(t) {                                                 // t: ms since start (Infinity = complete)
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    if (!N) return;
    ctx.setTransform(sc * dpr, 0, 0, sc * dpr, ox * dpr, oy * dpr);
    ctx.lineCap = "round";
    const lw = 1.1 / sc, tips = [];
    ORDER.forEach((k, li) => {
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        const s = segs[i]; if (s.l !== li) continue;
        const f = t === Infinity ? 1 : Math.min(1, Math.max(0, (t - s.t0) / s.dur));
        if (f <= 0) continue;
        const ex = s.x1 + (s.x2 - s.x1) * f, ey = s.y1 + (s.y2 - s.y1) * f;
        ctx.moveTo(s.x1, s.y1); ctx.lineTo(ex, ey);
        if (f < 1 && s.len * sc > 12) tips.push(ex, ey);
      }
      ctx.strokeStyle = COLOR[k]; ctx.lineWidth = (k === "structure" ? 1.25 : 1.0) * lw; ctx.stroke();
    });
    if (tips.length) {                                                // plotter pen tips
      ctx.fillStyle = "rgba(255,240,190,.95)"; ctx.beginPath();
      const r = 2.1 / sc;
      for (let i = 0; i < tips.length; i += 2) { ctx.moveTo(tips[i] + r, tips[i + 1]); ctx.arc(tips[i], tips[i + 1], r, 0, Math.PI * 2); }
      ctx.fill();
    }
  }

  /* ---------- dimensions + labels in CSS-pixel space, kept clear of the headline/stats/HUD ---------- */
  const LABEL_OFF = [[-58, -50], [62, -56], [-56, 54], [52, -60]];
  function buildAnnotations() {
    annot.innerHTML = "";
    const sw = stage.clientWidth, sh = stage.clientHeight;
    if (!sw || !D) return;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", `0 0 ${sw} ${sh}`); annot.appendChild(svg);
    const P = (p) => [p[0] * sc + ox, p[1] * sc + oy];
    const sr = stage.getBoundingClientRect(), blocked = [];
    document.querySelectorAll(".hero-copy, .hero-stats, .bp-label, .bp-note, .c2p-hint").forEach((el) => {
      const r = el.getBoundingClientRect(); if (!r.width) return;
      const b = { l: r.left - sr.left - 10, r: r.right - sr.left + 10, t: r.top - sr.top - 10, b: r.bottom - sr.top + 10 };
      if (b.r > 0 && b.l < sw && b.b > 0 && b.t < sh) blocked.push(b);
    });
    const inBlocked = (x, y) => blocked.some((b) => x > b.l && x < b.r && y > b.t && y < b.b);
    const line = (a, b, cls) => {
      const l = document.createElementNS(NS, "line");
      l.setAttribute("x1", a[0]); l.setAttribute("y1", a[1]); l.setAttribute("x2", b[0]); l.setAttribute("y2", b[1]);
      if (cls) l.setAttribute("class", cls); svg.appendChild(l);
    };
    const span = (cls, str, x, y, tf) => {
      const s = document.createElement("span"); s.className = cls; s.textContent = str;
      s.style.left = x + "px"; s.style.top = y + "px"; if (tf) s.style.transform = tf; annot.appendChild(s); return s;
    };
    (D.dims || []).forEach((d) => {
      const a = P(d.a), b = P(d.b), ea = P(d.ea), eb = P(d.eb), ea2 = P(d.ea2), eb2 = P(d.eb2);
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, tk = 5;
      const ox2 = a[0] - ea[0], oy2 = a[1] - ea[1], oL = Math.hypot(ox2, oy2) || 1;
      const tx = (a[0] + b[0]) / 2 + ox2 / oL * 10, ty = (a[1] + b[1]) / 2 + oy2 / oL * 10;
      if (inBlocked(tx, ty) || tx < 8 || tx > sw - 8 || ty < 8 || ty > sh - 8) return;
      line(ea, ea2, "ext"); line(eb, eb2, "ext"); line(a, b, "dim");
      [a, b].forEach((p) => line([p[0] - (ux + uy) * tk, p[1] - (uy - ux) * tk], [p[0] + (ux + uy) * tk, p[1] + (uy - ux) * tk], "tick"));
      let ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      span("c2p-dim", d.text, tx, ty, `translate(-50%,-50%) rotate(${ang}deg)`);
    });
    const placed = blocked.slice();
    const hit = (r) => placed.some((q) => !(r.r < q.l - 4 || r.l > q.r + 4 || r.b < q.t - 4 || r.t > q.b + 4));
    (D.labels || []).forEach((lb, i) => {
      const a = P(lb.p);
      if (a[0] < 4 || a[0] > sw - 4 || a[1] < 4 || a[1] > sh - 4 || inBlocked(a[0], a[1])) return;
      const s = span("c2p-label", lb.text, 0, 0); const w = s.offsetWidth, h = s.offsetHeight;
      const base = LABEL_OFF[i % LABEL_OFF.length];
      let ok = null;
      for (const sx of [1, -1]) {
        const offx = base[0] * sx, e = [a[0] + offx, Math.min(sh - h / 2 - 6, Math.max(h / 2 + 30, a[1] + base[1]))];
        const right = offx > 0, tail = [e[0] + (right ? 14 : -14), e[1]];
        const r = right ? { l: tail[0], r: tail[0] + w, t: tail[1] - h / 2, b: tail[1] + h / 2 } : { l: tail[0] - w, r: tail[0], t: tail[1] - h / 2, b: tail[1] + h / 2 };
        if (r.l >= 4 && r.r <= sw - 4 && !hit(r)) { ok = { e, tail, r }; break; }
      }
      if (!ok) { s.remove(); return; }
      placed.push(ok.r);
      line(a, ok.e, "lead"); line(ok.e, ok.tail, "lead");
      const dot = document.createElementNS(NS, "circle"); dot.setAttribute("cx", a[0]); dot.setAttribute("cy", a[1]); dot.setAttribute("r", 2.6);
      dot.setAttribute("class", "dot"); svg.appendChild(dot);
      s.style.left = ok.r.l + "px"; s.style.top = ok.r.t + "px";
    });
  }

  /* ---------- timeline ---------- */
  let raf = 0, t0 = 0, phase = "idle", ready = false;
  // progress bar under the hero: one line for the whole sequence (drawing → rendering → built)
  let lastPct = -1, lastVt = "";
  const SR = { "CAD · DRAWING": "CAD drawing", "CAD · COMPLETE": "CAD complete", "LOADING RENDER": "Loading render", "RENDERING": "Rendering" };
  function setProgress(stageText, p) {
    if (!bar) return;
    const pct = Math.max(0, Math.min(100, Math.round(p * 100)));
    const s = pct / 100, done = pct >= 100;
    barFill.style.transform = `scaleX(${s.toFixed(3)})`;
    barFill.style.setProperty("--inv", (1 / Math.max(s, 0.01)).toFixed(3));   // keeps the glow dot round
    bar.classList.toggle("empty", pct < 1);
    bar.classList.toggle("done", done);
    if (barStage.textContent !== stageText) barStage.textContent = stageText;
    if (pct !== lastPct) { barPct.textContent = pct + "%"; barTrack.setAttribute("aria-valuenow", pct); lastPct = pct; }
    const vt = done ? "Complete" : (SR[stageText] || stageText) + " " + pct + "%";
    if (vt !== lastVt) { barTrack.setAttribute("aria-valuetext", vt); lastVt = vt; }
  }
  const TOTAL = () => WIPE_AT + WIPE_MS;
  const ease = (x) => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  function watchImage() {
    ready = false;
    const done = () => { ready = true; };
    if (img.complete && img.naturalWidth > 0) { (img.decode ? img.decode() : Promise.resolve()).then(done, done); }
    else { img.addEventListener("load", done, { once: true }); img.addEventListener("error", done, { once: true }); }
  }
  function finish() {
    cancelAnimationFrame(raf); phase = "built";
    stage.style.setProperty("--wipe", "100%");
    root.classList.remove("drawing", "rendering"); root.classList.add("annot-on", "built");
    draw(Infinity); setProgress(coarse ? "BUILT ✓ · TOUCH TO X-RAY" : "BUILT ✓ · HOVER TO X-RAY", 1);
  }
  function frame(now) {
    const t = now - t0;
    if (t < WIPE_AT || !ready) {
      draw(t);
      const drawing = t < DRAW_END;
      setProgress(drawing ? "CAD · DRAWING" : (ready ? "CAD · COMPLETE" : "LOADING RENDER"), Math.min(t, WIPE_AT) / TOTAL());
      if (t > DRAW_END - 700) root.classList.add("annot-on");
      if (!ready && t >= WIPE_AT) t0 = now - WIPE_AT;                   // hold until the photo is decoded
      raf = requestAnimationFrame(frame); return;
    }
    if (phase !== "rendering") { phase = "rendering"; draw(Infinity); root.classList.add("rendering"); }
    const w = Math.min(1, (t - WIPE_AT) / WIPE_MS);
    setProgress("RENDERING", (WIPE_AT + (t - WIPE_AT)) / TOTAL());
    stage.style.setProperty("--wipe", (ease(w) * 100).toFixed(2) + "%");
    if (w < 1) { raf = requestAnimationFrame(frame); return; }
    finish();
  }
  function start() {
    cancelAnimationFrame(raf);
    root.classList.remove("built", "rendering", "annot-on"); root.classList.add("drawing");
    stage.style.setProperty("--wipe", "0%"); phase = "drawing"; setProgress("CAD · DRAWING", 0);
    if (reduce) { finish(); return; }
    t0 = performance.now(); raf = requestAnimationFrame(frame);
  }
  function redraw() {
    size(); buildAnnotations();
    draw(phase === "built" || phase === "rendering" ? Infinity : (phase === "idle" ? 0 : performance.now() - t0));
  }

  /* ---------- x-ray lens after the build ---------- */
  function lensAt(e, on) {
    const r = stage.getBoundingClientRect();
    stage.style.setProperty("--lx", (e.clientX - r.left) + "px");
    stage.style.setProperty("--ly", (e.clientY - r.top) + "px");
    stage.style.setProperty("--lr", on ? (coarse ? "78px" : "110px") : "0px");
    stage.classList.toggle("lens-on", !!on);
  }
  const lensTarget = root.closest(".hero") || stage;                 // full-bleed: listen on the whole hero
  lensTarget.addEventListener("pointermove", (e) => {
    if (phase !== "built" || (e.pointerType === "touch" && !e.buttons)) return;
    if (e.target.closest(".hero-copy, .hero-stats")) { lensAt(e, false); return; }
    lensAt(e, true);
  });
  lensTarget.addEventListener("pointerdown", (e) => { if (phase === "built" && !e.target.closest(".hero-copy")) lensAt(e, true); });
  ["pointerleave", "pointerup", "pointercancel"].forEach((ev) => lensTarget.addEventListener(ev, (e) => {
    if (ev === "pointerup" && e.pointerType === "mouse") return;
    stage.style.setProperty("--lr", "0px"); stage.classList.remove("lens-on");
  }));
  const cap = root.querySelector(".c2p-hint");
  if (cap) cap.textContent = "Illustrative render";

  /* ---------- boot ---------- */
  const kind = () => (mobile.matches ? "card" : "wide");
  function use(k) {
    return loadData(k).then((d) => { setData(d); watchImage(); redraw(); });
  }
  use(kind()).then(() => {
    new ResizeObserver(redraw).observe(stage);
    const io = new IntersectionObserver((ents) => {
      if (ents.some((e) => e.isIntersecting)) { io.disconnect(); setTimeout(start, 350); }
    }, { threshold: 0.25 });
    io.observe(stage);
  }).catch(() => { root.classList.remove("js"); });
  mobile.addEventListener("change", () => { use(kind()); });         // picture switches source → switch linework too
})();
