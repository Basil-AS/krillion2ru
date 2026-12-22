import { browser } from "wxt/browser";
import { readSettings, SETTINGS_KEY } from "../src/core/settings";
import { clearTranslationCache, deleteBergamotPair, listInstalledBergamotPairs } from "../src/storage/idb";
import { BERGAMOT_PORT, BergamotBroker } from "../src/translation/bergamot-broker";
import { LocalBergamotEngine } from "../src/translation/bergamot-engine";
import { MYMEMORY_PORT, myMemoryPermissions } from "../src/translation/mymemory";
import { isDailySender, MyMemoryBroker } from "../src/translation/remote-broker";

export default defineBackground(() => {
  const consent = myMemoryPermissions(import.meta.env.FIREFOX);
  const broker = new MyMemoryBroker(async () => {
    const stored = await browser.storage.local.get(SETTINGS_KEY);
    const settings = readSettings(stored[SETTINGS_KEY]);
    return settings.enabled && settings.experimentalDaily && settings.remoteMyMemory &&
      await browser.permissions.contains(consent);
  });

  const bergamotEngine = new LocalBergamotEngine();
  const bergamotBroker = new BergamotBroker(async () => {
    const stored = await browser.storage.local.get(SETTINGS_KEY);
    const settings = readSettings(stored[SETTINGS_KEY]);
    return settings.enabled && settings.bergamotEnabled;
  }, bergamotEngine);

  const updateBadge = (enabled: boolean) => {
    const action = browser.action;
    if (!action || typeof action.setBadgeText !== "function") return;
    void action.setBadgeText({ text: enabled ? "RU" : "" }).catch(() => {});
    if (typeof action.setBadgeBackgroundColor === "function") {
      void action.setBadgeBackgroundColor({ color: enabled ? "#0e7490" : "#64748b" }).catch(() => {});
    }
  };

  void browser.storage.local.get(SETTINGS_KEY).then(
    (stored) => updateBadge(readSettings(stored[SETTINGS_KEY]).enabled),
    () => {},
  );

  // Losing permission or turning the feature off aborts active HTTP work.
  browser.permissions.onRemoved.addListener(() => broker.revoke());
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !(SETTINGS_KEY in changes)) return;
    const settings = readSettings(changes[SETTINGS_KEY]?.newValue);
    updateBadge(settings.enabled);
    if (!settings.enabled || !settings.experimentalDaily || !settings.remoteMyMemory) broker.revoke();
    if (!settings.enabled || !settings.bergamotEnabled) void bergamotEngine.unload().catch(() => {});
  });

  browser.runtime.onConnect.addListener((port) => {
    if (port.name === MYMEMORY_PORT) {
      if (!isDailySender(port.sender, browser.runtime.id)) {
        port.disconnect();
        return;
      }
      const controller = new AbortController();
      let used = false;
      let connected = true;
      const reply = (text: string | null) => {
        if (!connected) return;
        try { port.postMessage({ text }); } catch { /* disconnected */ }
      };
      port.onDisconnect.addListener(() => {
        connected = false;
        controller.abort();
      });
      port.onMessage.addListener((message: unknown) => {
        if (used || !connected) return;
        used = true;
        if (typeof message !== "object" || message === null || !("text" in message)) {
          reply(null);
          return;
        }
        void broker.request(message.text, controller.signal).then(reply, () => reply(null));
      });
      return;
    }

    if (port.name === BERGAMOT_PORT) {
      if (port.sender?.id !== browser.runtime.id) {
        port.disconnect();
        return;
      }
      const controller = new AbortController();
      let used = false;
      let connected = true;
      const reply = (text: string | null) => {
        if (!connected) return;
        try { port.postMessage({ text }); } catch { /* disconnected */ }
      };
      port.onDisconnect.addListener(() => {
        connected = false;
        controller.abort();
      });
      port.onMessage.addListener((message: unknown) => {
        if (used || !connected) return;
        used = true;
        void bergamotBroker.translate(message, controller.signal).then(
          (result) => reply(result.text),
          () => reply(null),
        );
      });
    }
  });

  browser.runtime.onMessage.addListener((message, sender) => {
    if (
      sender.id !== browser.runtime.id ||
      !sender.url?.startsWith(browser.runtime.getURL("")) ||
      typeof message !== "object" ||
      message === null ||
      !("type" in message)
    ) {
      return undefined;
    }
    const type = (message as { type: unknown }).type;
    if (type === "health") {
      return Promise.resolve({ status: "ready", stage: "bootstrap" });
    }
    if (type === "bergamot-status") {
      return listInstalledBergamotPairs().then((pairs) => ({ pairs }), () => ({ pairs: [] }));
    }
    if (type === "bergamot-delete") {
      const pair = (message as { pair?: unknown }).pair;
      if (pair !== "ru-en" && pair !== "en-ru") return Promise.resolve({ ok: false });
      return bergamotEngine
        .unload(pair)
        .then(() => deleteBergamotPair(pair))
        .then(() => ({ ok: true }), () => ({ ok: false }));
    }
    if (type === "cache-clear") {
      return clearTranslationCache().then(() => ({ ok: true }), () => ({ ok: false }));
    }
    return undefined;
  });
});
