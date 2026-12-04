# OCS School ERP — Multi-School Management System (Phase 1: Web Portal)

Ek software, kitne bhi schools. Har school ka data database level par alag (Row Level Security).
Tech: HTML/CSS/JS (build step nahi) + Supabase (Postgres + Auth + Storage + Edge Functions).
Isi code ko aage Capacitor se Android app aur Electron/Tauri se Desktop app banayenge.

## Files

| File | Kya hai |
|---|---|
| `index.html` | Landing website (software bechne ke liye) |
| `school.html?s=CODE` | Har school ka public page + online admission enquiry |
| `login.html` | Sabka login (School Code + Login ID, ya Email) |
| `app.html` | Panel — Super Admin / School Admin / Teacher / Student-Parent (role ke hisaab se menu) |
| `assets/js/config.js` | **Sirf ye file badalni hai** (Supabase URL + anon key) |
| `supabase/schema.sql` | Saari tables + RLS policies |
| `supabase/functions/*` | Server code: login limit, users banana, public forms, SMTP mail |

## Setup (ek baar, ~20 minute)

1. **Supabase project** banayein → supabase.com → New project.
2. **SQL Editor** → `supabase/schema.sql` poora paste karke **Run**.
3. **Authentication → Sign In / Providers → Email**: "Allow new users to sign up" **OFF** karein (users sirf panel se bante hain).
   **Authentication → Rate Limits**: sign-in limit kam rakhein (e.g. 30 / 5 min) — ye direct API par bhi brute-force rokta hai.
4. **Super Admin (aap)**: Authentication → Users → Add user (apna email + password, Auto Confirm ON) → UUID copy →
   `supabase/first-super-admin.sql` me paste karke Run.
5. **Edge Functions deploy** (computer par Supabase CLI):
   ```bash
   npm i -g supabase
   supabase login
   supabase link --project-ref YOUR-PROJECT-REF
   supabase functions deploy login admin-users public-form send-mail
   supabase secrets set ALLOWED_ORIGIN=https://yourdomain.com
   ```
   `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` Supabase khud deta hai — inhe kahin likhna nahi hai.
6. `assets/js/config.js` me **Project URL** aur **anon public key** daalein (Settings → API).
   ⚠️ `service_role` key yahan KABHI mat daalna.
7. **Hostinger** → `public_html` me saari files upload (`supabase/` folder upload na karein). hPanel → SSL → **Force HTTPS** ON.
8. `index.html`, `robots.txt`, `sitemap.xml` me `YOUR-DOMAIN` ko apne domain se badlein
   (ya Super Admin → Site Settings → "sitemap.xml banayein" se naya sitemap download karein — saare schools ke page shamil).

## Pehla school chalu karna

1. `login.html` → **Email** tab → super admin login.
2. **Schools** → Add School (naam, code jaise `dch`, expiry date).
3. **School Admin Logins** → us school ka admin banayein → School Code + Login ID + password school ko bhejein (copy button hai).
4. School admin login → **Classes** (ek click me Nursery–12) → **Subjects** → **Class-Subject Map** → **Fee Structure** → **Admission**.
5. **User Logins** se teacher / student / parent ke login banayein.
6. **SMTP Settings** (alag page) → Hostinger: `smtp.hostinger.com`, port `465`, SSL Yes → **Send Test**.

## Security (aapki list ke 4 points)

1. **RLS ON** — har table par. Ek school dusre ka data nahi dekh sakta, teacher salary/fees nahi dekh sakta,
   parent sirf apne bachche ka. Plan expire / school block hote hi us school ka saara access band (database khud rokta hai).
2. **Secret keys sirf server par** — service role key aur SMTP password sirf Edge Functions me. SMTP password column
   frontend se padha hi nahi ja sakta (column permission). Frontend me sirf anon key (ye public hoti hai, RLS se safe).
3. **Har request par owner check** — RLS + trigger: insert me `school_id` hamesha login user ka school set hota hai,
   chahe koi galat bheje. Admin apna role / plan / expiry khud nahi badal sakta.
4. **Login limit** — ek ID par 15 min me 5 galat password → 15 min lock; ek IP se 20 galat → block (`functions/login`).

Ye sab local Postgres par test kiya gaya: dusre school ka data 0, role badalna block, expired school 0 rows, SMTP password permission denied.

## Aapki checklist

| Item | Status |
|---|---|
| Mobile test | ✅ 390px par saare pages test, sidebar mobile drawer |
| Har link check | ✅ 4 roles ke 66 panel pages + public pages, 0 errors |
| Contact form | ✅ success / error state, honeypot, IP limit, email + panel inbox |
| Fast load + image compress | ✅ photo upload se pehle compress (600px), libraries local, cache headers (`.htaccess`) |
| HTTPS padlock | ✅ `.htaccess` HTTPS redirect + HSTS (hPanel me SSL ON karein) |
| Chrome + Safari | Chrome ✅ tested · Safari: iPhone par ek baar khud check karein |
| Typos | ✅ |
| WhatsApp button | ✅ floating WhatsApp + call, fee reminder, receipt share |
| SMTP alag page | ✅ |
| Liquid fill loading | ✅ |
| Dark mode, cookie banner, site search ( / ), back to top, mobile menu, hover, scroll progress, copy button, print stylesheet, sticky header, skip link, password eye, UTM tracking, form success/error, confirmation modals, last updated, expandable FAQ, floating contact, favicon (admin panel se), sitemap + robots | ✅ sab |

## Phase 2: Android App

Ek hi app sab schools ke liye — user School Code + Login ID daalta hai, data usi school ka aata hai.
App ID: `in.ocsdigital.schoolerp` (badalna ho to `capacitor.config.json` + `android/app/build.gradle` me, **pehli Play Store upload se pehle**).

**App me kya alag hai:** Print → Android Print / "Save as PDF" (ID card, report card, receipt) · Excel export → WhatsApp/Drive share ·
WhatsApp/call links phone ki app me · back button (modal → menu → pichla page → exit) · offline banner · status bar/notch safe · splash + icon.

### APK banane ka aasaan tarika (GitHub — Android Studio ki zaroorat nahi)
1. `assets/js/config.js` me Supabase URL, anon key aur `SITE_URL` (aapki website) bharein.
2. Is folder ko GitHub par **private repo** me push karein (`main` branch).
3. GitHub → **Actions** tab → "Android App Build" apne aap chalega (~8 min).
4. Run kholein → **Artifacts** → `school-erp-debug-apk-N` download → phone me install (Unknown apps allow karein).

### Play Store ke liye (signed AAB)
1. Ek baar keystore banayein (computer par Java ho):
   `keytool -genkey -v -keystore release.jks -alias schoolerp -keyalg RSA -keysize 2048 -validity 10000`
   ⚠️ `release.jks` aur password **hamesha safe rakhein** — kho gaya to app update nahi ho payega. Git me mat daalein.
2. Base64: `base64 -w0 release.jks` (Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("release.jks"))`)
3. GitHub repo → Settings → Secrets → Actions: `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS` (schoolerp), `KEY_PASSWORD`.
4. Agla push → Artifacts me `school-erp-release-N` → `.aab` Play Console me upload. versionCode har build par apne aap badhta hai.

### Edge Functions CORS
App ka origin `https://localhost` hai — functions me pehle se allowed. Website ke liye:
`supabase secrets set ALLOWED_ORIGIN=https://yourdomain.com,https://www.yourdomain.com` phir `supabase functions deploy login admin-users public-form send-mail` dobara.

### Android Studio se (optional)
Node 24+ chahiye: `npm install` → `npm run sync` → `npm run open` → Build → Build APK.
Web code badalne ke baad hamesha `npm run sync`.

## Phase 3a: Push Notifications (Android app)

**Kab jata hai:** Notices → 📲 Push (notice ke audience ko) · WhatsApp Reminder → 📲 per student ya "App par sabko Push" ·
Fee collect karte hi parent ko "✅ Fee jama hui" apne aap. Notification dabane par seedha sahi page (Notices / My Fees) khulta hai.
Sirf School Admin bhej sakta hai, sirf apne school ke users ko. Logout par phone ka token hat jata hai.

**Setup (ek baar):**
1. `supabase/schema.sql` dobara Run karein (naya `push_tokens` table — purana data safe rehta hai).
2. [Firebase Console](https://console.firebase.google.com) → Add project → **Add app → Android** → package name `in.ocsdigital.schoolerp` →
   `google-services.json` download → GitHub repo → Settings → Secrets → **`GOOGLE_SERVICES_JSON`** me poora content paste.
3. Firebase → Project settings → **Service accounts → Generate new private key** (JSON file). Supabase Dashboard →
   Edge Functions → **Secrets** → naam `FCM_SERVICE_ACCOUNT`, value = poori JSON file. (CLI: `supabase secrets set FCM_SERVICE_ACCOUNT="$(cat file.json)"`)
   ⚠️ Ye file kisi ko na dein, Git me na daalein.
4. `supabase functions deploy send-push` → GitHub par push → naya APK install.
Firebase setup na ho to app normal chalti hai, bas push band rehta hai (crash nahi hota).

## Phase 3b: Desktop App (Windows)

App aapki **live website** kholti hai — website update = app update, dobara install ki zaroorat nahi.
Print (Ctrl+P) Windows printer se, Excel export "Save As" se, WhatsApp / YouTube links system browser me, internet jaane par offline screen + auto-retry.
Security: Node access band (sandbox), sirf aapki website ke andar navigation, camera / location permission band.

1. `desktop/config.json` me `"url": "https://aapki-website.com/login.html"` daalein.
2. GitHub par push → **Actions → Desktop (Windows) Build** (ya "Run workflow") → Artifacts → `School-ERP-Setup-1.0.N.exe`.
3. School ke computer par install. Pehli baar Windows "SmartScreen" dikhaye to **More info → Run anyway**
   (ye warning hatane ke liye baad me code-signing certificate le sakte hain).

Computer par khud chalana ho (Node 24): `cd desktop && npm install && npm start`.

## Agla phase
- Web push (browser / desktop par bhi notification), iOS app.
