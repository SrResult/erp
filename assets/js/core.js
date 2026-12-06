/* ===================== School ERP — core (client, shell, router, helpers) ===================== */
const sb = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
const S = { user: null, me: null, school: null, sess: null, classes: [] };
const PAGES = {};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const e = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rs = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const fd = (d) => (d ? new Date(d).toLocaleDateString("en-GB") : "-");
const today = () => new Date().toISOString().slice(0, 10);
const page = (name, def) => (PAGES[name] = def);
// Super Admin ka login page alag (admin.html), baaki sab login.html
const loginPage = () => { try { return localStorage.getItem("loginPage") || "login.html"; } catch { return "login.html"; } };
// Institute type ke hisaab se shabd: school / institute (coaching) / college
const instWord = () => ({ coaching: "institute", college: "college" }[S.school?.type] || "school");
const LOADER = `<div class="inline-load"><div class="liquid"><span></span></div></div>`;

/* ---------- data helpers ---------- */
async function q(promise) {
  const { data, error, count } = await promise;
  if (error) { toast(niceErr(error), "err"); throw error; }
  return count !== null && count !== undefined && data === null ? count : data;
}
function niceErr(err) {
  const m = err?.message || String(err);
  if (/duplicate key/.test(m)) return "Ye entry pehle se maujood hai";
  if (/row-level security|permission denied/.test(m)) return "Aapko iski permission nahi hai";
  if (/Failed to fetch|NetworkError/.test(m)) return "Internet connection check karein";
  return m;
}
async function fn(name, body) {
  const { data, error } = await sb.functions.invoke(name, { body });
  if (error) {
    let msg = error.message;
    try { msg = (await error.context.json()).error || msg; } catch {}
    throw new Error(msg);
  }
  return data;
}
const classes = async (force) => {
  if (!S.classes.length || force) S.classes = await q(sb.from("classes").select("*").order("sort").order("name"));
  return S.classes;
};
const classOpts = (sel = "", all = "") =>
  (all ? `<option value="">${all}</option>` : `<option value="">-- Select --</option>`) +
  S.classes.map((c) => `<option value="${c.id}" ${c.id === sel ? "selected" : ""}>${e(c.name)}</option>`).join("");
const className = (id) => S.classes.find((c) => c.id === id)?.name || "-";

/* ---------- images: compress before upload (fast loading) ---------- */
async function compress(file, max = 700, quality = 0.8) {
  if (file.size > 5 * 1024 * 1024) throw new Error("Photo 5MB se chhoti honi chahiye");
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement("canvas"), { width: img.width * k, height: img.height * k });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, file.type === "image/png" ? "image/png" : "image/jpeg", quality));
}
async function upload(file, folder, max) {
  const blob = await compress(file, max);
  const ext = blob.type === "image/png" ? "png" : "jpg";
  const path = `${S.me.school_id || "platform"}/${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from("media").upload(path, blob, { contentType: blob.type });
  if (error) { toast(niceErr(error), "err"); throw error; }
  return sb.storage.from("media").getPublicUrl(path).data.publicUrl;
}

/* ---------- UI helpers ---------- */
function toast(msg, type = "ok") {
  let box = $(".toasts") || document.body.appendChild(Object.assign(document.createElement("div"), { className: "toasts" }));
  const t = Object.assign(document.createElement("div"), { className: "toast " + type, role: "status" });
  t.innerHTML = `<i class="fa-solid ${type === "err" ? "fa-circle-exclamation" : "fa-circle-check"}"></i><span>${e(msg)}</span>`;
  box.appendChild(t);
  setTimeout(() => t.remove(), 3800);
}
function modal(title, body, { wide, foot = "" } = {}) {
  const m = Object.assign(document.createElement("div"), { className: "modal" });
  m.innerHTML = `<div class="box ${wide ? "wide" : ""}" role="dialog" aria-modal="true"><div class="mh">${title}<span style="flex:1"></span>
    <button class="copy" data-x aria-label="Close"><i class="fa-solid fa-xmark"></i></button></div><div class="mb">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ""}</div>`;
  const close = () => m.remove();
  m.addEventListener("click", (ev) => { if (ev.target === m || ev.target.closest("[data-x]")) close(); });
  document.addEventListener("keydown", function esc(ev) { if (ev.key === "Escape") { close(); document.removeEventListener("keydown", esc); } });
  document.body.appendChild(m);
  $("input,select,textarea,button.btn", m)?.focus();
  return { el: m, close };
}
// Confirmation modal: await confirmBox("Delete?") -> true/false
function confirmBox(msg, { ok = "Haan, Delete", danger = true } = {}) {
  return new Promise((res) => {
    const m = modal(`<i class="fa-solid fa-triangle-exclamation" style="color:var(--orange)"></i> Confirm`, `<p style="margin:0">${msg}</p>`,
      { foot: `<button class="btn ghost" data-no>Cancel</button><button class="btn ${danger ? "red" : ""}" data-yes>${ok}</button>` });
    m.el.addEventListener("click", (ev) => {
      if (ev.target.closest("[data-yes]")) { m.close(); res(true); }
      if (ev.target.closest("[data-no],[data-x]") || ev.target === m.el) { m.close(); res(false); }
    });
  });
}
async function busy(btn, work) {
  const html = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="spin"></span> Please wait`;
  try { return await work(); } finally { btn.disabled = false; btn.innerHTML = html; }
}
// Form error state: required / mobile / email / aadhaar check
function validate(form) {
  $$(".err-msg", form).forEach((x) => x.remove());
  $$(".invalid", form).forEach((x) => x.classList.remove("invalid"));
  let ok = true;
  for (const inp of $$("input,select,textarea", form)) {
    const v = inp.value.trim(); let msg = "";
    if (inp.required && !v) msg = "Ye field zaroori hai";
    else if (v && inp.dataset.v === "mobile" && !/^(\+?91)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, ""))) msg = "Sahi 10 digit mobile number";
    else if (v && inp.type === "email" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) msg = "Sahi email daalein";
    else if (v && inp.dataset.v === "aadhaar" && !/^\d{12}$/.test(v.replace(/\s/g, ""))) msg = "Aadhaar 12 digit ka hota hai";
    else if (v && inp.minLength > 0 && v.length < inp.minLength) msg = `Kam se kam ${inp.minLength} akshar`;
    if (msg) {
      ok = false; inp.classList.add("invalid"); inp.setAttribute("aria-invalid", "true");
      inp.insertAdjacentHTML("afterend", `<span class="err-msg">${msg}</span>`);
    } else inp.removeAttribute("aria-invalid");
  }
  if (!ok) { $(".invalid", form)?.focus(); toast("Form me galtiyan hain, laal fields check karein", "err"); }
  return ok;
}
const formData = (form) => {
  const o = {};
  for (const [k, v] of new FormData(form)) if (!(v instanceof File)) o[k] = typeof v === "string" ? v.trim() || null : v;
  return o;
};
function successState(el, msg, again) {
  el.innerHTML = `<div class="success-box"><i class="fa-solid fa-circle-check"></i><h3 style="margin:10px 0 4px">Ho gaya!</h3>
    <p style="color:var(--muted)">${msg}</p>${again ? `<button class="btn" data-again><i class="fa-solid fa-plus"></i> ${again}</button>` : ""}</div>`;
  return $("[data-again]", el);
}
function copyBtn(text) { return `<button class="copy" data-copy="${e(text)}" title="Copy" aria-label="Copy"><i class="fa-regular fa-copy"></i></button>`; }
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-copy]"); if (!b) return;
  await navigator.clipboard.writeText(b.dataset.copy); toast("Copy ho gaya");
});
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-pw]"); if (!b) return;
  const inp = b.previousElementSibling; const show = inp.type === "password";
  inp.type = show ? "text" : "password";
  b.innerHTML = `<i class="fa-regular ${show ? "fa-eye-slash" : "fa-eye"}"></i>`;
  b.setAttribute("aria-label", show ? "Password chhupayein" : "Password dikhayein");
});
const pwField = (name, ph = "Password", extra = "") =>
  `<div class="pw"><input type="password" name="${name}" placeholder="${ph}" autocomplete="new-password" ${extra}><button type="button" data-pw aria-label="Password dikhayein"><i class="fa-regular fa-eye"></i></button></div>`;
const debounce = (f, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
const waLink = (phone, text) => `https://wa.me/91${String(phone || "").replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}`;
// Website: file download. Android app me native.js ise share-sheet se badal deta hai.
async function saveFile(name, blob) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const siteUrl = () => (CONFIG.SITE_URL && !CONFIG.SITE_URL.includes("YOUR-DOMAIN") ? CONFIG.SITE_URL.replace(/\/$/, "") : location.origin + location.pathname.replace(/[^/]*$/, "").replace(/\/$/, ""));
function exportCSV(name, rows) {
  if (!rows.length) return toast("Export ke liye data nahi hai", "err");
  const keys = Object.keys(rows[0]);
  const csv = [keys.join(","), ...rows.map((r) => keys.map((k) => `"${String(r[k] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
  saveFile(name + ".csv", new Blob(["\ufeff" + csv], { type: "text/csv" }));
}
const pushMsg = (r) => (r.sent ? `${r.sent} phone par notification gaya` : "Kisi ke phone me app / notification on nahi hai") + (r.failed ? ` (${r.failed} fail)` : "");
const empty = (msg = "Koi data nahi mila", icon = "fa-folder-open") => `<div class="empty"><i class="fa-solid ${icon}"></i>${msg}</div>`;

/* ---------- Generic CRUD (form left + list right) ---------- */
async function crud(el, cfg) {
  const fieldHtml = (f, row = {}) => {
    const v = row[f.k] ?? f.def ?? "";
    const req = f.req ? "required" : "";
    let input;
    if (f.type === "select") input = `<select name="${f.k}" ${req}>${(typeof f.opts === "function" ? f.opts(v) : f.opts.map((o) => {
      const [val, lab] = Array.isArray(o) ? o : [o, o];
      return `<option value="${e(val)}" ${String(val) === String(v) ? "selected" : ""}>${e(lab)}</option>`;
    }).join(""))}</select>`;
    else if (f.type === "textarea") input = `<textarea name="${f.k}" rows="3" ${req}>${e(v)}</textarea>`;
    else input = `<input name="${f.k}" type="${f.type || "text"}" value="${e(v)}" ${req} ${f.attr || ""} ${f.type === "number" ? 'step="any" min="0"' : ""}>`;
    return `<label class="${f.span || "s12"}"><span class="${f.req ? "req" : ""}">${f.label}</span>${input}</label>`;
  };
  el.innerHTML = `<div class="grid g-side">
    <div class="card" style="align-self:start"><div class="hd"><i class="fa-solid fa-circle-plus" style="color:var(--green)"></i><span data-ft>${cfg.addLabel || "Add New"}</span></div>
      <div class="bd"><form class="f" novalidate>${cfg.fields.map((f) => fieldHtml(f)).join("")}
      <div class="full row"><button class="btn"><i class="fa-solid fa-floppy-disk"></i> Save</button><button type="reset" class="btn ghost">Clear</button></div></form></div></div>
    <div class="card"><div class="hd"><i class="fa-solid fa-list"></i>${cfg.title}<span class="grow"></span><span class="pill" data-count>0</span></div>
      <div class="tbl-wrap" data-list>${LOADER}</div></div></div>`;
  const form = $("form", el); let editId = null;
  form.addEventListener("reset", () => { editId = null; $("[data-ft]", el).textContent = cfg.addLabel || "Add New"; });
  const load = async () => {
    let qq = sb.from(cfg.table).select(cfg.select || "*");
    if (cfg.filter) qq = cfg.filter(qq);
    const rows = await q(qq.order(cfg.order || "id", { ascending: cfg.asc ?? false }));
    $("[data-count]", el).textContent = rows.length;
    $("[data-list]", el).innerHTML = rows.length ? `<table class="t"><thead><tr><th>#</th>${cfg.cols.map((c) => `<th>${c[0]}</th>`).join("")}<th>Actions</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td>${i + 1}</td>${cfg.cols.map((c) => `<td>${c[1](r)}</td>`).join("")}
      <td class="row"><button class="btn sm o-blue" data-edit="${r.id}" aria-label="Edit"><i class="fa-solid fa-pen"></i></button>
      <button class="btn sm red" data-del="${r.id}" aria-label="Delete"><i class="fa-solid fa-trash"></i></button>${cfg.extra ? cfg.extra(r) : ""}</td></tr>`).join("")}</tbody></table>` : empty();
    $$("[data-edit]", el).forEach((b) => (b.onclick = () => {
      const r = rows.find((x) => x.id === b.dataset.edit); editId = r.id;
      cfg.fields.forEach((f) => (form.elements[f.k].value = r[f.k] ?? ""));
      $("[data-ft]", el).textContent = "Edit"; form.scrollIntoView({ behavior: "smooth" });
    }));
    $$("[data-del]", el).forEach((b) => (b.onclick = async () => {
      if (!(await confirmBox(cfg.delMsg || "Kya aap ye entry delete karna chahte hain? Ye wapas nahi aayegi."))) return;
      await q(sb.from(cfg.table).delete().eq("id", b.dataset.del)); toast("Delete ho gaya"); load();
    }));
    cfg.onLoad?.(rows);
  };
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault(); if (!validate(form)) return;
    const data = formData(form); if (cfg.before) Object.assign(data, cfg.before(data));
    await busy($("button.btn", form), async () => {
      if (editId) await q(sb.from(cfg.table).update(data).eq("id", editId));
      else await q(sb.from(cfg.table).insert(cfg.table === "schools" ? data : { ...data, school_id: S.me.school_id }));
    });
    toast(editId ? "Update ho gaya" : "Save ho gaya"); form.reset(); load(); cfg.afterSave?.();
  });
  load();
  return { load, form };
}

/* ---------- menus per role ---------- */
const M = (h, i, l, c = "") => ({ h, i, l, c });
const MENUS = {
  school_admin: [
    ["Main", [M("dashboard", "fa-gauge", "Dashboard")]],
    ["Students", [M("enquiry", "fa-clipboard-question", "Admission Enquiry"), M("admission", "fa-user-plus", "New Admission"), M("students", "fa-users", "All Students"),
      M("passed", "fa-box-archive", "Passed Out Archive"), M("promotion", "fa-graduation-cap", "Promotion"), M("session-report", "fa-file-lines", "Session Report", "c-orange")]],
    ["Fees", [M("fee-structure", "fa-list-ol", "Fee Structure"), M("fee-collection", "fa-money-bill-wave", "Fee Collection"), M("quick-fee", "fa-bolt", "Quick Fee Collect", "c-green"),
      M("wa-reminder", "fa-paper-plane", "WhatsApp Reminder", "c-green"), M("fee-log", "fa-trash-can", "Fee Deletion Log", "c-red")]],
    ["Academics", [M("attendance", "fa-calendar-check", "Attendance"), M("attendance-report", "fa-chart-line", "Attendance Report"), M("exams", "fa-file-pen", "Exams"),
      M("marks", "fa-pen", "Marks Entry"), M("class-result", "fa-ranking-star", "Class Result"), M("classes", "fa-school", "Classes"), M("subjects", "fa-book", "Subjects"),
      M("class-subject", "fa-link", "Class-Subject Map"), M("exam-schedule", "fa-calendar-days", "Exam Schedule")]],
    ["Finance", [M("expenses", "fa-receipt", "Expenses"), M("reports", "fa-chart-column", "All Reports"), M("income-expense", "fa-scale-balanced", "Income vs Expense", "c-purple")]],
    ["Staff / Payroll", [M("staff", "fa-user-tie", "Staff Management"), M("salary", "fa-money-check", "Salary Management"), M("salary-report", "fa-chart-simple", "Salary Report")]],
    ["Communication", [M("notices", "fa-bell", "Notices")]],
    ["Admin", [M("logins", "fa-id-badge", "User Logins"), M("school-settings", "fa-sliders", "School Settings"), M("smtp", "fa-envelope", "SMTP Settings")]],
    ["Account", [M("password", "fa-key", "Password Change"), M("logout", "fa-right-from-bracket", "Logout", "c-red")]],
  ],
  teacher: [
    ["Main", [M("dashboard", "fa-gauge", "Dashboard")]],
    ["Academics", [M("students", "fa-users", "Students"), M("attendance", "fa-calendar-check", "Attendance"), M("attendance-report", "fa-chart-line", "Attendance Report"),
      M("marks", "fa-pen", "Marks Entry"), M("class-result", "fa-ranking-star", "Class Result"), M("exam-schedule", "fa-calendar-days", "Exam Schedule")]],
    ["Communication", [M("notices", "fa-bell", "Notices")]],
    ["Account", [M("password", "fa-key", "Password Change"), M("logout", "fa-right-from-bracket", "Logout", "c-red")]],
  ],
  student: [
    ["Main", [M("dashboard", "fa-house", "My Dashboard")]],
    ["Mera Record", [M("my-fees", "fa-indian-rupee-sign", "My Fees"), M("my-result", "fa-ranking-star", "My Result"), M("my-attendance", "fa-calendar-check", "My Attendance"),
      M("my-idcard", "fa-id-card", "ID Card"), M("exam-schedule", "fa-calendar-days", "Exam Schedule"), M("notices", "fa-bell", "Notices")]],
    ["Account", [M("password", "fa-key", "Password Change"), M("logout", "fa-right-from-bracket", "Logout", "c-red")]],
  ],
  super_admin: [
    ["Main", [M("dashboard", "fa-gauge", "Dashboard")]],
    ["Platform", [M("schools", "fa-school", "Institutes"), M("school-admins", "fa-user-shield", "Institute Admin Logins"), M("messages", "fa-inbox", "Website Enquiries")]],
    ["Admin", [M("site-settings", "fa-sliders", "Site Settings / Favicon"), M("smtp", "fa-envelope", "SMTP Settings")]],
    ["Account", [M("password", "fa-key", "Password Change"), M("logout", "fa-right-from-bracket", "Logout", "c-red")]],
  ],
};
MENUS.parent = MENUS.student;
const ROLE_LABEL = { super_admin: "Super Admin", school_admin: "Institute Admin", teacher: "Teacher", student: "Student", parent: "Parent" };

/* ---------- theme ---------- */
const THEMES = [["navy", "#1e3a8a"], ["green", "#0f766e"], ["purple", "#7c3aed"]];
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("theme", t); } catch {}
  $$(".dots button").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
  $("[data-dark] i")?.setAttribute("class", t === "dark" ? "fa-solid fa-sun" : "fa-solid fa-moon");
}
function setFavicon(url) {
  if (!url) return;
  let l = $("link[rel=icon]") || document.head.appendChild(Object.assign(document.createElement("link"), { rel: "icon" }));
  l.href = url;
}

/* ---------- shell ---------- */
function shell() {
  const sc = S.school || {}; const so = sc.socials || {};
  const name = sc.name || CONFIG.PRODUCT;
  document.title = name + " — Management System";
  setFavicon(sc.favicon_url || sc.logo_url);
  const sessions = (() => { const y = parseInt(S.sess); return [y - 1, y, y + 1].map((x) => `${x}-${String(x + 1).slice(2)}`); })();
  document.body.insertAdjacentHTML("afterbegin", `
  <a href="#content" class="skip">Skip to content</a><div class="progress" aria-hidden="true"></div>
  <aside class="sidebar" aria-label="Main menu">
    <div class="brand"><div class="logo">${sc.logo_url ? `<img src="${e(sc.logo_url)}" alt="">` : "🏫"}</div><div><b>${e(name)}</b><small>Management System</small></div></div>
    <div class="me"><div class="av">${e((S.me.full_name || "U")[0])}</div><div><b>${e(S.me.full_name || ROLE_LABEL[S.me.role])}</b><small>⭐ ${ROLE_LABEL[S.me.role]}</small></div></div>
    <nav class="nav">${MENUS[S.me.role].map(([h, items]) => `<h6>${h}</h6>` + items.map((m) => `<a href="#/${m.h}" data-h="${m.h}" class="${m.c}"><i class="fa-solid ${m.i}"></i>${m.l}</a>`).join("")).join("")}</nav>
  </aside><div class="scrim"></div>
  <div class="main"><header class="topbar">
    <button class="ham" aria-label="Menu kholein"><i class="fa-solid fa-bars"></i></button>
    <div class="grow"><h1 data-title>Dashboard</h1><p data-sub></p></div>
    ${["school_admin", "teacher"].includes(S.me.role) ? `<div class="gsearch" role="search"><i class="fa-solid fa-magnifying-glass"></i><input placeholder="Student search (naam / adm no)" aria-label="Student search"><div class="search-results" hidden></div></div>` : ""}
    ${S.me.role !== "super_admin" ? `<label class="sess"><i class="fa-regular fa-calendar"></i><select data-sess aria-label="Session" style="padding:4px 6px;width:auto">${sessions.map((x) => `<option ${x === S.sess ? "selected" : ""}>${x}</option>`).join("")}</select></label>` : ""}
    <div class="dots">${THEMES.map(([t, c]) => `<button data-t="${t}" style="background:${c}" aria-label="${t} theme"></button>`).join("")}
      <button data-dark style="background:var(--card);color:var(--text);display:grid;place-items:center;font-size:11px" aria-label="Dark mode"><i class="fa-solid fa-moon"></i></button></div>
  </header><main id="content" class="content" tabindex="-1"></main></div>
  <footer class="footbar">${sc.phone ? `<a href="tel:${e(sc.phone)}"><i class="fa-solid fa-phone"></i>${e(sc.phone)}</a>` : ""}
    ${sc.website ? `<a href="${e(sc.website)}" target="_blank" rel="noopener"><i class="fa-solid fa-globe"></i>Website</a>` : ""}
    ${so.youtube ? `<a href="${e(so.youtube)}" target="_blank" rel="noopener"><i class="fa-brands fa-youtube"></i>YouTube</a>` : ""}
    ${so.youtube2 ? `<a href="${e(so.youtube2)}" target="_blank" rel="noopener"><i class="fa-brands fa-youtube"></i>YouTube (2)</a>` : ""}
    ${so.facebook ? `<a href="${e(so.facebook)}" target="_blank" rel="noopener"><i class="fa-brands fa-facebook"></i>Facebook</a>` : ""}
    ${so.instagram ? `<a href="${e(so.instagram)}" target="_blank" rel="noopener"><i class="fa-brands fa-instagram"></i>Instagram</a>` : ""}
    <span style="opacity:.7">${e(CONFIG.PRODUCT)}</span></footer>
  <button class="totop" aria-label="Upar jaayein"><i class="fa-solid fa-arrow-up"></i></button>`);

  let t = "navy"; try { t = localStorage.getItem("theme") || sc.theme || "navy"; } catch {}
  setTheme(t);
  $$(".dots button[data-t]").forEach((b) => (b.onclick = () => setTheme(b.dataset.t)));
  $("[data-dark]").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "navy" : "dark");
  $(".ham").onclick = () => document.body.classList.toggle("nav-open");
  $(".scrim").onclick = () => document.body.classList.remove("nav-open");
  $(".totop").onclick = () => scrollTo({ top: 0 });
  $("[data-sess]")?.addEventListener("change", (ev) => { S.sess = ev.target.value; try { localStorage.setItem("sess", S.sess); } catch {} route(); });
  addEventListener("scroll", () => {
    const h = document.documentElement; const p = h.scrollTop / (h.scrollHeight - h.clientHeight || 1);
    $(".progress").style.width = p * 100 + "%"; $(".totop").classList.toggle("show", h.scrollTop > 400);
  }, { passive: true });

  const gs = $(".gsearch input");
  if (gs) {
    const box = $(".search-results");
    gs.addEventListener("input", debounce(async () => {
      const v = gs.value.trim().replace(/[%,()]/g, "");
      if (v.length < 2) return (box.hidden = true);
      const rows = await q(sb.from("students").select("id,name,adm_no,class_id,photo_url").or(`name.ilike.%${v}%,adm_no.ilike.%${v}%`).limit(8));
      box.hidden = false;
      box.innerHTML = rows.length ? rows.map((r) => `<a href="#/student/${r.id}"><b>${e(r.name)}</b><span style="color:var(--muted)">${e(r.adm_no)} · ${e(className(r.class_id))}</span></a>`).join("") : `<div class="empty">Koi student nahi mila</div>`;
    }));
    box.addEventListener("click", () => { box.hidden = true; gs.value = ""; });
    document.addEventListener("click", (ev) => { if (!ev.target.closest(".gsearch")) box.hidden = true; });
  }
}

/* ---------- router ---------- */
async function route() {
  const [name = "dashboard", ...params] = location.hash.replace(/^#\/?/, "").split("/");
  document.body.classList.remove("nav-open");
  if (name === "logout") {
    if (await confirmBox("Logout karna chahte hain?", { ok: "Logout", danger: false })) { await window.onLogout?.().catch(() => {}); await sb.auth.signOut(); location.href = loginPage(); }
    else history.back();
    return;
  }
  const p = PAGES[name];
  // Har page ko naya container: pichle page ke click handlers saath na aayein
  const old = $("#content"), el = old.cloneNode(false);
  old.replaceWith(el);
  if (!p || (p.roles && !p.roles.includes(S.me.role))) { el.innerHTML = empty("Ye page nahi mila", "fa-circle-question"); return; }
  $$(".nav a").forEach((a) => a.classList.toggle("active", a.dataset.h === (p.menu || name)));
  $("[data-title]").textContent = p.title; $("[data-sub]").textContent = p.sub || "";
  el.innerHTML = LOADER; scrollTo({ top: 0 });
  try { await p.render(el, ...params); } catch (err) { console.error(err); el.innerHTML = empty("Kuch galat hua: " + e(niceErr(err)), "fa-triangle-exclamation"); }
  el.focus({ preventScroll: true });
}

/* ---------- boot ---------- */
async function boot() {
  if (CONFIG.SUPABASE_URL.includes("YOUR-PROJECT")) {
    document.body.innerHTML = `<div class="empty" style="padding:60px"><i class="fa-solid fa-gear"></i>assets/js/config.js me apna Supabase URL aur anon key daalein.</div>`; return;
  }
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return (location.href = loginPage());
  S.user = session.user;
  const { data: me } = await sb.from("profiles").select("*").eq("id", S.user.id).single();
  if (!me) { await sb.auth.signOut(); return (location.href = loginPage() + "?e=noprofile"); }
  S.me = me;
  if (me.school_id) {
    S.school = (await sb.from("schools").select("*").eq("id", me.school_id).single()).data;
    const expired = !S.school?.active || (S.school.expires_on && S.school.expires_on < today());
    if (expired) {
      $(".loader")?.classList.add("hide");
      document.body.innerHTML = `<div class="card" style="max-width:460px;margin:12vh auto;text-align:center;padding:30px"><i class="fa-solid fa-lock" style="font-size:40px;color:var(--red)"></i>
        <h2 style="margin:12px 0">Subscription khatam ho gaya</h2><p style="color:var(--muted)">${e(S.school?.name || "")} ka plan ${S.school?.expires_on ? fd(S.school.expires_on) + " ko" : ""} band hai. Renew ke liye sampark karein.</p>
        <a class="btn green" href="https://wa.me/${CONFIG.SUPPORT_PHONE}"><i class="fa-brands fa-whatsapp"></i> WhatsApp karein</a>
        <p><button class="btn ghost" onclick="sb.auth.signOut().then(()=>location.href=loginPage())">Logout</button></p></div>`;
      return;
    }
    try { S.sess = localStorage.getItem("sess"); } catch {}
    S.sess = S.sess || S.school.session || "2026-27";
    await classes();
    if (me.student_id) S.student = (await sb.from("students").select("*").eq("id", me.student_id).single()).data;
  }
  shell();
  addEventListener("hashchange", route);
  await route();
  $(".loader")?.classList.add("hide");
  window.onBoot?.();
}
sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") location.href = loginPage(); });
