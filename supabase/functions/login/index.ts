// Login with brute-force limit:
//  - ek ID par 15 min me 5 galat password => 15 min lock
//  - ek IP se 15 min me 20 galat try => block
import { createClient } from "npm:@supabase/supabase-js@2";
import { admin, ANON, serve, ipOf, json, toEmail, URL } from "../_shared/util.ts";

const MAX_PER_ID = 5, MAX_PER_IP = 20, WINDOW_MIN = 15;

serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const { login = "", password = "", school_code = "" } = await req.json().catch(() => ({}));
  if (!login || !password || String(password).length > 200) return json({ error: "ID aur password bharein" }, 400);
  if (!String(login).includes("@") && !school_code) return json({ error: "School Code bharein" }, 400);

  const email = toEmail(login, school_code);
  const ip = ipOf(req);
  const since = new Date(Date.now() - WINDOW_MIN * 60_000).toISOString();

  const [byId, byIp] = await Promise.all([
    admin.from("login_attempts").select("id", { count: "exact", head: true }).eq("login", email).eq("ok", false).gte("at", since),
    admin.from("login_attempts").select("id", { count: "exact", head: true }).eq("ip", ip).eq("ok", false).gte("at", since),
  ]);
  if ((byId.count ?? 0) >= MAX_PER_ID || (byIp.count ?? 0) >= MAX_PER_IP)
    return json({ error: `Bahut zyada galat try. ${WINDOW_MIN} minute baad dobara koshish karein.` }, 429);

  const anon = createClient(URL, ANON, { auth: { persistSession: false } });
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  await admin.from("login_attempts").insert({ login: email, ip, ok: !error });

  if (error) {
    const left = MAX_PER_ID - (byId.count ?? 0) - 1;
    return json({ error: `ID ya password galat hai. ${Math.max(left, 0)} try baaki.` }, 401);
  }
  return json({ access_token: data.session!.access_token, refresh_token: data.session!.refresh_token });
});
