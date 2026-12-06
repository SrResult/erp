/* ===================== Finance, Staff, Notices, Settings, Super Admin ===================== */
const SUPER = ["super_admin"];
const sessRange = () => { const y = parseInt(S.sess); return [`${y}-04-01`, `${y + 1}-03-31`]; };

page("expenses", { title: "Expenses", sub: "School ka kharcha", roles: ADMIN, render: (el) => crud(el, {
  table: "expenses", title: "Expense List", addLabel: "Add Expense", order: "date",
  fields: [{ k: "date", label: "Date", type: "date", def: today(), req: true, span: "" }, { k: "amount", label: "Amount (₹)", type: "number", req: true, span: "" },
    { k: "category", label: "Category", type: "select", opts: ["Electricity", "Rent", "Stationery", "Maintenance", "Transport / Diesel", "Events", "Internet / Phone", "Other"] },
    { k: "note", label: "Note", type: "textarea" }],
  cols: [["Date", (r) => fd(r.date)], ["Category", (r) => `<span class="pill orange">${e(r.category || "-")}</span>`], ["Amount", (r) => `<span class="money r">${rs(r.amount)}</span>`], ["Note", (r) => e(r.note || "")]],
}) });

page("staff", { title: "Staff Management", roles: ADMIN, render: (el) => crud(el, {
  table: "staff", title: "Staff List", addLabel: "Add Staff", order: "name", asc: true,
  fields: [{ k: "name", label: "Name", req: true }, { k: "designation", label: "Designation", span: "", attr: 'list="desig"' }, { k: "phone", label: "Mobile", span: "", attr: 'data-v="mobile" inputmode="numeric"' },
    { k: "email", label: "Email", type: "email", span: "" }, { k: "salary", label: "Monthly Salary (₹)", type: "number", span: "" }, { k: "join_date", label: "Joining Date", type: "date", span: "" },
    { k: "active", label: "Status", type: "select", opts: [["true", "Active"], ["false", "Left"]], span: "" }],
  cols: [["Name", (r) => `<b>${e(r.name)}</b><br><small style="color:var(--muted)">${e(r.designation || "")}</small>`], ["Mobile", (r) => e(r.phone || "-")], ["Salary", (r) => rs(r.salary)],
    ["Status", (r) => `<span class="pill ${r.active ? "green" : "gray"}">${r.active ? "Active" : "Left"}</span>`]],
}).then(() => el.insertAdjacentHTML("beforeend", `<datalist id="desig">${["Principal", "Teacher", "Clerk", "Accountant", "Driver", "Peon", "Guard"].map((x) => `<option>${x}</option>`).join("")}</datalist>`)) });

page("salary", {
  title: "Salary Management", sub: "Staff ko salary dein", roles: ADMIN,
  async render(el) {
    const staff = await q(sb.from("staff").select("id,name,salary").eq("active", true).order("name"));
    if (!staff.length) { el.innerHTML = empty(`Pehle <a href="#/staff">Staff</a> jodein`); return; }
    const nm = (id) => staff.find((s) => s.id === id)?.name || "-";
    const c = await crud(el, {
      table: "salaries", title: "Salary Payments", addLabel: "Pay Salary", order: "paid_on",
      fields: [{ k: "staff_id", label: "Staff", type: "select", req: true, opts: [["", "-- Select --"], ...staff.map((s) => [s.id, s.name])] },
        { k: "month", label: "Month", type: "month", def: today().slice(0, 7), req: true, span: "" }, { k: "amount", label: "Amount (₹)", type: "number", req: true, span: "" },
        { k: "mode", label: "Mode", type: "select", opts: MODES, span: "" }, { k: "paid_on", label: "Paid On", type: "date", def: today(), span: "" }],
      cols: [["Staff", (r) => `<b>${e(nm(r.staff_id))}</b>`], ["Month", (r) => e(r.month)], ["Amount", (r) => `<span class="money g">${rs(r.amount)}</span>`], ["Mode", (r) => e(r.mode)], ["Date", (r) => fd(r.paid_on)]],
    });
    c.form.staff_id.onchange = (ev) => (c.form.amount.value = staff.find((s) => s.id === ev.target.value)?.salary || "");
  },
});

page("salary-report", {
  title: "Salary Report", roles: ADMIN,
  async render(el) {
    const [staff, sal] = await Promise.all([q(sb.from("staff").select("id,name,designation,salary").order("name")), q(sb.from("salaries").select("*"))]);
    const [a, b] = sessRange(), months = [...new Set(sal.map((s) => s.month))].filter((m) => m >= a.slice(0, 7) && m <= b.slice(0, 7)).sort();
    const rows = staff.map((s) => ({ name: s.name, designation: s.designation, ...Object.fromEntries(months.map((m) => [m, sal.filter((x) => x.staff_id === s.id && x.month === m).reduce((t, x) => t + +x.amount, 0)])),
      total: sal.filter((x) => x.staff_id === s.id && months.includes(x.month)).reduce((t, x) => t + +x.amount, 0) }));
    el.innerHTML = `<div class="card"><div class="hd"><i class="fa-solid fa-chart-simple"></i>Session ${e(S.sess)}<span class="grow"></span><button class="btn sm o-green" data-csv>Export</button></div>
      <div class="tbl-wrap">${rows.length ? `<table class="t"><thead><tr><th>Staff</th>${months.map((m) => `<th>${m}</th>`).join("")}<th>Total</th></tr></thead><tbody>${rows.map((r) => `<tr><td><b>${e(r.name)}</b><br><small>${e(r.designation || "")}</small></td>${months.map((m) => `<td>${r[m] ? rs(r[m]) : "—"}</td>`).join("")}<td class="money">${rs(r.total)}</td></tr>`).join("")}</tbody></table>` : empty()}</div></div>`;
    $("[data-csv]", el).onclick = () => exportCSV("salary-report", rows);
  },
});

/* ---------- Income vs Expense ---------- */
async function incomeExpense() {
  const [a, b] = sessRange();
  const [pay, forms, exp, sal] = await Promise.all([
    q(sb.from("fee_payments").select("amount,paid_on").gte("paid_on", a).lte("paid_on", b)),
    q(sb.from("enquiries").select("form_fee,issued_at").gte("issued_at", a).lte("issued_at", b)),
    q(sb.from("expenses").select("amount,date").gte("date", a).lte("date", b)),
    q(sb.from("salaries").select("amount,paid_on").gte("paid_on", a).lte("paid_on", b)),
  ]);
  const y = parseInt(S.sess);
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(y, 3 + i, 1), m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const sum = (arr, k, dk) => arr.filter((x) => (x[dk] || "").startsWith(m)).reduce((t, x) => t + +(x[k] || 0), 0);
    const fee = sum(pay, "amount", "paid_on"), form = sum(forms, "form_fee", "issued_at"), ex = sum(exp, "amount", "date"), sa = sum(sal, "amount", "paid_on");
    return { month: MONTHS[i] + " " + d.getFullYear(), fee, form, income: fee + form, expense: ex, salary: sa, net: fee + form - ex - sa };
  });
}
page("income-expense", {
  title: "Income vs Expense", sub: "Session ka month-wise hisaab", roles: ADMIN,
  async render(el) {
    const rows = await incomeExpense(), mx = Math.max(1, ...rows.map((r) => Math.max(r.income, r.expense + r.salary)));
    const T = (k) => rows.reduce((t, r) => t + r[k], 0);
    el.innerHTML = `<div class="grid g3">${stat(rs(T("income")), "Total Income", "Fee + Form", "fa-arrow-trend-up", "#16a34a")}${stat(rs(T("expense") + T("salary")), "Total Expense", "Kharcha + Salary", "fa-arrow-trend-down", "#ef4444")}
      ${stat(rs(T("net")), T("net") >= 0 ? "Profit" : "Loss", "Session " + S.sess, "fa-scale-balanced", "#7c3aed")}</div>
      <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-chart-column"></i>Monthly<span class="grow"></span><span class="pill green">Income</span><span class="pill red">Expense</span></div><div class="bd">
      <div style="display:flex;gap:8px;align-items:flex-end;height:220px;overflow-x:auto">${rows.map((r) => `<div style="flex:1;min-width:46px;text-align:center;font-size:10.5px;color:var(--muted)">
        <div style="display:flex;gap:2px;align-items:flex-end;height:180px;justify-content:center"><i title="${rs(r.income)}" style="width:14px;height:${(r.income / mx) * 180}px;background:#16a34a;border-radius:4px 4px 0 0"></i><i title="${rs(r.expense + r.salary)}" style="width:14px;height:${((r.expense + r.salary) / mx) * 180}px;background:#ef4444;border-radius:4px 4px 0 0"></i></div>${r.month.slice(0, 3)}</div>`).join("")}</div></div></div>
      <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-table"></i>Details<span class="grow"></span><button class="btn sm o-green" data-csv>Export</button></div><div class="tbl-wrap"><table class="t">
      <thead><tr><th>Month</th><th>Fee</th><th>Form</th><th>Expense</th><th>Salary</th><th>Net</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.month}</td><td>${rs(r.fee)}</td><td>${rs(r.form)}</td><td>${rs(r.expense)}</td><td>${rs(r.salary)}</td>
      <td class="money ${r.net >= 0 ? "g" : "r"}">${rs(r.net)}</td></tr>`).join("")}</tbody></table></div></div>`;
    $("[data-csv]", el).onclick = () => exportCSV("income-expense-" + S.sess, rows);
  },
});

/* ---------- All Reports ---------- */
page("reports", {
  title: "All Reports", sub: "Financial and academic reports", roles: ADMIN,
  render(el) {
    const R = [["session-report", "fa-school", "Class-wise Fee Summary", "Class-wise collection, pending aur percentage", "#14b8a6"], ["income-expense", "fa-chart-line", "Income vs Expense Report", "Monthly comparison with charts", "#a855f7"],
      ["fee-collection", "fa-sack-dollar", "Fees Collected Report", "Date range, mode, class ke hisaab se", "#16a34a"], ["wa-reminder", "fa-triangle-exclamation", "Fee Defaulters Report", "Pending fee wale students", "#ef4444"],
      ["attendance-report", "fa-calendar-days", "Attendance Report", "Monthly attendance summary by class", "#0ea5e9"], ["students", "fa-table", "Export Students (Excel)", "Saara student data spreadsheet me", "#3b82f6"],
      ["salary-report", "fa-money-check", "Salary Report", "Staff ki month-wise salary", "#f59e0b"], ["expenses", "fa-receipt", "Expense Report", "School ka monthly kharcha", "#f97316"]];
    el.innerHTML = `<div class="card"><div class="hd"><i class="fa-solid fa-file-excel" style="color:var(--green)"></i>Quick Export (CSV — Excel me khulta hai)</div><div class="bd row">
      <button class="btn sm o-green" data-x="students"><i class="fa-solid fa-download"></i> All Students</button><button class="btn sm o-green" data-x="payments"><i class="fa-solid fa-download"></i> All Fee Transactions</button>
      <button class="btn sm o-green" data-x="expenses"><i class="fa-solid fa-download"></i> Expenses</button><button class="btn sm o-green" data-x="ie"><i class="fa-solid fa-download"></i> Income vs Expense</button></div></div>
      <div class="grid g2" style="margin-top:16px">${R.map(([h, i, t, d, c]) => `<a class="card stat" href="#/${h}" style="--c:${c};border-top:0;color:var(--text)"><div class="ic" style="background:color-mix(in srgb,${c} 18%,#fff);color:${c}"><i class="fa-solid ${i}"></i></div><div><b style="font-size:16px">${t}</b><span>${d}</span></div></a>`).join("")}</div>`;
    el.onclick = async (ev) => {
      const b = ev.target.closest("[data-x]"); if (!b) return;
      await busy(b, async () => {
        if (b.dataset.x === "students") exportCSV("all-students", (await q(sb.from("students").select("*").order("name"))).map(({ id, school_id, class_id, ...r }) => ({ class: className(class_id), ...r })));
        if (b.dataset.x === "payments") exportCSV("fee-transactions", await q(sb.from("fee_payments").select("receipt_no,paid_on,fee_name,month,amount,mode,remarks,students(name,adm_no)").order("paid_on")).then((r) => r.map(({ students: s, ...x }) => ({ ...x, student: s?.name, adm_no: s?.adm_no }))));
        if (b.dataset.x === "expenses") exportCSV("expenses", await q(sb.from("expenses").select("date,category,amount,note").order("date")));
        if (b.dataset.x === "ie") exportCSV("income-expense", await incomeExpense());
      });
    };
  },
});

/* ---------- Notices ---------- */
page("notices", {
  title: "Notices", async render(el) {
    if (S.me.role !== "school_admin") {
      const rows = await q(sb.from("notices").select("*").order("date", { ascending: false }).limit(50));
      el.innerHTML = `<div class="grid">${rows.map((n) => `<div class="card"><div class="hd"><i class="fa-solid fa-bell" style="color:var(--orange)"></i>${e(n.title)}<span class="grow"></span><small style="font-weight:400">${fd(n.date)}</small></div><div class="bd">${e(n.body || "").replace(/\n/g, "<br>")}</div></div>`).join("") || empty("Koi notice nahi")}</div>`;
      return;
    }
    crud(el, {
      table: "notices", title: "All Notices", addLabel: "Post Notice", order: "date",
      fields: [{ k: "title", label: "Title", req: true }, { k: "body", label: "Message", type: "textarea" }, { k: "audience", label: "For", type: "select", opts: ["All", "Students", "Parents", "Teachers"], span: "" },
        { k: "date", label: "Date", type: "date", def: today(), span: "" }],
      cols: [["Notice", (r) => `<b>${e(r.title)}</b><br><small style="color:var(--muted)">${e((r.body || "").slice(0, 80))}</small>`], ["For", (r) => `<span class="pill">${e(r.audience)}</span>`], ["Date", (r) => fd(r.date)]],
      extra: (r) => `<a class="btn sm o-green" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`📢 ${r.title}\n${r.body || ""}\n— ${S.school.name}`)}" aria-label="WhatsApp share"><i class="fa-brands fa-whatsapp"></i></a>
        <button class="btn sm o-purple" data-push-notice="${r.id}" title="App par notification bhejein"><i class="fa-solid fa-mobile-screen"></i> Push</button>`,
    });
    el.addEventListener("click", async (ev) => {
      const b = ev.target.closest("[data-push-notice]"); if (!b) return;
      if (!(await confirmBox("Ye notice app par sabko (notice ke audience ko) notification ke roop me bhejein?", { ok: "Bhejein", danger: false }))) return;
      try { const r = await busy(b, () => fn("send-push", { type: "notice", notice_id: b.dataset.pushNotice })); toast(pushMsg(r)); } catch (err) { toast(err.message, "err"); }
    });
  },
});

/* ---------- User Logins (school admin + super admin) ---------- */
async function loginsPage(el, { roles, schools }) {
  const rows = await q(sb.from("profiles").select("*").in("role", roles).order("created_at", { ascending: false }));
  const stOpts = schools ? "" : (await q(sb.from("students").select("id,name,adm_no").eq("status", "active").order("name"))).map((s) => `<option value="${s.id}">${e(s.adm_no)} — ${e(s.name)}</option>`).join("");
  const schName = (id) => schools?.find((s) => s.id === id)?.name || "";
  el.innerHTML = `<div class="grid g-side"><div class="card" style="align-self:start"><div class="hd"><i class="fa-solid fa-user-plus" style="color:var(--green)"></i>Naya Login banayein</div><div class="bd" data-box>
    <form class="f" novalidate>
      ${schools ? `<label class="s12"><span class="req">Institute</span><select name="school_id" required><option value="">-- Select --</option>${schools.map((s) => `<option value="${s.id}">${e(s.name)} (${e(s.code)})</option>`).join("")}</select></label>`
        : `<label class="s12"><span class="req">Role</span><select name="role" required>${roles.map((r) => `<option value="${r}">${ROLE_LABEL[r]}</option>`).join("")}</select></label>
           <label class="s12" data-stu hidden><span class="req">Student</span><select name="student_id"><option value="">-- Select --</option>${stOpts}</select></label>`}
      <label class="s12"><span class="req">Full Name</span><input name="full_name" required></label>
      <label class="s12"><span class="req">Login ID</span><input name="login_id" required pattern="[a-z0-9._-]+" placeholder="e.g. rahul.sharma"><small class="hint">Chhote akshar, number, . _ - (space nahi)</small></label>
      <label class="s12"><span class="req">Password</span>${pwField("password", "Kam se kam 8 akshar", 'required minlength="8"')}</label>
      <div class="full"><button class="btn green"><i class="fa-solid fa-user-plus"></i> Create Login</button></div></form></div></div>
    <div class="card"><div class="hd"><i class="fa-solid fa-id-badge"></i>Logins <span class="pill">${rows.length}</span></div><div class="tbl-wrap">${rows.length ? `<table class="t"><thead><tr><th>Name</th><th>Login ID</th><th>Role</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td><b>${e(r.full_name || "-")}</b>${schools ? `<br><small style="color:var(--muted)">${e(schName(r.school_id))}</small>` : ""}</td><td>${e(r.login_id || "-")} ${r.login_id ? copyBtn(r.login_id) : ""}</td><td><span class="pill">${ROLE_LABEL[r.role]}</span></td>
      <td class="row">${r.id !== S.me.id ? `<button class="btn sm o-blue" data-reset="${r.id}"><i class="fa-solid fa-key"></i> Reset</button><button class="btn sm red" data-del="${r.id}" aria-label="Delete"><i class="fa-solid fa-trash"></i></button>` : `<span class="pill gray">You</span>`}</td></tr>`).join("")}</tbody></table>` : empty("Abhi koi login nahi")}</div></div></div>`;
  const f = $("form", el);
  f.role?.addEventListener("change", () => { const s = ["student", "parent"].includes(f.role.value); $("[data-stu]", el).hidden = !s; f.student_id.required = s; });
  f.role?.dispatchEvent(new Event("change"));
  f.onsubmit = async (ev) => {
    ev.preventDefault(); f.login_id.value = f.login_id.value.toLowerCase().trim(); if (!validate(f)) return;
    const d = { ...formData(f), password: f.password.value, action: "create", role: schools ? "school_admin" : f.role.value };
    try {
      await busy($("button.btn", f), () => fn("admin-users", d));
      const code = schools ? schools.find((s) => s.id === d.school_id)?.code : S.school.code;
      const login = `${siteUrl()}/login.html?school=${code}`;
      const text = `Login: ${login}\nSchool Code: ${code}\nLogin ID: ${d.login_id}\nPassword: ${d.password}`;
      const again = successState($("[data-box]", el), `Login ban gaya.<br><br><b>School Code:</b> ${e(code)} ${copyBtn(code)}<br><b>Login ID:</b> ${e(d.login_id)} ${copyBtn(d.login_id)}<br>${copyBtn(text)} sab copy karein`, "Aur banayein");
      again.onclick = () => route();
    } catch (err) { toast(err.message, "err"); }
  };
  $(".tbl-wrap", el).onclick = async (ev) => {
    const r = ev.target.closest("[data-reset]"), d = ev.target.closest("[data-del]");
    if (r) {
      const m = modal("Password Reset", `<form class="f" novalidate><label class="s12"><span class="req">Naya Password</span>${pwField("p", "8+ akshar", 'required minlength="8"')}</label><div class="full"><button class="btn">Save</button></div></form>`);
      $("form", m.el).onsubmit = async (e2) => {
        e2.preventDefault(); if (!validate(e2.target)) return;
        try { await busy($("button.btn", m.el), () => fn("admin-users", { action: "reset_password", user_id: r.dataset.reset, password: e2.target.p.value })); toast("Password badal gaya"); m.close(); } catch (err) { toast(err.message, "err"); }
      };
    }
    if (d && (await confirmBox("Ye login delete karein? User login nahi kar payega."))) {
      try { await fn("admin-users", { action: "delete", user_id: d.dataset.del }); toast("Login delete ho gaya"); route(); } catch (err) { toast(err.message, "err"); }
    }
  };
}
page("logins", { title: "User Logins", sub: "Teacher / Student / Parent ke login", roles: ADMIN, render: (el) => loginsPage(el, { roles: ["teacher", "student", "parent"] }) });
page("school-admins", { title: "Institute Admin Logins", roles: SUPER, render: async (el) => loginsPage(el, { roles: ["school_admin"], schools: await q(sb.from("schools").select("id,name,code").order("name")) }) });

/* ---------- School Settings (logo, favicon, socials) ---------- */
page("school-settings", {
  title: "School Settings", sub: "Naam, logo, favicon, contact, social links", roles: ADMIN,
  async render(el) {
    const s = await q(sb.from("schools").select("*").eq("id", S.me.school_id).single()), so = s.socials || {};
    const pub = `${siteUrl()}/school.html?s=${s.code}`;
    const v = (k) => e(s[k] ?? "");
    el.innerHTML = `<form class="grid" novalidate>
      <div class="card"><div class="hd"><i class="fa-solid fa-school"></i>Institute Details<span class="grow"></span><small style="font-weight:400">Code: <b>${e(s.code)}</b> ${copyBtn(s.code)}</small></div><div class="bd f">
        <label><span class="req">Institute Name</span><input name="name" required value="${v("name")}"></label><label><span>Tagline / Board</span><input name="tagline" value="${v("tagline")}" placeholder="e.g. Affiliated to CBSE"></label>
        <label class="s12"><span>Address</span><input name="address" value="${v("address")}"></label>
        <label class="s4"><span>Phone</span><input name="phone" value="${v("phone")}"></label><label class="s4"><span>Email</span><input type="email" name="email" value="${v("email")}"></label>
        <label class="s4"><span>Principal</span><input name="principal" value="${v("principal")}"></label>
        <label class="s4"><span>Current Session</span><input name="session" value="${v("session")}" pattern="\\d{4}-\\d{2}" placeholder="2026-27"></label>
        <label class="s4"><span>Default Theme</span><select name="theme">${["navy", "green", "purple", "dark"].map((t) => `<option ${t === s.theme ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label class="s4"><span>Website</span><input name="website" value="${v("website")}" placeholder="https://"></label>
        <label class="s12"><span>About (public page par dikhega)</span><textarea name="about" rows="3">${v("about")}</textarea></label></div></div>
      <div class="card"><div class="hd"><i class="fa-solid fa-share-nodes"></i>Social Links (panel footer + public page)</div><div class="bd f">
        ${["youtube", "youtube2", "facebook", "instagram", "whatsapp"].map((k) => `<label><span>${k}</span><input name="so_${k}" value="${e(so[k] || "")}" placeholder="${k === "whatsapp" ? "10 digit number" : "https://"}"></label>`).join("")}</div></div>
      <div class="grid g2">${[["logo", "Logo", s.logo_url], ["favicon", "Favicon (browser tab icon)", s.favicon_url]].map(([k, l, u]) => `<div class="card"><div class="hd"><i class="fa-solid fa-image"></i>${l}</div><div class="bd row">
        <img data-p="${k}" src="${e(u || "")}" alt="" style="width:64px;height:64px;object-fit:contain;border-radius:10px;background:var(--bg)" ${u ? "" : "hidden"}>
        <label class="btn ghost"><i class="fa-solid fa-upload"></i> Upload<input type="file" name="${k}" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden></label><small class="hint">${k === "favicon" ? "Square PNG, 64×64 best" : "Square logo best"}</small></div></div>`).join("")}</div>
      <div class="card"><div class="bd row"><b>Public page:</b> <a href="${e(pub)}" target="_blank" rel="noopener">${e(pub)}</a> ${copyBtn(pub)}</div></div>
      <div><button class="btn"><i class="fa-solid fa-floppy-disk"></i> Save Settings</button></div></form>`;
    const f = $("form", el);
    ["logo", "favicon"].forEach((k) => (f[k].onchange = () => { const p = $(`[data-p=${k}]`, el); p.src = URL.createObjectURL(f[k].files[0]); p.hidden = false; }));
    f.onsubmit = async (ev) => {
      ev.preventDefault(); if (!validate(f)) return;
      const d = formData(f), socials = {};
      Object.keys(d).filter((k) => k.startsWith("so_")).forEach((k) => { if (d[k]) socials[k.slice(3)] = d[k]; delete d[k]; });
      await busy($("button.btn:last-of-type", f), async () => {
        if (f.logo.files[0]) d.logo_url = await upload(f.logo.files[0], "brand", 400);
        if (f.favicon.files[0]) d.favicon_url = await upload(f.favicon.files[0], "brand", 128);
        await q(sb.from("schools").update({ ...d, socials }).eq("id", S.me.school_id));
      });
      toast("Settings save ho gayi"); setTimeout(() => location.reload(), 600);
    };
  },
});

/* ---------- SMTP (separate page) ---------- */
page("smtp", {
  title: "SMTP Settings", sub: "Email bhejne ki setting (password server par safe rehta hai)", roles: ["school_admin", "super_admin"],
  async render(el) {
    const sid = S.me.role === "super_admin" ? null : S.me.school_id;
    let qq = sb.from("smtp_settings").select("id,host,port,secure,username,from_email,from_name");
    const cur = (await q(sid ? qq.eq("school_id", sid) : qq.is("school_id", null)))[0] || { port: 465, secure: true };
    el.innerHTML = `<div class="grid g-side"><div class="card"><div class="hd"><i class="fa-solid fa-envelope"></i>SMTP Server</div><div class="bd"><form class="f" novalidate>
      <label><span class="req">SMTP Host</span><input name="host" required value="${e(cur.host || "")}" placeholder="smtp.hostinger.com"></label>
      <label class="s3"><span class="req">Port</span><input name="port" type="number" required value="${cur.port}"></label>
      <label class="s3"><span>SSL</span><select name="secure"><option value="true" ${cur.secure ? "selected" : ""}>Yes (465)</option><option value="false" ${cur.secure ? "" : "selected"}>No</option></select></label>
      <label><span class="req">Username</span><input name="username" required value="${e(cur.username || "")}" autocomplete="off"></label>
      <label><span class="${cur.id ? "" : "req"}">Password</span>${pwField("password", cur.id ? "Khali = purana hi rahega" : "SMTP password", cur.id ? "" : "required")}</label>
      <label><span>From Email</span><input name="from_email" type="email" value="${e(cur.from_email || "")}"></label><label><span>From Name</span><input name="from_name" value="${e(cur.from_name || S.school?.name || CONFIG.PRODUCT)}"></label>
      <div class="full"><button class="btn"><i class="fa-solid fa-floppy-disk"></i> Save</button></div></form></div></div>
      <div class="card" style="align-self:start"><div class="hd"><i class="fa-solid fa-paper-plane" style="color:var(--green)"></i>Test Mail</div><div class="bd f">
        <label class="s12"><span>Kis email par bhejein</span><input type="email" data-to value="${e(S.school?.email || "")}"></label>
        <div class="full"><button class="btn green" data-test><i class="fa-solid fa-paper-plane"></i> Send Test</button></div>
        <p class="full hint">Supabase par port 25/587 block hote hain — 465 (SSL) use karein. Hostinger: smtp.hostinger.com · 465.</p></div></div></div>`;
    const f = $("form", el);
    f.onsubmit = async (ev) => {
      ev.preventDefault(); if (!validate(f)) return;
      const d = formData(f); d.port = +d.port; d.secure = d.secure === "true"; if (!f.password.value) delete d.password; else d.password = f.password.value;
      await busy($("button", f), () => (cur.id ? q(sb.from("smtp_settings").update(d).eq("id", cur.id)) : q(sb.from("smtp_settings").insert({ ...d, school_id: sid }))));
      toast("SMTP save ho gaya"); route();
    };
    $("[data-test]", el).onclick = async (ev) => {
      try { await busy(ev.target, () => fn("send-mail", { to: $("[data-to]", el).value, subject: "SMTP Test — " + (S.school?.name || CONFIG.PRODUCT) })); toast("Test mail chala gaya ✅"); }
      catch (err) { toast(err.message, "err"); }
    };
  },
});

/* ---------- Password change ---------- */
page("password", {
  title: "Password Change", render(el) {
    el.innerHTML = `<div class="card" style="max-width:460px"><div class="bd" data-box><form class="f" novalidate>
      <label class="s12"><span class="req">Naya Password</span>${pwField("p1", "8+ akshar", 'required minlength="8"')}</label>
      <label class="s12"><span class="req">Confirm Password</span>${pwField("p2", "Dobara likhein", 'required minlength="8"')}</label>
      <div class="full"><button class="btn"><i class="fa-solid fa-key"></i> Change Password</button></div></form></div></div>`;
    const f = $("form", el);
    f.onsubmit = async (ev) => {
      ev.preventDefault(); if (!validate(f)) return;
      if (f.p1.value !== f.p2.value) { f.p2.classList.add("invalid"); return toast("Dono password same nahi hain", "err"); }
      const { error } = await busy($("button", f), () => sb.auth.updateUser({ password: f.p1.value }));
      if (error) return toast(niceErr(error), "err");
      successState($("[data-box]", el), "Password badal gaya. Agli baar naye password se login karein.");
    };
  },
});

/* ===================== SUPER ADMIN ===================== */
page("super-dash", {
  title: "Dashboard", roles: SUPER, async render(el) {
    const [schools, studs, msgs] = await Promise.all([q(sb.from("schools").select("*")), q(sb.from("students").select("id", { count: "exact", head: true })), q(sb.from("contact_messages").select("id", { count: "exact", head: true }))]);
    const soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    const exp = schools.filter((s) => s.expires_on && s.expires_on <= soon);
    el.innerHTML = `<div class="grid g4">${stat(schools.length, "Total Institutes", "", "fa-school", "#3b82f6")}${stat(schools.filter((s) => s.active).length, "Active Institutes", "", "fa-circle-check", "#16a34a")}
      ${stat(studs, "Total Students", "Sab schools", "fa-users", "#a855f7")}${stat(msgs, "Website Enquiries", "", "fa-inbox", "#f59e0b")}</div>
      <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-hourglass-half" style="color:var(--orange)"></i>30 din me expire hone wale</div><div class="tbl-wrap">
      ${exp.length ? `<table class="t soft"><tbody>${exp.map((s) => `<tr><td><b>${e(s.name)}</b></td><td>${e(s.phone || "")}</td><td><span class="pill ${s.expires_on < today() ? "red" : "orange"}">${fd(s.expires_on)}</span></td>
      <td>${s.phone ? `<a class="btn sm green" target="_blank" rel="noopener" href="${waLink(s.phone, `Namaste, ${s.name} ka School ERP plan ${fd(s.expires_on)} ko expire ho raha hai. Renew ke liye reply karein.`)}"><i class="fa-brands fa-whatsapp"></i> Remind</a>` : ""}</td></tr>`).join("")}</tbody></table>` : empty("Koi plan expire nahi ho raha")}</div></div>`;
  },
});

page("schools", {
  title: "Institutes", sub: "School / Coaching / College jodein — plan aur expiry", roles: SUPER,
  render: (el) => crud(el, {
    table: "schools", title: "All Institutes", addLabel: "Add Institute", order: "created_at",
    delMsg: "⚠️ Institute delete karne se uska SAARA data (students, fees, marks) hamesha ke liye mit jayega. Sirf band karna ho to Status = Blocked karein. Phir bhi delete karein?",
    fields: [{ k: "name", label: "Institute Name", req: true },
      { k: "type", label: "Type", type: "select", opts: [["school", "🏫 School"], ["coaching", "📚 Coaching"], ["college", "🎓 College"]], span: "" },
      { k: "code", label: "Institute Code (login me lagega)", req: true, span: "", attr: 'pattern="[a-z0-9-]{2,30}" placeholder="e.g. dch"' },
      { k: "phone", label: "Phone", span: "" }, { k: "email", label: "Email", type: "email", span: "" }, { k: "session", label: "Session", def: "2026-27", span: "" },
      { k: "address", label: "Address" }, { k: "plan", label: "Plan", type: "select", opts: ["basic", "standard", "premium"], span: "" },
      { k: "expires_on", label: "Expiry Date", type: "date", span: "" }, { k: "active", label: "Status", type: "select", opts: [["true", "Active"], ["false", "Blocked"]], span: "" }],
    before: (d) => ({ code: (d.code || "").toLowerCase() }),
    cols: [["Institute", (r) => `<b>${e(r.name)}</b> <span class="pill gray">${{ coaching: "Coaching", college: "College" }[r.type] || "School"}</span><br><small style="color:var(--muted)">${e(r.code)} · ${e(r.phone || "")}</small>`], ["Plan", (r) => `<span class="pill purple">${e(r.plan)}</span>`],
      ["Expiry", (r) => r.expires_on ? `<span class="pill ${r.expires_on < today() ? "red" : "green"}">${fd(r.expires_on)}</span>` : "—"], ["Status", (r) => `<span class="pill ${r.active ? "green" : "red"}">${r.active ? "Active" : "Blocked"}</span>`]],
    extra: (r) => `<a class="btn sm o-green" href="${e(siteUrl())}/school.html?s=${e(r.code)}" target="_blank" rel="noopener" aria-label="Public page"><i class="fa-solid fa-globe"></i></a><a class="btn sm o-purple" href="#/school-admins">Login</a>`,
  }),
});

page("messages", {
  title: "Website Enquiries", sub: "Landing page contact form", roles: SUPER,
  async render(el) {
    const rows = await q(sb.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(300));
    el.innerHTML = `<div class="card"><div class="hd"><i class="fa-solid fa-inbox"></i>Messages <span class="pill">${rows.length}</span><span class="grow"></span><button class="btn sm o-green" data-csv>Export</button></div><div class="tbl-wrap">
      ${rows.length ? `<table class="t"><thead><tr><th>Date</th><th>Name</th><th>Contact</th><th>Message</th><th>Source (UTM)</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td>${new Date(r.created_at).toLocaleString("en-IN")}</td>
      <td><b>${e(r.name)}</b></td><td><a href="tel:${e(r.phone)}">${e(r.phone)}</a><br><small>${e(r.email || "")}</small></td><td style="max-width:300px">${e(r.message || "")}</td>
      <td><small>${e(r.utm ? Object.entries(r.utm).map(([k, v]) => k.replace("utm_", "") + ": " + v).join(", ") : "direct")}</small></td>
      <td class="row"><a class="btn sm green" target="_blank" rel="noopener" href="${waLink(r.phone, `Namaste ${r.name} ji, ${CONFIG.PRODUCT} me interest ke liye dhanyavaad.`)}"><i class="fa-brands fa-whatsapp"></i></a>
      <button class="btn sm red" data-del="${r.id}" aria-label="Delete"><i class="fa-solid fa-trash"></i></button></td></tr>`).join("")}</tbody></table>` : empty("Abhi koi message nahi")}</div></div>`;
    $("[data-csv]", el).onclick = () => exportCSV("website-enquiries", rows.map(({ id, ip, utm, ...r }) => ({ ...r, utm: JSON.stringify(utm || {}) })));
    el.onclick = async (ev) => { const b = ev.target.closest("[data-del]"); if (b && (await confirmBox("Ye message delete karein?"))) { await q(sb.from("contact_messages").delete().eq("id", b.dataset.del)); route(); } };
  },
});

page("site-settings", {
  title: "Site Settings", sub: "Landing website ka naam, favicon, logo, contact", roles: SUPER,
  async render(el) {
    const kv = Object.fromEntries((await q(sb.from("site_settings").select("*"))).map((r) => [r.key, r.value]));
    const keys = [["site_name", "Website Name"], ["tagline", "Tagline"], ["contact_email", "Enquiry email (yahan mail aayega)"], ["phone", "Phone"], ["whatsapp", "WhatsApp (91xxxxxxxxxx)"], ["address", "Address"], ["price_text", "Price line (e.g. ₹4,999/saal se)"]];
    el.innerHTML = `<form class="grid" novalidate><div class="card"><div class="hd"><i class="fa-solid fa-sliders"></i>Website</div><div class="bd f">
      ${keys.map(([k, l]) => `<label><span>${l}</span><input name="${k}" value="${e(kv[k] || "")}"></label>`).join("")}</div></div>
      <div class="grid g2">${[["favicon_url", "Favicon"], ["logo_url", "Logo"]].map(([k, l]) => `<div class="card"><div class="hd"><i class="fa-solid fa-image"></i>${l}</div><div class="bd row">
        <img data-p="${k}" src="${e(kv[k] || "")}" alt="" style="width:64px;height:64px;object-fit:contain;background:var(--bg);border-radius:10px" ${kv[k] ? "" : "hidden"}>
        <label class="btn ghost"><i class="fa-solid fa-upload"></i> Upload<input type="file" name="f_${k}" accept="image/*" hidden></label></div></div>`).join("")}</div>
      <div class="card"><div class="hd"><i class="fa-solid fa-sitemap"></i>Sitemap + robots.txt</div><div class="bd row">
        <input data-dom placeholder="https://yourdomain.com" value="${e(siteUrl())}" style="flex:1;min-width:200px">
        <button type="button" class="btn o-green" data-sm><i class="fa-solid fa-download"></i> sitemap.xml banayein</button>
        <small class="hint" style="width:100%">Download karke website ke main folder me upload karein (saare active schools ke public page shamil).</small></div></div>
      <div><button class="btn"><i class="fa-solid fa-floppy-disk"></i> Save</button></div></form>`;
    const f = $("form", el);
    $("[data-sm]", el).onclick = async () => {
      const dom = $("[data-dom]", el).value.replace(/\/$/, ""), d = today();
      const codes = (await q(sb.from("schools").select("code").eq("active", true))).map((s) => s.code);
      const urls = [["/", "1.0"], ...codes.map((c) => [`/school.html?s=${c}`, "0.7"])];
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, p]) => `  <url><loc>${e(dom + u)}</loc><lastmod>${d}</lastmod><priority>${p}</priority></url>`).join("\n")}\n</urlset>\n`;
      saveFile("sitemap.xml", new Blob([xml], { type: "application/xml" }));
    };
    ["favicon_url", "logo_url"].forEach((k) => (f["f_" + k].onchange = () => { const p = $(`[data-p=${k}]`, el); p.src = URL.createObjectURL(f["f_" + k].files[0]); p.hidden = false; }));
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const d = Object.fromEntries(keys.map(([k]) => [k, f[k].value.trim()]));
      await busy($("button.btn:last-of-type", f), async () => {
        for (const k of ["favicon_url", "logo_url"]) if (f["f_" + k].files[0]) d[k] = await upload(f["f_" + k].files[0], "site", k === "favicon_url" ? 128 : 400);
        await q(sb.from("site_settings").upsert(Object.entries(d).map(([key, value]) => ({ key, value }))));
      });
      toast("Website settings save ho gayi");
    };
  },
});
