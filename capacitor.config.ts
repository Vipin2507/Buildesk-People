import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { CapacitorConfig } from "@capacitor/cli";

function readDotEnv(): Record<string, string> {
  const file = resolve(process.cwd(), ".env");
  if (!existsSync(file)) return {};
  const values: Record<string, string> = {};
  for (const raw of readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    if (!key.startsWith("CAPACITOR_")) continue;
    values[key] = line.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
  }
  return values;
}

const fileEnv = readDotEnv();
const env = (key: string) => (process.env[key] ?? fileEnv[key] ?? "").trim();

const serverUrl = env("CAPACITOR_SERVER_URL");
const allowCleartext = env("CAPACITOR_ALLOW_CLEARTEXT") === "1";
const debugWebView = env("CAPACITOR_DEBUG_WEBVIEW") === "1";
const release = env("CAPACITOR_RELEASE") === "1";

if (serverUrl) {
  const parsed = new URL(serverUrl);
  const loopback = parsed.hostname === "10.0.2.2" || parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  if (release && parsed.protocol !== "https:") {
    throw new Error("Release Android builds require an https:// CAPACITOR_SERVER_URL.");
  }
  if (parsed.protocol === "http:" && !(allowCleartext && loopback)) {
    throw new Error("HTTP is allowed only for emulator loopback with CAPACITOR_ALLOW_CLEARTEXT=1.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("CAPACITOR_SERVER_URL must be http:// or https://.");
  }
}

const config: CapacitorConfig = {
  appId: "com.buildesk.people",
  appName: "Buildesk People",
  webDir: serverUrl ? "dist" : "native-shell",
  server: {
    ...(serverUrl
      ? {
          url: serverUrl,
          cleartext: allowCleartext && !release,
          androidScheme: "https" as const,
        }
      : {}),
    errorPath: "offline.html",
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: debugWebView && !release,
    backgroundColor: "#f3f6fb",
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 1200,
      backgroundColor: "#1d4ed8",
      showSpinner: false,
    },
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#1d4ed8",
    },
    Keyboard: {
      resize: "body",
    },
  },
};

export default config;
