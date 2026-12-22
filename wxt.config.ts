import { defineConfig } from "wxt";

export default defineConfig({
  zip: {
    excludeSources: ["test-results/**", "playwright-report/**", "coverage/**", "artifacts/**"],
  },
  manifest: ({ browser }) => ({
    name: "Krillion2RU",
    description: "Independent local-first Russian localization for Krillion.",
    default_locale: "ru",
    icons: {
      16: "icons/icon-16.png",
      32: "icons/icon-32.png",
      48: "icons/icon-48.png",
      128: "icons/icon-128.png",
    },
    permissions: ["storage"],
    optional_host_permissions: [
      "https://api.mymemory.translated.net/*",
      "https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/*",
    ],
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self';",
    },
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
