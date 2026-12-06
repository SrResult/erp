/* ===================== Print documents ===================== */
const COLOURS = [["#7b1530", "#d4a017"], ["#1e3a8a", "#d4a017"], ["#166534", "#d4a017"], ["#5b21b6", "#f59e0b"], ["#0f766e", "#eab308"], ["#1f2937", "#d4a017"]];
const qrSvg = (text) => { try { const x = qrcode(0, "M"); x.addData(text); x.make(); return x.createSvgTag({ cellSize: 3, margin: 0, scalable: true }); } catch { return ""; } };
const logoHtml = () => (S.school.logo_url ? `<img src="${e(S.school.logo_url)}" alt="">` : e((S.school.name || "S")[0]));

function docShell(el, inner, { colours = true, back = "" } = {}) {
  let ci = 0; try { ci = +localStorage.getItem("printColour") || 0; } catch {}
  el.innerHTML = `<div class="doc-tools no-print"><button class="btn dark" onclick="print()"><i class="fa-solid fa-print"></i> Print</button>
    <button class="btn ghost" onclick="history.back()"><i class="fa-solid fa-arrow-left"></i> Back</button>${back}
    ${colours ? `<div class="colours">Colour: ${COLOURS.map(([a, b], i) => `<button data-ci="${i}" style="--a:${a};--b:${b}" class="${i === ci ? "on" : ""}" aria-label="Colour ${i + 1}"></button>`).join("")}</div>` : ""}</div>
    <div class="doc-area"><div class="doc" style="--pc1:${COLOURS[ci][0]};--pc2:${COLOURS[ci][1]}">${inner}</div></div>`;
  $$("[data-ci]", el).forEach((b) => (b.onclick = () => {
    const [a, c] = COLOURS[b.dataset.ci]; $(".doc", el).style.setProperty("--pc1", a); $(".doc", el).style.setProperty("--pc2", c);
    $$("[data-ci]", el).forEach((x) => x.classList.toggle("on", x === b)); try { localStorage.setItem("printColour", b.dataset.ci); } catch {}
  }));
}
const schoolHead = (title, sub = "") => `<div class="rc-head"><div class="lg">${logoHtml()}</div><div><h2>${e(S.school.name)}</h2>${S.school.tagline ? `<p>${e(S.school.tagline)}</p>` : ""}
  <p>${e(S.school.address || "")}</p><p>${S.school.phone ? "Phone: " + e(S.school.phone) : ""} ${S.school.email ? " | Email: " + e(S.school.email) : ""}</p></div></div>
  <div class="rc-band"><b>${title}</b>${sub}</div>`;
const corners = `<i class="corner c1"></i><i class="corner c2"></i><i class="corner c3"></i><i class="corner c4"></i>`;
const getStudent = (id) => q(sb.from("students").select("*").eq("id", id).single());

const DOCS = {
  async idcard(el, id) {
    const s = await getStudent(id);
    docShell(el, `<div class="idc-wrap">
      <div class="idc"><div class="top"><div class="sch"><div class="lg">${logoHtml()}</div><div><b>${e(S.school.name)}</b><small>${e(S.school.address || "")}</small></div></div></div>
        <div class="photo">${s.photo_url ? `<img src="${e(s.photo_url)}" alt="">` : `<i class="fa-solid fa-user"></i>`}</div>
        <h3>${e(s.name)}</h3><span class="cls">${e(className(s.class_id))}${s.stream ? " • " + e(s.stream) : ""}${s.section ? " • " + e(s.section) : ""}</span>
        <dl><dt>Adm No</dt><dd>:</dd><dd>${e(s.adm_no)}</dd><dt>Father</dt><dd>:</dd><dd>${e(s.father || "-")}</dd><dt>D.O.B.</dt><dd>:</dd><dd>${fd(s.dob)}</dd>
          <dt>Mobile</dt><dd>:</dd><dd>${e(s.mobile || "-")}</dd>${s.blood_group ? `<dt>Blood</dt><dd>:</dd><dd>${e(s.blood_group)}</dd>` : ""}<dt>Address</dt><dd>:</dd><dd>${e((s.address || "-").slice(0, 60))}</dd></dl>
        <div class="foot"><div class="sess"><small>SESSION</small>${e(S.sess)}</div><div class="sign">Principal</div></div></div>
      <div class="idc"><div class="back-h"><b>${e(S.school.name)}</b><small>STUDENT IDENTITY CARD</small></div>
        <div class="bb"><dl style="margin:0;grid-template-columns:80px 1fr"><dt>Mother</dt><dd>${e(s.mother || "-")}</dd><dt>Address</dt><dd>${e(s.address || "-")} ${s.pin ? "– " + e(s.pin) : ""}</dd></dl>
          <div class="emer"><small>EMERGENCY CONTACT</small><br><b>${e(s.father || "")} — ${e(s.alt_mobile || s.mobile || "-")}</b></div>
          <div class="qr"><div>${qrSvg(`${S.school.name}|${s.adm_no}|${s.name}|${S.sess}`)}</div><div><small style="color:var(--pc1);font-weight:700;letter-spacing:1px">SCAN TO VERIFY</small><br><b style="font-family:monospace;font-size:15px">${e(s.adm_no)}</b><br><small>Valid for session</small><br><b>${e(S.sess)}</b></div></div>
          <div class="ret"><small style="color:var(--pc1);font-weight:700;letter-spacing:1px">IF FOUND, PLEASE RETURN TO</small><br><b>${e(S.school.name)}</b><br>${e(S.school.address || "")}<br>${S.school.phone ? "Ph: " + e(S.school.phone) : ""}<br>${e(S.school.email || "")}</div>
          <p class="note"><b>Note:</b> This card must be carried daily and shown on demand. It is not transferable. Loss of the card must be reported to the ${instWord()} office at once.</p></div>
        <div class="back-f">THIS CARD IS THE PROPERTY OF THE ${instWord().toUpperCase()}</div></div></div>`, { back: S.me.role === "school_admin" ? `<a class="btn ghost" href="#/student/${id}">← Back to Profile</a>` : "" });
  },

  async report(el, id, examId) {
    const s = await getStudent(id);
    const exams = await q(sb.from("exams").select("id,name").eq("session", S.sess));
    if (!examId) examId = exams[0]?.id;
    if (!examId) { el.innerHTML = empty("Is session ka koi exam nahi"); return; }
    const r = await computeResult(examId, s.class_id, id), ex = exams.find((x) => x.id === examId);
    const att = await q(sb.from("attendance").select("status").eq("student_id", id));
    const P = att.filter((a) => a.status === "P").length;
    docShell(el, `<div class="paper rc">${corners}${schoolHead("REPORT CARD", `<div>${e(ex?.name || "")} • Session ${e(S.sess)}</div>`)}
      <div class="rc-info"><dl><dt>Student Name</dt><dd style="grid-column:span 3">${e(s.name)}</dd><dt>Admission No</dt><dd>${e(s.adm_no)}</dd><dt>Class</dt><dd>${e(className(s.class_id))}${s.stream ? " — " + e(s.stream) : ""}</dd>
        <dt>Father's Name</dt><dd>${e(s.father || "-")}</dd><dt>Mother's Name</dt><dd>${e(s.mother || "-")}</dd><dt>Date of Birth</dt><dd>${fd(s.dob)}</dd><dt>Session</dt><dd>${e(S.sess)}</dd></dl>
        <div class="ph">${s.photo_url ? `<img src="${e(s.photo_url)}" alt="">` : "Photo"}</div></div>
      <div class="sec-t">STATEMENT OF MARKS</div>
      <table class="mk"><thead><tr><th>#</th><th>SUBJECT</th><th>THEORY</th><th>PRACTICAL</th><th>MAX</th><th>TOTAL</th><th>GRADE</th></tr></thead><tbody>
        ${r.rows.map((x, i) => `<tr><td>${i + 1}</td><td>${e(x.sub.name)}</td><td>${x.m.theory ?? "—"} <small>/ ${x.sub.theory_max}</small></td><td>${x.sub.practical_max ? `${x.m.practical ?? "—"} <small>/ ${x.sub.practical_max}</small>` : "—"}</td><td>${x.max}</td><td><b>${x.tot}</b></td><td>${x.g}</td></tr>`).join("")}</tbody>
        <tfoot><tr><td colspan="4" style="text-align:left">Grand Total</td><td>${r.max}</td><td>${r.tot}</td><td>${r.g}</td></tr></tfoot></table>
      <div class="rc-sum"><div><b>${r.tot} / ${r.max}</b><small>TOTAL MARKS</small></div><div><b>${r.pct.toFixed(1)}%</b><small>PERCENTAGE</small></div><div><b>${r.g}</b><small>OVERALL GRADE</small></div>
        <div><b>${["student", "parent"].includes(S.me.role) ? "—" : "#" + r.rank}</b><small>CLASS RANK</small></div><div class="res"><b>${r.result}</b><small>${r.div.toUpperCase()}</small></div></div>
      <div class="grid g2" style="gap:12px;font-size:13px"><div style="border:1px solid #ddd;padding:10px"><b style="letter-spacing:1px">ATTENDANCE</b><br>Total Days: <b>${att.length}</b> · Present: <b>${P}</b> · Absent: <b>${att.length - P}</b> · ${att.length ? Math.round((P / att.length) * 100) : 0}%</div>
        <div style="border:1px solid #ddd;padding:10px"><b style="letter-spacing:1px">GRADE SCALE</b><br>${GRADES.map(([m, g], i) => `${g} (${m}${i ? "-" + (GRADES[i - 1][0] - 1) : "-100"})`).join(" · ")}</div></div>
      <div class="sec-t">CLASS TEACHER'S REMARKS</div><div style="height:40px;border-bottom:1px dotted #999"></div>
      <div class="signs"><div>CLASS TEACHER</div><div>EXAM CONTROLLER</div><div>PRINCIPAL</div></div>
      <p style="font-size:11px;color:#777;display:flex;justify-content:space-between;margin-top:20px"><span>${e(S.school.name)} | ${e(S.sess)} | Computer generated report card</span><span>Date of issue: ${fd(today())}</span></p></div>`,
      { back: `<select class="no-print" style="width:auto" onchange="location.hash='#/print/report/${id}/'+this.value">${exams.map((x) => `<option value="${x.id}" ${x.id === examId ? "selected" : ""}>${e(x.name)}</option>`).join("")}</select>` });
  },

  async form(el, enqId) {
    const r = await q(sb.from("enquiries").select("*").eq("id", enqId).single());
    const L = (l, v = "", w = "") => `<div class="${w}"><span>${l}:</span><span>${e(v)}</span></div>`;
    docShell(el, `<div class="paper" style="border:2px solid var(--pc1)">${schoolHead("ADMISSION FORM")}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><b style="border:2px solid var(--pc1);border-radius:8px;padding:6px 14px">Form No: ${e(r.form_no)}</b><small>Issue Date: ${fd(r.issued_at)} | Session: ${e(S.sess)}</small></div>
      <div style="display:grid;grid-template-columns:1fr 130px;gap:16px"><div><div class="sec-t">STUDENT DETAILS</div><div class="form-lines">${L("Student Name", r.name, "wide")}${L("Father's Name", r.father)}${L("Father's Occupation")}${L("Mother's Name")}${L("Date of Birth")}
        ${L("Gender")}${L("Class Applying For", className(r.class_id))}${L("Stream (9-12)")}${L("Medium")}${L("Category")}${L("Religion")}${L("Nationality", "Indian")}${L("Blood Group")}${L("Aadhaar No")}${L("PEN No")}</div></div>
        <div style="border:2px dashed #999;height:150px;display:grid;place-items:center;text-align:center;color:#999;font-size:12px;margin-top:30px">Paste<br>Passport Size<br>Photo Here</div></div>
      <div class="sec-t">CONTACT DETAILS</div><div class="form-lines">${L("Mobile Number", r.mobile)}${L("Alternate Number")}${L("Email")}${L("Pincode")}${L("Address", r.address, "wide")}${L("State")}${L("District")}</div>
      <div class="sec-t">SUBJECTS OPTED (CLASS 9 TO 12)</div><div class="form-lines">${L("Subjects", "", "wide")}</div>
      <div class="sec-t">PREVIOUS SCHOOL (IF ANY)</div><div class="form-lines">${L("School Name", "", "wide")}${L("Last Class Studied")}${L("TC Number")}</div>
      <div class="sec-t">TERMS & CONDITIONS</div><ol style="font-size:12px;color:#444;margin:0;padding-left:18px;line-height:1.7">
        <li>Admission will be confirmed only after verification of original documents and payment of admission fees.</li><li>Fees once paid are non-refundable and non-transferable.</li>
        <li>The ${instWord()} reserves the right to refuse admission without assigning any reason.</li><li>Parents/Guardians must inform the ${instWord()} office of any change in address or contact number.</li>
        <li>The information provided in this form is true to the best of my knowledge.</li><li>I agree to abide by all rules and regulations of the ${instWord()}.</li></ol>
      <div class="signs"><div>Parent / Guardian Signature</div><div>Principal / Authorized Signatory</div></div>
      <p style="text-align:center;color:#888;font-size:12px;margin-top:16px">Computer-generated admission form. Form No. ${e(r.form_no)} is unique to this applicant. ${r.form_fee ? `Form fee paid: ${rs(r.form_fee)}` : ""}</p></div>`,
      { colours: false, back: r.status === "form_issued" ? `<a class="btn ghost" href="#/admission/enq/${r.id}"><i class="fa-solid fa-user"></i> Take Admission with this Form</a>` : "" });
  },

  async receipt(el, ids) {
    const rows = await q(sb.from("fee_payments").select("*,students(name,adm_no,father,class_id,mobile)").in("id", ids.split(",")));
    if (!rows.length) { el.innerHTML = empty("Receipt nahi mili"); return; }
    const s = rows[0].students, total = rows.reduce((a, r) => a + +r.amount, 0), d = await feeData(rows[0].student_id);
    const half = `<div class="paper slip" style="border:2px solid var(--pc1);padding:22px">${schoolHead("FEE RECEIPT")}
      <div class="form-lines" style="font-size:13px"><div><span>Receipt No:</span><span><b>${rows.map((r) => e(r.receipt_no)).join(", ")}</b></span></div><div><span>Date:</span><span>${fd(rows[0].paid_on)}</span></div>
        <div><span>Student:</span><span>${e(s.name)}</span></div><div><span>Adm No:</span><span>${e(s.adm_no)}</span></div><div><span>Father:</span><span>${e(s.father || "")}</span></div><div><span>Class:</span><span>${e(className(s.class_id))}</span></div></div>
      <table class="mk"><thead><tr><th>#</th><th>FEE</th><th>MONTH</th><th>MODE</th><th>AMOUNT</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${e(r.fee_name)}</td><td>${e(r.month || "—")}</td><td>${e(r.mode)}</td><td><b>${rs(r.amount)}</b></td></tr>`).join("")}</tbody>
      <tfoot><tr><td colspan="4" style="text-align:right">Total Paid</td><td>${rs(total)}</td></tr><tr><td colspan="4" style="text-align:right">Balance Due (${e(S.sess)})</td><td style="color:#b91c1c">${rs(d.pending)}</td></tr></tfoot></table>
      <div class="signs" style="margin-top:40px"><div>Depositor</div><div>Cashier / Accountant</div></div></div>`;
    docShell(el, `<div class="grid" style="justify-content:center;gap:24px">${half}</div>`, { back: `<a class="btn green" target="_blank" rel="noopener" href="${waLink(rows[0].students?.mobile || "", `Fee receipt ${rows[0].receipt_no}: ${s.name} — ${rs(total)} jama. Balance: ${rs(d.pending)}. — ${S.school.name}`)}"><i class="fa-brands fa-whatsapp"></i> WhatsApp</a>` });
  },

  async feeslip(el, id) {
    const s = await getStudent(id), d = await feeData(id);
    docShell(el, `<div class="paper slip" style="border:2px solid var(--pc1)">${schoolHead("FEE STATEMENT", `<div>Session ${e(S.sess)}</div>`)}
      <div class="form-lines"><div><span>Student:</span><span>${e(s.name)}</span></div><div><span>Adm No:</span><span>${e(s.adm_no)}</span></div><div><span>Class:</span><span>${e(className(s.class_id))}</span></div><div><span>Father:</span><span>${e(s.father || "")}</span></div></div>
      <table class="mk"><thead><tr><th>#</th><th>FEE HEAD</th><th>TOTAL</th><th>PAID</th><th>DUE</th></tr></thead><tbody>${d.fees.map((f, i) => `<tr><td>${i + 1}</td><td>${e(f.name)}</td><td>${rs(f.amount)}</td><td>${rs(f.paid)}</td><td><b>${rs(f.amount - f.paid)}</b></td></tr>`).join("")}</tbody>
      <tfoot><tr><td colspan="2">TOTAL</td><td>${rs(d.total)}</td><td>${rs(d.paid)}</td><td style="color:#b91c1c">${rs(d.pending)}</td></tr></tfoot></table>
      <p style="font-size:12.5px;color:#555">Kripya baaki fee jald se jald school office me jama karein.</p><div class="signs"><div>Accountant</div><div>Principal</div></div></div>`);
  },

  async tc(el, id) { await cert(el, id, "TRANSFER CERTIFICATE", (s) => `This is to certify that <b>${e(s.name)}</b>, ${s.gender === "Female" ? "daughter" : "son"} of <b>${e(s.father || "____")}</b> and <b>${e(s.mother || "____")}</b>,
      Admission No. <b>${e(s.adm_no)}</b>, was a bonafide student of this ${instWord()}. ${s.gender === "Female" ? "Her" : "His"} date of birth as per school record is <b>${fd(s.dob)}</b>.
      ${s.gender === "Female" ? "She" : "He"} was studying in <b>${e(className(s.class_id))}</b> during the session <b>${e(S.sess)}</b>. All dues to the ${instWord()} have been cleared.
      ${s.gender === "Female" ? "She" : "He"} bears a good moral character. We wish ${s.gender === "Female" ? "her" : "him"} success in future.`, true); },
  async character(el, id) { await cert(el, id, "CHARACTER CERTIFICATE", (s) => `This is to certify that <b>${e(s.name)}</b>, ${s.gender === "Female" ? "daughter" : "son"} of <b>${e(s.father || "____")}</b>,
      Admission No. <b>${e(s.adm_no)}</b>, has been a student of this ${instWord()} in <b>${e(className(s.class_id))}</b> (Session ${e(S.sess)}).
      To the best of my knowledge, ${s.gender === "Female" ? "she" : "he"} bears a <b>good moral character</b> and has not taken part in any activity against the discipline of the ${instWord()}.`); },

  async admit(el, id, examId) {
    const s = await getStudent(id), exams = await q(sb.from("exams").select("id,name").eq("session", S.sess));
    examId = examId || exams[0]?.id; if (!examId) { el.innerHTML = empty("Is session ka koi exam nahi"); return; }
    const [sch, subs] = await Promise.all([q(sb.from("exam_schedule").select("*").eq("exam_id", examId).eq("class_id", s.class_id).order("exam_date")), q(sb.from("subjects").select("id,name"))]);
    docShell(el, `<div class="paper slip" style="border:2px solid var(--pc1)">${schoolHead("ADMIT CARD", `<div>${e(exams.find((x) => x.id === examId)?.name)} • ${e(S.sess)}</div>`)}
      <div class="rc-info"><dl><dt>Name</dt><dd style="grid-column:span 3">${e(s.name)}</dd><dt>Adm No</dt><dd>${e(s.adm_no)}</dd><dt>Class</dt><dd>${e(className(s.class_id))}</dd><dt>Father</dt><dd style="grid-column:span 3">${e(s.father || "")}</dd></dl>
      <div class="ph">${s.photo_url ? `<img src="${e(s.photo_url)}" alt="">` : "Photo"}</div></div>
      <table class="mk"><thead><tr><th>#</th><th>SUBJECT</th><th>DATE</th><th>TIME</th></tr></thead><tbody>${sch.map((x, i) => `<tr><td>${i + 1}</td><td>${e(subs.find((y) => y.id === x.subject_id)?.name)}</td><td>${fd(x.exam_date)}</td><td>${e(x.start_time || "")}–${e(x.end_time || "")}</td></tr>`).join("") || `<tr><td colspan="4">Exam Schedule me paper jodein</td></tr>`}</tbody></table>
      <p style="font-size:12px">Exam ke din admit card saath laana zaroori hai.</p><div class="signs"><div>Class Teacher</div><div>Principal</div></div></div>`,
      { back: `<select class="no-print" style="width:auto" onchange="location.hash='#/print/admit/${id}/'+this.value">${exams.map((x) => `<option value="${x.id}" ${x.id === examId ? "selected" : ""}>${e(x.name)}</option>`).join("")}</select>` });
  },
};
async function cert(el, id, title, body, tcNo) {
  const s = await getStudent(id);
  docShell(el, `<div class="paper rc">${corners}${schoolHead(title)}
    <p style="display:flex;justify-content:space-between;font-size:13px">${tcNo ? `<span>TC No: <b>TC-${e(s.adm_no)}</b></span>` : "<span></span>"}<span>Date: <b>${fd(today())}</b></span></p>
    <p style="font-size:17px;line-height:2.1;text-align:justify;margin-top:30px">${body(s)}</p>
    <div class="signs" style="margin-top:120px"><div>Class Teacher</div><div>Checked By</div><div>Principal (with seal)</div></div></div>`);
}

page("print", {
  title: "Print", menu: "students", roles: STAFF,
  async render(el, type, id, extra) {
    if (!DOCS[type]) { el.innerHTML = empty("Document nahi mila"); return; }
    $("[data-title]").textContent = { idcard: "ID Card", report: "Report Card", form: "Admission Form", receipt: "Fee Receipt", feeslip: "Fee Slip", tc: "Transfer Certificate", character: "Character Certificate", admit: "Admit Card" }[type];
    await DOCS[type](el, id, extra);
  },
});
