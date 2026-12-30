import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function run(command, args, cwd = process.cwd()) {
  const result = spawnSync(command, args, { stdio: "inherit", cwd, shell: true, env: process.env });
  if ((result.status ?? 1) !== 0) process.exit(result.status ?? 1);
}

const configPath = resolve(process.cwd(), "android/app/src/main/assets/capacitor.config.json");
run("node", ["scripts/android-sync.mjs", "--release"]);

if (!existsSync(configPath)) {
  console.error("Synced capacitor.config.json is missing.");
  process.exit(1);
}
const synced = JSON.parse(readFileSync(configPath, "utf8"));
const url = synced?.server?.url ?? "";
if (!url.startsWith("https://") || synced?.server?.cleartext) {
  console.error("Release Gradle check failed: server URL must be HTTPS and cleartext must be off.");
  process.exit(1);
}

run(process.platform === "win32" ? "gradlew.bat" : "./gradlew", ["bundleRelease"], resolve(process.cwd(), "android"));
console.log("Release AAB: android/app/build/outputs/bundle/release/");
