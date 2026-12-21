import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 4, "ascii");
  const body = Buffer.concat([head.subarray(4), data]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([head, data, tail]);
}

function encodePng(size, rgba) {
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// 5x7 crisp pixel glyphs for "R" and "U"
const GLYPH_R = [
  "11110",
  "10001",
  "10001",
  "11110",
  "10100",
  "10010",
  "10001",
];
const GLYPH_U = [
  "10001",
  "10001",
  "10001",
  "10001",
  "10001",
  "10001",
  "01110",
];

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  const rOuter = size * 0.47;
  const rRing = size * 0.41;
  const rRingInner = size * 0.365;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const idx = (y * size + x) * 4;
      if (dist > rOuter + 0.6) {
        rgba[idx + 3] = 0;
        continue;
      }
      const edgeAlpha = dist > rOuter - 0.6 ? Math.max(0, Math.min(1, rOuter + 0.6 - dist)) : 1;
      // Deep-sea abyss background with subtle radial sonar luminance
      const t = Math.min(1, dist / rOuter);
      let r = Math.round(7 + (1 - t) * 14);
      let g = Math.round(22 + (1 - t) * 34);
      let b = Math.round(42 + (1 - t) * 46);
      // Bioluminescent cyan sonar ring
      if (dist <= rRing && dist >= rRingInner) {
        r = 56;
        g = 224;
        b = 242;
      }
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = Math.round(255 * edgeAlpha);
    }
  }

  // Draw centered "RU" glyph in high-contrast foam white
  const scale = Math.max(1, Math.floor(size / 16));
  const glyphW = 5 * scale;
  const glyphH = 7 * scale;
  const gap = Math.max(1, scale);
  const totalW = glyphW * 2 + gap;
  const startX = Math.round((size - totalW) / 2);
  const startY = Math.round((size - glyphH) / 2);

  const drawGlyph = (glyph, offsetX) => {
    for (let gy = 0; gy < 7; gy += 1) {
      for (let gx = 0; gx < 5; gx += 1) {
        if (glyph[gy][gx] !== "1") continue;
        for (let sy = 0; sy < scale; sy += 1) {
          for (let sx = 0; sx < scale; sx += 1) {
            const px = offsetX + gx * scale + sx;
            const py = startY + gy * scale + sy;
            if (px < 0 || py < 0 || px >= size || py >= size) continue;
            const idx = (py * size + px) * 4;
            rgba[idx] = 240;
            rgba[idx + 1] = 250;
            rgba[idx + 2] = 255;
            rgba[idx + 3] = 255;
          }
        }
      }
    }
  };

  drawGlyph(GLYPH_R, startX);
  drawGlyph(GLYPH_U, startX + glyphW + gap);
  return encodePng(size, rgba);
}

mkdirSync("public/icons", { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(`public/icons/icon-${size}.png`, renderIcon(size));
}
console.log("Generated PNG icons: 16, 32, 48, 128");
