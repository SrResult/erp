// Firebase Cloud Messaging (HTTP v1). Service account JSON sirf Supabase secret me:
//   supabase secrets set FCM_SERVICE_ACCOUNT="$(cat firebase-service-account.json)"
import { admin } from "./util.ts";

export type PushMsg = { token: string; title: string; body: string; route?: string };

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));

let cache: { token: string; exp: number } | null = null;

// Service account se Google OAuth access token (1 ghanta valid, cache hota hai)
export async function googleToken(sa: { client_email: string; private_key: string }, fetchFn = fetch) {
  const now = Math.floor(Date.now() / 1000);
  if (cache && cache.exp - 60 > now) return cache.token;
  const unsigned = enc({ alg: "RS256", typ: "JWT" }) + "." + enc({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  });
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const r = await fetchFn("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: unsigned + "." + b64url(sig) }),
  });
  const d = await r.json();
  if (!d.access_token) throw new Error("Firebase login fail: " + (d.error_description ?? d.error ?? r.status));
  cache = { token: d.access_token, exp: now + (d.expires_in ?? 3600) };
  return cache.token;
}

// Sab messages bhejta hai (50-50 ke batch). Band ho chuke tokens database se hata deta hai.
export async function sendPush(msgs: PushMsg[], fetchFn = fetch) {
  if (!msgs.length) return { sent: 0, failed: 0 };
  const raw = Deno.env.get("FCM_SERVICE_ACCOUNT");
  if (!raw) throw new Error("FCM_SERVICE_ACCOUNT secret set nahi hai (README dekhein)");
  const sa = JSON.parse(raw);
  const at = await googleToken(sa, fetchFn);
  let sent = 0;
  const dead: string[] = [];
  for (let i = 0; i < msgs.length; i += 50) {
    await Promise.all(msgs.slice(i, i + 50).map(async (m) => {
      const r = await fetchFn(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json" },
        body: JSON.stringify({ message: {
          token: m.token,
          notification: { title: m.title.slice(0, 100), body: m.body.slice(0, 240) },
          data: { route: m.route ?? "" },
          android: { priority: "HIGH", notification: { channel_id: "school", sound: "default" } },
        } }),
      });
      if (r.ok) return sent++;
      const t = await r.text();
      if (r.status === 404 || /UNREGISTERED|registration token is not a valid/i.test(t)) dead.push(m.token);
      else console.error("FCM error", r.status, t.slice(0, 300));
    }));
  }
  if (dead.length) await admin.from("push_tokens").delete().in("token", dead);
  return { sent, failed: msgs.length - sent, removed: dead.length };
}
