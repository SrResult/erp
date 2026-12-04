/* ===================== Android app (Capacitor) layer =====================
   Website par ye file sirf offline banner dikhati hai; baaki sab tabhi chalta hai jab app ke andar ho. */
(() => {
  // Internet band hone par banner (web + app dono)
  const net = () => {
    document.querySelector(".offline")?.remove();
    if (!navigator.onLine) document.body.insertAdjacentHTML("afterbegin", `<div class="offline" role="alert"><i class="fa-solid fa-wifi"></i> Internet nahi hai — connection aane par apne aap chalega</div>`);
  };
  addEventListener("online", net); addEventListener("offline", net); net();

  const C = window.Capacitor;
  if (!C?.isNativePlatform?.()) return;
  const P = C.Plugins;
  document.documentElement.classList.add("native");
  document.querySelectorAll("[data-web-only]").forEach((el) => el.remove());
  P.StatusBar?.setStyle({ style: "DARK" }).catch(() => {});

  // Back button: modal -> side menu -> search -> pichla page -> dashboard -> app band
  P.App?.addListener("backButton", ({ canGoBack }) => {
    const m = document.querySelector(".modal");
    if (m) return m.remove();
    if (document.body.classList.contains("nav-open")) return document.body.classList.remove("nav-open");
    const h = location.hash.replace(/^#\/?/, "");
    if (location.pathname.endsWith("app.html") && h && h !== "dashboard") return canGoBack ? history.back() : (location.hash = "#/dashboard");
    P.App.exitApp();
  });

  // Print: WebView me window.print() kaam nahi karta -> Android print / Save as PDF
  window.print = () =>
    P.OcsNative.print({ name: (document.querySelector("[data-title]")?.textContent || "School Document").trim() })
      .catch((err) => typeof toast === "function" && toast("Print nahi hua: " + err.message, "err"));

  // File (CSV / sitemap): download ki jagah share sheet (WhatsApp, Drive, Files me save)
  window.saveFile = async (name, blob) => {
    try {
      const { uri } = await P.Filesystem.writeFile({ path: name, data: await blob.text(), directory: "CACHE", encoding: "utf8" });
      await P.Share.share({ title: name, files: [uri], dialogTitle: "File save / share karein" });
    } catch (err) {
      if (!/cancel/i.test(err.message) && typeof toast === "function") toast("File share nahi hui: " + err.message, "err");
    }
  };

  // Push notifications: login ke baad (core.js boot() -> onBoot). Firebase config na ho to chupchaap skip.
  let pushToken = null;
  window.onBoot = async () => {
    try {
      const PN = P.PushNotifications;
      if (!PN || S.me.role === "super_admin" || !(await P.OcsNative.hasPush()).enabled) return;
      await PN.createChannel({ id: "school", name: "School notices & fees", importance: 4, sound: "default" });
      await PN.addListener("registration", async ({ value }) => { pushToken = value; await sb.rpc("save_push_token", { p_token: value }); });
      await PN.addListener("pushNotificationActionPerformed", ({ notification }) => {
        const r = notification?.data?.route; if (r && r.startsWith("#/")) location.hash = r;
      });
      let perm = await PN.checkPermissions();
      if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") perm = await PN.requestPermissions();
      if (perm.receive === "granted") await PN.register();
    } catch (err) { console.warn("push", err); }
  };
  // Logout par is phone ka token hatao (warna agla user pichle wale ke notification paata)
  window.onLogout = async () => { if (pushToken) await sb.from("push_tokens").delete().eq("token", pushToken); };

  // WhatsApp, call, email, website links -> phone ki apni app me
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest("a[href]");
    if (!a) return;
    const href = a.href;
    if (/^(tel:|mailto:|sms:|whatsapp:)/i.test(href) || (/^https?:/i.test(href) && new URL(href).origin !== location.origin)) {
      ev.preventDefault();
      P.AppLauncher.openUrl({ url: href }).catch(() => {});
    }
  }, true);
})();
