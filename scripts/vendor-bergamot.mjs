import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "..");
const LOCK_PATH = resolve(ROOT, "vendor/bergamot/engine.lock.json");
const LICENSE_PATH = resolve(ROOT, "vendor/bergamot/LICENSE");
const PUBLIC_DIR = resolve(ROOT, "public/bergamot");

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} fetching ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

function decompressZstd(compressed) {
  return execFileSync("zstd", ["-d", "--stdout"], {
    input: compressed,
    maxBuffer: 16 * 1024 * 1024,
  });
}

async function main() {
  const lock = JSON.parse(readFileSync(LOCK_PATH, "utf8"));
  mkdirSync(PUBLIC_DIR, { recursive: true });
  mkdirSync(dirname(LICENSE_PATH), { recursive: true });

  if (!existsSync(LICENSE_PATH)) {
    const license = await fetchBytes(lock.licenseUrl);
    writeFileSync(LICENSE_PATH, license);
    console.log(`Fetched MPL-2.0 LICENSE (${license.length} bytes)`);
  }

  const wasmOut = resolve(PUBLIC_DIR, lock.decompressed.filename);
  let needWasm = true;
  if (existsSync(wasmOut)) {
    const existing = readFileSync(wasmOut);
    if (existing.length === lock.decompressed.size && sha256(existing) === lock.decompressed.sha256) {
      needWasm = false;
      console.log(`Verified existing ${lock.decompressed.filename} (${existing.length} bytes)`);
    }
  }
  if (needWasm) {
    const compressed = await fetchBytes(lock.attachment.url);
    if (compressed.length !== lock.attachment.size) {
      throw new Error(`Compressed WASM size mismatch: ${compressed.length} !== ${lock.attachment.size}`);
    }
    if (sha256(compressed) !== lock.attachment.sha256) {
      throw new Error("Compressed WASM SHA-256 mismatch");
    }
    const raw = decompressZstd(compressed);
    if (raw.length !== lock.decompressed.size) {
      throw new Error(`Decompressed WASM size mismatch: ${raw.length} !== ${lock.decompressed.size}`);
    }
    if (sha256(raw) !== lock.decompressed.sha256) {
      throw new Error("Decompressed WASM SHA-256 mismatch");
    }
    writeFileSync(wasmOut, raw);
    console.log(`Vendored & verified ${lock.decompressed.filename} (${raw.length} bytes)`);
  }

  const jsOut = resolve(PUBLIC_DIR, lock.glue.filename);
  const mjsOut = resolve(PUBLIC_DIR, "bergamot-translator.mjs");
  let glueBytes;
  if (existsSync(jsOut)) {
    const existing = readFileSync(jsOut);
    if (sha256(existing) === lock.glue.sha256) {
      glueBytes = existing;
      console.log(`Verified existing ${lock.glue.filename} (${existing.length} bytes)`);
    }
  }
  if (!glueBytes) {
    const fetched = await fetchBytes(lock.glue.source);
    if (sha256(fetched) !== lock.glue.sha256) {
      throw new Error(`Glue JS SHA-256 mismatch: ${sha256(fetched)} !== ${lock.glue.sha256}`);
    }
    writeFileSync(jsOut, fetched);
    glueBytes = fetched;
    console.log(`Vendored & verified ${lock.glue.filename} (${fetched.length} bytes)`);
  }

  // ESM wrapper for Chrome MV3 module ServiceWorker where classic Worker / importScripts are unavailable.
  const esmText = `${glueBytes.toString("utf8")}\nexport { loadBergamot };\n`;
  writeFileSync(mjsOut, esmText, "utf8");
  writeFileSync(resolve(PUBLIC_DIR, "LICENSE"), readFileSync(LICENSE_PATH));
  console.log("Bergamot v0.6.0 vendoring OK");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
