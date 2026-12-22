import { browser } from "wxt/browser";
import { type DisplayMode, readSettings, SETTINGS_KEY, type Settings } from "../core/settings";
import { diagnostics } from "../diagnostics/redacted";
import type { BergamotPair, BergamotPairSummary } from "../storage/idb";
import {
  bergamotDownloadPermissions,
  downloadAndInstallBergamotPair,
  importLocalBergamotPair,
} from "../translation/bergamot-registry";
import { myMemoryPermissions } from "../translation/mymemory";

type SettingsPatch = Partial<
  Pick<
    Settings,
    | "enabled"
    | "experimentalDaily"
    | "remoteMyMemory"
    | "exactNativeHandoff"
    | "displayMode"
    | "partyEnabled"
    | "reviewEnabled"
    | "bergamotEnabled"
  >
>;

function downloadJson(filename: string, text: string): void {
  const blob = new Blob([text], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function mountSettings(): Promise<void> {
  const toggle = document.querySelector<HTMLInputElement>("#enabled");
  const daily = document.querySelector<HTMLInputElement>("#experimental-daily");
  const party = document.querySelector<HTMLInputElement>("#party-enabled");
  const review = document.querySelector<HTMLInputElement>("#review-enabled");
  const displayMode = document.querySelector<HTMLSelectElement>("#display-mode");
  const bergamotToggle = document.querySelector<HTMLInputElement>("#bergamot-enabled");
  const status = document.querySelector<HTMLElement>("#status");
  const remote = document.querySelector<HTMLInputElement>("#remote-mymemory");
  const handoff = document.querySelector<HTMLInputElement>("#exact-native-handoff");
  const openOptions = document.querySelector<HTMLButtonElement>("#open-options");
  const clearCacheBtn = document.querySelector<HTMLButtonElement>("#clear-cache");
  const exportDiagBtn = document.querySelector<HTMLButtonElement>("#export-diagnostics");
  const resetBtn = document.querySelector<HTMLButtonElement>("#reset-settings");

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
    if (party) {
      party.checked = settings.partyEnabled;
      party.disabled = busy || !available || !settings.enabled;
    }
    if (review) {
      review.checked = settings.reviewEnabled;
      review.disabled = busy || !available || !settings.enabled;
    }
    if (displayMode) {
      displayMode.value = settings.displayMode;
      displayMode.disabled = busy || !available || !settings.enabled;
    }
    if (bergamotToggle) {
      bergamotToggle.checked = settings.bergamotEnabled;
      bergamotToggle.disabled = busy || !available || !settings.enabled;
    }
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

  const save = async (patch: SettingsPatch) => {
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
  party?.addEventListener("change", () => { void save({ partyEnabled: party.checked }); });
  review?.addEventListener("change", () => { void save({ reviewEnabled: review.checked }); });
  bergamotToggle?.addEventListener("change", () => { void save({ bergamotEnabled: bergamotToggle.checked }); });
  displayMode?.addEventListener("change", () => {
    const val = displayMode.value as DisplayMode;
    if (val === "ru" || val === "bilingual" || val === "original") {
      void save({ displayMode: val });
    }
  });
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

  // Bergamot model status, opt-in download, local import, and deletion
  const refreshBergamotStatus = async () => {
    const ruEnLabel = document.querySelector<HTMLElement>("#bergamot-status-ru-en");
    const enRuLabel = document.querySelector<HTMLElement>("#bergamot-status-en-ru");
    if (!ruEnLabel && !enRuLabel) return;
    try {
      const response = (await browser.runtime.sendMessage({ type: "bergamot-status" })) as {
        pairs?: BergamotPairSummary[];
      };
      const map = new Map<BergamotPair, BergamotPairSummary>();
      for (const item of response?.pairs ?? []) map.set(item.pair, item);
      for (const pair of ["ru-en", "en-ru"] as const) {
        const label = document.querySelector<HTMLElement>(`#bergamot-status-${pair}`);
        const delBtn = document.querySelector<HTMLButtonElement>(`#bergamot-delete-${pair}`);
        const info = map.get(pair);
        const title = pair === "ru-en" ? "RU → EN" : "EN → RU";
        if (label) {
          label.textContent = info
            ? `${title}: установлена (${(info.totalBytes / (1024 * 1024)).toFixed(1)} МБ)`
            : `${title}: не установлена`;
        }
        if (delBtn) delBtn.hidden = !info;
      }
    } catch {
      if (ruEnLabel) ruEnLabel.textContent = "RU → EN: статус недоступен";
      if (enRuLabel) enRuLabel.textContent = "EN → RU: статус недоступен";
    }
  };
  void refreshBergamotStatus();

  for (const pair of ["ru-en", "en-ru"] as const) {
    const dlBtn = document.querySelector<HTMLButtonElement>(`#bergamot-download-${pair}`);
    const delBtn = document.querySelector<HTMLButtonElement>(`#bergamot-delete-${pair}`);
    dlBtn?.addEventListener("click", () => {
      // Request optional host permission directly from user gesture before awaiting.
      const perm = bergamotDownloadPermissions();
      void browser.permissions.request(perm).then(async (granted) => {
        if (!granted) {
          status.textContent = "Доступ к хосту моделей Mozilla не предоставлен";
          return;
        }
        dlBtn.disabled = true;
        try {
          await downloadAndInstallBergamotPair(pair, {
            onProgress: (p) => {
              status.textContent = `Загрузка модели ${pair}: ${p.stage}…`;
            },
          });
          diagnostics.record("adapter_attached", "options", "bergamot-v0.6.0", `installed_${pair}`);
          status.textContent = `Модель ${pair} проверена по SHA-256 и установлена локально`;
          await refreshBergamotStatus();
        } catch {
          diagnostics.record("provider_unavailable", "options", "bergamot-v0.6.0", `failed_${pair}`);
          status.textContent = `Не удалось загрузить или проверить модель ${pair}`;
        } finally {
          dlBtn.disabled = false;
        }
      }, () => {
        status.textContent = "Не удалось запросить разрешение на загрузку моделей";
      });
    });
    delBtn?.addEventListener("click", () => {
      void browser.runtime.sendMessage({ type: "bergamot-delete", pair }).then(async () => {
        status.textContent = `Модель ${pair} удалена`;
        await refreshBergamotStatus();
      }, () => {
        status.textContent = `Не удалось удалить модель ${pair}`;
      });
    });
  }

  const importBtn = document.querySelector<HTMLButtonElement>("#bergamot-import-btn");
  importBtn?.addEventListener("click", async () => {
    const pairSelect = document.querySelector<HTMLSelectElement>("#bergamot-import-pair");
    const modelInput = document.querySelector<HTMLInputElement>("#bergamot-import-model");
    const lexInput = document.querySelector<HTMLInputElement>("#bergamot-import-lex");
    const vocabInput = document.querySelector<HTMLInputElement>("#bergamot-import-vocab");
    const pair = pairSelect?.value === "en-ru" ? "en-ru" : "ru-en";
    const modelFile = modelInput?.files?.[0];
    const lexFile = lexInput?.files?.[0];
    const vocabFile = vocabInput?.files?.[0];
    if (!modelFile || !lexFile || !vocabFile) {
      status.textContent = "Выберите все три файла модели (.bin, .s2t.bin, .spm)";
      return;
    }
    importBtn.disabled = true;
    try {
      const [model, lex, vocab] = await Promise.all([
        modelFile.arrayBuffer(),
        lexFile.arrayBuffer(),
        vocabFile.arrayBuffer(),
      ]);
      await importLocalBergamotPair({ pair, model, lex, vocab });
      status.textContent = `Локальная модель ${pair} проверена по SHA-256 и сохранена`;
      await refreshBergamotStatus();
    } catch {
      status.textContent = "Ошибка проверки SHA-256 при импорте файлов модели";
    } finally {
      importBtn.disabled = false;
    }
  });

  clearCacheBtn?.addEventListener("click", () => {
    void browser.runtime.sendMessage({ type: "cache-clear" }).then(() => {
      status.textContent = "L2-кэш переводов очищен";
    }, () => {
      status.textContent = "Не удалось очистить кэш";
    });
  });

  exportDiagBtn?.addEventListener("click", () => {
    const json = diagnostics.exportJson();
    downloadJson("krillion2ru-diagnostics-redacted.json", json);
    status.textContent = "Обезличенная диагностика экспортирована";
  });

  resetBtn?.addEventListener("click", () => {
    diagnostics.record("settings_reset", "options");
    const defaults = readSettings(undefined);
    void save({
      enabled: defaults.enabled,
      experimentalDaily: defaults.experimentalDaily,
      remoteMyMemory: defaults.remoteMyMemory,
      exactNativeHandoff: defaults.exactNativeHandoff,
      displayMode: defaults.displayMode,
      partyEnabled: defaults.partyEnabled,
      reviewEnabled: defaults.reviewEnabled,
      bergamotEnabled: defaults.bergamotEnabled,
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
