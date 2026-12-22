import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { generateReleaseMetadata } from "../../scripts/generate-sbom.mjs";
import { isPrereleaseSemver, semverToManifestVersion } from "../../scripts/version-map.mjs";

function compareVersions(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

test("semverToManifestVersion produces strictly monotonic 4-part MV3 versions", () => {
  const ordered = [
    "0.1.0-alpha.1",
    "0.1.0-alpha.2",
    "0.1.0-beta.1",
    "0.1.0-rc.1",
    "0.1.0",
    "0.9.0-beta.1",
    "0.9.0-rc.1",
    "0.9.0",
    "1.0.0",
  ];
  const mapped = ordered.map(semverToManifestVersion);
  assert.deepEqual(mapped, [
    "0.1.0.101",
    "0.1.0.102",
    "0.1.0.201",
    "0.1.0.301",
    "0.1.0.400",
    "0.9.0.201",
    "0.9.0.301",
    "0.9.0.400",
    "1.0.0.400",
  ]);
  for (let i = 1; i < mapped.length; i += 1) {
    assert.ok(compareVersions(mapped[i - 1], mapped[i]) < 0, `${mapped[i - 1]} < ${mapped[i]}`);
  }
  assert.equal(isPrereleaseSemver("0.9.0-beta.1"), true);
  assert.equal(isPrereleaseSemver("1.0.0"), false);
});

test("semverToManifestVersion rejects invalid SemVer strings", () => {
  for (const invalid of ["", "1.0", "1.0.0-alpha.0", "1.0.0-alpha.100", "1.0.0-dev.1", "v1.0.0"]) {
    assert.throws(() => semverToManifestVersion(invalid));
  }
});

test("generateReleaseMetadata emits valid CycloneDX 1.5, SPDX 2.3, and SHA256SUMS.txt", () => {
  const dir = mkdtempSync(join(tmpdir(), "kr2-sbom-"));
  try {
    writeFileSync(join(dir, "sample-chrome.zip"), "chrome-zip-bytes");
    writeFileSync(join(dir, "sample-firefox.zip"), "firefox-zip-bytes");
    const result = generateReleaseMetadata(dir, "2026-12-22T00:00:00.000Z");

    const cdx = JSON.parse(readFileSync(result.cdxPath, "utf8"));
    assert.equal(cdx.bomFormat, "CycloneDX");
    assert.equal(cdx.specVersion, "1.5");
    assert.ok(cdx.components.some((c) => c.name === "bergamot-translator"));

    const spdx = JSON.parse(readFileSync(result.spdxPath, "utf8"));
    assert.equal(spdx.spdxVersion, "SPDX-2.3");
    assert.equal(spdx.packages[0].licenseConcluded, "MIT AND MPL-2.0");

    const sums = readFileSync(result.sumsPath, "utf8").trim().split("\n");
    assert.equal(sums.length, 4);
    for (const line of sums) {
      assert.match(line, /^[0-9a-f]{64} {2}\S+$/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
