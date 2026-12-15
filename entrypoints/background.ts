import { browser } from "wxt/browser";

export default defineBackground(() => {
  // A read-only health endpoint for extension-owned pages. No page bridge,
  // gameplay access, credentials, timers, or network activity.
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
