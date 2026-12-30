import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const release = process.argv.includes("--release");
const envPath = resolve(process.cwd(), ".env");
if (existsSync(envPath)) {
  for (const raw of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    if (!key.startsWith("CAPACITOR_")) continue;
    if (process.env[key] == null) process.env[key] = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
  }
}

if (release) {
  process.env.CAPACITOR_RELEASE = "1";
  delete process.env.CAPACITOR_ALLOW_CLEARTEXT;
  delete process.env.CAPACITOR_DEBUG_WEBVIEW;
  const url = (process.env.CAPACITOR_SERVER_URL ?? "").trim();
  if (!url.startsWith("https://")) {
    console.error("Release sync requires CAPACITOR_SERVER_URL=https://…");
    process.exit(1);
  }
}

const result = spawnSync("npx", ["cap", "sync", "android"], {
  stdio: "inherit",
  env: process.env,
  shell: true,
});
process.exit(result.status ?? 1);
