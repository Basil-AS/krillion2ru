import { browser } from "wxt/browser";
import { readSettings, SETTINGS_KEY, type Settings } from "../core/settings";

export async function mountSettings(): Promise<void> {
  const toggle = document.querySelector<HTMLInputElement>("#enabled");
  const daily = document.querySelector<HTMLInputElement>("#experimental-daily");
  const status = document.querySelector<HTMLElement>("#status");
  if (!toggle || !daily || !status) return;
  let settings = readSettings(undefined);
  let revision = 0;
  let busy = true;
  let available = false;
  const render = () => {
    toggle.checked = settings.enabled;
    daily.checked = settings.experimentalDaily;
    toggle.disabled = busy || !available;
    daily.disabled = busy || !available || !settings.enabled;
  };
  const onStorageChanged: Parameters<typeof browser.storage.onChanged.addListener>[0] =
    (changes, area) => {
      if (area === "local" && SETTINGS_KEY in changes) {
        revision += 1;
        settings = readSettings(changes[SETTINGS_KEY]?.newValue);
        available = true;
        render();
      }
    };
  browser.storage.onChanged.addListener(onStorageChanged);
  window.addEventListener("pagehide", () => {
    browser.storage.onChanged.removeListener(onStorageChanged);
  }, { once: true });
  const requestedRevision = revision;
  render();
  try {
    const stored = await browser.storage.local.get(SETTINGS_KEY);
    if (revision === requestedRevision) settings = readSettings(stored[SETTINGS_KEY]);
    available = true;
    status.textContent = "Настройки сохранены локально";
  } catch {
    status.textContent = "Не удалось прочитать настройки";
  } finally {
    busy = false;
    render();
  }
  const save = async (patch: Partial<Pick<Settings, "enabled" | "experimentalDaily">>) => {
    if (busy || !available) return;
    busy = true;
    const requested = revision;
    const previous = settings;
    settings = { ...settings, ...patch };
    render();
    try {
      const stored = await browser.storage.local.get(SETTINGS_KEY);
      const next = { ...readSettings(stored[SETTINGS_KEY]), ...patch };
      await browser.storage.local.set({ [SETTINGS_KEY]: next });
      if (revision === requested) settings = next;
      status.textContent = "Настройки сохранены локально";
    } catch {
      if (revision === requested) settings = previous;
      status.textContent = "Не удалось сохранить настройки";
    } finally {
      busy = false;
      render();
    }
  };
  toggle.addEventListener("change", () => { void save({ enabled: toggle.checked }); });
  daily.addEventListener("change", () => { void save({ experimentalDaily: daily.checked }); });
  const health = document.querySelector<HTMLElement>("#health");
  if (health) {
    void browser.runtime.sendMessage({ type: "health" }).then(
      (value) => { health.textContent = value?.status === "ready" ? "Локальный модуль готов" : "Локальный модуль недоступен"; },
      () => { health.textContent = "Локальный модуль недоступен"; },
    );
  }
}
