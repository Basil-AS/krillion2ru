import { DEFAULT_HOTKEYS, readCompareProviders, readHotkeys, type AnswerMode, type Hotkeys, type ProviderStrategy, type SelectionPolicy } from "../core/answer-workflow";
import { browser } from "wxt/browser";
import {
  DEFAULT_LIBRE_URL,
  type DisplayMode,
  readSettings,
  SETTINGS_KEY,
  type Settings,
  type TranslationProviderId,
} from "../core/settings";
import {
  exportPersistedDiagnosticsJson,
  recordPersistedDiagnostic,
} from "../diagnostics/redacted";
import type { BergamotPair, BergamotPairSummary } from "../storage/idb";
import {
  type BergamotErrorCode,
  bergamotDownloadPermissions,
  describeBergamotError,
  importLocalBergamotPair,
} from "../translation/bergamot-registry";
import { myMemoryPermissions } from "../translation/mymemory";
import type { BenchmarkResult } from "../translation/benchmark";
import { isAllowedLibreUrl, providerDisplayName } from "../translation/providers";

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
    | "autoTranslateOnline"
    | "provider"
    | "yandexApiKey"
    | "yandexFolderId"
    | "deeplApiKey"
    | "libreUrl"
    | "libreApiKey"
    | "answerMode"
    | "providerStrategy"
    | "selectionPolicy"
    | "compareProviders"
    | "hotkeysEnabled"
    | "hotkeys"
    | "shareQuestionContext"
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
  const quickBenchmark = document.querySelector<HTMLButtonElement>("#benchmark-quick");
  const extendedBenchmark = document.querySelector<HTMLButtonElement>("#benchmark-extended");
  const benchmarkResults = document.querySelector<HTMLElement>("#benchmark-results");
  let benchmarkBusy = false;
  const answerMode = document.querySelector<HTMLSelectElement>("#answer-mode");
  const strategy = document.querySelector<HTMLSelectElement>("#provider-strategy");
  const selection = document.querySelector<HTMLSelectElement>("#selection-policy");
  const compareBox = document.querySelector<HTMLElement>("#compare-settings");
  const compareStatus = document.querySelector<HTMLElement>("#compare-status");
  const compareSelects = [1, 2].map((number) => document.querySelector<HTMLSelectElement>(`#compare-provider-${number}`));
  const shareContext = document.querySelector<HTMLInputElement>("#share-question-context");
  const hotkeysEnabled = document.querySelector<HTMLInputElement>("#hotkeys-enabled");
  const hotkeyStatus = document.querySelector<HTMLElement>("#hotkey-status");
  const hotkeyInputs = (Object.keys(DEFAULT_HOTKEYS) as (keyof Hotkeys)[]).map((key) => ({ key, input: document.querySelector<HTMLInputElement>(`#hotkey-${key}`) }));
  const toggle = document.querySelector<HTMLInputElement>("#enabled");
  const daily = document.querySelector<HTMLInputElement>("#experimental-daily");
  const party = document.querySelector<HTMLInputElement>("#party-enabled");
  const review = document.querySelector<HTMLInputElement>("#review-enabled");
  const displayMode = document.querySelector<HTMLSelectElement>("#display-mode");
  const autoOnline = document.querySelector<HTMLInputElement>("#auto-translate-online");
  const providerSelect = document.querySelector<HTMLSelectElement>("#provider-select");
  const yandexKeyInput = document.querySelector<HTMLInputElement>("#yandex-api-key");
  const yandexFolderInput = document.querySelector<HTMLInputElement>("#yandex-folder-id");
  const deeplKeyInput = document.querySelector<HTMLInputElement>("#deepl-api-key");
  const libreUrlInput = document.querySelector<HTMLInputElement>("#libre-url");
  const libreKeyInput = document.querySelector<HTMLInputElement>("#libre-api-key");
  const providerKeyBox = document.querySelector<HTMLElement>("#provider-key-box");
  const providerKeyFields = document.querySelector<HTMLElement>("#provider-key-fields");
  const editKeysBtn = document.querySelector<HTMLButtonElement>("#edit-provider-keys");
  const keyStatus = document.querySelector<HTMLElement>("#provider-key-status");
  const keyGroups = document.querySelectorAll<HTMLElement>("[data-provider-key-group]");
  const saveKeysBtn = document.querySelector<HTMLButtonElement>("#save-provider-keys");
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
  let editingKeys = false;
  let draftProvider = settings.provider;
  const dirtyKeys = new Set<HTMLInputElement>();
  const keyInputs = [
    [yandexKeyInput, "yandexApiKey"],
    [yandexFolderInput, "yandexFolderId"],
    [deeplKeyInput, "deeplApiKey"],
    [libreUrlInput, "libreUrl"],
    [libreKeyInput, "libreApiKey"],
  ] as const;
  const resetKeyEditor = () => {
    editingKeys = false;
    dirtyKeys.clear();
    if (keyStatus) keyStatus.textContent = "Ключи хранятся локально.";
  };
  for (const [input] of keyInputs) {
    input?.addEventListener("input", () => {
      dirtyKeys.add(input);
      if (keyStatus) keyStatus.textContent = "Ключи хранятся локально.";
    });
  }

  const keyAnchor = document.createComment("provider configuration");
  providerKeyBox?.before(keyAnchor);
  const keyEditorProvider = (): TranslationProviderId => settings.providerStrategy === "compare"
    ? settings.compareProviders.find((id) => (id === "deepl" && !settings.deeplApiKey) || (id === "yandex" && !settings.yandexApiKey)) ?? settings.provider
    : settings.provider;
  const renderKeyEditor = () => {
    if (!providerKeyBox || !providerKeyFields || !editKeysBtn) return;
    const provider = keyEditorProvider();
    const missingComparedKey = settings.providerStrategy === "compare" && settings.compareProviders.some((id) => id === provider) && ((provider === "deepl" && !settings.deeplApiKey) || (provider === "yandex" && !settings.yandexApiKey));
    if (missingComparedKey && compareBox && providerKeyBox.parentElement !== compareBox) compareBox.append(providerKeyBox);
    else if (!missingComparedKey && keyAnchor.nextSibling !== providerKeyBox) keyAnchor.after(providerKeyBox);
    if (draftProvider !== provider) {
      draftProvider = provider;
      resetKeyEditor();
    }
    const autoManager = provider === "auto" && !document.body.classList.contains("popup");
    const needsKey = (provider === "yandex" && !settings.yandexApiKey)
      || (provider === "deepl" && !settings.deeplApiKey);
    const libre = provider === "libretranslate";
    const relevant = autoManager || libre || provider === "yandex" || provider === "deepl";
    const showFields = relevant && (needsKey || libre || editingKeys);
    const disabled = busy || !available || !settings.enabled;
    providerKeyBox.hidden = !available || !relevant;
    providerKeyFields.hidden = !showFields;
    editKeysBtn.hidden = !relevant || needsKey || libre;
    editKeysBtn.disabled = disabled;
    editKeysBtn.setAttribute("aria-expanded", String(showFields));
    editKeysBtn.textContent = editingKeys ? "Отменить" : autoManager ? "Настроить API-ключи" : "Ключ сохранён · Изменить";
    for (const group of keyGroups) {
      group.hidden = !showFields || (!autoManager && group.dataset.providerKeyGroup !== provider);
    }
    for (const [input, key] of keyInputs) {
      if (!input) continue;
      const visible = showFields && !input.closest<HTMLElement>("[data-provider-key-group]")?.hidden;
      input.disabled = disabled || !visible;
      if (!visible) input.value = "";
      else if (!dirtyKeys.has(input)) input.value = settings[key];
    }
    if (saveKeysBtn) saveKeysBtn.disabled = disabled || !showFields;
  };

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
    if (autoOnline) {
      autoOnline.checked = settings.autoTranslateOnline;
      autoOnline.disabled = busy || !available || !settings.enabled || !settings.experimentalDaily;
    }
    if (providerSelect) {
      providerSelect.value = settings.provider;
      providerSelect.disabled = busy || !available || !settings.enabled;
    }
    const disabled = busy || !available || !settings.enabled;
    if (answerMode) { answerMode.value = settings.answerMode; answerMode.disabled = disabled; }
    if (strategy) { strategy.value = settings.providerStrategy; strategy.disabled = disabled; }
    if (compareBox) compareBox.hidden = settings.providerStrategy !== "compare";
    if (selection) { selection.value = settings.selectionPolicy; selection.disabled = disabled; }
    compareSelects.forEach((select, index) => {
      if (!select) return;
      select.value = settings.compareProviders[index] ?? "";
      select.disabled = disabled || !settings.autoTranslateOnline;
      for (const option of select.options) option.disabled = !!option.value && settings.compareProviders[1-index] === option.value;
    });
    if (compareStatus) {
      const missing = settings.compareProviders.filter((id) => (id === "deepl" && !settings.deeplApiKey) || (id === "yandex" && !settings.yandexApiKey));
      compareStatus.textContent = !settings.autoTranslateOnline ? "Онлайн-перевод выключен." : missing.length
        ? "Для выбранного API нужен ключ — заполните поле ниже." : settings.compareProviders.length === 0 ? "Выберите до двух сервисов." : "";
    }
    for (const button of [quickBenchmark, extendedBenchmark]) if (button) button.disabled = disabled || benchmarkBusy || !settings.autoTranslateOnline || settings.providerStrategy !== "compare" || !settings.compareProviders.length;
    if (shareContext) { shareContext.checked = settings.shareQuestionContext; shareContext.disabled = disabled || !settings.autoTranslateOnline; }
    if (hotkeysEnabled) { hotkeysEnabled.checked = settings.hotkeysEnabled; hotkeysEnabled.disabled = disabled; }
    for (const { key, input } of hotkeyInputs) if (input) { input.value = settings.hotkeys[key]; input.disabled = disabled || !settings.hotkeysEnabled; }
    renderKeyEditor();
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
    if (busy || !available) return false;
    busy = true;
    let saved = false;
    const requested = revision;
    const previous = settings;
    settings = { ...settings, ...patch };
    render();
    try {
      const stored = await browser.storage.local.get(SETTINGS_KEY);
      const next = { ...readSettings(stored[SETTINGS_KEY]), ...patch };
      await browser.storage.local.set({ [SETTINGS_KEY]: next });
      saved = true;
      if (revision === requested) settings = next;
      status.textContent = "Настройки сохранены локально";
    } catch {
      if (revision === requested) settings = previous;
      status.textContent = "Не удалось сохранить настройки";
    } finally {
      busy = false;
      render();
    }
    return saved;
  };

  const benchmark = async (extended: boolean) => {
    if (benchmarkBusy || !benchmarkResults || !settings.compareProviders.length) return;
    benchmarkBusy = true;
    render();
    benchmarkResults.textContent = "Проверка…";
    try {
      const response = await browser.runtime.sendMessage({ type: "provider-benchmark", extended }) as { results?: BenchmarkResult[] };
      benchmarkResults.replaceChildren();
      for (const result of response.results ?? []) {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = `${providerDisplayName(result.provider)} · ${result.direction.toUpperCase()} · Ответы ${result.successful}/${result.attempts} · Эталон ${result.matches}/${result.attempts} · p50 ${result.p50 ?? "—"} мс · выб. p95 ${result.p95 ?? "—"} мс`;
        details.append(summary);
        for (const example of result.examples) {
          const item = document.createElement("p");
          item.textContent = `${example.source} → ${example.output ?? "нет ответа"} (${example.elapsedMs} мс). Эталон: ${example.accepted.join(" / ")}`;
          details.append(item);
        }
        benchmarkResults.append(details);
      }
      if (!benchmarkResults.children.length) benchmarkResults.textContent = "Нет результатов: проверьте настройки и выбранные сервисы.";
    } catch { benchmarkResults.textContent = "Проверка не завершена."; }
    finally { benchmarkBusy = false; render(); }
  };
  quickBenchmark?.addEventListener("click", () => { void benchmark(false); });
  extendedBenchmark?.addEventListener("click", () => { void benchmark(true); });
  answerMode?.addEventListener("change", () => { void save({ answerMode: answerMode.value as AnswerMode }); });
  strategy?.addEventListener("change", () => { void save({ providerStrategy: strategy.value as ProviderStrategy }); });
  selection?.addEventListener("change", () => { void save({ selectionPolicy: selection.value as SelectionPolicy }); });
  for (const select of compareSelects) select?.addEventListener("change", () => {
    void save({ compareProviders: readCompareProviders(compareSelects.map((item) => item?.value)) });
  });
  shareContext?.addEventListener("change", () => { void save({ shareQuestionContext: shareContext.checked }); });
  hotkeysEnabled?.addEventListener("change", () => { void save({ hotkeysEnabled: hotkeysEnabled.checked }); });
  for (const { key, input } of hotkeyInputs) input?.addEventListener("change", () => {
    const proposed = { ...settings.hotkeys, [key]: input.value.trim() };
    const validated = readHotkeys(proposed);
    if (Object.keys(proposed).some((name) => proposed[name as keyof Hotkeys] !== validated[name as keyof Hotkeys])) {
      if (hotkeyStatus) hotkeyStatus.textContent = "Недопустимое или повторяющееся сочетание.";
      input.value = settings.hotkeys[key];
      return;
    }
    if (hotkeyStatus) hotkeyStatus.textContent = "";
    void save({ hotkeys: validated });
  });
  toggle.addEventListener("change", () => { void save({ enabled: toggle.checked }); });
  daily.addEventListener("change", () => { void save({ experimentalDaily: daily.checked }); });
  party?.addEventListener("change", () => { void save({ partyEnabled: party.checked }); });
  review?.addEventListener("change", () => { void save({ reviewEnabled: review.checked }); });
  autoOnline?.addEventListener("change", () => { void save({ autoTranslateOnline: autoOnline.checked }); });
  providerSelect?.addEventListener("change", () => {
    void save({ provider: providerSelect.value as TranslationProviderId });
  });
  bergamotToggle?.addEventListener("change", () => { void save({ bergamotEnabled: bergamotToggle.checked }); });
  displayMode?.addEventListener("change", () => {
    const val = displayMode.value as DisplayMode;
    if (val === "ru" || val === "bilingual" || val === "original") {
      void save({ displayMode: val });
    }
  });
  handoff?.addEventListener("change", () => { void save({ exactNativeHandoff: handoff.checked }); });

  editKeysBtn?.addEventListener("click", () => {
    if (busy || !available) return;
    if (editingKeys) resetKeyEditor();
    else editingKeys = true;
    render();
  });

  saveKeysBtn?.addEventListener("click", async () => {
    if (busy || !available || !settings.enabled || providerKeyFields?.hidden) return;
    const provider = keyEditorProvider();
    const all = provider === "auto" && !document.body.classList.contains("popup");
    const patch: SettingsPatch = {};
    const origins: string[] = [];
    const setKeyStatus = (message: string) => {
      if (keyStatus) keyStatus.textContent = message;
      status.textContent = message;
    };

    const changed = (...inputs: Array<HTMLInputElement | null>) =>
      inputs.some((input) => input !== null && dirtyKeys.has(input));

    if (provider === "yandex" || (all && changed(yandexKeyInput, yandexFolderInput))) {
      const key = yandexKeyInput?.value.trim() ?? "";
      if (!all && !key && !settings.yandexApiKey) {
        setKeyStatus("Введите API-ключ Yandex Cloud");
        yandexKeyInput?.focus();
        return;
      }
      Object.assign(patch, { yandexApiKey: key, yandexFolderId: yandexFolderInput?.value.trim() ?? "" });
      if (key) origins.push("https://translate.api.cloud.yandex.net/*");
    }
    if (provider === "deepl" || (all && changed(deeplKeyInput))) {
      const key = deeplKeyInput?.value.trim() ?? "";
      if (!all && !key && !settings.deeplApiKey) {
        setKeyStatus("Введите API-ключ DeepL");
        deeplKeyInput?.focus();
        return;
      }
      Object.assign(patch, { deeplApiKey: key });
      if (key) origins.push(key.endsWith(":fx") ? "https://api-free.deepl.com/*" : "https://api.deepl.com/*");
    }
    if (provider === "libretranslate" || (all && changed(libreUrlInput, libreKeyInput))) {
      const libreUrl = libreUrlInput?.value.trim() || DEFAULT_LIBRE_URL;
      if (!isAllowedLibreUrl(libreUrl)) {
        setKeyStatus("Укажите HTTPS URL или локальный HTTP-адрес");
        libreUrlInput?.focus();
        return;
      }
      Object.assign(patch, { libreUrl, libreApiKey: libreKeyInput?.value.trim() ?? "" });
      if (new URL(libreUrl).origin === "https://libretranslate.com") {
        origins.push("https://libretranslate.com/*");
      }
    }
    if (Object.keys(patch).length === 0) {
      setKeyStatus("Изменений нет");
      return;
    }

    busy = true;
    render();
    let granted = false;
    try {
      // Request only the selected service's declared origins, directly from the click.
      granted = origins.length === 0 || await browser.permissions.request({ origins });
    } catch {
      // Keep the draft and report the failed permission request below.
    } finally {
      busy = false;
      render();
    }
    if (!granted) {
      setKeyStatus("Доступ к переводчику не предоставлен. Ключ не сохранён.");
      return;
    }
    if (await save(patch)) {
      resetKeyEditor();
      render();
      if (keyStatus) keyStatus.textContent = "Настройки сохранены локально.";
      void refreshHealth(false);
    } else {
      setKeyStatus("Не удалось сохранить ключ");
    }
  });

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
  type DownloadStatePayload = {
    active: boolean;
    pairs: BergamotPair[];
    currentPair: BergamotPair | null;
    stage: "idle" | "model" | "lex" | "vocab" | "verifying" | "saving" | "done" | "error";
    loadedBytes: number;
    totalBytes: number;
    percent: number;
    errorCode: BergamotErrorCode | null;
    errorMessage: string | null;
  };

  const STAGE_LABELS: Record<string, string> = {
    model: "модель",
    lex: "лексикон",
    vocab: "словарь",
    verifying: "проверка SHA-256",
    saving: "сохранение",
  };

  const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;

  const formatDownloadSummary = (dl: DownloadStatePayload): string => {
    const pairLabel = dl.currentPair === "en-ru" ? "EN→RU" : dl.currentPair === "ru-en" ? "RU→EN" : "RU↔EN";
    const stageLabel = STAGE_LABELS[dl.stage] ?? dl.stage;
    const sizeInfo = dl.totalBytes > 0 ? ` (${formatMb(dl.loadedBytes)} / ${formatMb(dl.totalBytes)})` : "";
    return `Загрузка ${pairLabel} (${stageLabel}): ${dl.percent}%${sizeInfo}`;
  };

  const dlAllBtn = document.querySelector<HTMLButtonElement>("#bergamot-download-all");
  const dlCancelBtn = document.querySelector<HTMLButtonElement>("#bergamot-cancel");
  const progressWrap = document.querySelector<HTMLElement>("#bergamot-progress-wrap");
  const progressBar = document.querySelector<HTMLProgressElement>("#bergamot-progress");
  const progressText = document.querySelector<HTMLElement>("#bergamot-progress-text");
  const popupBergamotBox = document.querySelector<HTMLElement>("#popup-bergamot-box");
  const popupBergamotStatus = document.querySelector<HTMLElement>("#popup-bergamot-status");
  const popupBergamotProgress = document.querySelector<HTMLProgressElement>("#popup-bergamot-progress");
  const popupBergamotDownload = document.querySelector<HTMLButtonElement>("#popup-bergamot-download");
  const popupBergamotCancel = document.querySelector<HTMLButtonElement>("#popup-bergamot-cancel");

  let lastDownloadState: DownloadStatePayload | null = null;

  const applyDownloadUi = (dl: DownloadStatePayload | undefined, pairs: BergamotPairSummary[] = []) => {
    if (dl) lastDownloadState = dl;
    const active = Boolean(dl?.active);
    const installed = new Set(pairs.map((p) => p.pair));
    const hasBoth = installed.has("ru-en") && installed.has("en-ru");

    if (dlAllBtn) {
      dlAllBtn.disabled = active;
      dlAllBtn.hidden = !active && hasBoth;
    }
    if (dlCancelBtn) dlCancelBtn.hidden = !active;
    for (const pair of ["ru-en", "en-ru"] as const) {
      const btn = document.querySelector<HTMLButtonElement>(`#bergamot-download-${pair}`);
      if (btn) btn.disabled = active;
    }
    if (progressWrap && progressBar && progressText) {
      if (active && dl) {
        progressWrap.hidden = false;
        progressBar.value = dl.percent;
        progressText.textContent = formatDownloadSummary(dl);
      } else if (dl?.stage === "error" && dl.errorMessage) {
        progressWrap.hidden = false;
        progressBar.value = dl.percent;
        progressText.textContent = dl.errorMessage;
      } else {
        progressWrap.hidden = true;
      }
    }
    if (popupBergamotProgress) {
      popupBergamotProgress.hidden = !active;
      if (active && dl) popupBergamotProgress.value = dl.percent;
    }
    if (popupBergamotCancel) popupBergamotCancel.hidden = !active;
    if (popupBergamotDownload) {
      popupBergamotDownload.disabled = active;
      if (active) popupBergamotDownload.hidden = false;
    }
    if (popupBergamotStatus && dl) {
      if (active) {
        popupBergamotStatus.textContent = formatDownloadSummary(dl);
      } else if (dl.stage === "error" && dl.errorMessage) {
        popupBergamotStatus.textContent = dl.errorMessage;
      }
    }
  };

  const refreshBergamotStatus = async () => {
    const ruEnLabel = document.querySelector<HTMLElement>("#bergamot-status-ru-en");
    const enRuLabel = document.querySelector<HTMLElement>("#bergamot-status-en-ru");
    if (!ruEnLabel && !enRuLabel) return;
    try {
      const response = (await browser.runtime.sendMessage({ type: "bergamot-download-status" })) as {
        pairs?: BergamotPairSummary[];
        download?: DownloadStatePayload;
      };
      const pairs = response?.pairs ?? [];
      const map = new Map<BergamotPair, BergamotPairSummary>();
      for (const item of pairs) map.set(item.pair, item);
      for (const pair of ["ru-en", "en-ru"] as const) {
        const label = document.querySelector<HTMLElement>(`#bergamot-status-${pair}`);
        const delBtn = document.querySelector<HTMLButtonElement>(`#bergamot-delete-${pair}`);
        const info = map.get(pair);
        const title = pair === "ru-en" ? "RU → EN" : "EN → RU";
        if (label) {
          label.textContent = info
            ? `${title}: установлена (${formatMb(info.totalBytes)})`
            : `${title}: не установлена`;
        }
        if (delBtn) delBtn.hidden = !info;
      }
      applyDownloadUi(response?.download, pairs);
    } catch {
      if (ruEnLabel) ruEnLabel.textContent = "RU → EN: статус недоступен";
      if (enRuLabel) enRuLabel.textContent = "EN → RU: статус недоступен";
    }
  };
  void refreshBergamotStatus();

  const startOptionsDownload = (pairs: BergamotPair[]) => {
    const perm = bergamotDownloadPermissions();
    void browser.permissions.request(perm).then(async (granted) => {
      if (!granted) {
        const msg = describeBergamotError("permission_denied");
        status.textContent = msg;
        void recordPersistedDiagnostic(
          browser.storage.local,
          "bergamot_permission_denied",
          "options",
          "bergamot-v0.6.0",
          "user_declined",
        );
        return;
      }
      const res = (await browser.runtime.sendMessage({
        type: "bergamot-download-start",
        pairs,
      })) as { ok?: boolean; state?: DownloadStatePayload; errorCode?: BergamotErrorCode } | undefined;
      if (res?.state) applyDownloadUi(res.state);
      if (res?.ok) {
        status.textContent = "Фоновая загрузка офлайн-моделей запущена…";
      } else {
        status.textContent = res?.state?.errorMessage ?? describeBergamotError(res?.errorCode ?? "network_error");
      }
    }, () => {
      status.textContent = "Не удалось запросить разрешение на загрузку моделей";
    });
  };

  dlAllBtn?.addEventListener("click", () => startOptionsDownload(["ru-en", "en-ru"]));
  dlCancelBtn?.addEventListener("click", () => {
    void browser.runtime.sendMessage({ type: "bergamot-download-cancel" }).catch(() => {});
  });
  popupBergamotCancel?.addEventListener("click", () => {
    void browser.runtime.sendMessage({ type: "bergamot-download-cancel" }).catch(() => {});
  });

  if (typeof location !== "undefined" && location.hash === "#bergamot-download") {
    const section = document.querySelector<HTMLElement>("#bergamot-section");
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "center" });
      section.style.outline = "2px solid #0e7490";
      status.textContent = "Нажмите «Скачать обе модели (RU↔EN)» для подтверждения доступа к models Mozilla";
    }
  }

  for (const pair of ["ru-en", "en-ru"] as const) {
    const dlBtn = document.querySelector<HTMLButtonElement>(`#bergamot-download-${pair}`);
    const delBtn = document.querySelector<HTMLButtonElement>(`#bergamot-delete-${pair}`);
    dlBtn?.addEventListener("click", () => startOptionsDownload([pair]));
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
      void recordPersistedDiagnostic(
        browser.storage.local,
        "bergamot_download_done",
        "options",
        "bergamot-v0.6.0",
        `imported_${pair}`,
      );
      status.textContent = `Локальная модель ${pair} проверена по SHA-256 и сохранена`;
      await refreshBergamotStatus();
    } catch {
      void recordPersistedDiagnostic(
        browser.storage.local,
        "bergamot_download_failed",
        "options",
        "bergamot-v0.6.0",
        `import_failed_${pair}`,
      );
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
    void exportPersistedDiagnosticsJson(browser.storage.local).then((json) => {
      downloadJson("krillion2ru-diagnostics-redacted.json", json);
      status.textContent = "Обезличенная диагностика экспортирована";
    });
  });

  resetBtn?.addEventListener("click", () => {
    void recordPersistedDiagnostic(browser.storage.local, "settings_reset", "options");
    resetKeyEditor();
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
      autoTranslateOnline: defaults.autoTranslateOnline,
      provider: defaults.provider,
      yandexApiKey: defaults.yandexApiKey,
      yandexFolderId: defaults.yandexFolderId,
      deeplApiKey: defaults.deeplApiKey,
      libreUrl: defaults.libreUrl,
      libreApiKey: defaults.libreApiKey,
      answerMode: defaults.answerMode,
      providerStrategy: defaults.providerStrategy,
      selectionPolicy: defaults.selectionPolicy,
      compareProviders: defaults.compareProviders,
      hotkeysEnabled: defaults.hotkeysEnabled,
      hotkeys: defaults.hotkeys,
      shareQuestionContext: defaults.shareQuestionContext,
    });
  });

  openOptions?.addEventListener("click", () => {
    void browser.runtime.openOptionsPage().catch(() => {
      status.textContent = "Не удалось открыть настройки";
    });
  });

  const health = document.querySelector<HTMLElement>("#health");
  const healthBadge = document.querySelector<HTMLElement>("#provider-health-badge");
  const checkStatusBtn = document.querySelector<HTMLButtonElement>("#check-status-btn");

  const syncPopupBergamotBox = async () => {
    if (!popupBergamotBox || !popupBergamotStatus || !popupBergamotDownload) return;
    const showBox =
      settings.provider === "bergamot" ||
      settings.bergamotEnabled ||
      Boolean(lastDownloadState?.active);
    popupBergamotBox.hidden = !showBox;
    if (!showBox) return;
    try {
      const response = (await browser.runtime.sendMessage({ type: "bergamot-download-status" })) as {
        pairs?: BergamotPairSummary[];
        download?: DownloadStatePayload;
      };
      const pairs = response?.pairs ?? [];
      const installed = new Set(pairs.map((p) => p.pair));
      const hasRuEn = installed.has("ru-en");
      const hasEnRu = installed.has("en-ru");
      if (response?.download?.active) {
        applyDownloadUi(response.download, pairs);
        return;
      }
      if (hasRuEn && hasEnRu) {
        popupBergamotStatus.textContent = "Офлайн-модели: установлены (RU↔EN)";
        popupBergamotDownload.hidden = true;
      } else {
        const missing = [!hasRuEn ? "RU→EN" : "", !hasEnRu ? "EN→RU" : ""].filter(Boolean).join(", ");
        popupBergamotStatus.textContent = response?.download?.stage === "error" && response.download.errorMessage
          ? response.download.errorMessage
          : `Офлайн-модели: не скачаны (${missing})`;
        popupBergamotDownload.hidden = false;
      }
      applyDownloadUi(response?.download, pairs);
    } catch {
      popupBergamotStatus.textContent = "Офлайн-модели: статус недоступен";
      popupBergamotDownload.hidden = false;
    }
  };

  const refreshHealth = async (probeNetwork = false) => {
    await syncPopupBergamotBox();
    if (!health && !healthBadge) return;
    if (probeNetwork && checkStatusBtn) {
      checkStatusBtn.disabled = true;
      if (health) health.textContent = "Проверка переводчика…";
    }
    try {
      const res = (await browser.runtime.sendMessage({
        type: "provider-health-check",
        probeNetwork,
      })) as { ok?: boolean; state?: string; badge?: string; summary?: string } | undefined;
      if (healthBadge && res?.badge) {
        healthBadge.textContent = res.badge;
        healthBadge.dataset.state = res.state ?? (res.ok ? "ok" : "err");
      }
      if (health && res?.summary) {
        health.textContent = res.summary;
      }
    } catch {
      if (healthBadge) {
        healthBadge.textContent = "Ошибка";
        healthBadge.dataset.state = "err";
      }
      if (health) health.textContent = "Локальный модуль недоступен";
    } finally {
      if (checkStatusBtn) checkStatusBtn.disabled = false;
    }
  };

  browser.runtime.onMessage.addListener((message) => {
    if (
      typeof message !== "object" ||
      message === null ||
      (message as { type?: unknown }).type !== "bergamot-download-progress"
    ) {
      return;
    }
    const dl = (message as { state?: DownloadStatePayload }).state;
    if (!dl) return;
    applyDownloadUi(dl);
    if (dl.active) {
      status.textContent = formatDownloadSummary(dl);
    } else if (dl.stage === "done") {
      status.textContent = "Офлайн-модели RU↔EN проверены по SHA-256 и готовы";
      void refreshBergamotStatus();
      void refreshHealth(false);
    } else if (dl.stage === "error") {
      status.textContent = dl.errorMessage ?? "Ошибка загрузки офлайн-моделей";
      void refreshBergamotStatus();
      void refreshHealth(false);
    }
  });

  popupBergamotDownload?.addEventListener("click", () => {
    const perm = bergamotDownloadPermissions();
    void browser.permissions.contains(perm).then(async (hasPerm) => {
      if (!hasPerm) {
        // In Chrome, calling permissions.request() from a popup immediately closes the popup
        // before its callback runs. Open the options page where the permission prompt stays alive.
        const url = browser.runtime.getURL("/options.html#bergamot-download" as never);
        if (browser.tabs?.create) {
          await browser.tabs.create({ url });
        } else {
          await browser.runtime.openOptionsPage();
        }
        return;
      }
      const res = (await browser.runtime.sendMessage({
        type: "bergamot-download-start",
        pairs: ["ru-en", "en-ru"],
      })) as { ok?: boolean; state?: DownloadStatePayload; errorCode?: BergamotErrorCode } | undefined;
      if (res?.state) applyDownloadUi(res.state);
      if (res?.ok) {
        status.textContent = "Фоновая загрузка офлайн-моделей запущена…";
      } else {
        status.textContent = res?.state?.errorMessage ?? describeBergamotError(res?.errorCode ?? "network_error");
      }
    }, () => {
      status.textContent = "Не удалось проверить разрешение на загрузку моделей";
    });
  });

  checkStatusBtn?.addEventListener("click", () => {
    void refreshHealth(true);
  });

  providerSelect?.addEventListener("change", () => {
    setTimeout(() => void refreshHealth(false), 60);
  });
  toggle.addEventListener("change", () => {
    setTimeout(() => void refreshHealth(false), 60);
  });
  autoOnline?.addEventListener("change", () => {
    setTimeout(() => void refreshHealth(false), 60);
  });

  void refreshHealth(false);
}
