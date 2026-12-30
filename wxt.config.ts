import { readFileSync } from "node:fs";
import { defineConfig } from "wxt";
import { semverToManifestVersion } from "./scripts/version-map.mjs";

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
const manifestVersion = semverToManifestVersion(pkg.version);

export default defineConfig({
  zip: {
    excludeSources: ["test-results/**", "playwright-report/**", "coverage/**", "artifacts/**"],
  },
  manifest: ({ browser }) => ({
    name: "Krillion2RU",
    description: "Independent local-first Russian localization for Krillion.",
    version: manifestVersion,
    ...(browser === "chrome" ? { version_name: pkg.version } : {}),
    default_locale: "ru",
    icons: {
      16: "icons/icon-16.png",
      32: "icons/icon-32.png",
      48: "icons/icon-48.png",
      128: "icons/icon-128.png",
    },
    permissions: ["storage"],
    host_permissions: [
      "https://krillion.io/*",
      "https://translate.googleapis.com/*",
      "https://api.mymemory.translated.net/*",
    ],
    optional_host_permissions: [
      "https://translate.api.cloud.yandex.net/*",
      "https://api-free.deepl.com/*",
      "https://api.deepl.com/*",
      "https://libretranslate.com/*",
      "https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/*",
    ],
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    },
    web_accessible_resources: [
      {
        resources: ["fonts/pixelify-sans-cyrillic.woff2"],
        matches: ["https://krillion.io/*"],
      },
    ],
    ...(browser === "firefox"
      ? {
          browser_specific_settings: {
            gecko: {
              id: "krillion2ru@extensions.invalid",
              strict_min_version: "140.0",
              data_collection_permissions: { required: ["none"], optional: ["websiteContent"] },
            },
            gecko_android: { strict_min_version: "142.0" },
          },
        }
      : {}),
  }),
});
