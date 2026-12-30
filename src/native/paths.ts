/** Accept only in-app paths: one leading slash, no scheme, no .., no credentials. */
export function safeAppPath(raw: string): string | null {
  const value = raw.trim();
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("://") || value.includes("\\") || value.includes("..") || value.includes("@")) return null;
  if (value.includes("?") || value.includes("#")) {
    const path = value.split(/[?#]/)[0] ?? "";
    if (!path.startsWith("/") || path.includes("..")) return null;
  }
  return value;
}

export function pathFromDeepLink(url: string, currentOrigin: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "buildeskpeople:") {
      const path = parsed.pathname.startsWith("/app")
        ? parsed.pathname.slice(4) || "/"
        : parsed.pathname || "/";
      const withSearch = `${path}${parsed.search}${parsed.hash}`;
      return safeAppPath(withSearch.startsWith("/") ? withSearch : `/${withSearch}`);
    }
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      if (parsed.origin !== currentOrigin) return null;
      return safeAppPath(`${parsed.pathname}${parsed.search}${parsed.hash}`);
    }
    return null;
  } catch {
    return null;
  }
}
