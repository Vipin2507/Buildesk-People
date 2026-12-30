import { Capacitor } from "@capacitor/core";

function browserDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function nativeDownload(filename: string, blob: Blob): Promise<void> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import("@capacitor/filesystem"),
    import("@capacitor/share"),
  ]);
  const safeName = filename.replace(/[\\/:*?"<>|]+/g, "_") || "download";
  const written = await Filesystem.writeFile({
    path: safeName,
    data: await blobToBase64(blob),
    directory: Directory.Cache,
  });
  await Share.share({
    title: safeName,
    url: written.uri,
    dialogTitle: "Save or share file",
  });
}

export function downloadBlob(filename: string, blob: Blob): void {
  if (Capacitor.isNativePlatform()) {
    void nativeDownload(filename, blob).catch(() => browserDownload(filename, blob));
    return;
  }
  browserDownload(filename, blob);
}

export function downloadText(filename: string, content: string, type = "text/plain;charset=utf-8"): void {
  downloadBlob(filename, new Blob([content], { type }));
}

export function downloadCsv(filename: string, rows: (string | number)[][]): void {
  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  downloadText(filename, csv, "text/csv;charset=utf-8");
}
