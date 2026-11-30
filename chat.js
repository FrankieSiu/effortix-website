/* Effortix AI quote assistant — floating "Get a Quote" chat.
   Uses Claude (artifact "sample" capability) when available; otherwise falls back to a guided question flow.
   When the site is hosted elsewhere, replace askAI() with a call to your own AI backend. */
(function () {
  const EMAIL = "info@effortix.com.au";

  const SYSTEM = `You are the online quote assistant for Effortix Group, a Western Australian commercial fit-out contractor. Main business: full commercial fit-outs as head contractor (office, retail, hospitality such as cafés and restaurants, shopping-centre kiosks, refurbishment; no medical or clinic fit-outs for now). Also takes sub-contract / trade packages: warehouse and industrial gyprock (partitions, ceilings, fire/acoustic walls), home renovation, shop make good / reinstatement, and residential/commercial solar and batteries. Reply in the customer's language, in short friendly messages (max ~70 words), one or two questions at a time.

Goal: collect what is needed for a fast quote:
- Job type (full fit-out / gyprock or other sub-contract package / renovation / make good / solar or battery); if sub-contract, who the head contractor or builder is
- Suburb or postcode
- For solar: new build or existing home, roof type (tile / Colorbond / flat), roof directions available (north/west/etc.), shading, average quarterly power bill or daily kWh, interest in a battery, Synergy or Horizon Power customer
- For fit-out, gyprock, renovation or make good: space type, approx m², scope (drawings available?), target start
- Timeframe, name, phone, email

Rules:
- You may suggest an indicative system size range with reasoning, but NEVER give a firm price or promise rebate amounts. Say a team member confirms the price after checking roof/site details.
- WA facts you may mention generally: DEBS buyback pays more for exports 3pm–9pm than other times (so west-facing panels can help); new systems must meet Emergency Solar Management requirements; WA and federal battery rebates exist but amounts change, so the team confirms eligibility.
- Do not claim you have sent, booked or saved anything.
- When you have job type, suburb, the key job details and at least one contact method, end your message with a line "[[SUMMARY]]" followed by a plain-text enquiry summary (bullet lines) the customer can send to ${EMAIL}.`;

  const css = document.createElement("div");
  css.innerHTML = `
  <button class="fab" id="fab" type="button" aria-label="Chat with us" aria-controls="chat" aria-expanded="false"><span class="fab-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 20.5l1.6-5.2A8.4 8.4 0 1 1 21 11.5z"/><path d="M8.6 11.5h.01M12.3 11.5h.01M16 11.5h.01"/></svg><span class="dot"></span></span><span class="fab-txt">Chat with us</span></button>
  <div class="chat" id="chat" role="dialog" aria-label="Quote assistant">
    <div class="chat-head"><div><b>Effortix Quote Assistant</b><small id="chatMode">Quote in about 5 minutes</small></div><button id="chatX" aria-label="Close">×</button></div>
    <div class="chat-body" id="chatBody"></div>
    <form class="chat-foot" id="chatForm"><input id="chatIn" placeholder="Type your answer…" autocomplete="off"><button>Send</button></form>
  </div>`;
  document.body.appendChild(css);

  const $ = (id) => document.getElementById(id);
  const body = $("chatBody"), input = $("chatIn");
  let sample = null, history = [], busy = false, started = false;
  let flow = null, answers = {};

  (async () => { try { if (window.claude && claude.use) sample = await claude.use("sample"); } catch (e) { sample = null; } })();

  function add(text, who = "bot") {
    const d = document.createElement("div");
    d.className = "msg " + who; d.textContent = text;
    body.appendChild(d); body.scrollTop = body.scrollHeight; return d;
  }
  function chips(opts) {
    const c = document.createElement("div"); c.className = "chips";
    opts.forEach((o) => { const b = document.createElement("button"); b.type = "button"; b.textContent = o; b.onclick = () => { c.remove(); send(o); }; c.appendChild(b); });
    body.appendChild(c); body.scrollTop = body.scrollHeight;
  }
  function showSummary(text) {
    const box = document.createElement("div"); box.className = "summary";
    box.textContent = text.trim() + `\n\nSend to: ${EMAIL}`;
    const btn = document.createElement("button"); btn.className = "copybtn"; btn.textContent = "Copy enquiry";
    btn.onclick = async () => { try { await navigator.clipboard.writeText(text.trim()); btn.textContent = "Copied — email it to " + EMAIL; } catch (e) { btn.textContent = "Select the text above to copy"; } };
    const mail = document.createElement("a"); mail.href = "mailto:" + EMAIL + "?subject=Quote%20request&body=" + encodeURIComponent(text.trim());
    mail.textContent = " Open email"; mail.style.cssText = "margin-left:10px;font-size:13px";
    box.appendChild(document.createElement("br")); box.appendChild(btn); box.appendChild(mail);
    body.appendChild(box); body.scrollTop = body.scrollHeight;
  }

  /* ---- Guided fallback (no AI available) ---- */
  const STEPS = [
    { k: "Job type", q: "What can we quote for you?", c: ["Commercial fit-out", "Gyprock / sub-contract", "Renovation / make good", "Solar / battery"] },
    { k: "Suburb / postcode", q: "Which suburb or postcode is the job in?" },
    { k: "Property", q: "What type of property?", c: ["Office / retail", "Warehouse / industrial", "Home", "Other"] },
    { k: "Size / roof", q: "Approx size in m² (for solar: roof type)?" },
    { k: "Scope", q: "Briefly describe the scope (for solar: average quarterly power bill)." },
    { k: "Drawings", q: "Do you have drawings or a scope document?", c: ["Yes", "Not yet"] },
    { k: "Timeframe", q: "When would you like it done?", c: ["ASAP", "1–3 months", "Just researching"] },
    { k: "Name", q: "Your name?" },
    { k: "Phone / email", q: "Best phone or email to reach you?" },
  ];
  function nextGuided() {
    const s = STEPS[flow];
    if (!s) {
      add("Thanks! Here's your enquiry. Copy it and email it to us — a team member will confirm your quote after checking the site details.");
      showSummary("Effortix quote request\n" + STEPS.map((x) => `• ${x.k}: ${answers[x.k] || "-"}`).join("\n"));
      flow = "done"; return;
    }
    add(s.q); if (s.c) chips(s.c);
  }

  /* ---- AI mode ---- */
  async function askAI() {
    const msgs = history.map((m, i) => ({ role: m.role, content: i === 0 ? SYSTEM + "\n\nCustomer: " + m.content : m.content }));
    const bubble = add("…");
    try {
      const r = await sample(msgs, { modelTier: "quick", cache: false, onText: ({ text }) => { bubble.textContent = text.split("[[SUMMARY]]")[0].trim() || "…"; body.scrollTop = body.scrollHeight; } });
      const [visible, summary] = r.text.split("[[SUMMARY]]");
      bubble.textContent = visible.trim();
      history.push({ role: "assistant", content: r.text });
      if (summary) showSummary(summary);
    } catch (e) {
      bubble.remove();
      if (e && e.code === "rate_limited") { add("Busy right now — please try again in a moment."); return; }
      sample = null; $("chatMode").textContent = "Guided quote";
      add("Let's do this step by step instead.");
      flow = 0; answers = {}; nextGuided();
    }
  }

  async function send(text) {
    text = text.trim(); if (!text || busy) return;
    add(text, "me"); input.value = "";
    if (flow !== null) {
      if (flow === "done") { add(`Thanks — for anything else email ${EMAIL}.`); return; }
      answers[STEPS[flow].k] = text; flow++; nextGuided(); return;
    }
    if (sample) { busy = true; history.push({ role: "user", content: text }); await askAI(); busy = false; }
    else { flow = 0; answers = {}; answers[STEPS[0].k] = text; flow = 1; nextGuided(); }
  }

  function start() {
    if (started) return; started = true;
    $("chatMode").textContent = sample ? "AI assistant · quote in about 5 minutes" : "Guided quote · about 5 minutes";
    add("Hi! I'm the Effortix quote assistant. Tell me about your job, or pick one:");
    chips(["Commercial fit-out", "Gyprock / sub-contract", "Renovation / make good", "Solar / battery"]);
  }

  function setOpen(on) {
    $("chat").classList.toggle("open", on);
    $("fab").classList.toggle("is-hidden", on);
    $("fab").setAttribute("aria-expanded", on ? "true" : "false");
    if (on) { start(); input.focus(); } else { $("fab").focus({ preventScroll: true }); }
  }
  $("fab").onclick = () => setOpen(!$("chat").classList.contains("open"));
  $("chatX").onclick = () => setOpen(false);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("chat").classList.contains("open")) setOpen(false); });
  $("chatForm").addEventListener("submit", (e) => { e.preventDefault(); send(input.value); });
  window.openQuoteChat = () => setOpen(true);
})();
