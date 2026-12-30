import { runBenchmark } from "../src/translation/benchmark";
import { browser } from "wxt/browser";
import { readSettings, SETTINGS_KEY } from "../src/core/settings";
import { recordPersistedDiagnostic } from "../src/diagnostics/redacted";
import {
  type BergamotPair,
  clearTranslationCache,
  deleteBergamotPair,
  listInstalledBergamotPairs,
} from "../src/storage/idb";
import { BERGAMOT_PORT, BergamotBroker } from "../src/translation/bergamot-broker";
import { LocalBergamotEngine } from "../src/translation/bergamot-engine";
import {
  BergamotDownloadError,
  type BergamotErrorCode,
  bergamotDownloadPermissions,
  describeBergamotError,
  downloadAndInstallBergamotPair,
} from "../src/translation/bergamot-registry";
import { MYMEMORY_PORT, myMemoryPermissions } from "../src/translation/mymemory";
import {
  ONLINE_TRANSLATE_PORT,
  OnlineTranslationBroker,
  providerDisplayName,
} from "../src/translation/providers";
import { isDailySender, MyMemoryBroker } from "../src/translation/remote-broker";

type BergamotDownloadState = {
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

const IDLE_DOWNLOAD_STATE: BergamotDownloadState = {
  active: false,
  pairs: [],
  currentPair: null,
  stage: "idle",
  loadedBytes: 0,
  totalBytes: 0,
  percent: 0,
  errorCode: null,
  errorMessage: null,
};

export default defineBackground(() => {
  const consent = myMemoryPermissions(import.meta.env.FIREFOX);
  const bergamotPerm = bergamotDownloadPermissions();
  const getSettings = async () => {
    const stored = await browser.storage.local.get(SETTINGS_KEY);
    return readSettings(stored[SETTINGS_KEY]);
  };

  let downloadState: BergamotDownloadState = { ...IDLE_DOWNLOAD_STATE };
  let downloadAbort: AbortController | null = null;

  const broadcastDownloadState = () => {
    try {
      const maybe = browser.runtime.sendMessage({
        type: "bergamot-download-progress",
        state: { ...downloadState },
      });
      if (maybe && typeof (maybe as Promise<unknown>).catch === "function") {
        void (maybe as Promise<unknown>).catch(() => {});
      }
    } catch {
      // No open popup/options listeners.
    }
  };

  const runBackgroundDownload = async (requestedPairs: BergamotPair[]) => {
    const installed = new Set((await listInstalledBergamotPairs().catch(() => [])).map((p) => p.pair));
    const queue = requestedPairs.filter((pair) => !installed.has(pair));
    if (queue.length === 0) {
      downloadState = {
        ...IDLE_DOWNLOAD_STATE,
        stage: "done",
        percent: 100,
      };
      broadcastDownloadState();
      return;
    }

    const controller = new AbortController();
    downloadAbort = controller;
    downloadState = {
      active: true,
      pairs: [...queue],
      currentPair: queue[0] ?? null,
      stage: "model",
      loadedBytes: 0,
      totalBytes: 0,
      percent: 0,
      errorCode: null,
      errorMessage: null,
    };
    broadcastDownloadState();
    void recordPersistedDiagnostic(
      browser.storage.local,
      "bergamot_download_started",
      "background",
      "bergamot-v0.6.0",
      queue.join("_"),
    );

    try {
      for (let i = 0; i < queue.length; i += 1) {
        const pair = queue[i];
        if (!pair) continue;
        await downloadAndInstallBergamotPair(pair, {
          signal: controller.signal,
          onProgress: (p) => {
            const pairWeight = 1 / queue.length;
            const pairPct = typeof p.percent === "number" ? p.percent : 0;
            const overallPercent = Math.min(99, Math.round((i + pairPct / 100) * pairWeight * 100));
            downloadState = {
              active: true,
              pairs: [...queue],
              currentPair: pair,
              stage: p.stage,
              loadedBytes: p.loadedBytes ?? 0,
              totalBytes: p.totalBytes ?? 0,
              percent: overallPercent,
              errorCode: null,
              errorMessage: null,
            };
            broadcastDownloadState();
          },
        });
        void recordPersistedDiagnostic(
          browser.storage.local,
          "bergamot_download_done",
          "background",
          "bergamot-v0.6.0",
          `installed_${pair}`,
        );
      }

      // Enable local Bergamot automatically once models are installed.
      const current = await getSettings();
      if (!current.bergamotEnabled) {
        await browser.storage.local.set({
          [SETTINGS_KEY]: { ...current, bergamotEnabled: true },
        }).catch(() => {});
      }

      downloadState = {
        active: false,
        pairs: [...queue],
        currentPair: null,
        stage: "done",
        loadedBytes: downloadState.totalBytes,
        totalBytes: downloadState.totalBytes,
        percent: 100,
        errorCode: null,
        errorMessage: null,
      };
      broadcastDownloadState();
    } catch (error) {
      const code: BergamotErrorCode = error instanceof BergamotDownloadError
        ? error.code
        : controller.signal.aborted
          ? "aborted"
          : "network_error";
      const httpStatus = error instanceof BergamotDownloadError ? error.httpStatus : undefined;
      const errorMessage = describeBergamotError(code, httpStatus);
      downloadState = {
        active: false,
        pairs: [...queue],
        currentPair: downloadState.currentPair,
        stage: "error",
        loadedBytes: downloadState.loadedBytes,
        totalBytes: downloadState.totalBytes,
        percent: downloadState.percent,
        errorCode: code,
        errorMessage,
      };
      void recordPersistedDiagnostic(
        browser.storage.local,
        "bergamot_download_failed",
        "background",
        "bergamot-v0.6.0",
        httpStatus ? `${code}_${httpStatus}` : code,
      );
      broadcastDownloadState();
    } finally {
      if (downloadAbort === controller) downloadAbort = null;
    }
  };

  const broker = new MyMemoryBroker(async () => {
    const settings = await getSettings();
    return settings.enabled && settings.experimentalDaily && settings.remoteMyMemory &&
      await browser.permissions.contains(consent);
  });

  const onlineBroker = new OnlineTranslationBroker(getSettings, (input, init) => globalThis.fetch(input, init));

  const onlineControllers = new Set<AbortController>();
  const resetOnline = () => {
    for (const controller of onlineControllers) controller.abort();
    onlineBroker.resetHealth();
  };

  const bergamotEngine = new LocalBergamotEngine();
  const bergamotBroker = new BergamotBroker(async () => {
    const settings = await getSettings();
    return settings.enabled && (settings.bergamotEnabled || settings.provider === "bergamot" || settings.provider === "auto");
  }, bergamotEngine);

  const updateBadge = (enabled: boolean) => {
    const action = browser.action;
    if (!action || typeof action.setBadgeText !== "function") return;
    void action.setBadgeText({ text: enabled ? "RU" : "" }).catch(() => {});
    if (typeof action.setBadgeBackgroundColor === "function") {
      void action.setBadgeBackgroundColor({ color: enabled ? "#0e7490" : "#64748b" }).catch(() => {});
    }
  };

  void getSettings().then((settings) => updateBadge(settings.enabled), () => {});

  browser.runtime.onInstalled.addListener((details) => {
    if (details.reason === "update") {
      void clearTranslationCache().catch(() => {});
    }
  });

  // Losing permission or turning the feature off aborts active HTTP work.
  browser.permissions.onRemoved.addListener(() => {
    broker.revoke();
    resetOnline();
  });
  browser.permissions.onAdded.addListener(() => onlineBroker.resetHealth());
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !(SETTINGS_KEY in changes)) return;
    const settings = readSettings(changes[SETTINGS_KEY]?.newValue);
    const previous = readSettings(changes[SETTINGS_KEY]?.oldValue);
    const onlineConfig = (value: typeof settings) => [
      value.enabled, value.experimentalDaily, value.autoTranslateOnline, value.remoteMyMemory,
      value.provider, value.providerStrategy, value.compareProviders, value.shareQuestionContext,
      value.yandexApiKey, value.yandexFolderId, value.deeplApiKey, value.libreUrl, value.libreApiKey,
    ];
    if (JSON.stringify(onlineConfig(settings)) !== JSON.stringify(onlineConfig(previous))) resetOnline();
    updateBadge(settings.enabled);
    if (!settings.enabled || !settings.experimentalDaily || !settings.remoteMyMemory) broker.revoke();
    if (!settings.enabled) void bergamotEngine.unload().catch(() => {});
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

    if (port.name === ONLINE_TRANSLATE_PORT) {
      if (port.sender?.id !== browser.runtime.id) {
        port.disconnect();
        return;
      }
      const controller = new AbortController();
      onlineControllers.add(controller);
      let used = false;
      let connected = true;
      const reply = (payload: { text: string | null; provider: string; cached: boolean }) => {
        if (!connected) return;
        try { port.postMessage(payload); } catch { /* disconnected */ }
      };
      port.onDisconnect.addListener(() => {
        connected = false;
        controller.abort();
        onlineControllers.delete(controller);
      });
      port.onMessage.addListener((message: unknown) => {
        if (used || !connected) return;
        used = true;
        void onlineBroker.translate(message, controller.signal).then(
          reply,
          () => reply({ text: null, provider: "", cached: false }),
        ).finally(() => onlineControllers.delete(controller));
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

  let benchmarkRunning = false;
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
    if (type === "bergamot-status" || type === "bergamot-download-status") {
      return listInstalledBergamotPairs().then(
        (pairs) => ({ pairs, download: { ...downloadState } }),
        () => ({ pairs: [], download: { ...downloadState } }),
      );
    }
    if (type === "bergamot-download-start") {
      const rawPairs = (message as { pairs?: unknown }).pairs;
      const requested: BergamotPair[] = Array.isArray(rawPairs)
        ? rawPairs.filter((p): p is BergamotPair => p === "ru-en" || p === "en-ru")
        : ["ru-en", "en-ru"];
      const pairs: BergamotPair[] = requested.length > 0 ? [...new Set(requested)] : ["ru-en", "en-ru"];
      return (async () => {
        if (downloadState.active) {
          return { ok: true, started: false, state: { ...downloadState } };
        }
        const hasPerm = await browser.permissions.contains(bergamotPerm).catch(() => false);
        if (!hasPerm) {
          const errorMessage = describeBergamotError("permission_denied");
          downloadState = {
            ...IDLE_DOWNLOAD_STATE,
            stage: "error",
            errorCode: "permission_denied",
            errorMessage,
          };
          void recordPersistedDiagnostic(
            browser.storage.local,
            "bergamot_permission_denied",
            "background",
            "bergamot-v0.6.0",
            "missing_host_permission",
          );
          return { ok: false, started: false, errorCode: "permission_denied", state: { ...downloadState } };
        }
        void runBackgroundDownload(pairs);
        return { ok: true, started: true, state: { ...downloadState } };
      })();
    }
    if (type === "bergamot-download-cancel") {
      downloadAbort?.abort();
      return Promise.resolve({ ok: true, state: { ...downloadState } });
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
    if (type === "provider-benchmark") {
      if (benchmarkRunning) return Promise.resolve({ results: [] });
      benchmarkRunning = true;
      return (async () => {
        try {
          const settings = await getSettings();
          if (!settings.enabled || !settings.autoTranslateOnline || settings.providerStrategy !== "compare") return { results: [] };
          return { results: await runBenchmark(onlineBroker, settings.compareProviders,
            (message as { extended?: unknown }).extended === true, AbortSignal.timeout(120_000)) };
        } finally { benchmarkRunning = false; }
      })();
    }
    if (type === "provider-health-check") {
      const probeNetwork = Boolean((message as { probeNetwork?: unknown }).probeNetwork);
      return (async () => {
        const settings = await getSettings();
        if (!settings.enabled) {
          return { ok: false, state: "warn", badge: "Выкл", summary: "Расширение выключено" };
        }
        if (settings.provider === "bergamot") {
          if (downloadState.active) {
            return {
              ok: false,
              state: "warn",
              badge: `Загрузка ${downloadState.percent}%`,
              summary: `Загрузка офлайн-модели ${downloadState.currentPair ?? ""}: ${downloadState.percent}%`,
            };
          }
          const pairs = await listInstalledBergamotPairs().catch(() => []);
          const hasRuEn = pairs.some((p) => p.pair === "ru-en");
          const hasEnRu = pairs.some((p) => p.pair === "en-ru");
          if (hasRuEn && hasEnRu) {
            return { ok: true, state: "ok", badge: "Офлайн OK", summary: "Bergamot: обе модели (RU↔EN) установлены" };
          }
          const missing = [!hasRuEn ? "RU→EN" : "", !hasEnRu ? "EN→RU" : ""].filter(Boolean).join(", ");
          return {
            ok: false,
            state: "warn",
            badge: "Нет моделей",
            summary: `Bergamot: скачайте модели (${missing})`,
          };
        }
        if (settings.provider === "native") {
          return {
            ok: true,
            state: "ok",
            badge: "Браузер",
            summary: "Встроенный переводчик браузера (Chrome/Edge)",
          };
        }
        if (settings.provider === "yandex" && !settings.yandexApiKey) {
          return { ok: false, state: "err", badge: "Нет ключа", summary: "Yandex: укажите API-ключ в настройках" };
        }
        if (settings.provider === "deepl" && !settings.deeplApiKey) {
          return { ok: false, state: "err", badge: "Нет ключа", summary: "DeepL: укажите API-ключ в настройках" };
        }
        if (!settings.autoTranslateOnline && !settings.remoteMyMemory) {
          return {
            ok: true,
            state: "warn",
            badge: "Словарь",
            summary: "Онлайн-перевод выключен — работает локальный словарь",
          };
        }
        if (!probeNetwork) {
          if (settings.providerStrategy === "compare") {
            return { ok: true, state: "ok", badge: "Сравнение", summary: "Работают выбранные сервисы; при сбое остаются доступные варианты" };
          }
          const status = onlineBroker.status(settings);
          if (!status.next) {
            return { ok: false, state: "warn", badge: "Пауза", summary: "Все онлайн-сервисы временно недоступны; повторная проверка после паузы" };
          }
          const label = providerDisplayName(status.next);
          if (status.preferred && status.next !== status.preferred) {
            return { ok: true, state: "warn", badge: `Резерв: ${label}`, summary: `${providerDisplayName(status.preferred)} временно недоступен → ${label}. Автовозврат после паузы.` };
          }
          return { ok: true, state: "ok", badge: label, summary: `Готов: ${label}` };
        }
        const started = Date.now();
        const probe = await onlineBroker.translate(
          { text: "кот", sourceLang: "ru", targetLang: "en", contextCategory: "general" },
          AbortSignal.timeout(4000),
        );
        const ms = Date.now() - started;
        if (probe.text) {
          const name = providerDisplayName(probe.provider);
          return {
            ok: true,
            state: "ok",
            badge: `${name} OK`,
            summary: `Работает: ${name} (${ms} мс${probe.cached ? ", кэш" : ""})`,
          };
        }
        return {
          ok: false,
          state: "err",
          badge: "Недоступен",
          summary: "Онлайн-переводчик не ответил — проверьте сеть, API-ключ или переключитесь на Bergamot",
        };
      })();
    }
    return undefined;
  });
});
