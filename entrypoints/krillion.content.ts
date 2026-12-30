import { browser } from "wxt/browser";
import { DailyLocalizer } from "../src/adapters/krillion/daily";
import { NavigationLocalizer } from "../src/adapters/krillion/navigation";
import { PartyLocalizer } from "../src/adapters/krillion/party";
import { ReviewLocalizer } from "../src/adapters/krillion/review";
import { syncNativeFontTheme } from "../src/adapters/krillion/theme";
import { readSettings, SETTINGS_KEY } from "../src/core/settings";

export default defineContentScript({
  matches: ["https://krillion.io/*"],
  runAt: "document_idle",
  main(ctx) {
    const localizer = new NavigationLocalizer(document);
    const daily = new DailyLocalizer(document);
    const party = new PartyLocalizer(document);
    const review = new ReviewLocalizer(document);
    const refresh = () => {
      localizer.refresh();
      daily.refresh();
      party.refresh();
      review.refresh();
    };
    let revision = 0;
    let disposed = false;
    let hydrated = false;
    let pendingValue: unknown;
    let hasPending = false;
    let hydrateTimer: ReturnType<typeof setTimeout> | undefined;

    const applyNow = (value: unknown) => {
      if (disposed) return;
      const settings = readSettings(value);
      syncNativeFontTheme(document, settings.enabled);
      localizer.setEnabled(settings.enabled);
      daily.setWorkflow(settings);
      daily.setDisplayMode(settings.displayMode);
      daily.setBergamotEnabled(
        settings.enabled && settings.experimentalDaily &&
        (settings.bergamotEnabled || settings.provider === "bergamot"),
      );
      daily.setOnlineEnabled(
        settings.enabled && settings.experimentalDaily &&
        settings.autoTranslateOnline &&
        (settings.providerStrategy === "compare" || (settings.provider !== "bergamot" && settings.provider !== "native")),
      );
      daily.setRemoteEnabled(settings.enabled && settings.experimentalDaily && settings.remoteMyMemory);
      daily.setExactNativeHandoff(settings.enabled && settings.experimentalDaily && settings.exactNativeHandoff);
      daily.setEnabled(settings.enabled && settings.experimentalDaily);
      party.setEnabled(settings.enabled && settings.partyEnabled);
      review.setEnabled(settings.enabled && settings.reviewEnabled);
    };

    const apply = (value: unknown) => {
      if (disposed) return;
      if (!hydrated) {
        pendingValue = value;
        hasPending = true;
        return;
      }
      applyNow(value);
    };

    const markHydrated = () => {
      if (disposed || hydrated) return;
      hydrateTimer = setTimeout(() => {
        hydrateTimer = undefined;
        if (disposed || hydrated) return;
        hydrated = true;
        if (hasPending) {
          hasPending = false;
          applyNow(pendingValue);
        }
      }, 250);
    };

    if (document.readyState === "complete") {
      markHydrated();
    } else {
      ctx.addEventListener(window, "load", markHydrated, { once: true });
    }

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

    ctx.addEventListener(document, "DOMContentLoaded", refresh);
    ctx.addEventListener(window, "wxt:locationchange", refresh);
    ctx.addEventListener(window, "popstate", refresh);
    ctx.addEventListener(document, "visibilitychange", () => {
      if (!document.hidden) refresh();
      else daily.suspend();
    });
    ctx.onInvalidated(() => {
      disposed = true;
      if (hydrateTimer !== undefined) clearTimeout(hydrateTimer);
      browser.storage.onChanged.removeListener(onChanged);
      syncNativeFontTheme(document, false);
      localizer.stop();
      daily.stop();
      party.stop();
      review.stop();
    });
  },
});
