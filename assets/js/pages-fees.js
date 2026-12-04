/* ===================== Fees module ===================== */
const MODES = ["Cash", "UPI", "Bank Transfer", "Cheque", "Card"];
const MONTHS = ["April", "May", "June", "July", "August", "September", "October", "November", "December", "January", "February", "March"];
const sessOpts = (sel) => { const y = parseInt(S.sess); return [y - 2, y - 1, y, y + 1].map((x) => `${x}-${String(x + 1).slice(2)}`).map((s) => `<option ${s === sel ? "selected" : ""}>${s}</option>`).join(""); };

page("fee-structure", {
  title: "Fee Structure", sub: "Fee heads banayein aur students ko assign karein", roles: ADMIN,
  async render(el) {
    el.innerHTML = `<div class="grid g2">
      <div class="card"><div class="hd"><i class="fa-solid fa-users-gear" style="color:var(--teal)"></i>Assign Fees to All Students</div><div class="bd f">
        <p class="full hint" style="margin:0">Class ke saare active students ko fee structure assign karein. Pehle se assign fee dobara nahi judegi.</p>
        <label><span>Select Class</span><select data-ac>${classOpts()}</select></label><label><span>Academic Year</span><select data-ay>${sessOpts(S.sess)}</select></label>
        <div class="full"><button class="btn orange" data-assign><i class="fa-solid fa-bolt"></i> Assign to All Students</button></div></div></div>
      <div class="card"><div class="hd"><i class="fa-solid fa-copy" style="color:var(--primary)"></i>Copy to Next Year</div><div class="bd f">
        <p class="full hint" style="margin:0">Poora fee structure ek saal se dusre saal me copy karein. Pehle se maujood entries skip hongi.</p>
        <label><span>From Year</span><select data-fy>${sessOpts(`${parseInt(S.sess) - 1}-${String(parseInt(S.sess)).slice(2)}`)}</select></label>
        <label><span>To Year</span><select data-ty>${sessOpts(S.sess)}</select></label>
        <div class="full"><button class="btn" data-copy-fs><i class="fa-solid fa-copy"></i> Copy Structure</button></div></div></div></div>
      <div data-crud style="margin-top:16px"></div>`;
    const c = await crud($("[data-crud]", el), {
      table: "fee_types", title: "Current Fee Structure", addLabel: "Add Fee Type", order: "session",
      fields: [
        { k: "class_id", label: "Class", type: "select", req: true, opts: (v) => classOpts(v) },
        { k: "name", label: "Fee Type", req: true, attr: 'placeholder="e.g. Tuition Fee" list="feenames"' },
        { k: "amount", label: "Amount (₹)", type: "number", req: true, span: "" },
        { k: "session", label: "Academic Year", def: S.sess, req: true, span: "" },
        { k: "frequency", label: "Frequency", type: "select", opts: ["One-Time", "Monthly", "Quarterly", "Yearly"] },
      ],
      cols: [["Class", (r) => `<span class="pill">${e(className(r.class_id))}</span>`], ["Fee Type", (r) => `<b>${e(r.name)}</b>`], ["Amount", (r) => `<span class="money g">${rs(r.amount)}</span>`],
        ["Year", (r) => e(r.session)], ["Frequency", (r) => `<span class="pill gray">${e(r.frequency)}</span>`]],
    });
    el.insertAdjacentHTML("beforeend", `<datalist id="feenames">${["Admission Fee", "Tuition Fee", "Computer Fee", "Exam Fee", "Development Fee", "Sports Fee", "Annual Charges"].map((x) => `<option>${x}</option>`).join("")}</datalist>`);
    $("[data-assign]", el).onclick = async (ev) => {
      const cls = $("[data-ac]", el).value, yr = $("[data-ay]", el).value;
      if (!cls) return toast("Class chunein", "err");
      if (!(await confirmBox(`${className(cls)} ke sabhi students ko ${yr} ki fee assign karein?`, { ok: "Assign", danger: false }))) return;
      const n = await busy(ev.target, () => q(sb.rpc("assign_class_fees", { p_class: cls, p_session: yr })));
      toast(`${n} nayi fee entries assign hui`);
    };
    $("[data-copy-fs]", el).onclick = async (ev) => {
      const fy = $("[data-fy]", el).value, ty = $("[data-ty]", el).value;
      if (fy === ty) return toast("Dono saal alag hone chahiye", "err");
      const rows = await q(sb.from("fee_types").select("class_id,name,amount,frequency").eq("session", fy));
      if (!rows.length) return toast(fy + " me koi fee structure nahi hai", "err");
      await busy(ev.target, () => q(sb.from("fee_types").upsert(rows.map((r) => ({ ...r, session: ty, school_id: S.me.school_id })), { onConflict: "class_id,name,session", ignoreDuplicates: true })));
      toast(`${rows.length} entries copy hui`); c.load();
    };
  },
});

/* ---------- Quick Fee Collect ---------- */
page("quick-fee", {
  title: "Quick Fee Collect", sub: "Student chunein aur fee jama karein", roles: ADMIN,
  async render(el, sid) {
    el.innerHTML = `<div class="card"><div class="bd" style="position:relative"><label class="f"><span class="s12" style="font-size:11.5px;font-weight:700;color:var(--muted)">STUDENT SEARCH</span></label>
      <input data-qs placeholder="Naam, Adm No ya mobile likhein..." autocomplete="off"><div class="search-results" hidden></div></div></div><div data-body style="margin-top:16px"></div>`;
    const inp = $("[data-qs]", el), box = $(".search-results", el);
    inp.oninput = debounce(async () => {
      const v = inp.value.trim().replace(/[%,()]/g, ""); if (v.length < 2) return (box.hidden = true);
      const rows = await q(sb.from("students").select("id,name,adm_no,class_id,father").or(`name.ilike.%${v}%,adm_no.ilike.%${v}%,mobile.ilike.%${v}%`).eq("status", "active").limit(8));
      box.hidden = false;
      box.innerHTML = rows.map((r) => `<a href="#/quick-fee/${r.id}"><b>${e(r.name)}</b><span style="color:var(--muted)">${e(r.adm_no)} · ${e(className(r.class_id))} · S/o ${e(r.father || "")}</span></a>`).join("") || `<div class="empty">Nahi mila</div>`;
    });
    if (!sid) { $("[data-body]", el).innerHTML = empty("Upar student search karein", "fa-magnifying-glass"); inp.focus(); return; }
    const st = await q(sb.from("students").select("*").eq("id", sid).single()), d = await feeData(sid);
    $("[data-body]", el).innerHTML = `<div class="grid g-side"><div class="card" style="align-self:start"><div class="bd"><div class="prof-head">
      ${st.photo_url ? `<img src="${e(st.photo_url)}" alt="">` : `<div class="ph"><i class="fa-solid fa-user"></i></div>`}
      <div><h2 style="font-size:19px">${e(st.name)}</h2><p style="margin:4px 0;color:var(--muted)">${e(st.adm_no)} · ${e(className(st.class_id))}<br>S/o ${e(st.father || "-")}</p>
      <a href="#/student/${sid}" class="btn sm ghost">Profile</a></div></div><div style="margin-top:14px">${feeBox(d)}</div></div></div>
      <div class="card"><div class="hd"><i class="fa-solid fa-bolt" style="color:var(--green)"></i>Collect Fee — ${e(S.sess)}</div>
      ${d.fees.length ? `<form novalidate data-pay><div class="tbl-wrap"><table class="t soft"><thead><tr><th>Fee</th><th>Total</th><th>Paid</th><th>Due</th><th>Ab jama</th></tr></thead><tbody>
        ${d.fees.map((f) => `<tr><td><b>${e(f.name)}</b></td><td>${rs(f.amount)}</td><td class="money g">${rs(f.paid)}</td><td class="money r">${rs(f.amount - f.paid)}</td>
        <td><input type="number" min="0" max="${f.amount - f.paid}" step="any" name="f_${f.id}" placeholder="0" style="max-width:120px" ${f.amount - f.paid <= 0 ? "disabled" : ""}></td></tr>`).join("")}</tbody></table></div>
        <div class="bd f"><label class="s4"><span>Mode</span><select name="mode">${MODES.map((m) => `<option>${m}</option>`).join("")}</select></label>
        <label class="s4"><span>Month</span><select name="month"><option value="">—</option>${MONTHS.map((m) => `<option>${m}</option>`).join("")}</select></label>
        <label class="s4"><span>Date</span><input type="date" name="paid_on" value="${today()}" max="${today()}"></label>
        <label class="s12"><span>Remarks</span><input name="remarks" placeholder="Optional"></label>
        <div class="full row"><button type="button" class="btn ghost" data-fill>Poora due bharein</button><span class="grow"></span><b data-sum style="font-size:18px">₹0</b>
          <button class="btn green"><i class="fa-solid fa-check"></i> Collect & Receipt</button></div></div></form>`
        : `<div class="bd">${empty(`Is session me fee assign nahi hai.<br><a href="#/fee-structure">Fee Structure</a> me jaakar assign karein.`)}</div>`}</div></div>`;
    const f = $("[data-pay]", el); if (!f) return;
    const sum = () => ($("[data-sum]", el).textContent = rs($$("input[name^=f_]", f).reduce((a, i) => a + (+i.value || 0), 0)));
    f.oninput = sum;
    $("[data-fill]", el).onclick = () => { d.fees.forEach((x) => { const i = f["f_" + x.id]; if (!i.disabled) i.value = x.amount - x.paid; }); sum(); };
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const items = d.fees.map((x) => ({ x, amt: +f["f_" + x.id].value || 0 })).filter((i) => i.amt > 0);
      if (!items.length) return toast("Kam se kam ek fee me amount bharein", "err");
      const over = items.find((i) => i.amt > i.x.amount - i.x.paid + 0.001);
      if (over) { f["f_" + over.x.id].classList.add("invalid"); return toast(`${over.x.name} me due se zyada amount hai`, "err"); }
      const total = items.reduce((a, i) => a + i.amt, 0);
      if (!(await confirmBox(`${e(st.name)} se <b>${rs(total)}</b> (${e(f.mode.value)}) jama karein?`, { ok: "Collect", danger: false }))) return;
      const o = formData(f);
      const rows = await busy($("button.green", f), () => q(sb.from("fee_payments").insert(items.map((i) => ({
        school_id: S.me.school_id, student_id: sid, student_fee_id: i.x.id, fee_name: i.x.name, amount: i.amt, mode: o.mode, month: o.month, paid_on: o.paid_on || today(), remarks: o.remarks,
      }))).select("id")));
      toast("Fee jama ho gayi");
      fn("send-push", { type: "payment", payment_ids: rows.map((r) => r.id) }).catch(() => {}); // parent ko app par receipt (setup na ho to chupchaap skip)
      location.hash = "#/print/receipt/" + rows.map((r) => r.id).join(",");
    };
  },
});

/* ---------- Fee Collection (all payments) ---------- */
page("fee-collection", {
  title: "Fee Collection", sub: "Saare payments", roles: ADMIN,
  async render(el) {
    const first = today().slice(0, 8) + "01";
    el.innerHTML = `<div class="card"><div class="bd row">
      <label class="row" style="font-size:13px">From <input type="date" data-from value="${first}" style="width:auto"></label><label class="row" style="font-size:13px">To <input type="date" data-to value="${today()}" style="width:auto"></label>
      <select data-mode style="width:auto"><option value="">All Modes</option>${MODES.map((m) => `<option>${m}</option>`).join("")}</select>
      <button class="btn" data-go><i class="fa-solid fa-filter"></i> Filter</button><button class="btn o-green" data-csv><i class="fa-solid fa-file-csv"></i> Export</button>
      <a class="btn green" href="#/quick-fee"><i class="fa-solid fa-bolt"></i> Collect Fee</a></div></div>
      <div class="grid g3" style="margin-top:16px" data-stats></div><div class="card" style="margin-top:16px"><div class="tbl-wrap" data-list>${LOADER}</div></div>`;
    let rows = [];
    const load = async () => {
      let qq = sb.from("fee_payments").select("*,students(name,adm_no,class_id)").gte("paid_on", $("[data-from]", el).value).lte("paid_on", $("[data-to]", el).value);
      if ($("[data-mode]", el).value) qq = qq.eq("mode", $("[data-mode]", el).value);
      rows = await q(qq.order("created_at", { ascending: false }));
      const total = rows.reduce((a, r) => a + +r.amount, 0), cash = rows.filter((r) => r.mode === "Cash").reduce((a, r) => a + +r.amount, 0);
      $("[data-stats]", el).innerHTML = stat(rs(total), "Total Collection", rows.length + " receipts", "fa-indian-rupee-sign", "#16a34a") + stat(rs(cash), "Cash", "", "fa-money-bill", "#f59e0b") + stat(rs(total - cash), "Online / Bank", "", "fa-building-columns", "#3b82f6");
      $("[data-list]", el).innerHTML = rows.length ? `<table class="t"><thead><tr><th>Receipt</th><th>Date</th><th>Student</th><th>Class</th><th>Fee</th><th>Amount</th><th>Mode</th><th></th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td>${e(r.receipt_no)}</td><td>${fd(r.paid_on)}</td><td><a href="#/student/${r.student_id}">${e(r.students?.name)}</a><br><small style="color:var(--muted)">${e(r.students?.adm_no)}</small></td>
        <td>${e(className(r.students?.class_id))}</td><td>${e(r.fee_name)} ${r.month ? `<small>(${e(r.month)})</small>` : ""}</td><td class="money g">${rs(r.amount)}</td><td><span class="pill gray">${e(r.mode)}</span></td>
        <td class="row"><a class="btn sm ghost" href="#/print/receipt/${r.id}" aria-label="Print"><i class="fa-solid fa-print"></i></a><button class="btn sm red" data-del="${r.id}" aria-label="Delete"><i class="fa-solid fa-trash"></i></button></td></tr>`).join("")}</tbody></table>` : empty("Is date range me koi payment nahi");
    };
    $("[data-go]", el).onclick = load;
    $("[data-csv]", el).onclick = () => exportCSV("fee-collection", rows.map((r) => ({ receipt: r.receipt_no, date: r.paid_on, student: r.students?.name, adm_no: r.students?.adm_no, class: className(r.students?.class_id), fee: r.fee_name, month: r.month, amount: r.amount, mode: r.mode })));
    $("[data-list]", el).onclick = async (ev) => {
      const b = ev.target.closest("[data-del]"); if (!b) return;
      const r = rows.find((x) => x.id === b.dataset.del);
      if (!(await confirmBox(`Receipt <b>${e(r.receipt_no)}</b> (${rs(r.amount)}) delete karein? Ye Fee Deletion Log me record hoga.`))) return;
      await q(sb.from("fee_payments").delete().eq("id", r.id)); toast("Payment delete ho gaya (log me save)"); load();
    };
    load();
  },
});

/* ---------- WhatsApp Reminder ---------- */
page("wa-reminder", {
  title: "WhatsApp Reminder", sub: "Pending fee walon ko WhatsApp par yaad dilayein", roles: ADMIN,
  async render(el) {
    const sums = await q(sb.from("v_fee_summary").select("student_id,total,paid,students(name,adm_no,class_id,mobile,father,status)").eq("session", S.sess));
    const list = sums.map((s) => ({ ...s, due: s.total - s.paid })).filter((s) => s.due > 0 && s.students?.status === "active").sort((a, b) => b.due - a.due);
    const tpl = `Namaste {father} ji,\n{name} (Class {class}) ki {session} ki fee ₹{due} baaki hai. Kripya jald jama karein.\n— ${S.school.name}`;
    el.innerHTML = `<div class="card"><div class="hd"><i class="fa-brands fa-whatsapp" style="color:var(--green)"></i>Message Template</div><div class="bd">
      <textarea data-tpl rows="4">${e(tpl)}</textarea><p class="hint">{name} {father} {class} {due} {session} apne aap bhar jayenge</p>
      <div class="row"><select data-c style="width:auto">${classOpts("", "All Classes")}</select><span class="pill red">${list.length} students · ${rs(list.reduce((a, x) => a + x.due, 0))} due</span>
        <button class="btn sm purple" data-push-all ${list.length ? "" : "disabled"}><i class="fa-solid fa-mobile-screen"></i> App par sabko Push</button></div></div></div>
      <div class="card" style="margin-top:16px"><div class="tbl-wrap" data-list></div></div>`;
    const draw = () => {
      const c = $("[data-c]", el).value, t = $("[data-tpl]", el).value;
      const rows = list.filter((x) => !c || x.students.class_id === c);
      const msg = (x) => t.replace(/{name}/g, x.students.name).replace(/{father}/g, x.students.father || "").replace(/{class}/g, className(x.students.class_id)).replace(/{due}/g, x.due.toLocaleString("en-IN")).replace(/{session}/g, S.sess);
      $("[data-list]", el).innerHTML = rows.length ? `<table class="t"><thead><tr><th>Student</th><th>Class</th><th>Mobile</th><th>Due</th><th></th></tr></thead><tbody>${rows.map((x) => `<tr>
        <td><b>${e(x.students.name)}</b><br><small style="color:var(--muted)">${e(x.students.adm_no)}</small></td><td>${e(className(x.students.class_id))}</td><td>${e(x.students.mobile || "—")}</td><td class="money r">${rs(x.due)}</td>
        <td class="row">${x.students.mobile ? `<a class="btn sm green" target="_blank" rel="noopener" href="${waLink(x.students.mobile, msg(x))}"><i class="fa-brands fa-whatsapp"></i> Send</a>` : `<span class="pill gray">No mobile</span>`}
        ${copyBtn(msg(x))}<button class="btn sm o-purple" data-push="${x.student_id}" title="App notification"><i class="fa-solid fa-mobile-screen"></i></button><a class="btn sm ghost" href="#/quick-fee/${x.student_id}">Collect</a></td></tr>`).join("")}</tbody></table>` : empty("Koi pending fee nahi 🎉");
    };
    const push = async (btn, ids) => {
      try { const r = await busy(btn, () => fn("send-push", { type: "fee", session: S.sess, student_ids: ids })); toast(pushMsg(r)); } catch (err) { toast(err.message, "err"); }
    };
    el.addEventListener("click", async (ev) => {
      const one = ev.target.closest("[data-push]"), all = ev.target.closest("[data-push-all]");
      if (one) push(one, [one.dataset.push]);
      if (all) {
        const c = $("[data-c]", el).value, ids = list.filter((x) => !c || x.students.class_id === c).map((x) => x.student_id);
        if (await confirmBox(`${ids.length} students ke parents ko app par fee reminder bhejein?`, { ok: "Bhejein", danger: false })) push(all, ids);
      }
    });
    $("[data-c]", el).onchange = draw; $("[data-tpl]", el).oninput = debounce(draw, 400); draw();
  },
});

/* ---------- Fee Deletion Log ---------- */
page("fee-log", {
  title: "Fee Deletion Log", sub: "Delete kiye gaye payments ka record", roles: ADMIN,
  async render(el) {
    const rows = await q(sb.from("fee_deletion_log").select("*").order("deleted_at", { ascending: false }).limit(200));
    el.innerHTML = `<div class="card"><div class="tbl-wrap">${rows.length ? `<table class="t"><thead><tr><th>Deleted On</th><th>Receipt</th><th>Fee</th><th>Amount</th><th>Paid On</th><th>Mode</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${new Date(r.deleted_at).toLocaleString("en-IN")}</td><td>${e(r.payment.receipt_no)}</td><td>${e(r.payment.fee_name)}</td><td class="money r">${rs(r.payment.amount)}</td><td>${fd(r.payment.paid_on)}</td><td>${e(r.payment.mode)}</td></tr>`).join("")}</tbody></table>` : empty("Koi payment delete nahi hua", "fa-shield-halved")}</div></div>`;
  },
});
