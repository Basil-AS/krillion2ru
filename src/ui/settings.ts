import { browser } from "wxt/browser";
import { readSettings, SETTINGS_KEY, type Settings } from "../core/settings";
import { myMemoryPermissions } from "../translation/mymemory";

export async function mountSettings(): Promise<void> {
  const toggle = document.querySelector<HTMLInputElement>("#enabled");
  const daily = document.querySelector<HTMLInputElement>("#experimental-daily");
  const status = document.querySelector<HTMLElement>("#status");
  const remote = document.querySelector<HTMLInputElement>("#remote-mymemory");
  const handoff = document.querySelector<HTMLInputElement>("#exact-native-handoff");
  const openOptions = document.querySelector<HTMLButtonElement>("#open-options");
  const consent = myMemoryPermissions(import.meta.env.FIREFOX);
  let remoteGranted = false;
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
    if (handoff) {
      handoff.checked = settings.exactNativeHandoff;
      handoff.disabled = busy || !available || !settings.enabled || !settings.experimentalDaily;
    }
    if (remote) {
      remote.checked = settings.remoteMyMemory && remoteGranted;
      remote.disabled = busy || !available || !settings.enabled || !settings.experimentalDaily;
    }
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
  const checkPermission = () => {
    if (!remote) return;
    void browser.permissions.contains(consent).then((granted) => {
      remoteGranted = granted;
      render();
    }, () => { remoteGranted = false; render(); });
  };
  if (remote) {
    browser.permissions.onRemoved.addListener(checkPermission);
    browser.permissions.onAdded.addListener(checkPermission);
  }
  window.addEventListener("pagehide", () => {
    browser.storage.onChanged.removeListener(onStorageChanged);
    if (remote) {
      browser.permissions.onRemoved.removeListener(checkPermission);
      browser.permissions.onAdded.removeListener(checkPermission);
    }
  }, { once: true });
  const requestedRevision = revision;
  render();
  try {
    const stored = await browser.storage.local.get(SETTINGS_KEY);
    if (revision === requestedRevision) settings = readSettings(stored[SETTINGS_KEY]);
    available = true;
    if (remote) remoteGranted = await browser.permissions.contains(consent).catch(() => false);
    status.textContent = "Настройки сохранены локально";
  } catch {
    status.textContent = "Не удалось прочитать настройки";
  } finally {
    busy = false;
    render();
  }
  const save = async (patch: Partial<Pick<Settings, "enabled" | "experimentalDaily" | "remoteMyMemory" | "exactNativeHandoff">>) => {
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
  handoff?.addEventListener("change", () => { void save({ exactNativeHandoff: handoff.checked }); });
  remote?.addEventListener("change", () => {
    if (busy || !available || !settings.enabled || !settings.experimentalDaily) {
      render();
      return;
    }
    if (!remote.checked) {
      remoteGranted = false;
      void browser.permissions.remove(consent).catch(() => false);
      void save({ remoteMyMemory: false });
      return;
    }
    // Call directly from the user gesture, before any asynchronous storage
    // access. Firefox requests the optional data and host consent together.
    busy = true;
    let pending: Promise<boolean>;
    try {
      pending = browser.permissions.request(consent);
    } catch {
      busy = false;
      remoteGranted = false;
      status.textContent = "Разрешение на сетевой перевод недоступно";
      render();
      return;
    }
    render();
    void pending.then((granted) => {
      busy = false;
      remoteGranted = granted;
      if (granted && settings.enabled && settings.experimentalDaily) {
        void save({ remoteMyMemory: true });
      } else {
        if (granted) void browser.permissions.remove(consent).catch(() => false);
        remoteGranted = false;
        status.textContent = "Сетевой перевод не включён";
        render();
      }
    }, () => {
      busy = false;
      remoteGranted = false;
      status.textContent = "Разрешение на сетевой перевод недоступно";
      render();
    });
  });
  openOptions?.addEventListener("click", () => {
    void browser.runtime.openOptionsPage().catch(() => {
      status.textContent = "Не удалось открыть настройки";
    });
  });
  const health = document.querySelector<HTMLElement>("#health");
  if (health) {
    void browser.runtime.sendMessage({ type: "health" }).then(
      (value) => { health.textContent = value?.status === "ready" ? "Локальный модуль готов" : "Локальный модуль недоступен"; },
      () => { health.textContent = "Локальный модуль недоступен"; },
    );
  }
}
