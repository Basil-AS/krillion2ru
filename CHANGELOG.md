# Changelog

## Unreleased

## 0.9.0-beta.10 (2026-12-30)

Предварительный релиз (`manifest.version: 0.9.0.210`): кириллический шрифт `Kr2TerminalCyr`, построенный 1-в-1 в точной пиксельной сетке, метриках и CRT-сканлайнах оригинального `VT323` сайта `krillion.io`.

- **Точный шрифт `VT323` для кириллицы (`public/fonts/kr2-terminal-cyr.woff2`, 5.5 КБ, SIL OFL-1.1)**: заменён `Pixelify Sans` на `Kr2TerminalCyr` — 20 совпадающих букв (`А, В, Е, Ё, К, М, Н, О, Р, С, Т, Х, а, е, ё, о, р, с, у, х`) скопированы 1-в-1 из контуров `VT323`, остальные 47 кириллических символов отрисованы в той же сетке `40×40` (`adv=400`, `capHeight=560`, `xHeight=400`) с идентичными CRT-сканлайнами.

## 0.9.0-beta.9 (2026-12-30)

Предварительный релиз (`manifest.version: 0.9.0.209`): надёжная фоновая загрузка офлайн-моделей Bergamot с живым прогрессом и персистентной диагностикой, параллельные варианты всех сервисов в режиме «Авто» + кликабельный транслит, фикс зависания вопросов с разделителями тысяч (`10,000+` ↔ `10 000+`), крупный оригинальный EN-текст и нативный пиксельный шрифт для кириллицы.

- **Офлайн-модели Bergamot (background download)**: загрузка перенесена в фоновый сервис-воркер (`entrypoints/background.ts`) — переживает закрытие Popup, показывает прогресс в процентах и мегабайтах (`<progress>`), поддерживает отмену, точные коды ошибок (`permission_denied`, `http_error`, `network_error`, `sha256_mismatch`, `size_mismatch`, `storage_error`), авто-включение после установки и безопасный переход из Popup в `options.html#bergamot-download` для выдачи host-разрешения.
- **Персистентная диагностика (`src/diagnostics/redacted.ts`)**: обезличенные категориальные события (до 50 записей, без PII, текстов и URL) сохраняются в `browser.storage.local` между Popup, Options и Background, так что экспорт JSON всегда содержит актуальную историю.
- **Фикс вопросов с числами (`src/translation/providers.ts`)**: нормализация разделителей тысяч (`10,000+` ↔ `10 000+` / `10\u00a0000+` / `10000+`) в `preservesNumericTokens` устранила отклонение и зависание перевода вопросов вида `Name a city or town that starts with S (10,000+ residents)`.
- **Режим «Авто» и транслитерация**: параллельный опрос всех доступных сервисов с автоматическим выбором лучшего (`DeepL > Yandex > Google > Bergamot > MyMemory`) и отображением всех вариантов рядом; добавлен кликабельный чип `Транслит`, который не выбирается по умолчанию, но переключается в 1 клик.
- **Нативная типографика и вёрстка**: встроен компактный кириллический пиксельный шрифт `Pixelify Sans` (5 КБ, SIL OFL-1.1) в `--font-display` / `--font-mono-ui` (латиница остаётся в оригинальном `VT323`), увеличен оригинальный EN-текст под вопросом (`clamp(19px, 2.4vw, 24px)`), панель `[data-kr2-daily]` оформлена в стиле игры и строго выровнена по ширине строки ввода с кнопками.

## 0.9.0-beta.8 (2026-12-28)

Предварительный релиз (`manifest.version: 0.9.0.208`): обновлённый README со скриншотами живой игры и интерфейса, схемой архитектуры Mermaid, таблицей горячих клавиш и чистым CSS-линтингом.

- **Документация и витрина (`README.md`, `docs/assets/`)**: добавлены 4 обезличенных скриншота (`live-daily.png`, `popup-dark.png`, `popup-light.png`, `options-dark.png`), Mermaid-схема конвейера перевода, таблица горячих клавиш; убраны упоминания неподдерживаемых платформ.
- **Качество кода**: устранено последнее предупреждение Biome `noDescendingSpecificity` в `src/ui/settings.css` (`0` ошибок, `0` предупреждений).

## 0.9.0-beta.7 (2026-12-27)

Консолидированный предварительный релиз (`manifest.version: 0.9.0.207`): усиленный контракт публикации в магазины (CWS API v2 + AMO v5), финальные доработки доступности WCAG 2.2 AA и актуальные закреплённые GitHub Actions v7.

- **Доступность (WCAG 2.2 AA / `ui-ux-pro-max`)**: атомарные объявления статус-бейджа (`role="status" aria-atomic="true"`), защита компактных бейджей от переполнения на узких экранах и `scroll-padding-block: 16px` для гарантированной видимости фокуса.
- **Контракт публикации в магазины (`scripts/store-publish.mjs`)**: ожидание терминального статуса асинхронной загрузки в Chrome Web Store v2, раздельная загрузка исходников и проверка совместимости Desktop/Android в AMO v5, защита от конкурирующих операций (19/19 релизных тестов).
- **Инфраструктура CI/CD**: обновлены и закреплены по SHA `actions/checkout` v7.0.1, `actions/setup-node` v7.2.0 и `actions/upload-artifact` v7.0.2; `actionlint` (0 ошибок), `zizmor --offline` (0 находок), `shellcheck` (0 предупреждений).

## 0.9.0-beta.6 (2026-12-27)

Предварительный релиз (`manifest.version: 0.9.0.206`): полная переработка дизайн-системы Popup и Options, glassmorphic-панель перевода в игре, локализация всех оставшихся экранов и усиление безопасности релизного CI.

- **Дизайн-система Popup и Options**: цельная океаническая/светлая палитра (`WCAG 2.2 AA`, `320px` без горизонтального скролла, `44px` на сенсорных экранах), современные pill-переключатели вместо сырых чекбоксов, кастомные селекты с шевроном, статусные бейджи с индикатором, брендовая шапка с иконкой и двухколоночные сетки для парных настроек и горячих клавиш.
- **Игровая панель (`[data-kr2-daily]`)**: полупрозрачный glassmorphic-фон (`backdrop-filter: blur(10px)`), разделённая визуальная иерархия кнопок (пилюля режима ответа, градиентная CTA-кнопка готового перевода, округлые чипы вариантов при неоднозначности).
- **Полное покрытие живого сайта**: переведены оставшиеся статические строки на `/unlimited/classic`, `/archive`, `/packs` и статусы комнат в `/party` (`N/M · в лобби / в игре`).
- **Безопасность CI**: отключён кэш пакетного менеджера в привилегированном `.github/workflows/release.yml` (`zizmor --offline`: 0 находок, `actionlint`: 0 ошибок, `shellcheck`: 0 предупреждений).

## 0.9.0-beta.5 (2026-12-27)

Предварительный релиз (`manifest.version: 0.9.0.205`): режимы ответа (Авто / Перевод / Транслит / Оригинал), настраиваемые горячие клавиши, параллельное сравнение переводчиков, встроенная настройка ключей, улучшенная локализация живого интерфейса и автоочистка L2-кэша при обновлении.

- **Режимы ответа и горячие клавиши**: 4 режима ответа (`Авто`, `Перевод`, читаемая ASCII-транслитерация, `Оригинал`), переключение в игре и настраиваемые горячие клавиши без обхода нативной отправки игры.
- **Отказоустойчивость и сравнение переводчиков**: резервирование времени под следующий сервис при сбое/лимите/ошибке ключа, карантин проблемного провайдера и автовозврат после паузы; опциональное параллельное сравнение до 2 онлайн-сервисов + локального переводчика с дедупликацией и ручным выбором при расхождениях; опциональный контекст вопроса для DeepL с отдельным согласием; встроенный 6/24-кейсовый бенчмарк в Options.
- **Точность игры слов и терминологии**: алфавитные маркеры `[KRLATIN*]` вместо числовых плейсхолдеров (защита типографских кавычек, букв и суффиксов `-ing`, `-ed`, `Q`, `Z`), сохранение примеров и суффиксов в заданиях с национальностями, локальный перевод ограничений по буквам и выверенные формулировки категорий.
- **Живой интерфейс и UX**: полная локализация интро (`.ds-tagline`, `.ds-subline`), обратимый перевод placeholder поля ввода (`type one answer…` → `введите ответ…`), локализация настроек комнаты и чата Puffer Party (без имён и сообщений), улучшенная кириллическая типографика меню `#site-menu`, выравнивание панели ответа по фактическому ряду контролов, увеличение мелкой строки EN-оригинала до `14px`, компактный `300×392 px` popup с встроенным вводом ключей.
- **Надёжность и кэш**: автоматическая очистка L2-кэша IndexedDB при обновлении расширения (`runtime.onInstalled`), миграция `biome.json` (0 предупреждений) и расширенный retry для транзиентной ошибки запуска Android `os error 11` в CI.

## 0.9.0-beta.1 (2026-12-22)

Первый публичный бета-релиз (`manifest.version: 0.9.0.201`) независимого локального MV3-расширения русской локализации для `https://krillion.io/` (Chrome Desktop, Firefox Desktop 140+, Firefox Android 142+, Zen).

- **Локализация игры и сущностей**: 90+ шаблонов вопросов с сохранением числовых ограничений и wordplay, 220+ фактологических CC0/Wikidata-сущностей с явным разрешением неоднозначности, режимы `ru` / `bilingual` / `original`, обратимая локализация вердиктов и опциональная подстановка в одно действие по `Dive` / `Enter`.
- **Офлайн-перевод Bergamot v0.6.0 (WASM, MPL-2.0)** и **IndexedDB L2-кэш**: закреплённые SHA-256 весов и моделей `ru-en` / `en-ru` (`base-memory`), загрузка только по явному действию пользователя + локальный импорт, выделенный Web Worker на Gecko и ESM fallback в Chrome MV3 ServiceWorker.
- **Все режимы и экспорт**: поддержка `Daily`, `Unlimited`, `Archive`, `Packs`, read-only `Puffer Party` (без имён и чата) и ленивый разбор завершённых раундов с экспортом в JSON v1 и формуло-безопасный UTF-8 BOM CSV.
- **Доступность и производительность**: редизайн Popup/Options по WCAG 2.2 AA, `content.js` gzip `25.61 KiB` (≤ 50 KiB stretch), 1000-итерационные микробенчмарки `p95 ≤ 5 ms`.
- **Релизная инженерия**: MIT `LICENSE`, `NOTICE.md`, монотонный маппинг SemVer → MV3, CycloneDX 1.5 / SPDX 2.3 SBOM, `SHA256SUMS.txt`, кросс-ОС CI (Linux/Windows/macOS) и эмулятор Firefox Android 142.0 / 161.0.

### Pre-beta development history (0.1.0-alpha.1)

- Establish WXT MV3 build targets for Chrome and Firefox, including a candidate Android compatibility declaration.
- Add a small exact navigation-label catalog and reversible root-scoped DOM localization.
- Add responsive local enable/disable settings with synchronized state and no external translation requests.
- Add unit tests, installed Chromium fixture smoke, manifest checks, Gecko lint, and CI package artifacts.

This is a development candidate, not an announced or store-published release. Real Firefox/Zen/Android installation tests and live Krillion contract validation are still required.

### Bootstrap follow-up

- Fix navigation remount/disposal and reversible localization when React moves or replaces labels; ignore extension-owned text mutations and preserve excluded live/editable controls.
- Introduce an independent cancellation-aware game state engine and candidate read-only Daily/verdict parsers; neither is connected to live gameplay yet.
- Add shared synthetic browser fixtures and a real installed desktop Firefox test via geckodriver. Android and live-site checks remain separate.

- Add a dedicated actual Firefox Android emulator CI lane using the production Gecko package and a fixed official Firefox APK. Compatibility remains unverified until the job passes; a physical-device run is still required for stable release.

- Fix Android CI provisioning: install platform-tools and the emulator explicitly and configure PATH; verify the fixed test APK digest.

### Local Daily vertical slice

- Add opt-in candidate Daily DOM adapter with scoped lifecycle, reversible full-template question localization and an accessible original-text control.
- Add independent local contextual entity index with exact matching, year disambiguation, Unicode normalization and provenance. Only explicit user insertion; no automatic native submit, no external translation or game requests.
- Add unit and installed Chromium/Gecko synthetic coverage for constraints, ambiguity, draft/IME, stale round, opt-in and safe restoration. Actual live Krillion compatibility and Android runtime acceptance remain open.

- Harden Android cold boot: supported software rendering, explicit ADB server startup and acceleration check, process liveness and bounded readiness checks, and startup diagnostics on failure.

- Add an optional browser-native RU→EN translation path behind explicit model preparation. Exact entity matches and ambiguity take priority, cache hits are immediate, fresh inference is coalesced and bounded, stale results are discarded, and the per-tab cache is cleared on opt-out. Machine results require explicit insertion and native submission remains untouched. Real browser model availability is not yet certified.

- Route generic native translation through a consent-aware bounded failover contract, with sequential fallback, circuit breaking and unfinished-call isolation. Add simulated provider fault tests. Disable only the experimental adapter on unexpected refresh/draft failures. Firefox Bergamot offline integration is planned, not shipped in this slice.
- Align the Chrome store credential name with repository configuration; keep identifiers out of public code. Remove invalid direct-QEMU library preflight while retaining emulator startup validation.

- Fix Android CI AVD discovery by using one explicitly scoped directory and validating the SDK launcher sees the created virtual device before starting it.

- Add an optional documented MyMemory network fallback, no account/key required: explicit per-provider consent, optional exact host and Gecko data permission, fixed background API boundary, bounded response/quota/cache, cancellation, provider attribution and no gameplay traffic. Default remains local-only. Add parser and broker tests; actual live provider and physical Android acceptance pending.

- Add protected-master, manually dispatched read-only AMO/CWS authorization preflight using existing secret names and separate environments; synthetic signing/API tests in normal CI. No upload or publication, no PR secrets.

- Restrict remote transfer to the currently trusted user-entered draft in the visible Daily tab; add a browser integration fixture exercising the actual message/broker/cache flow with an isolated synthetic provider.

- Cancel pending draft work when the tab is hidden and revalidate trusted input/visibility immediately before remote fallback; handle permission API errors and close oversized response bodies. Resolve release-preflight lint warnings and document the standalone Bergamot package and model-registry/licensing verification needs.

- Replace repeated fragile custom AVD provisioning with pinned Android Emulator Runner v2.38.0; retain actual Android Gecko acceptance, APK provenance and isolated fixture testing.

- Improve mobile layout and touch targets for the Daily panel; update the Android runtime fixture to verify real trusted touch insertion with viewport/hit-test diagnostics. Previous Android CI successfully booted and installed Firefox MV3, but failed on the Daily button interaction.

- Add a default-off exact local native-click handoff prototype; only already-ready trusted dictionary results are substituted during the user's existing native action, without blocking or replaying submission. Add narrow touch-viewport and action-count regressions. Live React and custom keyboard handoff remain unverified.

- Address the Android smoke's zero-sized viewport: use Mozilla's documented test launch intent and a single foreground Android tab, require a rendered viewport, and retain actual trusted touch and opt-out checks. Desktop cross-tab coverage is unchanged.

- Extend the local whole-question catalog and add a separate optional native EN→RU question preview, with explicit model preparation, numeric preservation guard, cancellation and original question retained. No remote question transmission; Gecko without the public model API stays template-only until the independent offline engine is integrated.

- Verified real Firefox Android 161.0 runtime on API 35 (run 49654614216), including trusted touch insertion and opt-out. Add separate declared-minimum Firefox 140.0 desktop and 142.0 Android compatibility checks with official archive verification and exact session version assertions; no minimum-version pass claimed yet.

- Verified exact Firefox 140.0 desktop runtime. Pin authenticated Firefox Android 142.0 APK bytes, version-scope the Fenix automation workaround, add one targeted pre-test resource-error retry and safe activation diagnostics for the failed Android minimum-version lane. Keep both mobile acceptance tests mandatory.

- Recheck provider readiness and remote consent at actual fallback invocation, and invalidate in-flight results across failover reset without releasing occupied slots. Add regressions for consent/readiness loss and stale results after reset.
- Fix Firefox Android 142.0 temporary add-on installation in `scripts/test-gecko.py` by pushing the production `.xpi` into the disposable emulator `moz:profile` and installing by path (`Addon.installWithPath`), avoiding 142.0's `installWithBase64` archive deletion before content script loading.
- Add generated extension icons (`16/32/48/128`), `ru`/`en` WebExtension `_locales`, toolbar badge sync (`RU` / `OFF`), and bounded redacted diagnostics (`src/diagnostics/redacted.ts`).
- Expand local question catalog (90+ templates with year/decade/range/IMDb vote/English wordplay guards), live navigation catalog + reversible `aria-label` localization, and local CC0/Wikidata factual entity index (220+ entries) with explicit ambiguity candidate buttons.
- Add display modes (`ru`, `bilingual`, `original`), `Enter` key one-action exact handoff, scoped reversible verdict/correction localization (`VerdictLocalizer`), and a 170+ bilingual corpus test suite.
- Add extension-owned IndexedDB storage (`krillion2ru-db` v1) with a bounded 512-entry/7-day LRU L2 translation cache and SHA-256 verified Bergamot model storage (`src/storage/idb.ts`).
- Vendor Mozilla Bergamot v0.6.0 (`MPL-2.0`, Remote Settings `translations-wasm-v2` v4.0) with deterministic SHA-256 lockfile (`vendor/bergamot/engine.lock.json`), dedicated Gecko Web Worker (`public/bergamot/worker.js`), Chrome MV3 ServiceWorker ESM fallback, pinned `ru-en`/`en-ru` `base-memory` model registry (`src/translation/bergamot-registry.ts`), and local file import.
- Wire offline `bergamot-local` provider into `DailyLocalizer` failover chain and `QuestionPreviewController` (EN→RU) with `extension_pages` `wasm-unsafe-eval` CSP and exact optional GCS model origin permission.
- Add route registry (`src/adapters/krillion/registry.ts`) extending single-player gameplay localization and per-route session isolation across Daily (`/`), Unlimited (`/unlimited/*`), Archive (`/archive*`), and Packs (`/packs*`), while keeping `/party*` excluded from remote transfer.
- Add read-only reversible Puffer Party adapter (`src/adapters/krillion/party.ts`) localizing `.pf-root` lobby/HUD/prompts while strictly excluding player names (`.pf-name`), chat (`.pf-chat-list`), inputs, and timers.
- Add completed-round review parser, lazy `IntersectionObserver` localizer (`src/adapters/krillion/review.ts`), and explicit JSON v1 / formula-safe UTF-8 BOM CSV exporters (`src/review/export.ts`).
- Redesign Popup and Options UI (`src/ui/settings.css`, `src/ui/settings.ts`) for WCAG 2.2 AA (light/dark, `prefers-contrast: more`, `prefers-reduced-motion`, 44px coarse touch targets, 320px zero-overflow), adding `displayMode`, mode toggles, Bergamot `ru-en`/`en-ru` download/import/delete manager, L2 cache purge, redacted diagnostics export, and settings reset.
- Add automated bundle/archive budget enforcement (`scripts/check-budgets.mjs`), 1,000-iteration warm hot-path microbenchmarks (`tests/unit/perf-budget.test.ts`), and WCAG contrast/keyboard/idle-route E2E tests (`tests/e2e/a11y-and-theme.spec.ts`).
- Add root MIT `LICENSE`, third-party `NOTICE.md` (MPL-2.0 Bergamot v0.6.0 + CC0 Wikidata), deterministic monotonic SemVer→MV3 `manifest.version` mapper (`scripts/version-map.mjs`), CycloneDX 1.5 / SPDX 2.3 SBOM + `SHA256SUMS.txt` generator (`scripts/generate-sbom.mjs`), and release engineering tests (`tests/release/release-engineering.test.mjs`).
- Upgrade `.github/workflows/extension-ci.yml` (pnpm caching, budget enforcement, SBOM, Windows/macOS cross-OS matrix), add tag-driven `.github/workflows/release.yml`, and overhaul `README.md`.

### Live Krillion DOM compatibility & multi-provider translation (0.9.0-beta.2)

- Verify live `https://krillion.io/` DOM across Daily (`/`), Unlimited (`/unlimited/*`), and Puffer Party (`/party`): support the live split layout (`.ds-card > .prompt` + sibling `form.ds-dock > input.ds-input` / `button.ds-dive-btn`), mount the live overlay panel on `document.body` outside React-managed `form.ds-dock`, and translate prompts already during the `data-phase="preview"` window before `form.ds-dock` mounts.
- Defer initial content-script DOM localization until after `window.load` + React hydration settle (`runAt: "document_idle"`), eliminating Next.js React hydration error #418 on live `krillion.io`.
- Enable core localization features out of the box (`enabled`, `experimentalDaily`, `partyEnabled`, `reviewEnabled`, `exactNativeHandoff`, `autoTranslateOnline`, `provider: "auto"`) and include `/party*` active gameplay rounds in `isPlayableGameRoute` while keeping `.pf-door` lobby inputs excluded.
- Expand `NavigationLocalizer` and `PartyLocalizer` to cover live `#site-menu`, `.ds-intro-inner`, `.ds-hud`, `.ds-dock`, `.ds-card .rnd/.hint`, and live Puffer Party lobby controls (`WHO'S PLAYING`, `HOW TO PLAY`, `PLAY NOW`, `HOST A ROOM`, `JOIN BY CODE`, `PUBLIC ROOMS`).
- Add multi-provider online translation engine (`src/translation/providers.ts`, `src/translation/online-client.ts`, `entrypoints/background.ts`) supporting Google Translate (no key), MyMemory (no key), Yandex Cloud Translate (API key + optional folderId), DeepL Free/Pro (API key), and LibreTranslate / Custom URL alongside Chrome Native Translator and Offline Bergamot WASM v0.6.0, with automatic failover, numeric-token preservation on EN→RU, and L2 IndexedDB caching.
- Add provider selector and collapsible API key configuration in Popup and Options UI (`entrypoints/popup/index.html`, `entrypoints/options/index.html`, `src/ui/settings.ts`).
- Add unit tests (`tests/unit/providers.test.ts`) and split-layout E2E tests (`tests/e2e/live-layout.spec.ts`), plus live Chromium verification on `https://krillion.io/` with zero `pageerror` exceptions.

### Zero-overlap UI, inline original prompt, Latin wordplay protection & compact popup (0.9.0-beta.3)

- Eliminate dock overlap on live `https://krillion.io/`: dynamically position `[data-kr2-daily]` above `form.ds-dock` using `getBoundingClientRect()` + `ResizeObserver`/resize/scroll, and keep the overlay hidden until the player enters a Russian draft.
- Default `displayMode` to `"bilingual"` and render a subtle, compact inline English original line (`[data-kr2-prompt-orig]`) directly beneath the translated prompt for constant context.
- Preserve Latin letters and English suffixes (`-ing`, `-ed`, `starting with Q`, `without the letter E`, etc.) untouched in both local wordplay templates (`src/i18n/questions.ts`) and EN→RU online translation (`protectLatinPatterns` / `restoreLatinPatterns` in `src/translation/providers.ts`).
- Reduce draft debounce to 70–100 ms and online provider timeout to 2.5 s for faster live responsiveness.
- Redesign Popup (`entrypoints/popup/index.html`, `src/ui/settings.css`) into a compact `300px` layout with a live provider status badge, one-click offline Bergamot RU↔EN download button directly in Popup, and real-time `provider-health-check` diagnostics across all providers (`entrypoints/background.ts`, `src/ui/settings.ts`).

### Wordplay protection fix (0.9.0-beta.4)

- Fix `protectLatinPatterns` in `src/translation/providers.ts`: support typographic curly quotes (`“snow”`, `‘Q’`) so quoted English target words are never translated into Russian, and restrict unquoted letter matching to strictly single letters (eliminating false positives on English prepositions such as `contains at` / `letters from` and lowercase article `a`).


