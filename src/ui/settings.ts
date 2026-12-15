import { browser } from "wxt/browser";
import { readSettings, SETTINGS_KEY } from "../core/settings";

export async function mountSettings(): Promise<void> {
  const toggle = document.querySelector<HTMLInputElement>("#enabled");
  const status = document.querySelector<HTMLElement>("#status");
  if (!toggle || !status) return;
  toggle.disabled = true;
  try {
    const stored = await browser.storage.local.get(SETTINGS_KEY);
    toggle.checked = readSettings(stored[SETTINGS_KEY]).enabled;
    toggle.disabled = false;
    status.textContent = "Настройки сохранены локально";
  } catch {
    status.textContent = "Не удалось прочитать настройки";
    return;
  }
  const onStorageChanged: Parameters<typeof browser.storage.onChanged.addListener>[0] =
    (changes, area) => {
      if (area === "local" && SETTINGS_KEY in changes) {
        toggle.checked = readSettings(changes[SETTINGS_KEY]?.newValue).enabled;
      }
    };
  browser.storage.onChanged.addListener(onStorageChanged);
  window.addEventListener("pagehide", () => {
    browser.storage.onChanged.removeListener(onStorageChanged);
  }, { once: true });
  toggle.addEventListener("change", async () => {
    const enabled = toggle.checked;
    toggle.disabled = true;
    try {
      await browser.storage.local.set({
        [SETTINGS_KEY]: { schemaVersion: 1, enabled },
      });
      status.textContent = "Настройки сохранены локально";
    } catch {
      toggle.checked = !enabled;
      status.textContent = "Не удалось сохранить настройки";
    } finally {
      toggle.disabled = false;
    }
  });
  const health = document.querySelector<HTMLElement>("#health");
  if (health) {
    void browser.runtime.sendMessage({ type: "health" }).then(
      () => { health.textContent = "Локальный модуль готов"; },
      () => { health.textContent = "Локальный модуль недоступен"; },
    );
  }
}
