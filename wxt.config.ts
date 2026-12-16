import { defineConfig } from "wxt";

export default defineConfig({
  manifest: ({ browser }) => ({
    name: "Krillion2RU",
    description: "Independent local-first Russian localization for Krillion.",
    permissions: ["storage"],
    optional_host_permissions: ["https://api.mymemory.translated.net/*"],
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
