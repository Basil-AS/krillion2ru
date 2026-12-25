import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { semverToManifestVersion } from "./version-map.mjs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const expectedVersion = semverToManifestVersion(pkg.version);

const EXPECTED_HOST_PERMISSIONS = [
  "https://api.mymemory.translated.net/*",
  "https://krillion.io/*",
  "https://translate.googleapis.com/*",
];

const EXPECTED_OPTIONAL_HOST_PERMISSIONS = [
  "https://api-free.deepl.com/*",
  "https://api.deepl.com/*",
  "https://libretranslate.com/*",
  "https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/*",
  "https://translate.api.cloud.yandex.net/*",
];

for (const target of ["chrome-mv3", "firefox-mv3"]) {
  const manifest = JSON.parse(readFileSync(`.output/${target}/manifest.json`, "utf8"));
  assert.equal(manifest.manifest_version, 3, target);
  assert.match(manifest.version, /^\d+\.\d+\.\d+\.\d+$/, target);
  assert.equal(manifest.version, expectedVersion, target);
  assert.deepEqual([...(manifest.permissions ?? [])].sort(), ["storage"], target);
  assert.deepEqual(manifest.optional_permissions ?? [], [], target);
  assert.deepEqual([...(manifest.host_permissions ?? [])].sort(), EXPECTED_HOST_PERMISSIONS, target);
  assert.deepEqual(
    [...(manifest.optional_host_permissions ?? [])].sort(),
    EXPECTED_OPTIONAL_HOST_PERMISSIONS,
    target,
  );
  assert.equal(
    manifest.content_security_policy?.extension_pages,
    "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    target,
  );
  const scopes = new Set((manifest.content_scripts ?? []).flatMap((script) => script.matches ?? []));
  assert.deepEqual([...scopes], ["https://krillion.io/*"], target);
  if (target === "chrome-mv3") {
    assert.equal(manifest.version_name, pkg.version, target);
  }
  if (target === "firefox-mv3") {
    assert.equal("version_name" in manifest, false, target);
    const settings = manifest.browser_specific_settings;
    assert.equal(settings?.gecko?.id, "krillion2ru@extensions.invalid");
    assert.equal(settings?.gecko?.strict_min_version, "140.0");
    assert.equal(settings?.gecko_android?.strict_min_version, "142.0");
    assert.deepEqual(settings?.gecko?.data_collection_permissions?.required, ["none"]);
    assert.deepEqual(settings?.gecko?.data_collection_permissions?.optional, ["websiteContent"]);
  }
  console.log(`${target}: MV3 / version ${manifest.version} / scope / permissions OK`);
}
