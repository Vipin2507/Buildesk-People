/** Public origin used in WhatsApp and email links. Scheduler sends have no browser request. */
export function publicAppOrigin(): string {
  const raw = (process.env.BUILDESK_PUBLIC_URL || process.env.CAPACITOR_SERVER_URL || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\//i.test(raw)) return raw;
  if (process.env.NODE_ENV === "production") return "https://hrms.cravingcodetech.in";
  return "http://127.0.0.1:5173";
}

export function attendanceClockUrl(): string {
  return `${publicAppOrigin()}/attendance`;
}
