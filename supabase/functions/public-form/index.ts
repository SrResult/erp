// Bina login wale forms: landing site ka Contact form + school page ka Admission Enquiry.
// Spam se bachav: honeypot field + ek IP se 1 ghante me 5 form.
import { admin, serve, esc, ipOf, json, sendMail } from "../_shared/util.ts";

serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const b = await req.json().catch(() => ({}));
  if (b.website) return json({ ok: true }); // honeypot: bot ne bhara
  const name = String(b.name ?? "").trim().slice(0, 100);
  const phone = String(b.phone ?? "").replace(/\D/g, "").slice(-10);
  if (name.length < 2) return json({ error: "Naam bharein" }, 400);
  if (phone.length !== 10) return json({ error: "10 digit mobile number bharein" }, 400);

  const ip = ipOf(req);
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from("login_attempts").select("id", { count: "exact", head: true })
    .eq("login", "form:" + ip).gte("at", since);
  if ((count ?? 0) >= 5) return json({ error: "Bahut zyada form. Thodi der baad try karein." }, 429);
  await admin.from("login_attempts").insert({ login: "form:" + ip, ip, ok: true });

  const utm = typeof b.utm === "object" ? b.utm : null;

  if (b.type === "enquiry") {
    const { data: school } = await admin.from("public_schools").select("id, name, email").eq("code", b.school_code).single();
    if (!school) return json({ error: "School nahi mila" }, 404);
    const { data: cls } = await admin.from("classes").select("id").eq("school_id", school.id).eq("name", b.class_name ?? "").maybeSingle();
    const { error } = await admin.from("enquiries").insert({
      school_id: school.id, name, father: String(b.father ?? "").slice(0, 100), mobile: phone,
      class_id: cls?.id ?? null, address: String(b.address ?? "").slice(0, 300),
      remarks: String(b.message ?? "").slice(0, 1000), source: "website", utm,
    });
    if (error) return json({ error: "Save nahi hua, dobara try karein" }, 500);
    if (school.email) await sendMail(school.id, school.email, `Nayi Admission Enquiry: ${name}`,
      `<p><b>${esc(name)}</b> (${esc(phone)}) ne ${esc(b.class_name)} ke liye enquiry bheji.</p><p>${esc(b.message)}</p>`).catch(() => {});
    return json({ ok: true });
  }

  const email = String(b.email ?? "").slice(0, 150);
  const message = String(b.message ?? "").slice(0, 2000);
  const { error } = await admin.from("contact_messages").insert({ name, phone, email, message, utm, ip });
  if (error) return json({ error: "Save nahi hua, dobara try karein" }, 500);
  const { data: to } = await admin.from("site_settings").select("value").eq("key", "contact_email").maybeSingle();
  if (to?.value) await sendMail(null, to.value, `Website enquiry: ${name}`,
    `<p><b>${esc(name)}</b> — ${esc(phone)} — ${esc(email)}</p><p>${esc(message)}</p><p>UTM: ${esc(JSON.stringify(utm))}</p>`).catch(() => {});
  return json({ ok: true });
});
