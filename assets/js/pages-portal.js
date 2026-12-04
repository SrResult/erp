/* ===================== Student / Parent portal ===================== */
const MEMBER = ["student", "parent"];
const noStudent = (el) => (el.innerHTML = empty("Aapka account kisi student se linked nahi hai. School office se sampark karein."));

page("my-dash", {
  title: "My Dashboard", roles: MEMBER,
  async render(el) {
    const s = S.student; if (!s) return noStudent(el);
    const [d, att, notices] = await Promise.all([feeData(s.id), q(sb.from("attendance").select("status").eq("student_id", s.id)), q(sb.from("notices").select("*").order("date", { ascending: false }).limit(5))]);
    const P = att.filter((a) => a.status === "P").length;
    el.innerHTML = `<div class="grid g2"><div class="card"><div class="bd"><div class="prof-head">${s.photo_url ? `<img src="${e(s.photo_url)}" alt="">` : `<div class="ph"><i class="fa-solid fa-user"></i></div>`}
      <div><h2 style="font-size:21px">${e(s.name)}</h2><div class="row" style="margin:6px 0"><span class="pill">${e(className(s.class_id))}</span><span class="pill green">${e(s.adm_no)}</span></div>
      <small style="color:var(--muted)">S/o ${e(s.father || "-")}</small></div></div>
      <dl class="kv" style="margin-top:14px"><dt>DOB</dt><dd>${fd(s.dob)}</dd><dt>Mobile</dt><dd>${e(s.mobile || "-")}</dd><dt>Address</dt><dd>${e(s.address || "-")}</dd></dl></div></div>
      <div class="card"><div class="hd"><i class="fa-solid fa-coins" style="color:var(--green)"></i>Fee Summary (${e(S.sess)})<span class="grow"></span><a href="#/my-fees" style="font-size:13px">Details</a></div><div class="bd">${feeBox(d)}</div></div></div>
      <div class="grid g4" style="margin-top:16px">${stat(att.length, "Total Days", "", "fa-calendar", "#3b82f6")}${stat(P, "Present", "", "fa-check", "#16a34a")}${stat(att.length - P, "Absent / Leave", "", "fa-xmark", "#ef4444")}
        ${stat((att.length ? Math.round((P / att.length) * 100) : 0) + "%", "Attendance", "", "fa-percent", "#a855f7")}</div>
      <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-bell" style="color:var(--orange)"></i>Notices</div><div class="bd">
        ${notices.map((n) => `<p style="margin:0 0 12px"><b>• ${e(n.title)}</b><br><small style="color:var(--muted)">${e(n.body || "")} · ${fd(n.date)}</small></p>`).join("") || empty("Koi notice nahi")}</div></div>`;
  },
});

page("my-fees", {
  title: "My Fees", roles: MEMBER,
  async render(el) {
    const s = S.student; if (!s) return noStudent(el);
    const d = await feeData(s.id);
    el.innerHTML = `<div class="card"><div class="bd">${feeBox(d)}</div></div>
      <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-list"></i>Fee Breakdown</div><div class="tbl-wrap">${d.fees.length ? `<table class="t soft"><thead><tr><th>Fee</th><th>Total</th><th>Paid</th><th>Due</th></tr></thead><tbody>
        ${d.fees.map((f) => `<tr><td><b>${e(f.name)}</b></td><td>${rs(f.amount)}</td><td class="money g">${rs(f.paid)}</td><td class="money r">${rs(f.amount - f.paid)}</td></tr>`).join("")}</tbody></table>` : empty()}</div></div>
      <div class="card" style="margin-top:16px"><div class="hd"><i class="fa-solid fa-receipt"></i>Payments</div><div class="tbl-wrap">${d.pays.length ? `<table class="t soft"><thead><tr><th>Receipt</th><th>Date</th><th>Fee</th><th>Amount</th><th>Mode</th></tr></thead><tbody>
        ${d.pays.map((p) => `<tr><td>${e(p.receipt_no)}</td><td>${fd(p.paid_on)}</td><td>${e(p.fee_name)}</td><td class="money g">${rs(p.amount)}</td><td>${e(p.mode)}</td></tr>`).join("")}</tbody></table>` : empty("Abhi koi payment nahi")}</div></div>`;
  },
});

page("my-result", { title: "My Result", roles: MEMBER, async render(el, examId) { if (!S.student) return noStudent(el); await DOCS.report(el, S.student.id, examId);
  $$("select.no-print", el).forEach((s) => (s.onchange = () => (location.hash = "#/my-result/" + s.value))); } });
page("my-idcard", { title: "ID Card", roles: MEMBER, async render(el) { if (!S.student) return noStudent(el); await DOCS.idcard(el, S.student.id); } });

page("my-attendance", {
  title: "My Attendance", roles: MEMBER,
  async render(el) {
    if (!S.student) return noStudent(el);
    const att = await q(sb.from("attendance").select("date,status").eq("student_id", S.student.id).order("date", { ascending: false }).limit(400));
    const label = { P: ["Present", "green"], A: ["Absent", "red"], L: ["Leave", "orange"] };
    el.innerHTML = `<div class="card"><div class="tbl-wrap">${att.length ? `<table class="t soft"><thead><tr><th>Date</th><th>Day</th><th>Status</th></tr></thead><tbody>${att.map((a) =>
      `<tr><td>${fd(a.date)}</td><td>${new Date(a.date).toLocaleDateString("hi-IN", { weekday: "long" })}</td><td><span class="pill ${label[a.status][1]}">${label[a.status][0]}</span></td></tr>`).join("")}</tbody></table>` : empty("Abhi attendance nahi lagi")}</div></div>`;
  },
});
