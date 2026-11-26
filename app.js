(() => {
  "use strict";

  const REPO = "MatheusPano/MaestrIA-rs";
  const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;
  const API_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ------------------------------------------------------------------
     Fit: mockups are drawn at a fixed design size and scaled to fit.
     ------------------------------------------------------------------ */
  const fits = $$(".fit");
  // On narrow screens a mockup with data-mw shows only its left part
  // (crop instead of shrinking it to an unreadable size).
  const narrow = matchMedia("(max-width: 640px)");
  function fit(el) {
    const w = Number(el.dataset.w), h = Number(el.dataset.h);
    const vw = narrow.matches && el.dataset.mw ? Number(el.dataset.mw) : w;
    el.style.setProperty("--ar", `${vw} / ${h}`);
    el.style.setProperty("--k", el.clientWidth / vw);
  }
  const ro = new ResizeObserver((entries) => entries.forEach((e) => fit(e.target)));
  for (const el of fits) {
    const mx = el.firstElementChild;
    mx.style.width = `${el.dataset.w}px`;
    mx.style.height = `${el.dataset.h}px`;
    fit(el);
    ro.observe(el);
  }
  narrow.addEventListener("change", () => fits.forEach(fit));

  /* ------------------------------------------------------------------
     Reveal on scroll + nav border
     ------------------------------------------------------------------ */
  const revealIO = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); revealIO.unobserve(e.target); }
  }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
  $$(".reveal").forEach((el) => revealIO.observe(el));
  const nav = $(".nav");
  const onScroll = () => nav.classList.toggle("scrolled", scrollY > 8);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ------------------------------------------------------------------
     Download: pick the asset of the latest release for this OS
     ------------------------------------------------------------------ */
  function detectOS() {
    const ua = navigator.userAgent || "";
    const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
    if (/android/i.test(ua)) return "android";
    if (/iphone|ipad|ipod/i.test(ua) || (/mac/i.test(plat) && navigator.maxTouchPoints > 1)) return "ios";
    if (/mac/i.test(plat) || /Mac OS X/.test(ua)) return "mac";
    if (/win/i.test(plat) || /Windows/.test(ua)) return "windows";
    if (/linux|x11|cros/i.test(plat + " " + ua)) return "linux";
    return "other";
  }
  const os = detectOS();
  const linuxArm = os === "linux" && /aarch64|arm/i.test(navigator.userAgent + " " + navigator.platform);

  const fmtSize = (b) => (b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
  const fmtDate = (iso) => {
    try { return new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }); }
    catch { return ""; }
  };

  async function latestRelease() {
    const KEY = "mx-release-v1";
    try {
      const hit = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.data;
    } catch { /* storage unavailable */ }
    const res = await fetch(API_URL, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const r = await res.json();
    const data = {
      tag: r.tag_name,
      version: String(r.tag_name || "").replace(/^v/, ""),
      date: r.published_at,
      url: r.html_url || RELEASES_URL,
      assets: (r.assets || []).map((a) => ({ name: a.name, url: a.browser_download_url, size: a.size })),
    };
    try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), data })); } catch { /* ignore */ }
    return data;
  }

  const pick = (rel, kind) => rel.assets.find((a) => (kind === "mac" ? /\.dmg$/i.test(a.name) : /amd64\.deb$/i.test(a.name)))
    || rel.assets.find((a) => (kind === "mac" ? /mac|darwin/i.test(a.name) : /\.deb$/i.test(a.name)));

  function setButtons({ href, label, meta, icon }) {
    $$("[data-dl]").forEach((a) => { a.href = href; });
    $$("[data-dl-label]").forEach((el) => { el.textContent = label; });
    $$("[data-dl-meta]").forEach((el) => { el.textContent = meta; });
    $$("[data-dl-icon]").forEach((el) => { el.setAttribute("href", icon); });
  }

  // Before the API answers: point at the releases page with the right name.
  const OS_NAME = { mac: "macOS", linux: "Linux", windows: "Windows" };
  const supported = os === "mac" || os === "linux";
  setButtons({
    href: RELEASES_URL,
    label: supported ? `Baixar para ${OS_NAME[os]}` : "Baixar a Maestria",
    meta: supported ? "última versão no GitHub" : "macOS e Linux",
    icon: os === "mac" ? "#i-apple" : os === "linux" ? "#i-linux" : "#i-down",
  });

  latestRelease().then((rel) => {
    const mac = pick(rel, "mac"), deb = pick(rel, "linux");
    const v = rel.version;
    $$("[data-version]").forEach((el) => { el.textContent = v; });
    $$("[data-cargo]").forEach((el) => { el.textContent = `cargo install --locked --git https://github.com/${REPO} --tag ${rel.tag} mx-app`; });
    const when = fmtDate(rel.date);
    $$("[data-dl-release]").forEach((el) => { el.textContent = `Versão ${v}${when ? `, publicada em ${when}` : ""}. Sempre a última versão do GitHub.`; });

    const mine = os === "mac" ? mac : os === "linux" ? deb : null;
    if (mine) {
      setButtons({
        href: mine.url,
        label: `Baixar para ${OS_NAME[os]}`,
        meta: `v${v} · ${os === "mac" ? ".dmg · Intel e Apple Silicon" : ".deb · x86_64"} · ${fmtSize(mine.size)}`,
        icon: os === "mac" ? "#i-apple" : "#i-linux",
      });
    } else {
      setButtons({ href: rel.url, label: "Ver a versão no GitHub", meta: `v${v} · macOS e Linux`, icon: "#i-github" });
    }

    const link = (a, txt) => (a ? `<a href="${esc(a.url)}">${txt}</a>` : "");
    const others = [];
    if (os !== "mac" && mac) others.push(link(mac, `macOS (.dmg, ${fmtSize(mac.size)})`));
    if (os !== "linux" && deb) others.push(link(deb, `Linux (.deb, ${fmtSize(deb.size)})`));
    others.push(`<a href="https://github.com/${REPO}/releases">todas as versões</a>`);
    $$("[data-dl-others]").forEach((el) => { el.innerHTML = `Também para ${others.join(" · ")}`; });

    let note = "";
    if (os === "windows") note = "Ainda não há versão para Windows. Dá para baixar para macOS ou Linux, ou compilar pelo cargo.";
    else if (os === "ios" || os === "android") note = "A Maestria é um app de desktop, para macOS e Linux.";
    else if (linuxArm) note = "O .deb é para x86_64. Em ARM, compile pelo cargo (aba “Pelo cargo” lá embaixo).";
    else if (mine) note = `Versão ${v}${when ? ` · ${when}` : ""}`;
    $$("[data-dl-note]").forEach((el) => { el.textContent = note; });
  }).catch(() => {
    $$("[data-dl-note]").forEach((el) => { el.innerHTML = `Não consegui consultar o GitHub agora. O botão abre <a href="${RELEASES_URL}">a página da última versão</a>.`; });
    $$("[data-dl-others]").forEach((el) => { el.innerHTML = `<a href="https://github.com/${REPO}/releases">Todas as versões no GitHub</a>`; });
  });

  /* install tabs */
  const tabs = $$(".tabs [role=tab]");
  function selectTab(name) {
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === name)));
    $$(".panel").forEach((p) => { p.hidden = p.dataset.panel !== name; });
  }
  tabs.forEach((t) => t.addEventListener("click", () => selectTab(t.dataset.tab)));
  if (os === "linux") selectTab(linuxArm ? "cargo" : "linux");
  else if (os === "windows") selectTab("cargo");

  /* copy buttons */
  $$(".copy").forEach((b) => b.addEventListener("click", async () => {
    const code = b.parentElement.querySelector("code");
    try { await navigator.clipboard.writeText(code.textContent.trim()); } catch {
      const r = document.createRange(); r.selectNodeContents(code);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    }
    b.classList.add("done");
    b.querySelector("use").setAttribute("href", "#i-check");
    setTimeout(() => { b.classList.remove("done"); b.querySelector("use").setAttribute("href", "#i-copy"); }, 1400);
  }));

  /* ------------------------------------------------------------------
     Scene runner: loops an async script while its element is on screen.
     ------------------------------------------------------------------ */
  const STOP = Symbol("stop");
  function scene(el, run, still) {
    if (reduceMotion) { still && still(); return; }
    let gen = 0, onScreen = false;
    const start = () => {
      const g = ++gen;
      const c = { wait: (ms) => new Promise((res, rej) => setTimeout(() => (g === gen ? res() : rej(STOP)), ms)) };
      (async () => {
        try { while (g === gen) await run(c); }
        catch (e) { if (e !== STOP) console.error(e); }
      })();
    };
    const stop = () => { gen++; };
    new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      if (onScreen && !document.hidden) start(); else stop();
    }, { threshold: 0.15 }).observe(el);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop(); else if (onScreen) start();
    });
  }

  /* shared bits of the mockup */
  const STATUS = {
    ready: ["Pronto", "green"], starting: ["Abrindo", "purple"], working: ["Pensando", "accent"],
    tool: ["Rodando", "accent"], waiting: ["Esperando você", "yellow"], idle: ["Ocioso", "green"],
  };
  const KIND = {
    question: ["yellow", "#i-q"], permission: ["red", "#i-lock"],
    finished: ["green", "#i-check"], suggested: ["accent", "#i-bulb"],
  };
  function toastEl(kind, html, meta) {
    const [color, icon] = KIND[kind];
    const d = document.createElement("div");
    d.className = "toast";
    d.innerHTML = `<span class="nk" style="--k:var(--mx-${color})"><svg><use href="${icon}"/></svg></span><div class="nt">${html}<small>${meta}</small></div>`;
    return d;
  }
  function removeSoftly(el) {
    el.classList.add("out");
    setTimeout(() => el.remove(), 380);
  }
  function setCtx(el, pct) {
    const segs = $$("i", el);
    const n = Math.max(0, Math.min(5, Math.ceil(pct / 20)));
    segs.forEach((s, i) => s.classList.toggle("f", i < n));
    el.style.setProperty("--c", pct >= 85 ? "var(--mx-red)" : pct >= 60 ? "var(--mx-yellow)" : "var(--mx-dim)");
    $("em", el).textContent = `${pct}%`;
  }
  const GLYPHS = ["·", "✢", "✳", "✶", "✻", "✽", "✻", "✶", "✳", "✢"];

  function terminal(id) {
    const root = document.getElementById(id);
    const tx = $(".tx", root), spin = $(".spin", root), typed = $(".typed", root);
    return {
      clear() { tx.innerHTML = ""; if (typed) typed.textContent = ""; if (spin) spin.hidden = true; },
      line(cls, html) {
        const d = document.createElement("div");
        d.className = `l in ${cls}`;
        d.innerHTML = html;
        tx.appendChild(d);
        return d;
      },
      async type(c, text, cps = 40) {
        for (const ch of text) { typed.textContent += ch; await c.wait((1000 / cps) * (ch === " " ? 0.7 : 0.85 + Math.random() * 0.4)); }
      },
      submit() { const t = typed.textContent; typed.textContent = ""; return this.line("u", `&gt; ${esc(t)}`); },
      async think(c, ms, word) {
        spin.hidden = false;
        const t0 = Date.now();
        let i = 0;
        while (Date.now() - t0 < ms) {
          const s = Math.floor((Date.now() - t0) / 1000) + 1;
          spin.innerHTML = `<span class="g">${GLYPHS[i++ % GLYPHS.length]}</span>${word}… <span class="dim">(${s}s · esc to interrupt)</span>`;
          await c.wait(110);
        }
        spin.hidden = true;
      },
    };
  }

  /* ------------------------------------------------------------------
     HERO
     ------------------------------------------------------------------ */
  const hero = $("#hero");
  if (hero) {
    const api = terminal("t-api"), web = terminal("t-web");
    const infraTx = $("#t-infra .tx");
    const sug = $("#h-sug"), toasts = $("#h-toasts"), bell = $("#h-bell"), summary = $("#h-summary");
    const railBadge = $("#h-railbadge");
    const state = { api: "ready", web: "ready" };
    let bellN = 0;

    function setStatus(key, st, sub) {
      state[key] = st;
      const [label, color] = STATUS[st];
      const row = $(`[data-row="${key}"]`, hero);
      const dot = $(".sdot", row), hdot = $(`[data-dot="${key}"]`, hero), psub = $(`[data-psub="${key}"]`, hero);
      for (const d of [dot, hdot]) {
        d.style.setProperty("--s", `var(--mx-${color})`);
        d.classList.toggle("live", st === "working" || st === "tool");
      }
      const rs = $(".sub", row);
      rs.textContent = sub || label;
      rs.style.color = st === "waiting" ? "var(--mx-yellow)" : st === "tool" || st === "working" ? "var(--mx-dim)" : "";
      if (psub) { psub.textContent = label; psub.style.color = `var(--mx-${color})`; }
      const badge = $(".badge", row);
      if (badge) badge.hidden = st !== "waiting";
      const stamp = $(".stamp", row);
      if (stamp) stamp.hidden = st !== "idle";
      const working = Object.values(state).filter((s) => s === "working" || s === "tool").length;
      const waiting = Object.values(state).filter((s) => s === "waiting").length;
      summary.innerHTML = `2 sessões${working ? `<span class="d">  ·  ${working} trabalhando</span>` : ""}${waiting ? `<span class="y">  ·  ${waiting} esperando você</span>` : ""}`;
      railBadge.hidden = !waiting;
      railBadge.textContent = waiting;
    }
    function notify(kind, html, meta) {
      const t = toastEl(kind, html, meta);
      toasts.prepend(t);
      while (toasts.children.length > 2) toasts.lastElementChild.remove();
      bellN++;
      $("em", bell).textContent = bellN;
      bell.classList.add("hot");
      bell.classList.remove("ring"); void bell.offsetWidth; bell.classList.add("ring");
      setTimeout(() => t.isConnected && removeSoftly(t), 5200);
    }
    const prompt = '<span class="ps">~/lumen-infra</span> <span class="pg">main</span> <span class="gr">❯</span> ';
    function reset() {
      api.clear(); web.clear(); infraTx.innerHTML = "";
      sug.hidden = true; toasts.innerHTML = "";
      bellN = 0; $("em", bell).textContent = "0"; bell.classList.remove("hot", "ring");
      setStatus("api", "ready"); setStatus("web", "ready");
      setCtx($('[data-ctx="api"]', hero), 12); setCtx($('[data-ctx="web"]', hero), 9);
      $("#h-newrow").hidden = true;
      api.line("c", '<span class="dim">Claude Code · ~/lumen-api</span>');
      api.line("u", "&gt; rode o cargo check");
      api.line("t", "<b>Bash</b>(cargo check)");
      api.line("r", "Finished `dev` profile in 2.41s");
      api.line("b", "Compila sem avisos.");
      web.line("c", '<span class="dim">Claude Code · ~/lumen-web</span>');
      web.line("u", "&gt; o dashboard já lista as faturas?");
      web.line("b", 'Sim: <span class="hl">Dashboard.tsx</span> renderiza o InvoiceTable, por enquanto com a lista vazia.');
      const p = document.createElement("div"); p.className = "l"; p.innerHTML = prompt; infraTx.appendChild(p);
    }

    const API_OUT = [
      ["b", 'Os dois problemas estão em <span class="hl">src/routes/invoices.rs</span>:'],
      ["c", '<b>1. Validação do valor</b> (linha 13): <span class="kw">create</span> aceita amount_cents zero ou negativo. Validaria antes e devolveria 422.'],
      ["c", '<b>2. Pagamento duplicado</b> (linha 22): <span class="kw">pay</span> sempre devolve paid: true. Buscaria a fatura e devolveria 409 se ela já estiver paga.'],
    ];
    const WEB_OUT = [
      ["b", 'A linha 11 usa <span class="kw">toFixed(2)</span>, que sai como 1234.56. Crie o formatador uma vez, fora do componente:'],
      ["src", 'const brl = new Intl.NumberFormat("pt-BR", {'],
      ["src", '  style: "currency", currency: "BRL" });'],
      ["src", "&lt;td&gt;{brl.format(i.amountCents / 100)}&lt;/td&gt;"],
      ["c", 'Isso exibe <span class="ok">R$ 1.234,56</span>.'],
    ];
    const PODS = [
      '<span class="dim">NAME                        READY   STATUS    AGE</span>',
      'lumen-api-7d9f8c6b5-2xkqp   1/1     <span class="gr">Running</span>   3d',
      'lumen-api-7d9f8c6b5-h8w4n   1/1     <span class="gr">Running</span>   3d',
      'lumen-web-5c4b9d7f8-q1zrt   1/1     <span class="gr">Running</span>   12h',
    ];

    async function runApi(c) {
      await c.wait(700);
      await api.type(c, "olhe src/routes/invoices.rs e me diga os dois problemas marcados no código", 34);
      await c.wait(350);
      api.submit(); setStatus("api", "working", "olhe src/routes/invoices.rs…");
      await api.think(c, 1500, "Pondering");
      api.line("t", "<b>Read</b>(src/routes/invoices.rs)"); setStatus("api", "tool", "Read(src/routes/invoices.rs)");
      await c.wait(800);
      api.line("r", "Read <b>26</b> lines"); setStatus("api", "working", "olhe src/routes/invoices.rs…");
      setCtx($('[data-ctx="api"]', hero), 21);
      await api.think(c, 1700, "Pondering");
      for (const [cls, html] of API_OUT) { api.line(cls, html); await c.wait(420); }
      setCtx($('[data-ctx="api"]', hero), 34);
      await c.wait(600);
      api.line("t", "<b>maestria - suggest_task</b> (MCP)"); setStatus("api", "tool", "suggest_task");
      await c.wait(900);
      api.line("r", "Tarefa sugerida: Add a test for double payment");
      sug.hidden = false;
      notify("suggested", "<b>revisar invoices</b> sugeriu uma tarefa", "lumen-api · agora");
      await c.wait(700);
      setStatus("api", "waiting");
    }
    async function runWeb(c) {
      await c.wait(2300);
      await web.type(c, "formate o valor em reais com Intl.NumberFormat", 36);
      await c.wait(300);
      web.submit(); setStatus("web", "working", "formate o valor em reais…");
      await web.think(c, 1300, "Crafting");
      web.line("t", "<b>Read</b>(src/components/InvoiceTable.tsx)"); setStatus("web", "tool", "Read(InvoiceTable.tsx)");
      await c.wait(700);
      web.line("r", "Read <b>19</b> lines"); setStatus("web", "working", "formate o valor em reais…");
      setCtx($('[data-ctx="web"]', hero), 16);
      await web.think(c, 1200, "Crafting");
      for (const [cls, html] of WEB_OUT) { web.line(cls, html); await c.wait(300); }
      setCtx($('[data-ctx="web"]', hero), 23);
      setStatus("web", "idle");
      notify("finished", "<b>valor em reais</b> terminou o trabalho", "lumen-web · agora");
    }
    async function runInfra(c) {
      await c.wait(1200);
      const line = infraTx.lastElementChild;
      for (const ch of "kubectl get pods -n lumen") { line.innerHTML += esc(ch); await c.wait(55); }
      await c.wait(500);
      for (const p of PODS) {
        const d = document.createElement("div"); d.className = "l in"; d.innerHTML = p; infraTx.appendChild(d);
        await c.wait(90);
      }
      const d = document.createElement("div"); d.className = "l"; d.innerHTML = prompt + '<span class="cur" style="margin-left:0"></span>'; infraTx.appendChild(d);
    }

    scene(hero, async (c) => {
      reset();
      hero.style.opacity = "";
      await Promise.all([runApi(c), runWeb(c), runInfra(c)]);
      await c.wait(7500);
    }, () => {
      reset();
      api.line("u", "&gt; olhe src/routes/invoices.rs e me diga os dois problemas marcados no código");
      api.line("t", "<b>Read</b>(src/routes/invoices.rs)"); api.line("r", "Read <b>26</b> lines");
      API_OUT.forEach(([c, h]) => api.line(c, h));
      web.line("u", "&gt; formate o valor em reais com Intl.NumberFormat");
      WEB_OUT.forEach(([c, h]) => web.line(c, h));
      infraTx.lastElementChild.innerHTML += "kubectl get pods -n lumen";
      PODS.forEach((p) => { const d = document.createElement("div"); d.className = "l"; d.innerHTML = p; infraTx.appendChild(d); });
      sug.hidden = false;
      setStatus("web", "idle"); setStatus("api", "waiting");
      setCtx($('[data-ctx="api"]', hero), 34);
    });
  }

  /* ------------------------------------------------------------------
     FEATURE: panes splitting, resizing, swapping
     ------------------------------------------------------------------ */
  const fpArea = $("#fp-area");
  if (fpArea) {
    const PANES = [
      { t: "revisar invoices", kh: "⌘1", bars: ["a w70", "w90", "w60", "g w40"] },
      { t: "valor em reais", kh: "⌘2", bars: ["p w55", "w85", "w75", "w40"] },
      { t: "cluster", kh: "⌘3", shell: true, bars: ["g w80", "w65", "w70", "w50"] },
      { t: "migração do banco", kh: "⌘4", bars: ["a w45", "w80", "w95", "p w30"] },
    ];
    const els = PANES.map((p) => {
      const s = document.createElement("section");
      s.className = "pane ghost";
      const av = p.shell ? '<span class="shdot2"></span>' : '<span class="av"><svg><use href="#i-claude"/></svg></span>';
      const bars = p.bars.map((b) => { const [c, w] = b.split(" "); return `<i class="${w ? c : ""}" style="width:${(w || c).slice(1)}%"></i>`; }).join("");
      s.innerHTML = `<header class="ph">${av}<span class="pt">${p.t}</span><span class="kh">${p.kh}</span></header><div class="bars">${bars}</div>`;
      fpArea.appendChild(s);
      return s;
    });
    // area 604×384 (620×400 window minus 8px padding)
    const W = 604, H = 384, G = 8, hw = (W - G) / 2, hh = (H - G) / 2;
    const R = (x, y, w, h) => ({ x, y, w, h });
    const LAYOUTS = [
      { 0: R(0, 0, W, H) },
      { 0: R(0, 0, hw, H), 1: R(hw + G, 0, hw, H) },
      { 0: R(0, 0, hw, H), 1: R(hw + G, 0, hw, hh), 2: R(hw + G, hh + G, hw, hh) },
      { 0: R(0, 0, hw, hh), 3: R(0, hh + G, hw, hh), 1: R(hw + G, 0, hw, hh), 2: R(hw + G, hh + G, hw, hh) },
      { 0: R(0, 0, 372, hh), 3: R(0, hh + G, 372, hh), 1: R(380, 0, W - 380, hh), 2: R(380, hh + G, W - 380, hh) },
      { 2: R(0, 0, 372, hh), 3: R(0, hh + G, 372, hh), 1: R(380, 0, W - 380, hh), 0: R(380, hh + G, W - 380, hh) },
    ];
    const FOCUS = [0, 1, 2, 3, 0, 2];
    function apply(i) {
      const L = LAYOUTS[i];
      els.forEach((el, k) => {
        const r = L[k];
        if (r) {
          el.classList.remove("ghost");
          Object.assign(el.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
        } else {
          el.classList.add("ghost");
        }
        el.classList.toggle("focus", k === FOCUS[i]);
      });
    }
    // ghosts start where they will appear
    Object.assign(els[1].style, { left: `${W}px`, top: "0px", width: `${hw}px`, height: `${H}px` });
    Object.assign(els[2].style, { left: `${hw + G}px`, top: `${H}px`, width: `${hw}px`, height: `${hh}px` });
    Object.assign(els[3].style, { left: "0px", top: `${H}px`, width: `${hw}px`, height: `${hh}px` });
    apply(0);
    scene(fpArea, async (c) => {
      for (let i = 1; i < LAYOUTS.length; i++) { await c.wait(1700); apply(i); }
      await c.wait(2400);
      apply(3); await c.wait(1300);
      apply(0); await c.wait(900);
    }, () => apply(4));
  }

  /* ------------------------------------------------------------------
     FEATURE: notices
     ------------------------------------------------------------------ */
  const fnList = $("#fn-list");
  if (fnList) {
    const N = [
      ["question", "<b>layout do checkout</b> te fez uma pergunta: <b>qual breakpoint no mobile?</b>", "lumen-web · agora"],
      ["permission", "<b>migração do banco</b> quer aprovação: <b>Bash(sqlx migrate run)</b>", "lumen-api · agora"],
      ["finished", "<b>valor em reais</b> terminou o trabalho", "lumen-web · 1min"],
      ["suggested", "<b>revisar invoices</b> sugeriu uma tarefa: <b>Add a test for double payment</b>", "lumen-api · agora"],
    ];
    const count = $("#fn-count"), bellEl = count.parentElement;
    const push = (n) => {
      const t = toastEl(...n);
      fnList.prepend(t);
      const extra = fnList.children.length - 3;
      if (extra > 0) removeSoftly(fnList.lastElementChild);
      count.textContent = String(Number(count.textContent) + 1);
      bellEl.classList.remove("ring"); void bellEl.offsetWidth; bellEl.classList.add("ring");
    };
    scene(fnList, async (c) => {
      fnList.innerHTML = ""; count.textContent = "0";
      for (const n of N) { await c.wait(1500); push(n); }
      await c.wait(3500);
      Array.from(fnList.children).forEach(removeSoftly);
      await c.wait(900);
    }, () => { N.slice(1).forEach((n) => fnList.prepend(toastEl(...n))); count.textContent = "4"; });
  }

  /* ------------------------------------------------------------------
     FEATURE: suggested task → new session
     ------------------------------------------------------------------ */
  const fsCard = $("#fs-card");
  if (fsCard) {
    const btn = $("#fs-btn"), cursor = $("#fs-cursor"), row = $("#fs-new"), cnt = $("#fs-count");
    function reset() {
      fsCard.classList.remove("out"); fsCard.hidden = false;
      fsCard.style.animation = "none"; void fsCard.offsetWidth; fsCard.style.animation = "";
      row.hidden = true; cnt.textContent = "1";
      cursor.style.transition = "none"; cursor.style.opacity = "0"; cursor.style.left = "58%"; cursor.style.top = "24%";
      void cursor.offsetWidth; cursor.style.transition = "";
    }
    function setRow(st, sub) {
      const [label, color] = STATUS[st];
      const dot = $(".sdot", row);
      dot.style.setProperty("--s", `var(--mx-${color})`);
      dot.classList.toggle("live", st === "working");
      $(".sub", row).textContent = sub || label;
    }
    scene(fsCard, async (c) => {
      reset();
      await c.wait(1600);
      cursor.style.opacity = "1";
      await c.wait(300);
      cursor.style.left = `${fsCard.offsetLeft + btn.offsetLeft + btn.offsetWidth * 0.45}px`;
      cursor.style.top = `${fsCard.offsetTop + btn.offsetTop + btn.offsetHeight * 0.55}px`;
      await c.wait(1100);
      btn.classList.add("press"); await c.wait(180); btn.classList.remove("press");
      await c.wait(200);
      fsCard.classList.add("out");
      setRow("starting"); row.hidden = false; row.classList.remove("enter"); void row.offsetWidth; row.classList.add("enter");
      cnt.textContent = "2";
      await c.wait(400); cursor.style.opacity = "0";
      await c.wait(1200);
      setRow("working", "escreva um teste de integração…");
      await c.wait(3600);
    }, () => { row.hidden = false; setRow("working", "escreva um teste de integração…"); });
  }

  /* ------------------------------------------------------------------
     CARD: context chip
     ------------------------------------------------------------------ */
  const fcCtx = $("#fc-ctx");
  if (fcCtx) {
    const tip = $("#fc-tip");
    const tokens = (n) => (n < 1000 ? `${n}` : `${Math.round(n / 1000)} mil`);
    const show = (p) => { setCtx(fcCtx, p); tip.textContent = `${tokens(p * 2000)} de 200 mil tokens`; };
    show(18);
    scene(fcCtx, async (c) => {
      for (const p of [18, 31, 44, 57, 63, 72, 86, 91]) { show(p); await c.wait(900); }
      await c.wait(1600);
    }, () => show(63));
  }

  /* ------------------------------------------------------------------
     THEMES
     ------------------------------------------------------------------ */
  const THEMES = [
    { id: "maestria", label: "Maestria Dark", c: ["#0D0F13", "#16181D", "#1B1E24", "#23272F", "#2C313A", "#2A2F38", "#E6E8EB", "#8B929E", "#5C636F", "#7AA2F7", "#6ECF8F", "#E0AF68", "#F07178", "#BB9AF7"] },
    { id: "claude-dark", label: "Claude Dark", c: ["#262624", "#30302E", "#2B2A28", "#3D3C38", "#4C4A45", "#3B3A35", "#F5F4EF", "#C2BFB5", "#918D83", "#C96442", "#7FA968", "#D9A441", "#E0575B", "#C08BB9"] },
    { id: "dracula", label: "Dracula", c: ["#1B1C24", "#282A36", "#21222C", "#343746", "#44475A", "#343746", "#F8F8F2", "#BFC7D5", "#6272A4", "#BD93F9", "#50FA7B", "#F1FA8C", "#FF5555", "#FF79C6"] },
    { id: "nord", label: "Nord", c: ["#242933", "#2E3440", "#2B303B", "#3B4252", "#434C5E", "#3B4252", "#ECEFF4", "#B7C0CE", "#7B8797", "#88C0D0", "#A3BE8C", "#EBCB8B", "#BF616A", "#B48EAD"] },
    { id: "gruvbox-dark", label: "Gruvbox", c: ["#1D2021", "#282828", "#32302F", "#3C3836", "#504945", "#3C3836", "#EBDBB2", "#BDAE93", "#928374", "#83A598", "#B8BB26", "#FABD2F", "#FB4934", "#D3869B"] },
    { id: "synthwave-84", label: "SynthWave ’84", c: ["#1A1727", "#262335", "#241B2F", "#34294F", "#463465", "#34294F", "#F0EFF1", "#AFA9D3", "#848BBD", "#FF7EDB", "#72F1B8", "#FEDE5D", "#FE4450", "#B893CE"] },
    { id: "github-light", label: "GitHub Light", c: ["#EAEEF2", "#FFFFFF", "#F6F8FA", "#EFF2F5", "#DDE3E9", "#D8DEE4", "#1F2328", "#656D76", "#8C959F", "#0969DA", "#1A7F37", "#9A6700", "#CF222E", "#8250DF"] },
    { id: "rose-pine-dawn", label: "Rosé Pine Dawn", c: ["#EBE3DB", "#FFFAF3", "#FAF4ED", "#F2E9E1", "#DFDAD9", "#E5DED6", "#575279", "#797593", "#9893A5", "#286983", "#56949F", "#EA9D34", "#B4637A", "#907AA9"] },
  ];
  const VARS = ["canvas", "bg", "sb", "hover", "active", "border", "fg", "dim", "faint", "accent", "green", "yellow", "red", "purple"];
  let themingTimer = 0;
  const paint = (target, t) => {
    // Colours ease only while a theme is being swapped, never during the animations.
    target.classList.add("theming");
    clearTimeout(themingTimer);
    themingTimer = setTimeout(() => target.classList.remove("theming"), 600);
    VARS.forEach((v, i) => target.style.setProperty(`--mx-${v}`, t.c[i]));
  };
  const unpaint = (target) => VARS.forEach((v) => target.style.removeProperty(`--mx-${v}`));

  const sw = $("#swatches"), fTheme = $("#f-theme");
  if (sw && fTheme) {
    let chosen = false, current = 0;
    const buttons = THEMES.map((t, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "swatch"; b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(i === 0));
      b.innerHTML = `<span class="dots"><i style="background:${t.c[1]}"></i><i style="background:${t.c[9]}"></i><i style="background:${t.c[13]}"></i></span>${t.label}`;
      b.addEventListener("click", () => {
        chosen = true; current = i;
        unpaint(fTheme);
        paint(document.documentElement, t);
        mark(i);
      });
      sw.appendChild(b);
      return b;
    });
    const mark = (i) => buttons.forEach((b, k) => b.setAttribute("aria-checked", String(k === i)));
    // Until the visitor picks one, cycle the themes on this window only.
    scene(fTheme, async (c) => {
      if (chosen) { await c.wait(60000); return; }
      await c.wait(2600);
      if (chosen) return;
      current = (current + 1) % THEMES.length;
      paint(fTheme, THEMES[current]);
      mark(current);
    });
  }
})();
