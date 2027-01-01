export type GeoFailure = "unsupported" | "insecure" | "denied" | "unavailable" | "timeout" | "policy";

export interface CapturedFix {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
}

export type CaptureResult =
  | { ok: true; fix: CapturedFix }
  | { ok: false; reason: GeoFailure; message: string };

const TIMEOUT_MS = 12000;
const APPLE_TIMEOUT_MS = 30000;

function failed(reason: GeoFailure, message: string): CaptureResult {
  return { ok: false, reason, message };
}

/** iPhone, iPad, and iPadOS desktop-class Safari. */
export function isAppleMobile(): boolean {
  if (typeof navigator === "undefined") return false;
  if (/iPad|iPhone|iPod/i.test(navigator.userAgent)) return true;
  return navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
}

function appleLocationHint(): string {
  return isAppleMobile()
    ? " On iPhone or iPad, turn on Location Services, allow Safari Websites to use location, then allow this website when asked."
    : "";
}

function readFix(position: GeolocationPosition): CaptureResult {
  const { latitude, longitude, accuracy } = position.coords;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(accuracy)) {
    return failed("unavailable", "This device could not provide a position.");
  }
  return { ok: true, fix: { latitude, longitude, accuracyMeters: accuracy } };
}

function requestPosition(highAccuracy: boolean, timeoutMs: number): Promise<CaptureResult> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: CaptureResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(watch);
      resolve(result);
    };
    // iOS Safari can ignore the Geolocation timeout while a permission sheet is open,
    // so a watchdog still unblocks clock-in.
    const watch = window.setTimeout(() => {
      finish(failed("timeout", `The location request timed out.${appleLocationHint()}`));
    }, timeoutMs + 1500);

    try {
      navigator.geolocation.getCurrentPosition(
        (position) => finish(readFix(position)),
        (error) => {
          const text = typeof error?.message === "string" ? error.message : "";
          if (/permissions policy/i.test(text)) {
            finish(failed("policy", "This site is blocked from using location by a browser policy. Allow geolocation for this site's own address, then try again."));
            return;
          }
          if (error?.code === 1) {
            finish(failed("denied", `Location permission was denied. Allow location for this site or app, then try again.${appleLocationHint()}`));
            return;
          }
          if (error?.code === 3) {
            finish(failed("timeout", `The location request timed out.${appleLocationHint()}`));
            return;
          }
          finish(failed("unavailable", `This device could not provide a position.${appleLocationHint()}`));
        },
        { enableHighAccuracy: highAccuracy, timeout: timeoutMs, maximumAge: 0 },
      );
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      const text = error instanceof Error ? error.message : "";
      if (name === "SecurityError" || /permissions policy/i.test(text)) {
        finish(failed("policy", "This site is blocked from using location by a browser policy. Allow geolocation for this site's own address, then try again."));
        return;
      }
      finish(failed("unavailable", "This device could not provide a position."));
    }
  });
}

/**
 * One-time position for the punch the employee just started.
 * This is the only geolocation call in the app. It must not use watchPosition or run on page load.
 * Call it directly from the tap that starts the punch so iOS Safari can show the permission prompt.
 */
export function captureCurrentLocation(): Promise<CaptureResult> {
  if (typeof window === "undefined" || !window.isSecureContext) {
    return Promise.resolve(failed("insecure", "Location is only available on a secure page. Open this site with HTTPS and try again."));
  }
  if (!navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== "function") {
    return Promise.resolve(failed("unsupported", "This browser cannot provide a location."));
  }

  const timeoutMs = isAppleMobile() ? APPLE_TIMEOUT_MS : TIMEOUT_MS;
  // Start the browser request before returning, while the tap is still a user gesture.
  const first = requestPosition(true, timeoutMs);
  return first.then(async (result) => {
    if (result.ok || result.reason !== "unavailable" || !isAppleMobile()) return result;
    return requestPosition(false, timeoutMs);
  });
}
