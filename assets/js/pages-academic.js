/* ===================== Academics ===================== */
const GRADES = [[90, "A+"], [80, "A"], [70, "B+"], [60, "B"], [50, "C+"], [40, "C"], [33, "D"], [0, "F"]];
const grade = (pct) => GRADES.find(([m]) => pct >= m)[1];
const examOpts = async (sel = "") => (await q(sb.from("exams").select("id,name,session").eq("session", S.sess).order("name")))
  .map((x) => `<option value="${x.id}" ${x.id === sel ? "selected" : ""}>${e(x.name)}</option>`).join("");

// Result calculation (class result + report card dono yahi use karte hain)
async function computeResult(examId, classId, studentId) {
  let sq = sb.from("students").select("id,name,adm_no,father,mother,dob,photo_url,class_id,stream").eq("class_id", classId).eq("status", "active");
  const [studs, subs, marks] = await Promise.all([
    q(sq.order("name")),
    q(sb.from("class_subjects").select("subject_id,subjects(id,name,code,theory_max,practical_max)").eq("class_id", classId)),
    q(sb.from("marks").select("*").eq("exam_id", examId)),
  ]);
  const res = studs.map((s) => {
    const rows = subs.map(({ subjects: sub }) => {
      const m = marks.find((x) => x.student_id === s.id && x.subject_id === sub.id) || {};
      const max = sub.theory_max + sub.practical_max, tot = (+m.theory || 0) + (+m.practical || 0);
      return { sub, m, max, tot, g: grade(max ? (tot / max) * 100 : 0) };
    });
    const max = rows.reduce((a, r) => a + r.max, 0), tot = rows.reduce((a, r) => a + r.tot, 0), pct = max ? (tot / max) * 100 : 0;
    const fail = rows.some((r) => r.max && (r.tot / r.max) * 100 < 33);
    return { s, rows, max, tot, pct, g: grade(pct), result: fail ? "FAIL" : "PASS", div: fail ? "" : pct >= 60 ? "First Division" : pct >= 45 ? "Second Division" : "Third Division" };
  });
  [...res].sort((a, b) => b.tot - a.tot).forEach((r, i) => (r.rank = i + 1));
  return studentId ? res.find((r) => r.s.id === studentId) : res;
}

/* ---------- Attendance ---------- */
page("attendance", {
  title: "Daily Attendance", sub: "Mark class attendance", roles: STAFF,
  async render(el) {
    el.innerHTML = `<div class="card"><div class="bd row"><label class="f" style="flex:1;min-width:150px"><span class="s12" style="font-size:11.5px;font-weight:700;color:var(--muted)">CLASS</span><select data-c class="s12">${classOpts()}</select></label>
      <label class="f" style="flex:1;min-width:150px"><span class="s12" style="font-size:11.5px;font-weight:700;color:var(--muted)">DATE</span><input type="date" data-d value="${today()}" max="${today()}" class="s12"></label>
      <button class="btn teal" data-load style="align-self:flex-end"><i class="fa-solid fa-filter"></i> Load Students</button><a class="btn ghost" href="#/attendance-report" style="align-self:flex-end"><i class="fa-solid fa-chart-line"></i> Report</a></div></div>
      <div data-body style="margin-top:16px"></div>`;
    $("[data-load]", el).onclick = async () => {
      const c = $("[data-c]", el).value, d = $("[data-d]", el).value;
      if (!c || !d) return toast("Class aur date chunein", "err");
      const [studs, done] = await Promise.all([
        q(sb.from("students").select("id,adm_no,name").eq("class_id", c).eq("status", "active").order("name")),
        q(sb.from("attendance").select("student_id,status").eq("class_id", c).eq("date", d)),
      ]);
      const was = Object.fromEntries(done.map((a) => [a.student_id, a.status]));
      $("[data-body]", el).innerHTML = `<div class="card"><div class="hd"><i class="fa-solid fa-calendar-check" style="color:var(--teal)"></i>${e(className(c))} — ${fd(d)} <small style="color:var(--muted);font-weight:400">(${studs.length} students)</small>
        <span class="grow"></span>${done.length ? `<span class="pill orange">Pehle se marked</span>` : ""}<button class="btn sm green" data-all="P"><i class="fa-solid fa-check"></i> All Present</button><button class="btn sm red" data-all="A"><i class="fa-solid fa-xmark"></i> All Absent</button></div>
        ${studs.length ? `<form data-att><div class="tbl-wrap"><table class="t soft att"><thead><tr><th>#</th><th>Adm No</th><th>Name</th><th>Present</th><th>Absent</th><th>Leave</th></tr></thead><tbody>
        ${studs.map((s, i) => `<tr><td>${i + 1}</td><td>${e(s.adm_no)}</td><td><b>${e(s.name)}</b></td>${["P", "A", "L"].map((v) => `<td><input type="radio" name="${s.id}" value="${v}" aria-label="${v}" ${(was[s.id] || "P") === v ? "checked" : ""}></td>`).join("")}</tr>`).join("")}
        </tbody></table></div><div class="bd"><button class="btn teal"><i class="fa-solid fa-floppy-disk"></i> Save Attendance</button></div></form>` : `<div class="bd">${empty("Is class me koi active student nahi")}</div>`}</div>`;
      $$("[data-all]", el).forEach((b) => (b.onclick = () => $$(`input[value=${b.dataset.all}]`, el).forEach((r) => (r.checked = true))));
      const f = $("[data-att]", el);
      f && (f.onsubmit = async (ev) => {
        ev.preventDefault();
        const rows = studs.map((s) => ({ school_id: S.me.school_id, student_id: s.id, class_id: c, date: d, status: f[s.id].value }));
        await busy($("button", f), () => q(sb.from("attendance").upsert(rows, { onConflict: "student_id,date" })));
        toast(`Attendance save ho gayi (${rows.filter((r) => r.status === "P").length} present)`);
      });
    };
  },
});

page("attendance-report", {
  title: "Attendance Report", sub: "Monthly summary by class", roles: STAFF,
  async render(el) {
    el.innerHTML = `<div class="card"><div class="bd row"><select data-c style="flex:1">${classOpts()}</select><input type="month" data-m value="${today().slice(0, 7)}" style="flex:1">
      <button class="btn" data-go>Show</button><button class="btn o-green" data-csv><i class="fa-solid fa-file-excel"></i> Export Excel</button></div></div><div class="card" style="margin-top:16px"><div class="tbl-wrap" data-list>${empty("Class aur month chunein")}</div></div>`;
    let out = [];
    $("[data-go]", el).onclick = async () => {
      const c = $("[data-c]", el).value, m = $("[data-m]", el).value; if (!c) return toast("Class chunein", "err");
      const [y, mo] = m.split("-").map(Number), days = new Date(y, mo, 0).getDate();
      const [studs, att] = await Promise.all([
        q(sb.from("students").select("id,adm_no,name").eq("class_id", c).eq("status", "active").order("name")),
        q(sb.from("attendance").select("student_id,date,status").eq("class_id", c).gte("date", m + "-01").lte("date", `${m}-${days}`)),
      ]);
      const mark = {}; att.forEach((a) => (mark[a.student_id + a.date.slice(8)] = a.status));
      const col = { P: "#16a34a", A: "#dc2626", L: "#f59e0b" };
      out = studs.map((s) => { const v = att.filter((a) => a.student_id === s.id); const P = v.filter((a) => a.status === "P").length;
        return { adm_no: s.adm_no, name: s.name, present: P, absent: v.filter((a) => a.status === "A").length, leave: v.filter((a) => a.status === "L").length, percent: v.length ? Math.round((P / v.length) * 100) + "%" : "-" }; });
      $("[data-list]", el).innerHTML = studs.length ? `<table class="t soft" style="font-size:12px"><thead><tr><th>Name</th>${Array.from({ length: days }, (_, i) => `<th style="padding:6px 4px">${i + 1}</th>`).join("")}<th>P</th><th>A</th><th>%</th></tr></thead><tbody>
        ${studs.map((s, i) => `<tr><td style="white-space:nowrap"><b>${e(s.name)}</b></td>${Array.from({ length: days }, (_, d) => { const v = mark[s.id + String(d + 1).padStart(2, "0")]; return `<td style="padding:4px;text-align:center;color:${col[v] || "#ccc"};font-weight:700">${v || "·"}</td>`; }).join("")}
        <td>${out[i].present}</td><td>${out[i].absent}</td><td><b>${out[i].percent}</b></td></tr>`).join("")}</tbody></table>` : empty();
    };
    $("[data-csv]", el).onclick = () => exportCSV("attendance-" + $("[data-m]", el).value, out);
  },
});

/* ---------- Simple CRUD pages ---------- */
page("classes", { title: "Classes / Batches / Courses", sub: "School: Class 10 · Coaching: NEET Batch A · College: BCA 1st Year", roles: ADMIN, render: (el) => crud(el, {
  table: "classes", title: "List", addLabel: "Add Class / Batch / Course", order: "sort", asc: true,
  fields: [{ k: "name", label: "Naam", req: true, attr: `placeholder="${{ coaching: "e.g. NEET Batch A", college: "e.g. BCA 1st Year" }[S.school.type] || "e.g. Class 10"}"` }, { k: "sort", label: "Order (1,2,3…)", type: "number", def: S.classes.length + 1 }],
  cols: [["Class", (r) => `<b>${e(r.name)}</b>`], ["Order", (r) => r.sort]],
  afterSave: () => classes(true), onLoad: () => classes(true),
  extra: () => "",
}).then((c) => {
  if (!S.classes.length && (S.school.type || "school") === "school") el.insertAdjacentHTML("afterbegin", `<div class="card" style="margin-bottom:16px"><div class="bd row">Ek click me saari classes banayein:
    <button class="btn green" data-seed><i class="fa-solid fa-wand-magic-sparkles"></i> Nursery se Class 12 tak</button></div></div>`);
  $("[data-seed]", el)?.addEventListener("click", async (ev) => {
    const names = ["Nursery", "LKG", "UKG", ...Array.from({ length: 12 }, (_, i) => "Class " + (i + 1))];
    await busy(ev.target, () => q(sb.from("classes").insert(names.map((n, i) => ({ name: n, sort: i + 1, school_id: S.me.school_id })))));
    await classes(true); toast("15 classes ban gayi"); route();
  });
}) });

page("subjects", { title: "Subjects", roles: ADMIN, render: (el) => crud(el, {
  table: "subjects", title: "Subject List", addLabel: "Add Subject", order: "name", asc: true,
  fields: [{ k: "name", label: "Subject Name", req: true }, { k: "code", label: "Code", span: "" }, { k: "theory_max", label: "Theory Max", type: "number", def: 100, span: "" },
    { k: "practical_max", label: "Practical Max", type: "number", def: 0, span: "" }],
  cols: [["Subject", (r) => `<b>${e(r.name)}</b>`], ["Code", (r) => e(r.code || "")], ["Theory", (r) => r.theory_max], ["Practical", (r) => r.practical_max], ["Total", (r) => `<b>${r.theory_max + r.practical_max}</b>`]],
}) });

page("exams", { title: "Exams", sub: "Har session ke exams", roles: ADMIN, render: (el) => crud(el, {
  table: "exams", title: "Exam List", addLabel: "Add Exam", order: "session",
  fields: [{ k: "name", label: "Exam Name", req: true, attr: 'placeholder="e.g. Half Yearly Exam" list="exnames"' }, { k: "session", label: "Session", def: S.sess, req: true }],
  cols: [["Exam", (r) => `<b>${e(r.name)}</b>`], ["Session", (r) => `<span class="pill">${e(r.session)}</span>`]],
  extra: (r) => `<a class="btn sm o-green" href="#/class-result/${r.id}">Result</a>`,
}).then(() => el.insertAdjacentHTML("beforeend", `<datalist id="exnames">${["Unit Test 1", "Quarterly Exam", "Half Yearly Exam", "Unit Test 2", "Annual Exam"].map((x) => `<option>${x}</option>`).join("")}</datalist>`)) });

page("exam-schedule", {
  title: "Exam Schedule", async render(el) {
    const [exams, subs] = await Promise.all([q(sb.from("exams").select("id,name").eq("session", S.sess)), q(sb.from("subjects").select("id,name").order("name"))]);
    const exName = (id) => exams.find((x) => x.id === id)?.name || "-", subName = (id) => subs.find((x) => x.id === id)?.name || "-";
    if (S.me.role !== "school_admin") {
      let qq = sb.from("exam_schedule").select("*").order("exam_date");
      if (["student", "parent"].includes(S.me.role)) qq = qq.eq("class_id", S.student?.class_id);
      const rows = await q(qq);
      el.innerHTML = `<div class="card"><div class="tbl-wrap">${rows.length ? `<table class="t"><thead><tr><th>Date</th><th>Exam</th><th>Class</th><th>Subject</th><th>Time</th></tr></thead><tbody>${rows.map((r) =>
        `<tr><td><b>${fd(r.exam_date)}</b></td><td>${e(exName(r.exam_id))}</td><td>${e(className(r.class_id))}</td><td>${e(subName(r.subject_id))}</td><td>${e(r.start_time || "")} – ${e(r.end_time || "")}</td></tr>`).join("")}</tbody></table>` : empty("Abhi koi exam schedule nahi")}</div></div>`;
      return;
    }
    crud(el, {
      table: "exam_schedule", title: "Schedule", addLabel: "Add Paper", order: "exam_date", asc: true,
      fields: [{ k: "exam_id", label: "Exam", type: "select", req: true, opts: exams.map((x) => [x.id, x.name]) }, { k: "class_id", label: "Class", type: "select", req: true, opts: (v) => classOpts(v), span: "" },
        { k: "subject_id", label: "Subject", type: "select", req: true, opts: subs.map((x) => [x.id, x.name]), span: "" }, { k: "exam_date", label: "Date", type: "date", req: true, span: "s4" },
        { k: "start_time", label: "Start", type: "time", span: "s4" }, { k: "end_time", label: "End", type: "time", span: "s4" }],
      cols: [["Date", (r) => `<b>${fd(r.exam_date)}</b>`], ["Exam", (r) => e(exName(r.exam_id))], ["Class", (r) => e(className(r.class_id))], ["Subject", (r) => e(subName(r.subject_id))], ["Time", (r) => `${e(r.start_time || "")}–${e(r.end_time || "")}`]],
    });
  },
});

page("class-subject", {
  title: "Class-Subject Map", sub: "Har class ke subjects chunein", roles: ADMIN,
  async render(el) {
    const subs = await q(sb.from("subjects").select("*").order("name"));
    if (!subs.length) { el.innerHTML = empty(`Pehle <a href="#/subjects">Subjects</a> banayein`); return; }
    el.innerHTML = `<div class="card"><div class="bd row"><select data-c style="max-width:280px">${classOpts()}</select></div><div class="bd" data-list></div></div>`;
    $("[data-c]", el).onchange = async (ev) => {
      const c = ev.target.value; if (!c) return;
      const have = (await q(sb.from("class_subjects").select("subject_id,stream").eq("class_id", c))).map((x) => x.subject_id);
      $("[data-list]", el).innerHTML = `<form><div class="grid g3">${subs.map((s) => `<label class="card" style="padding:12px;display:flex;gap:10px;align-items:center;cursor:pointer">
        <input type="checkbox" name="s" value="${s.id}" ${have.includes(s.id) ? "checked" : ""} style="width:18px;height:18px"><span><b>${e(s.name)}</b><br><small style="color:var(--muted)">${s.theory_max}+${s.practical_max}</small></span></label>`).join("")}</div>
        <button class="btn" style="margin-top:14px"><i class="fa-solid fa-floppy-disk"></i> Save</button></form>`;
      $("[data-list] form", el).onsubmit = async (ev2) => {
        ev2.preventDefault();
        const ids = $$("input:checked", ev2.target).map((x) => x.value);
        await busy($("button", ev2.target), async () => {
          await q(sb.from("class_subjects").delete().eq("class_id", c).not("subject_id", "in", `(${ids.join(",") || "00000000-0000-0000-0000-000000000000"})`));
          if (ids.length) await q(sb.from("class_subjects").upsert(ids.map((id) => ({ class_id: c, subject_id: id, school_id: S.me.school_id })), { onConflict: "class_id,subject_id", ignoreDuplicates: true }));
        });
        toast(`${className(c)}: ${ids.length} subjects save`);
      };
    };
  },
});

/* ---------- Marks Entry ---------- */
page("marks", {
  title: "Marks Entry", sub: "Exam + class + subject chunein", roles: STAFF,
  async render(el) {
    const eo = await examOpts();
    if (!eo) { el.innerHTML = empty(`Is session (${S.sess}) ka koi exam nahi. ${S.me.role === "school_admin" ? `<a href="#/exams">Exam banayein</a>` : ""}`); return; }
    el.innerHTML = `<div class="card"><div class="bd row"><select data-e style="flex:1">${eo}</select><select data-c style="flex:1">${classOpts()}</select><select data-s style="flex:1"><option value="">Subject</option></select>
      <button class="btn" data-go>Load</button></div></div><div data-body style="margin-top:16px"></div>`;
    let subs = [];
    $("[data-c]", el).onchange = async (ev) => {
      subs = (await q(sb.from("class_subjects").select("subjects(*)").eq("class_id", ev.target.value))).map((x) => x.subjects);
      $("[data-s]", el).innerHTML = subs.length ? subs.map((s) => `<option value="${s.id}">${e(s.name)}</option>`).join("") : `<option value="">Class-Subject Map me subject jodein</option>`;
    };
    $("[data-go]", el).onclick = async () => {
      const ex = $("[data-e]", el).value, c = $("[data-c]", el).value, sid = $("[data-s]", el).value, sub = subs.find((s) => s.id === sid);
      if (!ex || !c || !sub) return toast("Exam, class aur subject chunein", "err");
      const [studs, mk] = await Promise.all([q(sb.from("students").select("id,adm_no,name").eq("class_id", c).eq("status", "active").order("name")), q(sb.from("marks").select("*").eq("exam_id", ex).eq("subject_id", sid))]);
      const m = Object.fromEntries(mk.map((x) => [x.student_id, x]));
      $("[data-body]", el).innerHTML = `<div class="card"><div class="hd"><i class="fa-solid fa-pen"></i>${e(sub.name)} — ${e(className(c))}<span class="grow"></span><small style="font-weight:400">Theory max ${sub.theory_max} · Practical max ${sub.practical_max}</small></div>
        <form novalidate><div class="tbl-wrap"><table class="t soft"><thead><tr><th>#</th><th>Adm No</th><th>Name</th><th>Theory</th>${sub.practical_max ? "<th>Practical</th>" : ""}</tr></thead><tbody>
        ${studs.map((s, i) => `<tr><td>${i + 1}</td><td>${e(s.adm_no)}</td><td><b>${e(s.name)}</b></td><td><input type="number" step="0.5" min="0" max="${sub.theory_max}" name="t_${s.id}" value="${m[s.id]?.theory ?? ""}" style="max-width:100px"></td>
        ${sub.practical_max ? `<td><input type="number" step="0.5" min="0" max="${sub.practical_max}" name="p_${s.id}" value="${m[s.id]?.practical ?? ""}" style="max-width:100px"></td>` : ""}</tr>`).join("")}</tbody></table></div>
        <div class="bd"><button class="btn"><i class="fa-solid fa-floppy-disk"></i> Save Marks</button></div></form></div>`;
      const f = $("[data-body] form", el);
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        const bad = $$("input", f).find((i) => i.value !== "" && (+i.value < 0 || +i.value > +i.max));
        if (bad) { bad.classList.add("invalid"); bad.focus(); return toast(`Marks 0 se ${bad.max} ke beech hone chahiye`, "err"); }
        const rows = studs.filter((s) => f["t_" + s.id].value !== "" || f["p_" + s.id]?.value).map((s) => ({
          school_id: S.me.school_id, exam_id: ex, student_id: s.id, subject_id: sid, theory: f["t_" + s.id].value === "" ? null : +f["t_" + s.id].value, practical: f["p_" + s.id]?.value ? +f["p_" + s.id].value : null }));
        await busy($("button", f), () => q(sb.from("marks").upsert(rows, { onConflict: "exam_id,student_id,subject_id" })));
        toast(rows.length + " students ke marks save");
      };
    };
  },
});

/* ---------- Class Result ---------- */
page("class-result", {
  title: "Class Result", roles: STAFF,
  async render(el, examId) {
    const eo = await examOpts(examId);
    el.innerHTML = `<div class="card"><div class="bd row"><select data-e style="flex:1">${eo || `<option value="">Koi exam nahi</option>`}</select><select data-c style="flex:1">${classOpts()}</select><button class="btn" data-go>Show Result</button>
      <button class="btn ghost" onclick="print()"><i class="fa-solid fa-print"></i></button></div></div><div class="card" style="margin-top:16px"><div class="tbl-wrap" data-list>${empty("Exam aur class chunein")}</div></div>`;
    $("[data-go]", el).onclick = async () => {
      const ex = $("[data-e]", el).value, c = $("[data-c]", el).value; if (!ex || !c) return toast("Exam aur class chunein", "err");
      const res = (await computeResult(ex, c)).sort((a, b) => a.rank - b.rank);
      $("[data-list]", el).innerHTML = res.length ? `<table class="t"><thead><tr><th>Rank</th><th>Name</th>${res[0].rows.map((r) => `<th>${e(r.sub.code || r.sub.name)}</th>`).join("")}<th>Total</th><th>%</th><th>Grade</th><th>Result</th><th></th></tr></thead><tbody>
        ${res.map((r) => `<tr><td><b>#${r.rank}</b></td><td><b>${e(r.s.name)}</b><br><small style="color:var(--muted)">${e(r.s.adm_no)}</small></td>${r.rows.map((x) => `<td>${x.tot}</td>`).join("")}
        <td><b>${r.tot}/${r.max}</b></td><td>${r.pct.toFixed(1)}</td><td><span class="pill">${r.g}</span></td><td><span class="pill ${r.result === "PASS" ? "green" : "red"}">${r.result}</span></td>
        <td><a class="btn sm o-green" href="#/print/report/${r.s.id}/${ex}" aria-label="Report card"><i class="fa-solid fa-print"></i></a></td></tr>`).join("")}</tbody></table>` : empty();
    };
    if (examId) $("[data-c]", el).focus();
  },
});
