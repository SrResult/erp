/* ===================== Dashboard + Students module ===================== */
const STAFF = ["school_admin", "teacher"], ADMIN = ["school_admin"];

const stat = (n, label, sub, icon, c) =>
  `<div class="card stat" style="--c:${c}"><div class="ic"><i class="fa-solid ${icon}"></i></div><div><b>${n}</b><span>${label}</span><br><small style="color:var(--muted)">${sub || ""}</small></div></div>`;

/* ---------- Dashboard ---------- */
page("dashboard", {
  title: "Dashboard", get sub() { return "Welcome back, " + (S.me.full_name || ROLE_LABEL[S.me.role]) + "!"; },
  async render(el) {
    if (S.me.role === "super_admin") return PAGES["super-dash"].render(el);
    if (["student", "parent"].includes(S.me.role)) return PAGES["my-dash"].render(el);
    const isAdmin = S.me.role === "school_admin";
    const since = new Date(); since.setMonth(since.getMonth() - 5); since.setDate(1);
    const [active, pays, sums, exp, notices, byClass] = await Promise.all([
      q(sb.from("students").select("id", { count: "exact", head: true }).eq("status", "active")),
      isAdmin ? q(sb.from("fee_payments").select("amount,paid_on,receipt_no,students(name)").gte("paid_on", since.toISOString().slice(0, 10)).order("created_at", { ascending: false })) : [],
      isAdmin ? q(sb.from("v_fee_summary").select("student_id,total,paid,students(name,class_id,mobile)").eq("session", S.sess)) : [],
      isAdmin ? q(sb.from("expenses").select("amount")) : [],
      q(sb.from("notices").select("*").order("date", { ascending: false }).limit(4)),
      q(sb.from("students").select("class_id").eq("status", "active")),
    ]);
    const tday = pays.filter((p) => p.paid_on === today()).reduce((a, p) => a + +p.amount, 0);
    const collected = sums.reduce((a, s) => a + +s.paid, 0);
    const pending = sums.reduce((a, s) => a + Math.max(0, s.total - s.paid), 0);
    const expense = exp.reduce((a, x) => a + +x.amount, 0);
    const months = {}; pays.forEach((p) => (months[p.paid_on.slice(0, 7)] = (months[p.paid_on.slice(0, 7)] || 0) + +p.amount));
    const mx = Math.max(1, ...Object.values(months));
    const cnt = {}; byClass.forEach((s) => (cnt[s.class_id] = (cnt[s.class_id] || 0) + 1));
    const cmax = Math.max(1, ...Object.values(cnt));
    const colors = ["#3b82f6", "#14b8a6", "#f59e0b", "#22c55e", "#a855f7", "#f97316", "#ef4444", "#06b6d4"];
    const defaulters = sums.map((s) => ({ ...s, due: s.total - s.paid })).filter((s) => s.due > 0).sort((a, b) => b.due - a.due).slice(0, 5);
    const qa = [["admission", "fa-user-plus", "New Admission", "#16a34a"], ["quick-fee", "fa-bolt", "Quick Collect", "#2563eb"], ["attendance", "fa-calendar-check", "Attendance", "#7c3aed"],
      ["fee-structure", "fa-list-check", "Fee Structure", "#f59e0b"], ["expenses", "fa-receipt", "Add Expense", "#f97316"], ["reports", "fa-chart-column", "Reports", "#db2777"],
      ["notices", "fa-bell", "Post Notice", "#e11d48"], ["reports", "fa-download", "Export Data", "#0d9488"]].filter((x) => isAdmin || ["attendance", "notices"].includes(x[0]));
    el.innerHTML = `
    <div class="grid g4">${stat(active, "Active Students", "Session " + S.sess, "fa-users", "#3b82f6")}
      ${isAdmin ? stat(rs(collected), "Total Collected", "Today: " + rs(tday), "fa-indian-rupee-sign", "#16a34a") + stat(rs(pending), "Pending Fees", "Needs collection", "fa-triangle-exclamation", "#ef4444") + stat(rs(expense), "Total Expenses", "All time", "fa-receipt", "#f59e0b") : ""}</div>
    <div class="grid g2" style="margin-top:16px">
      ${isAdmin ? `<div class="card"><div class="hd"><i class="fa-solid fa-chart-line"></i>Monthly Fee Collection</div><div class="bd">
        ${Object.keys(months).length ? `<div style="display:flex;gap:14px;align-items:flex-end;height:200px;padding-top:10px">${Object.entries(months).sort().map(([m, v]) =>
          `<div style="flex:1;text-align:center;font-size:11px;color:var(--muted)">${rs(v)}<div title="${rs(v)}" style="height:${(v / mx) * 150}px;background:var(--primary);border-radius:6px 6px 0 0;margin:4px auto 0;max-width:46px"></div>${m.slice(5)}/${m.slice(2, 4)}</div>`).join("")}</div>` : empty("No data available", "fa-chart-simple")}</div></div>` : ""}
      <div class="card"><div class="hd"><i class="fa-solid fa-chart-pie"></i>Students by Class</div><div class="bd">
        ${Object.keys(cnt).length ? S.classes.filter((c) => cnt[c.id]).map((c, i) => `<div class="bar-row"><div><span>${e(c.name)}</span><span>${cnt[c.id]}</span></div><span class="b"><i style="width:${(cnt[c.id] / cmax) * 100}%;background:${colors[i % 8]}"></i></span></div>`).join("") : empty()}</div></div>
    </div>
    <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-bolt" style="color:var(--orange)"></i>Quick Actions</div>
      <div class="bd"><div class="qa">${qa.map(([h, i, l, c]) => `<a href="#/${h}" style="background:${c}"><i class="fa-solid ${i}"></i>${l}</a>`).join("")}</div></div></div>
    <div class="grid g2" style="margin-top:16px">
      ${isAdmin ? `<div class="card"><div class="hd"><i class="fa-solid fa-circle-exclamation" style="color:var(--red)"></i>Top Fee Defaulters<span class="grow"></span><a href="#/wa-reminder" style="font-size:13px">View All</a></div>
        <div class="tbl-wrap">${defaulters.length ? `<table class="t soft"><thead><tr><th>Student</th><th>Class</th><th>Due</th><th></th></tr></thead><tbody>${defaulters.map((d) =>
          `<tr><td><b>${e(d.students?.name)}</b></td><td>${e(className(d.students?.class_id))}</td><td class="money r">${rs(d.due)}</td><td><a class="btn sm green" href="#/quick-fee/${d.student_id}"><i class="fa-solid fa-bolt"></i> Collect</a></td></tr>`).join("")}</tbody></table>` : empty("Koi pending fee nahi 🎉")}</div></div>
      <div class="card"><div class="hd"><i class="fa-solid fa-clock-rotate-left"></i>Recent Payments<span class="grow"></span><a href="#/fee-collection" style="font-size:13px">View All</a></div>
        <div class="tbl-wrap">${pays.length ? `<table class="t soft"><thead><tr><th>Receipt</th><th>Student</th><th>Amount</th></tr></thead><tbody>${pays.slice(0, 5).map((p) =>
          `<tr><td>${e(p.receipt_no)}</td><td>${e(p.students?.name)}</td><td class="money g">${rs(p.amount)}</td></tr>`).join("")}</tbody></table>` : empty("No recent payments")}</div></div>` : ""}
    </div>
    <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-bell" style="color:var(--orange)"></i>Latest Notices<span class="grow"></span>${isAdmin ? `<a href="#/notices" style="font-size:13px">Manage</a>` : ""}</div>
      <div class="bd">${notices.length ? notices.map((n) => `<p style="margin:0 0 12px"><b>• ${e(n.title)}</b><br><small style="color:var(--muted)">${e(n.body)} · ${e(n.audience)} · ${fd(n.date)}</small></p>`).join("") : empty("Koi notice nahi")}</div></div>`;
  },
});

/* ---------- Admission Enquiry ---------- */
page("enquiry", {
  title: "Admission Enquiry", roles: ADMIN,
  async render(el) {
    const rows = await q(sb.from("enquiries").select("*").order("created_at", { ascending: false }).limit(300));
    const issued = rows.filter((r) => r.status !== "new"), admitted = rows.filter((r) => r.status === "admitted");
    const formCol = issued.reduce((a, r) => a + +(r.form_fee || 0), 0);
    const priceOf = (cid) => S.classes.find((c) => c.id === cid)?.form_price ?? S.school.form_price ?? 0;
    el.innerHTML = `<div class="grid g4">${stat(rows.length, "Total Enquiries", "", "fa-clipboard-question", "#3b82f6")}${stat(issued.length, "Form Issued", "", "fa-file-lines", "#f97316")}
      ${stat(admitted.length, "Admissions", "", "fa-graduation-cap", "#16a34a")}${stat(rs(formCol), "Form Collection", "", "fa-indian-rupee-sign", "#a855f7")}</div>
    <div class="grid g-side" style="margin-top:16px"><div class="grid" style="align-self:start">
      <div class="card"><div class="hd"><i class="fa-solid fa-circle-plus" style="color:var(--green)"></i>New Enquiry</div><div class="bd" data-new>
        <form class="f" novalidate>
          <label><span class="req">Student Name</span><input name="name" required placeholder="Full name"></label>
          <label><span>Father's Name</span><input name="father" placeholder="Father's name"></label>
          <label><span>Mobile Number</span><input name="mobile" data-v="mobile" inputmode="numeric" placeholder="10-digit mobile"></label>
          <label><span>Class Interested In</span><select name="class_id">${classOpts()}</select></label>
          <label class="s12"><span>Address</span><input name="address" placeholder="Full address"></label>
          <label class="s12"><span>Remarks</span><textarea name="remarks" rows="2" placeholder="Any notes about this enquiry..."></textarea></label>
          <div class="full"><button class="btn"><i class="fa-solid fa-floppy-disk"></i> Save Enquiry</button></div></form></div></div>
      <div class="card"><div class="hd"><i class="fa-solid fa-tag" style="color:var(--orange)"></i>Admission Form Price (Class-wise)</div><div class="bd">
        <form class="f" data-price><label class="s12"><span>Default price (jab class ki apni price na ho)</span><input name="def" type="number" min="0" step="any" value="${S.school.form_price || 0}"></label>
        <div class="full hint">Har class ki price (khali chhodein to default lagega)</div>
        ${S.classes.map((c) => `<label class="s12" style="flex-direction:row;align-items:center;justify-content:space-between;background:var(--bg);padding:6px 10px;border-radius:10px"><span>${e(c.name)}</span>
          <input name="${c.id}" type="number" min="0" step="any" style="max-width:120px" value="${c.form_price ?? ""}"></label>`).join("") || `<div class="full hint">Pehle <a href="#/classes">Classes</a> banayein</div>`}
        <div class="full"><button class="btn orange"><i class="fa-solid fa-floppy-disk"></i> Save Prices</button></div></form></div></div></div>
      <div class="card" style="align-self:start"><div class="hd"><i class="fa-solid fa-list"></i>Enquiry List</div>
        <div class="bd row"><input data-s placeholder="Naam / mobile search" style="flex:1;min-width:140px">
          <select data-st style="width:auto"><option value="">All Status</option><option value="new">New</option><option value="form_issued">Form Issued</option><option value="admitted">Admitted</option></select></div>
        <div data-list></div></div></div>`;
    const listEl = $("[data-list]", el);
    const draw = () => {
      const s = $("[data-s]", el).value.toLowerCase(), st = $("[data-st]", el).value;
      const list = rows.filter((r) => (!st || r.status === st) && (!s || (r.name + r.mobile).toLowerCase().includes(s)));
      listEl.innerHTML = list.length ? list.map((r) => `<div style="padding:12px 18px;border-top:1px solid var(--line)">
        <b>${e(r.name)}</b> ${r.source === "website" ? `<span class="pill purple">Website</span>` : ""}<br><small style="color:var(--muted)">S/o ${e(r.father || "-")} · <i class="fa-solid fa-phone"></i> ${e(r.mobile || "-")} · ${e(className(r.class_id))}</small>
        <div class="row" style="margin-top:6px">${r.status === "new" ? `<span class="pill">New</span>` : r.status === "admitted" ? `<span class="pill green">Admitted</span>` : `<span class="pill orange">Form Issued: ${e(r.form_no)}</span>`}
          ${r.form_fee ? `<small>Fee: ${rs(r.form_fee)}</small>` : ""}</div>
        <div class="row" style="margin-top:8px">
          <button class="btn sm red" data-del="${r.id}" aria-label="Delete"><i class="fa-solid fa-trash"></i></button>
          ${r.mobile ? `<a class="btn sm o-green" target="_blank" rel="noopener" href="${waLink(r.mobile, `Namaste, ${S.school.name} me admission enquiry ke liye dhanyavaad.`)}"><i class="fa-brands fa-whatsapp"></i></a>` : ""}
          ${r.status === "new" ? `<input type="number" min="0" placeholder="Discount ₹" data-disc style="width:110px;padding:6px 8px"><input placeholder="Reason (optional)" data-reason style="width:150px;padding:6px 8px">
            <button class="btn sm" data-issue="${r.id}"><i class="fa-solid fa-file"></i> Issue Form (${rs(priceOf(r.class_id))})</button>` : ""}
          ${r.status !== "new" ? `<a class="btn sm ghost" href="#/print/form/${r.id}"><i class="fa-solid fa-print"></i> Print Form</a>` : ""}
          ${r.status === "form_issued" ? `<a class="btn sm green" href="#/admission/enq/${r.id}"><i class="fa-solid fa-user-plus"></i> Take Admission</a>` : ""}
          ${r.status === "admitted" && r.student_id ? `<a class="btn sm o-blue" href="#/student/${r.student_id}">Profile</a>` : ""}</div></div>`).join("") : empty();
    };
    draw();
    $("[data-s]", el).oninput = draw; $("[data-st]", el).onchange = draw;
    listEl.onclick = async (ev) => {
      const del = ev.target.closest("[data-del]"), iss = ev.target.closest("[data-issue]");
      if (del && (await confirmBox("Ye enquiry delete karein?"))) { await q(sb.from("enquiries").delete().eq("id", del.dataset.del)); toast("Delete ho gaya"); route(); }
      if (iss) {
        const box = iss.parentElement, r = rows.find((x) => x.id === iss.dataset.issue);
        const disc = +$("[data-disc]", box).value || 0, price = +priceOf(r.class_id);
        if (disc > price) return toast("Discount form price se zyada nahi ho sakta", "err");
        if (!(await confirmBox(`${e(r.name)} ko admission form issue karein? Fee: ${rs(price - disc)}`, { ok: "Issue Form", danger: false }))) return;
        await busy(iss, async () => {
          const no = await q(sb.rpc("next_no", { p_kind: "FORM" }));
          await q(sb.from("enquiries").update({ status: "form_issued", form_no: no, form_fee: price - disc, discount: disc, discount_reason: $("[data-reason]", box).value || null, issued_at: today() }).eq("id", r.id));
        });
        toast("Form issue ho gaya"); location.hash = "#/print/form/" + r.id;
      }
    };
    const f = $("[data-new] form", el);
    f.onsubmit = async (ev) => {
      ev.preventDefault(); if (!validate(f)) return;
      await busy($("button", f), () => q(sb.from("enquiries").insert({ ...formData(f), school_id: S.me.school_id })));
      toast("Enquiry save ho gayi"); route();
    };
    const pf = $("[data-price]", el);
    pf.onsubmit = async (ev) => {
      ev.preventDefault();
      await busy($("button", pf), async () => {
        await q(sb.from("schools").update({ form_price: +pf.def.value || 0 }).eq("id", S.me.school_id));
        await Promise.all(S.classes.map((c) => q(sb.from("classes").update({ form_price: pf[c.id].value === "" ? null : +pf[c.id].value }).eq("id", c.id))));
      });
      S.school.form_price = +pf.def.value || 0; await classes(true); toast("Prices save ho gayi"); route();
    };
  },
});

/* ---------- New Admission / Edit ---------- */
page("admission", {
  title: "New Admission", sub: "Register a new student", roles: ADMIN,
  async render(el, mode, id) {
    let st = { nationality: "Indian", state: "", admission_date: today(), status: "active", transport_fee: 0 }, enq = null;
    if (mode === "edit") { st = await q(sb.from("students").select("*").eq("id", id).single()); $("[data-title]").textContent = "Edit Student"; }
    if (mode === "enq") { enq = await q(sb.from("enquiries").select("*").eq("id", id).single()); Object.assign(st, { name: enq.name, father: enq.father, mobile: enq.mobile, class_id: enq.class_id, address: enq.address, form_no: enq.form_no }); }
    const sel = (name, opts, v) => `<select name="${name}"><option value="">Select</option>${opts.map((o) => `<option ${o === v ? "selected" : ""}>${o}</option>`).join("")}</select>`;
    const inp = (name, ph = "", extra = "") => `<input name="${name}" value="${e(st[name] ?? "")}" placeholder="${ph}" ${extra}>`;
    el.innerHTML = `<form class="grid" novalidate data-adm>
      <div class="card"><div class="hd"><i class="fa-solid fa-id-card"></i>Basic Information</div><div class="bd f">
        <label><span>Adm No</span>${inp("adm_no", "Khali chhodein = Auto")}</label>
        <label><span>Admission Form No (optional — from enquiry)</span>${inp("form_no", "e.g. FORM-26-1001 — Enter dabayein")}</label>
        <label class="s12"><span class="req">Full Name</span>${inp("name", "Student full name", "required")}</label>
        <label><span>Father's Name</span>${inp("father", "Father's name")}</label><label><span>Mother's Name</span>${inp("mother", "Mother's name")}</label>
        <label class="s3"><span>Date of Birth</span><input type="date" name="dob" value="${e(st.dob || "")}" max="${today()}"></label>
        <label class="s3"><span>Gender</span>${sel("gender", ["Male", "Female", "Other"], st.gender)}</label>
        <label class="s3"><span>Blood Group</span>${sel("blood_group", ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"], st.blood_group)}</label>
        <label class="s3"><span>Aadhaar No</span>${inp("aadhaar", "12-digit number", 'data-v="aadhaar" inputmode="numeric"')}</label>
        <label class="s3"><span>PEN No (optional)</span>${inp("pen", "Permanent Education No")}<small class="hint">Na ho to khali chhodein</small></label>
        <label class="s3"><span>Father's Occupation</span>${inp("father_occupation")}</label></div></div>
      <div class="card"><div class="hd"><i class="fa-solid fa-graduation-cap"></i>Class & Admission</div><div class="bd f">
        <label><span class="req">Class</span><select name="class_id" required>${classOpts(st.class_id)}</select></label>
        <label class="s3"><span>Section</span>${sel("section", ["A", "B", "C", "D"], st.section)}</label>
        <label class="s3"><span>Status</span>${sel("status", ["active", "passed", "left", "archived"], st.status)}</label>
        <label class="s3"><span>Admission Date</span><input type="date" name="admission_date" value="${e(st.admission_date || "")}"></label>
        <label class="s3"><span>Stream (9-12)</span>${sel("stream", ["Science", "Commerce", "Arts", "General"], st.stream)}</label>
        <label class="s3"><span>Medium</span>${sel("medium", ["Hindi", "English"], st.medium)}</label>
        <label class="s3"><span>Category</span>${sel("category", ["General", "OBC", "SC", "ST", "EWS"], st.category)}</label>
        <label class="s3"><span>Religion</span>${sel("religion", ["Hindu", "Muslim", "Sikh", "Christian", "Jain", "Buddhist", "Other"], st.religion)}</label>
        <label class="s3"><span>Nationality</span>${inp("nationality")}</label></div></div>
      <div class="card"><div class="hd"><i class="fa-solid fa-phone" style="color:var(--green)"></i>Contact Details</div><div class="bd f">
        <label class="s4"><span>Mobile No</span>${inp("mobile", "10 digit", 'data-v="mobile" inputmode="numeric"')}</label>
        <label class="s4"><span>Alt Mobile (ID card ke liye)</span>${inp("alt_mobile", "Alternate number", 'data-v="mobile" inputmode="numeric"')}</label>
        <label class="s4"><span>Email</span><input type="email" name="email" value="${e(st.email || "")}" placeholder="email@example.com"></label>
        <label class="s12"><span>Address</span><textarea name="address" rows="2" placeholder="Full residential address">${e(st.address || "")}</textarea></label>
        <label class="s4"><span>PIN Code</span>${inp("pin", "e.g. 301001", 'inputmode="numeric" pattern="\\d{6}"')}</label>
        <label class="s4"><span>District</span>${inp("district")}</label><label class="s4"><span>State</span>${inp("state")}</label></div></div>
      <div class="grid g2">
        <div class="card"><div class="hd"><i class="fa-solid fa-bus" style="color:var(--orange)"></i>Transport Fee</div><div class="bd f">
          <label class="s12"><span>Transport fee (saal ka total)</span><input type="number" min="0" name="transport_fee" value="${st.transport_fee || 0}"><small class="hint">0 = transport fee nahi lagegi</small></label></div></div>
        <div class="card"><div class="hd"><i class="fa-solid fa-camera" style="color:var(--purple)"></i>Student Photo</div><div class="bd row">
          <img data-prev src="${e(st.photo_url || "")}" alt="" style="width:80px;height:90px;object-fit:cover;border-radius:10px;background:var(--bg)" ${st.photo_url ? "" : "hidden"}>
          <label class="btn ghost"><i class="fa-solid fa-upload"></i> Choose Photo<input type="file" name="photo" accept="image/*" hidden></label><small class="hint">JPG/PNG — apne aap compress hogi</small></div></div></div>
      <div class="card"><div class="hd"><i class="fa-solid fa-note-sticky" style="color:var(--orange)"></i>Remarks</div><div class="bd"><textarea name="remarks" rows="2">${e(st.remarks || "")}</textarea></div></div>
      <div class="row"><button class="btn teal"><i class="fa-solid fa-user-plus"></i> ${mode === "edit" ? "Update Student" : "Register Student"}</button><a class="btn ghost" href="#/students">Cancel</a></div></form>`;
    const f = $("[data-adm]", el);
    f.photo.onchange = () => { const p = $("[data-prev]", el); p.src = URL.createObjectURL(f.photo.files[0]); p.hidden = false; };
    f.form_no.onkeydown = async (ev) => {
      if (ev.key !== "Enter" && ev.key !== "Tab") return; ev.key === "Enter" && ev.preventDefault();
      const r = (await sb.from("enquiries").select("*").eq("form_no", f.form_no.value.trim()).maybeSingle()).data;
      if (!r) return toast("Is number ka form nahi mila", "err");
      enq = r; ["name", "father", "mobile", "class_id", "address"].forEach((k) => r[k] && (f[k].value = r[k])); toast("Form se details bhar di gayi");
    };
    f.onsubmit = async (ev) => {
      ev.preventDefault(); if (!validate(f)) return;
      const d = formData(f); d.transport_fee = +d.transport_fee || 0;
      await busy($("button.btn", f), async () => {
        if (f.photo.files[0]) d.photo_url = await upload(f.photo.files[0], "students", 600);
        if (mode === "edit") {
          await q(sb.from("students").update(d).eq("id", id));
        } else {
          if (!d.adm_no) d.adm_no = await q(sb.rpc("next_no", { p_kind: "ADM" }));
          d.session = S.sess;
          const s = await q(sb.from("students").insert({ ...d, school_id: S.me.school_id }).select().single());
          await q(sb.rpc("assign_class_fees", { p_class: s.class_id, p_session: S.sess, p_student: s.id }));
          if (enq) await q(sb.from("enquiries").update({ status: "admitted", student_id: s.id }).eq("id", enq.id));
          id = s.id; st = s;
        }
        // Transport fee ko fee record me sync
        if (d.transport_fee > 0) await q(sb.from("student_fees").upsert({ school_id: S.me.school_id, student_id: id, name: "Transport Fee", session: S.sess, amount: d.transport_fee }, { onConflict: "student_id,session,name" }));
        else await q(sb.from("student_fees").delete().eq("student_id", id).eq("session", S.sess).eq("name", "Transport Fee"));
      });
      if (mode === "edit") { toast("Student update ho gaya"); location.hash = "#/student/" + id; return; }
      const again = successState(el, `${e(d.name)} ka admission ho gaya. Adm No: <b>${e(d.adm_no)}</b> ${copyBtn(d.adm_no)}`, "Ek aur Admission");
      again.insertAdjacentHTML("beforebegin", `<a class="btn o-blue" href="#/student/${id}">Profile dekhein</a> <a class="btn o-purple" href="#/print/idcard/${id}">ID Card</a> `);
      again.onclick = () => route();
    };
  },
});

/* ---------- All Students ---------- */
const STUDENT_COLS = "id,adm_no,name,father,mother,class_id,section,stream,dob,gender,category,mobile,photo_url,status";
async function studentTable(el, { status = "active", title = "Student List", archive = false } = {}) {
  el.innerHTML = `<div class="card"><div class="bd row">
      <input data-s placeholder="Naam / Adm No / Mobile" style="flex:2;min-width:160px">
      <select data-c style="flex:1;min-width:120px">${classOpts("", "All Classes")}</select>
      <select data-sec style="flex:1;min-width:100px"><option value="">All Section</option>${["A", "B", "C", "D"].map((x) => `<option>${x}</option>`).join("")}</select>
      ${archive ? "" : `<select data-st style="flex:1;min-width:100px"><option value="active">Active</option><option value="">All</option><option value="left">Left</option></select>`}
      <button class="btn" data-f><i class="fa-solid fa-filter"></i> Filter</button><button class="btn ghost" data-clear><i class="fa-solid fa-xmark"></i> Clear</button>
      ${S.me.role === "school_admin" ? `<button class="btn o-green" data-csv><i class="fa-solid fa-file-excel"></i> Export</button>` : ""}</div></div>
    <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-users"></i>${title} <span class="pill" data-n>0</span></div><div class="tbl-wrap" data-list>${LOADER}</div>
    <div class="pager"><label class="row" style="font-size:13px">Show <select data-pp style="width:auto"><option>25</option><option>50</option><option>100</option></select> per page</label>
      <div class="row"><button class="btn sm ghost" data-prev aria-label="Pichla page"><i class="fa-solid fa-chevron-left"></i></button><span data-info style="font-size:13px"></span><button class="btn sm ghost" data-next aria-label="Agla page"><i class="fa-solid fa-chevron-right"></i></button></div></div></div>`;
  let pg = 0;
  const build = (sel = STUDENT_COLS, count) => {
    let qq = sb.from("students").select(sel, count ? { count: "exact" } : undefined);
    const s = $("[data-s]", el).value.trim().replace(/[%,()]/g, ""), c = $("[data-c]", el).value, sec = $("[data-sec]", el).value;
    const stv = archive ? null : $("[data-st]", el).value;
    if (archive) qq = qq.in("status", ["passed", "archived", "left"]); else if (stv) qq = qq.eq("status", stv);
    if (s) qq = qq.or(`name.ilike.%${s}%,adm_no.ilike.%${s}%,mobile.ilike.%${s}%`);
    if (c) qq = qq.eq("class_id", c); if (sec) qq = qq.eq("section", sec);
    return qq.order("name");
  };
  const load = async () => {
    const pp = +$("[data-pp]", el).value;
    const { data: rows, count, error } = await build(STUDENT_COLS, true).range(pg * pp, pg * pp + pp - 1);
    if (error) return toast(niceErr(error), "err");
    $("[data-n]", el).textContent = count;
    $("[data-info]", el).textContent = count ? `Showing ${pg * pp + 1}-${Math.min(count, pg * pp + pp)} of ${count}` : "";
    $("[data-prev]", el).disabled = pg === 0; $("[data-next]", el).disabled = (pg + 1) * pp >= count;
    $("[data-list]", el).innerHTML = rows.length ? `<table class="t"><thead><tr><th>#</th><th>Adm No</th><th>Photo</th><th>Name</th><th>Father / Mother</th><th>Class</th><th>DOB / Gender</th><th>Mobile</th><th></th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td>${pg * pp + i + 1}</td><td>${e(r.adm_no)}</td><td>${r.photo_url ? `<img class="av-sm" loading="lazy" src="${e(r.photo_url)}" alt="">` : `<span class="av-sm">${e(r.name[0])}</span>`}</td>
        <td><a href="#/student/${r.id}"><b>${e(r.name)}</b></a></td><td>${e(r.father || "-")}<br><small style="color:var(--muted)">${e(r.mother || "")}</small></td>
        <td><span class="pill">${e(className(r.class_id))}${r.section ? " " + e(r.section) : ""}</span>${r.status !== "active" ? ` <span class="pill gray">${e(r.status)}</span>` : ""}</td>
        <td>${r.dob ? fd(r.dob) : "-"}<br><small style="color:var(--muted)">${e(r.gender || "")} ${e(r.category || "")}</small></td>
        <td>${r.mobile ? `<a href="tel:${e(r.mobile)}">${e(r.mobile)}</a>` : "-"}</td>
        <td class="row"><a class="btn sm o-blue" href="#/student/${r.id}" aria-label="View"><i class="fa-solid fa-eye"></i></a>
          ${archive && S.me.role === "school_admin" ? `<button class="btn sm green" data-restore="${r.id}">Restore</button>` : ""}</td></tr>`).join("")}</tbody></table>` : empty("Koi student nahi mila", "fa-user-graduate");
  };
  $("[data-f]", el).onclick = () => { pg = 0; load(); };
  $("[data-s]", el).oninput = debounce(() => { pg = 0; load(); });
  $$("select", el).forEach((s) => (s.onchange = () => { pg = 0; load(); }));
  $("[data-clear]", el).onclick = () => { $$("input,select", el).forEach((x) => (x.value = x.options?.[0]?.value ?? "")); pg = 0; load(); };
  $("[data-prev]", el).onclick = () => { pg--; load(); }; $("[data-next]", el).onclick = () => { pg++; load(); };
  $("[data-csv]", el)?.addEventListener("click", async () => {
    const rows = await q(build("adm_no,name,father,mother,dob,gender,category,mobile,alt_mobile,aadhaar,address,section,class_id,status"));
    exportCSV("students", rows.map((r) => ({ ...r, class_id: className(r.class_id) })));
  });
  $("[data-list]", el).onclick = async (ev) => {
    const b = ev.target.closest("[data-restore]"); if (!b) return;
    if (await confirmBox("Is student ko wapas Active karein?", { ok: "Restore", danger: false })) { await q(sb.from("students").update({ status: "active" }).eq("id", b.dataset.restore)); toast("Restore ho gaya"); load(); }
  };
  load();
}
page("students", { title: "Students", sub: "All students", roles: STAFF, render: (el) => studentTable(el) });
page("passed", { title: "Passed Out Archive", sub: "Passed / left / archived students", roles: ADMIN, render: (el) => studentTable(el, { archive: true, title: "Archive" }) });

/* ---------- Student Profile ---------- */
async function feeData(sid, session = S.sess) {
  const [fees, pays] = await Promise.all([
    q(sb.from("student_fees").select("*").eq("student_id", sid).eq("session", session).order("name")),
    q(sb.from("fee_payments").select("*").eq("student_id", sid).order("created_at", { ascending: false })),
  ]);
  fees.forEach((f) => (f.paid = pays.filter((p) => p.student_fee_id === f.id).reduce((a, p) => a + +p.amount, 0)));
  const total = fees.reduce((a, f) => a + +f.amount, 0), paid = fees.reduce((a, f) => a + f.paid, 0);
  return { fees, pays, total, paid, pending: total - paid };
}
const feeBox = (fd_) => `<div class="fee-box"><div style="border-color:#bfdbfe;background:#eff6ff"><b style="color:#1d4ed8">${rs(fd_.total)}</b><small>Total Fee</small></div>
  <div style="border-color:#bbf7d0;background:#f0fdf4"><b style="color:#15803d">${rs(fd_.paid)}</b><small>Paid</small></div>
  <div style="border-color:#fecaca;background:#fef2f2"><b style="color:#b91c1c">${rs(fd_.pending)}</b><small>Pending</small></div></div>`;

page("student", {
  title: "Student Profile", menu: "students", roles: STAFF,
  async render(el, id) {
    const st = await q(sb.from("students").select("*").eq("id", id).single());
    const isAdmin = S.me.role === "school_admin";
    const [fdx, subs, att] = await Promise.all([
      isAdmin ? feeData(id) : null,
      q(sb.from("class_subjects").select("stream,subjects(name,code,theory_max,practical_max)").eq("class_id", st.class_id)),
      q(sb.from("attendance").select("status").eq("student_id", id)),
    ]);
    $("[data-sub]").textContent = st.adm_no;
    const P = att.filter((a) => a.status === "P").length;
    el.innerHTML = `<div class="card"><div class="bd row">
      <a class="btn sm o-orange" href="#/print/tc/${id}"><i class="fa-solid fa-print"></i> TC Print</a>
      <a class="btn sm o-purple" href="#/print/character/${id}"><i class="fa-solid fa-award"></i> Character Certificate</a>
      <a class="btn sm o-blue" href="#/print/idcard/${id}"><i class="fa-solid fa-id-card"></i> ID Card</a>
      <a class="btn sm o-green" href="#/print/report/${id}"><i class="fa-solid fa-chart-bar"></i> Report Card</a>
      <a class="btn sm o-blue" href="#/print/admit/${id}"><i class="fa-solid fa-file"></i> Admit Card</a>
      ${isAdmin ? `<a class="btn sm o-orange" href="#/print/feeslip/${id}"><i class="fa-solid fa-receipt"></i> Fee Slip</a>
      <a class="btn sm green" href="#/quick-fee/${id}"><i class="fa-solid fa-bolt"></i> Quick Fee Collect</a>
      <a class="btn sm ghost" href="#/admission/edit/${id}"><i class="fa-solid fa-pen"></i> Edit</a>
      <button class="btn sm o-red" data-arch><i class="fa-solid fa-box-archive"></i> ${st.status === "active" ? "Archive" : "Restore"}</button>` : ""}</div></div>
    <div class="grid g2" style="margin-top:16px">
      <div class="card"><div class="bd"><div class="prof-head">${st.photo_url ? `<img src="${e(st.photo_url)}" alt="">` : `<div class="ph"><i class="fa-solid fa-user"></i></div>`}
        <div><h2 style="font-size:22px">${e(st.name)}</h2><div class="row" style="margin:6px 0">
          <span class="pill">${e(className(st.class_id))}</span><span class="pill ${st.status === "active" ? "green" : "gray"}">${e(st.status)}</span>
          ${st.gender ? `<span class="pill gray">${e(st.gender)}</span>` : ""}${st.stream ? `<span class="pill purple">${e(st.stream)}</span>` : ""}</div></div></div>
        <dl class="kv" style="margin-top:14px"><dt>Adm No</dt><dd>${e(st.adm_no)} ${copyBtn(st.adm_no)}</dd><dt>Father</dt><dd>${e(st.father || "-")}</dd><dt>Mother</dt><dd>${e(st.mother || "-")}</dd>
          <dt>DOB</dt><dd>${fd(st.dob)}</dd><dt>Phone</dt><dd>${st.mobile ? `<a href="tel:${e(st.mobile)}">${e(st.mobile)}</a> ${copyBtn(st.mobile)}` : "-"}</dd><dt>Email</dt><dd>${e(st.email || "-")}</dd>
          <dt>Subjects</dt><dd>${subs.map((s) => e(s.subjects?.name)).join(", ") || "-"}</dd><dt>Medium</dt><dd>${e(st.medium || "-")}</dd>
          <dt>Address</dt><dd>${e(st.address || "-")} ${st.pin ? "— PIN: " + e(st.pin) : ""}</dd></dl>
        ${isAdmin ? `<form class="row" data-tr style="margin-top:14px;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:12px"><b style="color:#c2410c;width:100%"><i class="fa-solid fa-bus"></i> Transport Fee (yearly)</b>
          <input type="number" min="0" name="t" value="${st.transport_fee || 0}" style="flex:1"><button class="btn sm"><i class="fa-solid fa-floppy-disk"></i> Update</button></form>` : ""}</div></div>
      ${isAdmin ? `<div class="card"><div class="hd"><i class="fa-solid fa-coins" style="color:var(--green)"></i>Fee Summary<span class="grow"></span><a class="btn sm green" href="#/quick-fee/${id}"><i class="fa-solid fa-bolt"></i> Quick Fee Collect</a></div>
        <div class="bd">${feeBox(fdx)}<div class="tbl-wrap" style="margin-top:14px">${fdx.fees.length ? `<table class="t soft"><thead><tr><th>Fee Type</th><th>Session</th><th>Total</th><th>Paid</th></tr></thead><tbody>
          ${fdx.fees.map((f) => `<tr><td>${e(f.name)}</td><td><span class="pill">${e(f.session)}</span></td><td>${rs(f.amount)}</td><td class="money g">${rs(f.paid)}</td></tr>`).join("")}</tbody></table>`
          : empty(`Is session ki fee assign nahi hai. <br><button class="btn sm" data-assign style="margin-top:8px">Class ki fee assign karein</button>`)}</div></div></div>` : ""}
    </div>
    <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-book-open" style="color:var(--purple)"></i>Assigned Subjects (${subs.length})<span class="grow"></span>
      <a class="btn sm o-green" href="#/print/report/${id}">Report Card</a><a class="btn sm" href="#/marks">Fill Marks</a></div>
      <div class="tbl-wrap">${subs.length ? `<table class="t soft"><thead><tr><th>#</th><th>Subject</th><th>Code</th><th>Theory Max</th><th>Practical Max</th><th>Total</th></tr></thead><tbody>
      ${subs.map((s, i) => `<tr><td>${i + 1}</td><td><b>${e(s.subjects?.name)}</b></td><td>${e(s.subjects?.code || "")}</td><td>${s.subjects?.theory_max}</td><td>${s.subjects?.practical_max}</td><td><b style="color:var(--primary)">${s.subjects?.theory_max + s.subjects?.practical_max}</b></td></tr>`).join("")}</tbody></table>` : empty(`<a href="#/class-subject">Class-Subject Map</a> me subjects jodein`)}</div></div>
    ${isAdmin ? `<div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-list"></i>Fee Transactions</div><div class="tbl-wrap">${fdx.pays.length ? `<table class="t soft"><thead><tr><th>Receipt No</th><th>Fee Type</th><th>Month</th><th>Paid</th><th>Date</th><th>Mode</th><th></th></tr></thead><tbody>
      ${fdx.pays.map((p) => `<tr><td>${e(p.receipt_no)}</td><td>${e(p.fee_name)}</td><td>${e(p.month || "—")}</td><td class="money g">${rs(p.amount)}</td><td>${fd(p.paid_on)}</td><td><span class="pill gray">${e(p.mode)}</span></td>
      <td><a class="btn sm ghost" href="#/print/receipt/${p.id}" aria-label="Receipt print"><i class="fa-solid fa-print"></i></a></td></tr>`).join("")}</tbody></table>` : empty("Abhi koi payment nahi")}</div></div>` : ""}
    <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-calendar-check" style="color:var(--green)"></i>Attendance Summary</div><div class="bd">
      ${att.length ? `<div class="grid g4">${stat(att.length, "Total Days", "", "fa-calendar", "#3b82f6")}${stat(P, "Present", "", "fa-check", "#16a34a")}${stat(att.filter((a) => a.status === "A").length, "Absent", "", "fa-xmark", "#ef4444")}${stat(Math.round((P / att.length) * 100) + "%", "Attendance", "", "fa-percent", "#a855f7")}</div>` : empty("No attendance recorded yet")}</div></div>`;
    $("[data-tr]", el)?.addEventListener("submit", async (ev) => {
      ev.preventDefault(); const t = +ev.target.t.value || 0;
      await q(sb.from("students").update({ transport_fee: t }).eq("id", id));
      if (t > 0) await q(sb.from("student_fees").upsert({ school_id: S.me.school_id, student_id: id, name: "Transport Fee", session: S.sess, amount: t }, { onConflict: "student_id,session,name" }));
      else await q(sb.from("student_fees").delete().eq("student_id", id).eq("session", S.sess).eq("name", "Transport Fee"));
      toast("Transport fee update ho gayi"); route();
    });
    $("[data-assign]", el)?.addEventListener("click", async () => { const n = await q(sb.rpc("assign_class_fees", { p_class: st.class_id, p_session: S.sess, p_student: id })); toast(n + " fee assign hui"); route(); });
    $("[data-arch]", el)?.addEventListener("click", async () => {
      const to = st.status === "active" ? "archived" : "active";
      if (await confirmBox(to === "archived" ? "Is student ko archive karein? (data delete nahi hoga)" : "Student ko wapas active karein?", { ok: "Haan", danger: to === "archived" })) {
        await q(sb.from("students").update({ status: to }).eq("id", id)); toast("Ho gaya"); route();
      }
    });
  },
});

/* ---------- Promotion ---------- */
page("promotion", {
  title: "Promotion", sub: "Students ko agli class me bhejein", roles: ADMIN,
  async render(el) {
    const y = parseInt(S.sess), next = `${y + 1}-${String(y + 2).slice(2)}`;
    el.innerHTML = `<div class="card"><div class="bd f">
      <label class="s4"><span class="req">From Class</span><select data-from>${classOpts()}</select></label>
      <label class="s4"><span class="req">To Class</span><select data-to>${classOpts("", "-- Select --")}<option value="__pass">🎓 Pass Out (archive)</option></select></label>
      <label class="s4"><span>New Session</span><input data-ns value="${next}"></label>
      <label class="s12" style="flex-direction:row;align-items:center;gap:8px;text-transform:none;font-weight:500;font-size:13.5px"><input type="checkbox" data-fees checked style="width:auto"> Nayi class ki fee structure bhi assign karein</label></div></div>
      <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-users"></i>Students<span class="grow"></span><label class="row" style="font-size:13px;font-weight:500"><input type="checkbox" data-all checked style="width:auto"> Sab chunein</label></div><div data-list>${empty("Pehle From Class chunein")}</div>
      <div class="bd"><button class="btn green" data-go disabled><i class="fa-solid fa-arrow-up"></i> Promote Selected</button></div></div>`;
    let rows = [];
    $("[data-from]", el).onchange = async (ev) => {
      rows = await q(sb.from("students").select("id,adm_no,name,father").eq("class_id", ev.target.value).eq("status", "active").order("name"));
      $("[data-list]", el).innerHTML = rows.length ? `<div class="tbl-wrap"><table class="t soft"><tbody>${rows.map((r) => `<tr><td style="width:40px"><input type="checkbox" checked value="${r.id}" style="width:18px;height:18px"></td><td>${e(r.adm_no)}</td><td><b>${e(r.name)}</b></td><td>${e(r.father || "")}</td></tr>`).join("")}</tbody></table></div>` : empty();
      $("[data-go]", el).disabled = !rows.length;
    };
    $("[data-all]", el).onchange = (ev) => $$("[data-list] input", el).forEach((c) => (c.checked = ev.target.checked));
    $("[data-go]", el).onclick = async (ev) => {
      const ids = $$("[data-list] input:checked", el).map((c) => c.value), to = $("[data-to]", el).value, ns = $("[data-ns]", el).value.trim();
      if (!ids.length || !to) return toast("To Class aur students chunein", "err");
      const pass = to === "__pass";
      if (!(await confirmBox(`${ids.length} students ko ${pass ? "Pass Out" : className(to)} karein?`, { ok: "Promote", danger: false }))) return;
      await busy(ev.target, async () => {
        await q(sb.from("students").update(pass ? { status: "passed" } : { class_id: to, session: ns }).in("id", ids));
        if (!pass && $("[data-fees]", el).checked) for (const sid of ids) await q(sb.rpc("assign_class_fees", { p_class: to, p_session: ns, p_student: sid }));
      });
      toast(`${ids.length} students promote ho gaye`); route();
    };
  },
});

/* ---------- Session Report ---------- */
page("session-report", {
  title: "Session Report", sub: "Class / gender / category wise", roles: ADMIN,
  async render(el) {
    const [st, sums] = await Promise.all([
      q(sb.from("students").select("class_id,gender,category,stream").eq("status", "active")),
      q(sb.from("v_fee_summary").select("total,paid,students(class_id)").eq("session", S.sess)),
    ]);
    const rows = S.classes.map((c) => {
      const s = st.filter((x) => x.class_id === c.id), f = sums.filter((x) => x.students?.class_id === c.id);
      const tot = f.reduce((a, x) => a + +x.total, 0), paid = f.reduce((a, x) => a + +x.paid, 0);
      return { Class: c.name, Total: s.length, Boys: s.filter((x) => x.gender === "Male").length, Girls: s.filter((x) => x.gender === "Female").length,
        General: s.filter((x) => x.category === "General").length, OBC: s.filter((x) => x.category === "OBC").length, "SC/ST": s.filter((x) => ["SC", "ST"].includes(x.category)).length,
        "Fee Total": tot, Collected: paid, Pending: tot - paid, "%": tot ? Math.round((paid / tot) * 100) + "%" : "-" };
    }).filter((r) => r.Total || r["Fee Total"]);
    el.innerHTML = `<div class="card"><div class="hd"><i class="fa-solid fa-file-lines"></i>Session ${e(S.sess)}<span class="grow"></span>
      <button class="btn sm o-green" data-csv><i class="fa-solid fa-file-csv"></i> Export</button><button class="btn sm ghost" onclick="print()"><i class="fa-solid fa-print"></i> Print</button></div>
      <div class="tbl-wrap">${rows.length ? `<table class="t"><thead><tr>${Object.keys(rows[0]).map((k) => `<th>${k}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${Object.entries(r).map(([k, v]) => `<td>${["Fee Total", "Collected", "Pending"].includes(k) ? rs(v) : e(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : empty()}</div></div>`;
    $("[data-csv]", el).onclick = () => exportCSV("session-report-" + S.sess, rows);
  },
});
