import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const MAX_CONTENT_GZIP_BYTES = 100 * 1024; // 100 KiB required budget
const STRETCH_CONTENT_GZIP_BYTES = 50 * 1024; // 50 KiB stretch target
const MAX_BASE_UNPACKED_BYTES = 1024 * 1024; // 1 MiB excluding vendored bergamot/*
const MAX_TOTAL_ZIP_BYTES = Math.round(2.5 * 1024 * 1024); // 2.5 MiB with bundled Bergamot WASM

function walkFiles(dir, prefix = "") {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, rel));
    else out.push({ rel, size: statSync(full).size });
  }
  return out;
}

for (const target of ["chrome-mv3", "firefox-mv3"]) {
  const dir = `.output/${target}`;
  const contentJs = readFileSync(join(dir, "content-scripts/krillion.js"));
  const gzipBytes = gzipSync(contentJs, { level: 9 }).byteLength;
  assert.ok(
    gzipBytes <= MAX_CONTENT_GZIP_BYTES,
    `${target} content-scripts/krillion.js gzip ${gzipBytes} B exceeds 100 KiB budget`,
  );

  const files = walkFiles(dir);
  const baseBytes = files
    .filter((f) => !f.rel.startsWith("bergamot/"))
    .reduce((sum, f) => sum + f.size, 0);
  assert.ok(
    baseBytes <= MAX_BASE_UNPACKED_BYTES,
    `${target} base unpacked size ${baseBytes} B exceeds 1 MiB budget`,
  );

  const stretchNote = gzipBytes <= STRETCH_CONTENT_GZIP_BYTES ? "PASS <= 50 KiB stretch" : "within 100 KiB";
  console.log(
    `${target}: content.js gzip ${(gzipBytes / 1024).toFixed(2)} KiB (${stretchNote}), base unpacked ${(baseBytes / 1024).toFixed(1)} KiB`,
  );
}

const zips = readdirSync(".output").filter(
  (name) => name.endsWith("-chrome.zip") || name.endsWith("-firefox.zip"),
);
assert.ok(zips.length >= 2, "Expected built Chrome and Firefox ZIP archives in .output/");
for (const name of zips) {
  const size = statSync(join(".output", name)).size;
  assert.ok(size <= MAX_TOTAL_ZIP_BYTES, `${name} (${size} B) exceeds 2.5 MiB total archive budget`);
  console.log(`${name}: ${(size / (1024 * 1024)).toFixed(2)} MiB (<= 2.50 MiB OK)`);
}
