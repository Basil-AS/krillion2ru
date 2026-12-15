import { browser } from "wxt/browser";
import { NavigationLocalizer } from "../src/adapters/krillion/navigation";
import { readSettings, SETTINGS_KEY } from "../src/core/settings";

export default defineContentScript({
  matches: ["https://krillion.io/*"],
  runAt: "document_start",
  main(ctx) {
    const localizer = new NavigationLocalizer(document);
    let revision = 0;
    let disposed = false;

    const apply = (value: unknown) => {
      if (!disposed) localizer.setEnabled(readSettings(value).enabled);
    };

    const onChanged: Parameters<typeof browser.storage.onChanged.addListener>[0] =
      (changes, area) => {
        if (area !== "local" || !(SETTINGS_KEY in changes)) return;
        revision += 1;
        apply(changes[SETTINGS_KEY]?.newValue);
      };

    browser.storage.onChanged.addListener(onChanged);
    const requestedRevision = revision;
    void browser.storage.local.get(SETTINGS_KEY).then(
      (stored) => {
        if (revision === requestedRevision) apply(stored[SETTINGS_KEY]);
      },
      () => {
        // Settings unavailable: fail safely, leaving the original UI intact.
      },
    );

    ctx.addEventListener(document, "DOMContentLoaded", () => localizer.refresh());
    ctx.addEventListener(window, "wxt:locationchange", () => localizer.refresh());
    ctx.addEventListener(document, "visibilitychange", () => {
      if (!document.hidden) localizer.refresh();
    });
    ctx.onInvalidated(() => {
      disposed = true;
      browser.storage.onChanged.removeListener(onChanged);
      localizer.stop();
    });
  },
});
