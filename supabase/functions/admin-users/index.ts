// Login IDs banana / password reset / delete.
// Super Admin: kisi bhi school ka school_admin bana sakta hai.
// School Admin: sirf apne school ke teacher / student / parent.
import { admin, caller, json, serve, toEmail } from "../_shared/util.ts";

const CAN_CREATE: Record<string, string[]> = {
  super_admin: ["school_admin", "teacher", "student", "parent", "super_admin"],
  school_admin: ["teacher", "student", "parent"],
};

serve(async (req) => {
  const me = await caller(req);
  if (!me || !CAN_CREATE[me.role]) return json({ error: "Permission nahi hai" }, 403);

  const body = await req.json().catch(() => ({}));
  const isSuper = me.role === "super_admin";

  // Target user usi school ka hai? (super ke liye skip)
  const ownTarget = async (userId: string) => {
    const { data } = await admin.from("profiles").select("school_id, role").eq("id", userId).single();
    if (!data) return false;
    if (isSuper) return true;
    return data.school_id === me.school_id && data.role !== "school_admin" && data.role !== "super_admin";
  };

  if (body.action === "create") {
    const { role, login_id, password, full_name, student_id = null, staff_id = null } = body;
    const school_id = isSuper ? body.school_id ?? null : me.school_id;
    if (!CAN_CREATE[me.role].includes(role)) return json({ error: "Ye role nahi bana sakte" }, 403);
    if (!login_id || !password || String(password).length < 8) return json({ error: "Login ID aur 8+ akshar ka password chahiye" }, 400);
    if (role !== "super_admin" && !school_id) return json({ error: "School chunein" }, 400);

    // Student/parent link usi school ka student hona chahiye
    if (student_id) {
      const { data: st } = await admin.from("students").select("school_id").eq("id", student_id).single();
      if (!st || st.school_id !== school_id) return json({ error: "Student is school ka nahi hai" }, 403);
    }
    let code = "";
    if (school_id) code = (await admin.from("schools").select("code").eq("id", school_id).single()).data?.code ?? "";

    const email = toEmail(login_id, code);
    const { data: u, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) return json({ error: error.message.includes("already") ? "Ye Login ID pehle se hai" : error.message }, 400);

    const { error: e2 } = await admin.from("profiles").insert({
      id: u.user.id, school_id, role, full_name, login_id, student_id, staff_id,
    });
    if (e2) { await admin.auth.admin.deleteUser(u.user.id); return json({ error: e2.message }, 400); }
    return json({ ok: true, user_id: u.user.id, email });
  }

  if (body.action === "reset_password") {
    if (!(await ownTarget(body.user_id))) return json({ error: "Permission nahi hai" }, 403);
    if (String(body.password ?? "").length < 8) return json({ error: "Password 8+ akshar ka ho" }, 400);
    const { error } = await admin.auth.admin.updateUserById(body.user_id, { password: body.password });
    return error ? json({ error: error.message }, 400) : json({ ok: true });
  }

  if (body.action === "delete") {
    if (body.user_id === me.id || !(await ownTarget(body.user_id))) return json({ error: "Permission nahi hai" }, 403);
    const { error } = await admin.auth.admin.deleteUser(body.user_id);
    return error ? json({ error: error.message }, 400) : json({ ok: true });
  }

  return json({ error: "Unknown action" }, 400);
});
