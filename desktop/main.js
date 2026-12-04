// School ERP — Windows desktop app (Electron).
// Aapki live website kholta hai: website update karte hi app bhi update. Sirf config.json badlein.
const { app, BrowserWindow, Menu, session, shell } = require("electron");
const path = require("node:path");
const config = require("./config.json");

const START = config.url;
const HOME = new URL(START).origin;
const isInside = (url) => { try { return new URL(url).origin === HOME; } catch { return false; } };
// Bahar ke links (WhatsApp, YouTube, tel, email) system ki apni app / browser me
const openOutside = (url) => { if (/^(https?:|mailto:|tel:|whatsapp:)/i.test(url)) shell.openExternal(url); };

/** @type {import("electron").BrowserWindow | null} */
let win = null;

function createWindow() {
  const w = new BrowserWindow({
    width: 1366, height: 820, minWidth: 420, minHeight: 600,
    show: false, backgroundColor: "#0d1b4c", title: config.title,
    icon: path.join(__dirname, "icon.png"), autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win = w;
  w.once("ready-to-show", () => { w.maximize(); w.show(); });

  const wc = w.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    if (isInside(url)) return { action: "allow" };
    openOutside(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (details) => {
    if (!isInside(details.url)) { details.preventDefault(); openOutside(details.url); }
  });
  // Internet nahi / site down -> offline page (Retry ke saath). -3 = user ne khud navigation roka.
  wc.on("did-fail-load", (_e, code, _desc, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) w.loadFile(path.join(__dirname, "offline.html"), { query: { u: START } });
  });
  wc.on("render-process-gone", () => w.loadURL(START));

  w.loadURL(START);
}

const menu = Menu.buildFromTemplate([
  { label: "App", submenu: [
    { label: "Home", accelerator: "Alt+Home", click: () => win?.loadURL(START) },
    { label: "Back", accelerator: "Alt+Left", click: () => win?.webContents.navigationHistory.canGoBack() && win.webContents.navigationHistory.goBack() },
    { role: "reload", label: "Reload" },
    { label: "Print", accelerator: "CmdOrCtrl+P", click: () => win?.webContents.print() },
    { type: "separator" }, { role: "quit", label: "Exit" },
  ] },
  { label: "View", submenu: [
    { role: "zoomIn", label: "Zoom In" }, { role: "zoomOut", label: "Zoom Out" }, { role: "resetZoom", label: "Normal Size" },
    { type: "separator" }, { role: "togglefullscreen", label: "Full Screen" },
  ] },
]);

// Sirf ek window: dobara icon dabane par wahi window aage aaye
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(menu);
    // Permissions: sirf copy button (clipboard) aur fullscreen; camera / location / mic sab band
    const allowed = new Set(["clipboard-sanitized-write", "fullscreen"]);
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(allowed.has(permission)));
    createWindow();
  });
  app.on("window-all-closed", () => app.quit());
}

module.exports = { isInside, openOutside };
