/* ===================== Public website helpers (supabase.js ke bina — fast load) ===================== */
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ready = !CONFIG.SUPABASE_URL.includes("YOUR-PROJECT");
const H = { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: "Bearer " + CONFIG.SUPABASE_ANON_KEY };
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const api = (path) => (ready ? fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${path}`, { headers: H }).then((r) => (r.ok ? r.json() : [])).catch(() => []) : Promise.resolve([]));
function setFavicon(url) { if (url) ($("link[rel=icon]") || document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon" }))).href = url; }

/* UTM tracking — pehli visit ka source yaad rakhte hain, form ke saath jata hai */
(() => {
  const p = new URLSearchParams(location.search), utm = {};
  ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid"].forEach((k) => p.get(k) && (utm[k] = p.get(k).slice(0, 100)));
  if (Object.keys(utm).length && !store.get("utm")) store.set("utm", JSON.stringify({ ...utm, landing: location.pathname, at: new Date().toISOString().slice(0, 10) }));
})();
const getUtm = () => { try { return JSON.parse(store.get("utm")) || { utm_source: document.referrer ? new URL(document.referrer).hostname : "direct" }; } catch { return null; } };

/* Theme */
const setTheme = (t) => { document.documentElement.dataset.theme = t; store.set("theme", t); $$("[data-dark] i").forEach((i) => (i.className = t === "dark" ? "fa-solid fa-sun" : "fa-solid fa-moon")); };
setTheme(store.get("theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "navy"));

document.addEventListener("click", async (ev) => {
  const t = ev.target;
  if (t.closest("[data-dark]")) setTheme(document.documentElement.dataset.theme === "dark" ? "navy" : "dark");
  if (t.closest(".menu-btn")) { const o = document.body.classList.toggle("menu-open"); t.closest(".menu-btn").setAttribute("aria-expanded", o); }
  if (t.closest(".site-nav a")) document.body.classList.remove("menu-open");
  if (t.closest(".totop")) scrollTo({ top: 0 });
  const c = t.closest("[data-copy]");
  if (c) { await navigator.clipboard.writeText(c.dataset.copy); const o = c.innerHTML; c.innerHTML = '<i class="fa-solid fa-check"></i>'; setTimeout(() => (c.innerHTML = o), 1200); }
});

/* Scroll: progress bar, sticky header shadow, back to top */
addEventListener("scroll", () => {
  const h = document.documentElement, y = h.scrollTop;
  $(".progress").style.width = (y / (h.scrollHeight - h.clientHeight || 1)) * 100 + "%";
  $(".site-head")?.classList.toggle("scrolled", y > 10); $(".totop")?.classList.toggle("show", y > 500);
}, { passive: true });

/* Cookie banner */
if (!store.get("cookie_ok")) {
  document.body.insertAdjacentHTML("beforeend", `<div class="cookie" role="dialog" aria-label="Cookie notice"><p>🍪 Hum sirf zaroori cookies use karte hain (login, theme, form source). Koi third-party tracking nahi.</p>
    <div class="row"><button class="btn sm" data-ck="all">Accept</button><button class="btn sm ghost" data-ck="min">Sirf zaroori</button></div></div>`);
  $(".cookie").onclick = (ev) => { const b = ev.target.closest("[data-ck]"); if (!b) return; store.set("cookie_ok", b.dataset.ck); $(".cookie").remove(); };
}

/* Floating contact (WhatsApp + call) */
function floatContact(wa, phone) {
  if (!wa && !phone) return;
  document.body.insertAdjacentHTML("beforeend", `<div class="float-wa">${phone ? `<a class="call" href="tel:${esc(phone)}" aria-label="Call karein"><i class="fa-solid fa-phone"></i></a>` : ""}
    ${wa ? `<a class="wa" href="https://wa.me/${esc(String(wa).replace(/\D/g, "").replace(/^(\d{10})$/, "91$1"))}?text=${encodeURIComponent("Namaste, mujhe jaankari chahiye.")}" target="_blank" rel="noopener" aria-label="WhatsApp par baat karein"><i class="fa-brands fa-whatsapp"></i></a>` : ""}</div>`);
}

/* Site search (page ke sections / FAQ me) */
function siteSearch() {
  const inp = $(".ssearch input"); if (!inp) return;
  const box = $(".ssearch .search-results");
  const items = $$("[data-search]").map((el) => ({ el, text: el.textContent.replace(/\s+/g, " ").trim(), title: el.dataset.search }));
  inp.addEventListener("input", () => {
    const v = inp.value.trim().toLowerCase(); if (v.length < 2) return (box.hidden = true);
    const hits = items.filter((i) => i.text.toLowerCase().includes(v)).slice(0, 8);
    box.hidden = false;
    box.innerHTML = hits.length ? hits.map((h, i) => { const at = h.text.toLowerCase().indexOf(v), snip = h.text.slice(Math.max(0, at - 30), at + 60);
      return `<a href="#" data-i="${items.indexOf(h)}"><span><b>${esc(h.title)}</b><br><small>${esc(snip).replace(new RegExp(v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), (m) => `<mark>${m}</mark>`)}</small></span></a>`; }).join("")
      : `<div class="empty" style="padding:14px">Kuch nahi mila</div>`;
  });
  box.addEventListener("click", (ev) => {
    const a = ev.target.closest("[data-i]"); if (!a) return; ev.preventDefault();
    const el = items[a.dataset.i].el; if (el.tagName === "DETAILS") el.open = true;
    el.scrollIntoView({ behavior: "smooth", block: "center" }); box.hidden = true; inp.value = ""; document.body.classList.remove("menu-open");
  });
  document.addEventListener("click", (ev) => { if (!ev.target.closest(".ssearch")) box.hidden = true; });
  addEventListener("keydown", (ev) => { if (ev.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") { ev.preventDefault(); inp.focus(); } });
}

/* Public forms — success / error state */
function publicForm(form, extra = {}) {
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    $$(".err-msg", form).forEach((x) => x.remove()); $$(".invalid", form).forEach((x) => x.classList.remove("invalid"));
    const errs = [];
    for (const inp of $$("[required],[data-v]", form)) {
      const v = inp.value.trim(); let m = "";
      if (inp.required && !v) m = "Ye field zaroori hai";
      else if (v && inp.dataset.v === "mobile" && !/^[6-9]\d{9}$/.test(v.replace(/\D/g, "").slice(-10))) m = "Sahi 10 digit mobile number daalein";
      else if (v && inp.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) m = "Sahi email daalein";
      if (m) { errs.push(inp); inp.classList.add("invalid"); inp.setAttribute("aria-invalid", "true"); inp.insertAdjacentHTML("afterend", `<span class="err-msg">${m}</span>`); }
    }
    const alert = $("[data-alert]", form);
    if (errs.length) { errs[0].focus(); alert.hidden = false; alert.textContent = "Kripya laal fields theek karein."; return; }
    if (!ready) { alert.hidden = false; alert.textContent = "Website abhi setup ho rahi hai — kripya WhatsApp karein."; return; }
    const btn = $("button[type=submit]", form), html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Bhej rahe hain...';
    try {
      const body = { ...Object.fromEntries(new FormData(form)), ...extra, utm: getUtm() };
      const r = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/public-form`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Kuch galat hua, dobara try karein");
      form.innerHTML = `<div class="success-box" role="status"><i class="fa-solid fa-circle-check"></i><h3 style="margin:10px 0 4px">Dhanyavaad, ${esc(body.name)}!</h3><p style="color:var(--muted)">Aapka message mil gaya. Hum jald hi ${esc(body.phone)} par sampark karenge.</p></div>`;
    } catch (err) {
      alert.hidden = false; alert.textContent = err.message.includes("fetch") ? "Internet connection check karein aur dobara try karein." : err.message;
      btn.disabled = false; btn.innerHTML = html;
    }
  });
}

/* Last updated + year */
$$("[data-updated]").forEach((el) => (el.textContent = new Date(document.lastModified).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })));
$$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
addEventListener("load", () => $(".loader")?.classList.add("hide"));
setTimeout(() => $(".loader")?.classList.add("hide"), 2500);
siteSearch();
