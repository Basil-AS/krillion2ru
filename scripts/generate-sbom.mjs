import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { semverToManifestVersion } from "./version-map.mjs";

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

export function generateReleaseMetadata(targetDir = ".output", nowIso = new Date().toISOString()) {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const bergamotLock = JSON.parse(readFileSync("vendor/bergamot/engine.lock.json", "utf8"));
  const manifestVersion = semverToManifestVersion(pkg.version);
  const outDir = resolve(targetDir);
  mkdirSync(outDir, { recursive: true });

  const devComponents = Object.entries(pkg.devDependencies ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, version]) => ({
      type: "library",
      name,
      version: String(version),
      scope: "optional",
      purl: `pkg:npm/${encodeURIComponent(name)}@${encodeURIComponent(String(version))}`,
    }));

  const cyclonedx = {
    bomFormat: "CycloneDX",
    specVersion: "1.5",
    version: 1,
    metadata: {
      timestamp: nowIso,
      component: {
        type: "application",
        name: pkg.name,
        version: pkg.version,
        licenses: [{ license: { id: "MIT" } }],
        properties: [{ name: "mv3:manifest_version", value: manifestVersion }],
      },
    },
    components: [
      {
        type: "library",
        name: bergamotLock.name,
        version: bergamotLock.release,
        licenses: [{ license: { id: bergamotLock.license } }],
        hashes: [
          { alg: "SHA-256", content: bergamotLock.decompressed.sha256 },
        ],
        externalReferences: [
          { type: "distribution", url: bergamotLock.attachment.url },
          { type: "vcs", url: bergamotLock.glue.source },
        ],
      },
      ...devComponents,
    ],
  };

  const spdx = {
    spdxVersion: "SPDX-2.3",
    dataLicense: "CC0-1.0",
    SPDXID: "SPDXRef-DOCUMENT",
    name: `${pkg.name}-${pkg.version}`,
    documentNamespace: `https://github.com/Basil-AS/krillion2ru/spdx/${pkg.version}`,
    creationInfo: {
      created: nowIso,
      creators: ["Tool: krillion2ru-generate-sbom"],
    },
    packages: [
      {
        SPDXID: "SPDXRef-Package-krillion2ru",
        name: pkg.name,
        versionInfo: pkg.version,
        downloadLocation: "https://github.com/Basil-AS/krillion2ru",
        filesAnalyzed: false,
        licenseConcluded: "MIT AND MPL-2.0",
        licenseDeclared: "MIT",
      },
      {
        SPDXID: "SPDXRef-Package-bergamot-translator",
        name: bergamotLock.name,
        versionInfo: bergamotLock.release,
        downloadLocation: bergamotLock.attachment.url,
        filesAnalyzed: false,
        licenseConcluded: bergamotLock.license,
        licenseDeclared: bergamotLock.license,
        checksums: [
          { algorithm: "SHA256", checksumValue: bergamotLock.decompressed.sha256 },
        ],
      },
    ],
  };

  const cdxPath = join(outDir, "cyclonedx.sbom.json");
  const spdxPath = join(outDir, "spdx.sbom.json");
  writeFileSync(cdxPath, `${JSON.stringify(cyclonedx, null, 2)}\n`, "utf8");
  writeFileSync(spdxPath, `${JSON.stringify(spdx, null, 2)}\n`, "utf8");

  const zipFiles = existsSync(outDir)
    ? readdirSync(outDir)
        .filter((f) => f.endsWith(".zip"))
        .sort()
        .map((f) => join(outDir, f))
    : [];

  const checksumTargets = [...zipFiles, cdxPath, spdxPath].sort((a, b) =>
    basename(a).localeCompare(basename(b)),
  );
  const sums = `${checksumTargets.map((f) => `${sha256File(f)}  ${basename(f)}`).join("\n")}\n`;
  const sumsPath = join(outDir, "SHA256SUMS.txt");
  writeFileSync(sumsPath, sums, "utf8");

  return { cdxPath, spdxPath, sumsPath, count: checksumTargets.length };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const targetDir = process.argv[2] ?? ".output";
  const result = generateReleaseMetadata(targetDir);
  console.log(
    `Generated SBOM (CycloneDX 1.5 + SPDX 2.3) and SHA256SUMS.txt (${result.count} entries) in ${targetDir}`,
  );
}
