// App ke liye sirf panel files `www/` me copy karta hai (landing website app me nahi jati).
import { cpSync, rmSync, mkdirSync, copyFileSync } from "node:fs";
rmSync("www", { recursive: true, force: true });
mkdirSync("www");
for (const f of ["app.html", "login.html", "manifest.json"]) copyFileSync(f, `www/${f}`);
copyFileSync("login.html", "www/index.html"); // app khulte hi login (session ho to seedha panel)
cpSync("assets", "www/assets", { recursive: true });
console.log("www/ ready");
