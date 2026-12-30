import { Capacitor } from "@capacitor/core";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { pathFromDeepLink } from "./paths";

function versionParts(value: string): number[] {
  return value.split(".").map((part) => Number.parseInt(part, 10) || 0);
}

function isOlder(current: string, minimum: string): boolean {
  const left = versionParts(current);
  const right = versionParts(minimum);
  for (let i = 0; i < 3; i++) {
    if ((left[i] ?? 0) < (right[i] ?? 0)) return true;
    if ((left[i] ?? 0) > (right[i] ?? 0)) return false;
  }
  return false;
}

export function NativeBridge() {
  const navigate = useNavigate();
  const location = useLocation();
  const [offline, setOffline] = useState(false);
  const [upgrade, setUpgrade] = useState<{ versionName: string; downloadPath: string; required: boolean } | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;
    const cleanups: Array<() => void> = [];

    void (async () => {
      const [{ App }, { Network }, { StatusBar, Style }, { SplashScreen }, { Keyboard }] = await Promise.all([
        import("@capacitor/app"),
        import("@capacitor/network"),
        import("@capacitor/status-bar"),
        import("@capacitor/splash-screen"),
        import("@capacitor/keyboard"),
      ]);
      if (cancelled) return;

      document.documentElement.classList.add("native-app");
      try { await StatusBar.setStyle({ style: Style.Light }); } catch { /* plugin may be unavailable in web */ }
      try { await StatusBar.setBackgroundColor({ color: "#1d4ed8" }); } catch { /* Android 15 may ignore */ }
      try { await SplashScreen.hide(); } catch { /* already hidden */ }
      try { await Keyboard.setAccessoryBarVisible({ isVisible: true }); } catch { /* optional */ }

      const status = await Network.getStatus();
      if (!cancelled) setOffline(!status.connected);
      const net = await Network.addListener("networkStatusChange", (next) => setOffline(!next.connected));
      cleanups.push(() => { void net.remove(); });

      const resume = await App.addListener("appStateChange", ({ isActive }) => {
        if (isActive) window.dispatchEvent(new Event("buildesk:resume"));
      });
      cleanups.push(() => { void resume.remove(); });

      const back = await App.addListener("backButton", ({ canGoBack }) => {
        const dialog = document.querySelector("[role='dialog']");
        if (dialog) {
          document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          return;
        }
        if (document.querySelector(".sidebar.open, .scrim, .menu, .search-pop, .bottom-more.open")) {
          window.dispatchEvent(new Event("buildesk:close-overlays"));
          return;
        }
        const path = window.location.pathname;
        if (path === "/" || path === "/signin") {
          if (window.confirm("Leave Buildesk People?")) void App.exitApp();
          return;
        }
        if (canGoBack) window.history.back();
        else navigate("/");
      });
      cleanups.push(() => { void back.remove(); });

      const open = await App.addListener("appUrlOpen", ({ url }) => {
        const path = pathFromDeepLink(url, window.location.origin);
        if (!path) return;
        navigate(path);
      });
      cleanups.push(() => { void open.remove(); });

      try {
        const info = await App.getInfo();
        const response = await fetch("/native-release.json", { cache: "no-store" });
        if (response.ok) {
          const release = await response.json() as {
            versionName?: string;
            versionCode?: number;
            minimumVersion?: string;
            downloadPath?: string;
          };
          const downloadPath = release.downloadPath || "/downloads/people.apk";
          const installedCode = Number.parseInt(info.build, 10);
          const newerName = Boolean(release.versionName && release.versionName !== info.version);
          const newerCode = Number.isFinite(installedCode) && typeof release.versionCode === "number" && release.versionCode > installedCode;
          const required = Boolean(release.minimumVersion && isOlder(info.version, release.minimumVersion));
          if (newerName || newerCode || required) {
            setUpgrade({
              versionName: release.versionName || info.version,
              downloadPath,
              required,
            });
          }
        }
      } catch {
        // Missing release file must not block the app.
      }
    })();

    return () => {
      cancelled = true;
      cleanups.forEach((fn) => fn());
    };
  }, [navigate]);

  useEffect(() => {
    document.documentElement.classList.toggle("native-signin", location.pathname === "/signin");
  }, [location.pathname]);

  if (!offline && !upgrade) return null;
  return (
    <div className="native-banners" role="status">
      {offline && <div className="native-banner native-banner-offline">No connection. New changes are not saved until the server is reachable.</div>}
      {upgrade && (
        <a className="native-banner native-banner-upgrade" href={upgrade.downloadPath}>
          {upgrade.required ? "This app version is no longer supported. Download the update." : `Upgrade app · version ${upgrade.versionName} is available`}
        </a>
      )}
    </div>
  );
}
