import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { createMemoryBackend, getBergamotPairFiles } from "../../src/storage/idb";
import {
  downloadAndInstallBergamotPair,
  importLocalBergamotPair,
  maybeGunzip,
  PINNED_BERGAMOT_MODELS,
  type PinnedPairSpec,
  sha256Hex,
} from "../../src/translation/bergamot-registry";

function toArrayBuffer(buf: Buffer): ArrayBuffer {
  const out = new ArrayBuffer(buf.byteLength);
  new Uint8Array(out).set(buf);
  return out;
}

describe("Bergamot model registry and vendored engine lockfile", () => {
  it("matches SHA-256 digests of vendored Bergamot WASM and glue JS against engine.lock.json", () => {
    const lock = JSON.parse(readFileSync("vendor/bergamot/engine.lock.json", "utf8")) as {
      decompressed: { filename: string; size: number; sha256: string };
      glue: { filename: string; sha256: string };
    };
    const wasm = readFileSync(`public/bergamot/${lock.decompressed.filename}`);
    const glue = readFileSync(`public/bergamot/${lock.glue.filename}`);
    expect(wasm.length).toBe(lock.decompressed.size);
    expect(createHash("sha256").update(wasm).digest("hex")).toBe(lock.decompressed.sha256);
    expect(createHash("sha256").update(glue).digest("hex")).toBe(lock.glue.sha256);
  });

  it("pins both ru-en and en-ru base-memory models with valid 64-hex SHA-256 digests", () => {
    for (const pair of ["ru-en", "en-ru"] as const) {
      const spec = PINNED_BERGAMOT_MODELS[pair];
      expect(spec.architecture).toBe("base-memory");
      expect(spec.model.uncompressedSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(spec.lex.uncompressedSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(spec.vocab.uncompressedSha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("decompresses gzipped artifacts, verifies SHA-256, and rejects tampered blobs", async () => {
    const modelRaw = Buffer.from("synthetic-model-bytes");
    const lexRaw = Buffer.from("synthetic-lex-bytes");
    const vocabRaw = Buffer.from("synthetic-vocab-bytes");
    const spec: PinnedPairSpec = {
      pair: "ru-en",
      sourceLanguage: "ru",
      targetLanguage: "en",
      architecture: "base-memory",
      modelName: "model.ruen.intgemm.alphas.bin",
      model: {
        path: "m.gz",
        filename: "m",
        uncompressedSize: modelRaw.length,
        uncompressedSha256: await sha256Hex(toArrayBuffer(modelRaw)),
      },
      lex: {
        path: "l.gz",
        filename: "l",
        uncompressedSize: lexRaw.length,
        uncompressedSha256: await sha256Hex(toArrayBuffer(lexRaw)),
      },
      vocab: {
        path: "v.gz",
        filename: "v",
        uncompressedSize: vocabRaw.length,
        uncompressedSha256: await sha256Hex(toArrayBuffer(vocabRaw)),
      },
    };

    const gzModel = gzipSync(modelRaw);
    const unzipped = await maybeGunzip(toArrayBuffer(gzModel));
    expect(Buffer.from(unzipped).toString()).toBe("synthetic-model-bytes");

    const backend = createMemoryBackend();
    const fetchImpl = (async (url: string | URL | Request) => {
      const target = String(url);
      if (target.endsWith("m.gz")) return new Response(gzModel);
      if (target.endsWith("l.gz")) return new Response(gzipSync(lexRaw));
      if (target.endsWith("v.gz")) return new Response(gzipSync(vocabRaw));
      return new Response(null, { status: 404 });
    }) as typeof fetch;

    const stages: Array<{ stage: string; percent?: number }> = [];
    const installed = await downloadAndInstallBergamotPair("ru-en", {
      fetchImpl,
      backend,
      specOverride: spec,
      onProgress: (p) => stages.push({ stage: p.stage, percent: p.percent }),
    });
    expect(installed.totalBytes).toBe(modelRaw.length + lexRaw.length + vocabRaw.length);
    expect(await getBergamotPairFiles("ru-en", { backend })).not.toBeNull();
    expect(stages.some((s) => s.stage === "model")).toBe(true);
    expect(stages.at(-1)).toMatchObject({ stage: "done", percent: 100 });

    // HTTP failure produces structured http_error
    await expect(
      downloadAndInstallBergamotPair("ru-en", {
        fetchImpl: (async () => new Response(null, { status: 403 })) as typeof fetch,
        backend,
        specOverride: spec,
      }),
    ).rejects.toMatchObject({ code: "http_error", httpStatus: 403 });

    // Tampered local import must be rejected with sha256_mismatch
    await expect(
      importLocalBergamotPair(
        {
          pair: "ru-en",
          model: toArrayBuffer(Buffer.from("TAMPERED-model-bytes!")),
          lex: toArrayBuffer(lexRaw),
          vocab: toArrayBuffer(vocabRaw),
        },
        { backend, specOverride: spec },
      ),
    ).rejects.toMatchObject({ code: "sha256_mismatch" });
  });
});
