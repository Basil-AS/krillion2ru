import { browser } from "wxt/browser";
import { readSettings, SETTINGS_KEY } from "../src/core/settings";
import { fetchMyMemory, MYMEMORY_PORT, MyMemoryBudget, myMemoryPermissions, validRemoteDraft } from "../src/translation/mymemory";

export default defineBackground(() => {
  const active = new Set<AbortController>();
  const budget = new MyMemoryBudget();
  const consent = myMemoryPermissions(import.meta.env.FIREFOX);
  const abortRemote = () => {
    for (const controller of active) controller.abort();
  };
  // Losing permission or turning the feature off aborts active HTTP work.
  browser.permissions.onRemoved.addListener(abortRemote);
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !(SETTINGS_KEY in changes)) return;
    const settings = readSettings(changes[SETTINGS_KEY]?.newValue);
    if (!settings.enabled || !settings.experimentalDaily || !settings.remoteMyMemory) abortRemote();
  });

  browser.runtime.onConnect.addListener((port) => {
    if (port.name !== MYMEMORY_PORT) return;
    const sender = port.sender;
    try {
      const url = new URL(sender?.url ?? "");
      if (sender?.id !== browser.runtime.id || sender.frameId !== 0 ||
          url.origin !== "https://krillion.io" || url.pathname !== "/") {
        port.disconnect();
        return;
      }
    } catch {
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
      if (typeof message !== "object" || message === null || !("text" in message) ||
          !validRemoteDraft(message.text) || active.size > 0) {
        reply(null);
        return;
      }
      const text = message.text;
      active.add(controller);
      void (async () => {
        try {
          const stored = await browser.storage.local.get(SETTINGS_KEY);
          const settings = readSettings(stored[SETTINGS_KEY]);
          if (!settings.enabled || !settings.experimentalDaily || !settings.remoteMyMemory ||
              !await browser.permissions.contains(consent) || controller.signal.aborted ||
              !budget.allow(text)) {
            reply(null);
            return;
          }
          // Independent backstop if the content script disappears or a
          // transport fault prevents the failover controller from cancelling.
          const deadline = AbortSignal.any([controller.signal, AbortSignal.timeout(800)]);
          const result = await fetchMyMemory(text, deadline);
          reply(deadline.aborted ? null : result);
        } catch {
          reply(null);
        } finally {
          active.delete(controller);
        }
      })();
    });
  });

  browser.runtime.onMessage.addListener((message, sender) => {
    if (
      sender.id === browser.runtime.id &&
      sender.url?.startsWith(browser.runtime.getURL("")) &&
      typeof message === "object" &&
      message !== null &&
      message.type === "health"
    ) {
      return Promise.resolve({ status: "ready", stage: "bootstrap" });
    }
    return undefined;
  });
});
