// Admin ke liye mail bhejna (SMTP test, notice email). Sirf school_admin / super_admin.
import { caller, serve, esc, json, sendMail } from "../_shared/util.ts";

serve(async (req) => {
  const me = await caller(req);
  if (!me || !["school_admin", "super_admin"].includes(me.role)) return json({ error: "Permission nahi hai" }, 403);

  const { to, subject = "Test mail", message = "SMTP sahi se kaam kar raha hai ✅" } = await req.json().catch(() => ({}));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to ?? "")) return json({ error: "Sahi email daalein" }, 400);
  try {
    await sendMail(me.role === "super_admin" ? null : me.school_id, to, String(subject).slice(0, 150),
      `<div style="font-family:sans-serif">${esc(message).replace(/\n/g, "<br>")}</div>`);
    return json({ ok: true });
  } catch (e) {
    return json({ error: "Mail nahi gaya: " + (e as Error).message }, 500);
  }
});
