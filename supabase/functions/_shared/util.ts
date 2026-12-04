// Shared helpers — ye code sirf Supabase server par chalta hai.
// SERVICE_ROLE key yahin rehti hai, frontend me kabhi nahi.
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6";

export const URL = Deno.env.get("SUPABASE_URL")!;
export const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Allowed origins: website domain(s) + Android app. Secret: ALLOWED_ORIGIN=https://yourdomain.com,https://www.yourdomain.com
const ORIGINS = [...(Deno.env.get("ALLOWED_ORIGIN") ?? "").split(",").map((o) => o.trim()).filter(Boolean),
  "https://localhost", "capacitor://localhost"]; // Capacitor Android / iOS app ka origin
const OPEN = !Deno.env.get("ALLOWED_ORIGIN"); // secret set nahi = sab allow (sirf testing ke liye)

export const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Har function isi se chalta hai: CORS + OPTIONS + crash par saaf error
export const serve = (handler: (req: Request) => Promise<Response>) =>
  Deno.serve(async (req) => {
    const origin = req.headers.get("Origin") ?? "";
    const cors: Record<string, string> = {
      "Access-Control-Allow-Origin": OPEN ? "*" : ORIGINS.includes(origin) ? origin : ORIGINS[0],
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    };
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    let res: Response;
    try { res = await handler(req); } catch (e) { console.error(e); res = json({ error: "Server error, dobara try karein" }, 500); }
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  });

export const ipOf = (req: Request) =>
  (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";

// Login ID -> email. "rahul" + school "dch" => rahul@dch.school
export const toEmail = (login: string, code = "") =>
  login.includes("@") ? login.trim().toLowerCase() : `${login.trim().toLowerCase()}@${code.trim().toLowerCase()}.school`;

// Bearer token se caller ki profile (null = login nahi)
export async function caller(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  if (!data?.user) return null;
  const { data: p } = await admin.from("profiles").select("*").eq("id", data.user.id).single();
  return p;
}

// SMTP se mail. school_id null = platform SMTP. Port 465 (SSL) use karein — Supabase 25/587 block karta hai.
export async function sendMail(schoolId: string | null, to: string, subject: string, html: string) {
  let q = admin.from("smtp_settings").select("*");
  q = schoolId ? q.eq("school_id", schoolId) : q.is("school_id", null);
  let { data: s } = await q.maybeSingle();
  if (!s && schoolId) ({ data: s } = await admin.from("smtp_settings").select("*").is("school_id", null).maybeSingle());
  if (!s?.host) throw new Error("SMTP set nahi hai");
  const t = nodemailer.createTransport({
    host: s.host, port: s.port ?? 465, secure: s.secure ?? true, auth: { user: s.username, pass: s.password },
  });
  await t.sendMail({ from: `"${s.from_name ?? ""}" <${s.from_email ?? s.username}>`, to, subject, html });
}

export const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
