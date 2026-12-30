import { deflateSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const res = resolve(root, "android/app/src/main/res");
const BLUE = [0x1d, 0x4e, 0xd8, 255];
const WHITE = [255, 255, 255, 255];
const CLEAR = [0, 0, 0, 0];

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function pngSize(file) {
  const buf = readFileSync(file);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function setPixel(rgba, width, x, y, color) {
  if (x < 0 || y < 0 || x >= width) return;
  const i = (y * width + x) * 4;
  rgba[i] = color[0];
  rgba[i + 1] = color[1];
  rgba[i + 2] = color[2];
  rgba[i + 3] = color[3];
}

function fill(rgba, color) {
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = color[0];
    rgba[i + 1] = color[1];
    rgba[i + 2] = color[2];
    rgba[i + 3] = color[3];
  }
}

function inRoundRect(x, y, left, top, size, radius) {
  const right = left + size;
  const bottom = top + size;
  if (x < left || y < top || x >= right || y >= bottom) return false;
  const cx = x < left + radius ? left + radius : x > right - radius ? right - radius : x;
  const cy = y < top + radius ? top + radius : y > bottom - radius ? bottom - radius : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function inLetterP(nx, ny) {
  const stem = nx >= 0.28 && nx <= 0.42 && ny >= 0.26 && ny <= 0.76;
  const bowlOuter = ((nx - 0.50) / 0.22) ** 2 + ((ny - 0.42) / 0.18) ** 2 <= 1 && nx >= 0.40 && ny <= 0.58;
  const bowlInner = ((nx - 0.50) / 0.12) ** 2 + ((ny - 0.42) / 0.09) ** 2 <= 1 && nx >= 0.44;
  return stem || (bowlOuter && !bowlInner);
}

function drawMark(rgba, width, height, left, top, size, background) {
  const radius = size * 0.22;
  for (let y = Math.floor(top); y < top + size; y++) {
    for (let x = Math.floor(left); x < left + size; x++) {
      if (!inRoundRect(x + 0.5, y + 0.5, left, top, size, radius)) continue;
      setPixel(rgba, width, x, y, background);
      const nx = (x + 0.5 - left) / size;
      const ny = (y + 0.5 - top) / size;
      if (inLetterP(nx, ny)) setPixel(rgba, width, x, y, WHITE);
    }
  }
}

function writePng(file, width, height, paint) {
  mkdirSync(dirname(file), { recursive: true });
  const rgba = Buffer.alloc(width * height * 4);
  paint(rgba, width, height);
  writeFileSync(file, encodePng(width, height, rgba));
}

const launcher = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const foreground = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };

for (const [density, size] of Object.entries(launcher)) {
  for (const name of ["ic_launcher.png", "ic_launcher_round.png"]) {
    writePng(resolve(res, `mipmap-${density}`, name), size, size, (rgba, width, height) => {
      fill(rgba, CLEAR);
      drawMark(rgba, width, height, 0, 0, size, BLUE);
    });
  }
}

for (const [density, size] of Object.entries(foreground)) {
  writePng(resolve(res, `mipmap-${density}`, "ic_launcher_foreground.png"), size, size, (rgba, width, height) => {
    fill(rgba, CLEAR);
    const mark = size * 0.62;
    const origin = (size - mark) / 2;
    drawMark(rgba, width, height, origin, origin, mark, BLUE);
  });
}

const splashFiles = [
  "drawable/splash.png",
  "drawable-land-mdpi/splash.png",
  "drawable-land-hdpi/splash.png",
  "drawable-land-xhdpi/splash.png",
  "drawable-land-xxhdpi/splash.png",
  "drawable-land-xxxhdpi/splash.png",
  "drawable-port-mdpi/splash.png",
  "drawable-port-hdpi/splash.png",
  "drawable-port-xhdpi/splash.png",
  "drawable-port-xxhdpi/splash.png",
  "drawable-port-xxxhdpi/splash.png",
];

for (const rel of splashFiles) {
  const file = resolve(res, rel);
  const { width, height } = pngSize(file);
  writePng(file, width, height, (rgba) => {
    fill(rgba, BLUE);
    const mark = Math.min(width, height) * 0.22;
    drawMark(rgba, width, height, (width - mark) / 2, (height - mark) / 2, mark, [0x1e, 0x40, 0xaf, 255]);
  });
}

console.log("Wrote Buildesk People launcher icons and splash screens.");
