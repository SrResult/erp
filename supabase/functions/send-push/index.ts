// Push notification bhejna — sirf School Admin, sirf apne school ke users ko.
//  { type: "notice",  notice_id }              -> notice ke audience ko
//  { type: "fee",     session, student_ids? }  -> baaki fee walon ke student/parent ko (ids na ho to saare defaulters)
//  { type: "payment", payment_ids }            -> fee jama hone ki receipt
import { admin, caller, json, serve } from "../_shared/util.ts";
import { PushMsg, sendPush } from "../_shared/push.ts";

const rs = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const AUDIENCE: Record<string, string[]> = {
  All: ["school_admin", "teacher", "student", "parent"], Students: ["student"], Parents: ["parent"], Teachers: ["teacher"],
};

serve(async (req) => {
  const me = await caller(req);
  if (!me || me.role !== "school_admin" || !me.school_id) return json({ error: "Permission nahi hai" }, 403);
  const school = me.school_id as string;
  const b = await req.json().catch(() => ({}));

  // student_id -> unke student/parent logins ke tokens
  const tokensForStudents = async (ids: string[]) => {
    if (!ids.length) return [] as { token: string; student_id: string }[];
    const { data: profs } = await admin.from("profiles").select("id, student_id").eq("school_id", school).in("role", ["student", "parent"]).in("student_id", ids);
    if (!profs?.length) return [];
    const { data: toks } = await admin.from("push_tokens").select("token, user_id").eq("school_id", school).in("user_id", profs.map((p) => p.id));
    return (toks ?? []).map((t) => ({ token: t.token, student_id: profs.find((p) => p.id === t.user_id)!.student_id }));
  };

  let msgs: PushMsg[] = [];

  if (b.type === "notice") {
    const { data: n } = await admin.from("notices").select("*").eq("id", b.notice_id).eq("school_id", school).single();
    if (!n) return json({ error: "Notice nahi mila" }, 404);
    const { data: profs } = await admin.from("profiles").select("id").eq("school_id", school).in("role", AUDIENCE[n.audience] ?? AUDIENCE.All);
    const { data: toks } = await admin.from("push_tokens").select("token").eq("school_id", school).in("user_id", (profs ?? []).map((p) => p.id));
    msgs = (toks ?? []).map((t) => ({ token: t.token, title: "📢 " + n.title, body: n.body ?? "", route: "#/notices" }));
  } else if (b.type === "fee") {
    const session = String(b.session ?? "");
    let q = admin.from("student_fees").select("id, student_id, amount, students!inner(name, status)").eq("school_id", school).eq("session", session).eq("students.status", "active");
    if (Array.isArray(b.student_ids) && b.student_ids.length) q = q.in("student_id", b.student_ids.slice(0, 2000));
    const { data: fees } = await q;
    const { data: pays } = await admin.from("fee_payments").select("student_fee_id, amount").eq("school_id", school).in("student_fee_id", (fees ?? []).map((f) => f.id));
    const due: Record<string, { name: string; due: number }> = {};
    for (const f of fees ?? []) {
      const paid = (pays ?? []).filter((p) => p.student_fee_id === f.id).reduce((a, p) => a + +p.amount, 0);
      // deno-lint-ignore no-explicit-any
      const d = (due[f.student_id] ??= { name: (f as any).students.name, due: 0 });
      d.due += +f.amount - paid;
    }
    const owing = Object.keys(due).filter((id) => due[id].due > 0);
    msgs = (await tokensForStudents(owing)).map((t) => ({
      token: t.token, title: "Fee Reminder",
      body: `${due[t.student_id].name} ki ${session} ki ${rs(due[t.student_id].due)} fee baaki hai. Kripya jald jama karein.`, route: "#/my-fees",
    }));
  } else if (b.type === "payment") {
    const { data: pays } = await admin.from("fee_payments").select("student_id, amount, receipt_no, students(name)").eq("school_id", school).in("id", (b.payment_ids ?? []).slice(0, 50));
    if (!pays?.length) return json({ error: "Payment nahi mila" }, 404);
    const total = pays.reduce((a, p) => a + +p.amount, 0);
    // deno-lint-ignore no-explicit-any
    const name = (pays[0] as any).students?.name ?? "";
    msgs = (await tokensForStudents([pays[0].student_id])).map((t) => ({
      token: t.token, title: "✅ Fee jama hui", body: `${name}: ${rs(total)} jama. Receipt: ${pays.map((p) => p.receipt_no).join(", ")}`, route: "#/my-fees",
    }));
  } else return json({ error: "Unknown type" }, 400);

  if (!msgs.length) return json({ ok: true, sent: 0, failed: 0, note: "Kisi ke phone me app/notification on nahi hai" });
  return json({ ok: true, ...(await sendPush(msgs)) });
});
