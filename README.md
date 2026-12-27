<div align="center">

# Krillion2RU

**Русская локализация для [krillion.io](https://krillion.io/) — Daily, Unlimited, Archive, Packs и Puffer Party**

[![Extension CI](https://github.com/Basil-AS/krillion2ru/actions/workflows/extension-ci.yml/badge.svg)](https://github.com/Basil-AS/krillion2ru/actions/workflows/extension-ci.yml)
[![Firefox Android Runtime](https://github.com/Basil-AS/krillion2ru/actions/workflows/android-smoke.yml/badge.svg)](https://github.com/Basil-AS/krillion2ru/actions/workflows/android-smoke.yml)
[![Store Preflight](https://github.com/Basil-AS/krillion2ru/actions/workflows/store-preflight.yml/badge.svg)](https://github.com/Basil-AS/krillion2ru/actions/workflows/store-preflight.yml)
[![Release](https://img.shields.io/github/v/release/Basil-AS/krillion2ru?include_prereleases&label=Release&color=0284c7)](https://github.com/Basil-AS/krillion2ru/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-0e7490.svg)](wxt.config.ts)

<br>

[![Скачать последний релиз](https://img.shields.io/badge/GitHub_Releases-Скачать_ZIP-24292f?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Basil-AS/krillion2ru/releases)
[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-Установить-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/krillion2ru/aebackknglmgkpgeoggfdkkjoemhojnp)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox_AMO_(Desktop_%2B_Android)-Ожидается-FF7139?style=for-the-badge&logo=firefox&logoColor=white)](#статус-публикации-в-магазинах)
<br>
[![Opera Add-ons](https://img.shields.io/badge/Opera_Add--ons-Совместимо_(Chrome_ZIP)-FF1B2D?style=for-the-badge&logo=opera&logoColor=white)](#статус-публикации-в-магазинах)
[![Edge Add-ons](https://img.shields.io/badge/Edge_Add--ons-Совместимо_(Chrome_ZIP)-0078D7?style=for-the-badge&logo=microsoftedge&logoColor=white)](#статус-публикации-в-магазинах)
[![Safari App Store](https://img.shields.io/badge/Safari_App_Store-В_планах_(Xcode)-000000?style=for-the-badge&logo=safari&logoColor=white)](#статус-публикации-в-магазинах)

</div>

---

> **English summary**: Independent MV3 browser extension for Russian localization of `krillion.io` across Daily, Unlimited, Archive, Themed Packs, and Puffer Party. Features a zero-overlap live DOM adapter with subtle inline English original prompts, Latin letter/suffix preservation (`-ing`, `-ed`, `Q`, `Z`), a multi-provider translation cascade (Google Translate, MyMemory, Yandex Cloud, DeepL Free/Pro, LibreTranslate, Chrome Native, and offline Mozilla Bergamot WASM v0.6.0), L1/L2 IndexedDB caching, compact `300px` popup with live provider diagnostics, and completed-round review/export. Zero answer generation, zero gameplay automation, zero telemetry.

---

## Статус публикации в магазинах

Актуально на 27 декабря 2026 года. Последний предварительный релиз на GitHub — [`v0.9.0-beta.7`](https://github.com/Basil-AS/krillion2ru/releases/tag/v0.9.0-beta.7), версия манифеста `0.9.0.207`. Стабильного релиза `v1.0.0` пока нет.

| Магазин / Платформа | Доступная версия | Статус | Установка |
|---|---|---|---|
| **GitHub Releases** | `0.9.0-beta.7` (27.12.2026) | **Опубликован prerelease** | [Все релизы](https://github.com/Basil-AS/krillion2ru/releases) · [Chrome ZIP](https://github.com/Basil-AS/krillion2ru/releases/download/v0.9.0-beta.7/krillion2ru-0.9.0-beta.7-chrome.zip) · [Firefox ZIP](https://github.com/Basil-AS/krillion2ru/releases/download/v0.9.0-beta.7/krillion2ru-0.9.0-beta.7-firefox.zip) |
| **Chrome Web Store** *(Chrome, совместимые Chromium-браузеры)* | `0.9.0-beta.3` (26.12.2026) | **Опубликовано** — публичная карточка доступна; `beta.7` в магазине пока не подтверждена | [Карточка Krillion2RU в Chrome Web Store](https://chromewebstore.google.com/detail/krillion2ru/aebackknglmgkpgeoggfdkkjoemhojnp) |
| **Firefox Add-ons (AMO)** *(Desktop 140+, Android 142+, Zen)* | — | **Публичная публикация не подтверждена** — в каталоге дополнение пока не найдено | [Поиск в AMO](https://addons.mozilla.org/ru/firefox/search/?q=Krillion2RU) · [Временная установка Firefox Desktop](#firefox-desktop-140--zen-browser) |
| **Opera Add-ons** | — | Отдельная публикация не подтверждена | [Ручная установка Chromium ZIP](#chrome--chromium--brave--opera--edge) |
| **Microsoft Edge Add-ons** | — | Отдельная публикация не подтверждена | [Ручная установка Chromium ZIP](#chrome--chromium--brave--opera--edge) |
| **Safari (macOS / iOS App Store)** | — | В планах; требуется Xcode-обёртка | Не доступно |

### Что нового в последнем релизе

- [`v0.9.0-beta.7`](https://github.com/Basil-AS/krillion2ru/releases/tag/v0.9.0-beta.7) — усиленный контракт публикации в CWS v2 / AMO v5 (19/19 релизных тестов), финальные WCAG 2.2 AA улучшения доступности (`role="status"`, защита бейджей от переполнения, `scroll-padding-block`) и актуальные закреплённые GitHub Actions v7.
- [`v0.9.0-beta.6`](https://github.com/Basil-AS/krillion2ru/releases/tag/v0.9.0-beta.6) — полная переработка дизайн-системы Popup и Options (pill-переключатели, брендовая шапка, статусные бейджи, двухколоночные сетки, WCAG 2.2 AA), glassmorphic-панель ответа в игре, локализация всех оставшихся экранов (`/archive`, `/packs`, `/unlimited`, `/party`) и усиление безопасности релизного CI (`zizmor`: 0 находок).
- Полная история изменений — в [CHANGELOG.md](CHANGELOG.md). В GitHub-релизах опубликованы архивы браузерных сборок, исходники, SBOM CycloneDX/SPDX и контрольные суммы.

> Версии в GitHub и магазинах могут различаться: загрузка пакета и успешная проверка API не означают одобрение или публичную публикацию. Проверяйте версию в карточке магазина. Обновления через `store-publish.yml` запускаются отдельно; требования к публикации описаны в [docs/CI-CD.md](docs/CI-CD.md).

---

## Возможности

| Модуль | Что делает | Сетевые запросы |
|---|---|---|
| **Навигация и игровой интерфейс** | Обратимый перевод меню (`#site-menu`), интро, HUD, подсказок, кнопки `НЫРНУТЬ` и лобби `Puffer Party` со стартом после гидратации React (`0` ошибок консоли) | Нет |
| **Вопросы + мелкий оригинал (EN)** | Перевод вопроса уже в фазе `preview` (до появления поля ввода) + мелкая приглушённая строка оригинала прямо под вопросом для удержания контекста (`Русский + EN` / `Только русский` / `Только оригинал`) | Только для новых вопросов при включённом онлайн-переводе |
| **Защита латиницы и wordplay** | Сохраняет английские буквы и окончания (`-ing`, `-ed`, `starting with Q`, `without the letter E`), годы и пороги IMDb нетронутыми и в локальных шаблонах, и при онлайн-переводе | Нет / защитные токены |
| **Перевод ответов без наложения** | Плавающая плашка ответа скрыта до ввода русского текста, динамически позиционируется ровно над `form.ds-dock` (`ResizeObserver`), поддерживает подстановку в одно действие по клику / `Enter` / `НЫРНУТЬ` и кнопки выбора года при неоднозначности | Только если нет в локальном словаре |
| **Мультипровайдерный перевод** | Быстрый авто-каскад: **Google Translate** (без ключа) → **MyMemory** (без ключа) + поддержка **Яндекс Облако** (API-ключ), **DeepL Free/Pro** (API-ключ), **LibreTranslate / свой URL**, **Chrome Native** и **офлайн Bergamot WASM** | Только выбранный провайдер (можно работать 100% офлайн) |
| **Офлайн Bergamot WASM v0.6.0** | Встроенный движок Mozilla (MPL-2.0) + загрузка моделей `RU↔EN` в один клик прямо из Popup или Options с проверкой SHA-256 и локальным импортом | Только при явном скачивании моделей |
| **Кэш L1 + L2 (IndexedDB)** | Мгновенный кэш вкладки + персистентный L2-кэш расширения (512 записей / 7 дней, LRU) | Нет |
| **Все режимы Krillion** | `Daily`, `Unlimited`, `Archive`, `Packs` и `Puffer Party` (лобби + активные раунды; никнеймы, чат и поля комнаты не затрагиваются) | Только текст вопроса/ответа |
| **Компактный Popup и диагностика** | Компактное окно (`300px`) с живым статус-бейджем, проверкой доступности переводчиков («Проверить») и загрузкой офлайн-моделей; WCAG 2.2 AA, светлая/тёмная темы, touch-цели `≥ 44px` | Только по нажатию «Проверить» |
| **Разбор раундов и экспорт** | Ленивый перевод завершённых раундов (`.ds-done` / `.ds-reveal`) и экспорт в JSON v1 и UTF-8 BOM CSV (защита от формул) | Нет |

---

## Быстрая установка

### Из Chrome Web Store

Откройте [карточку Krillion2RU](https://chromewebstore.google.com/detail/krillion2ru/aebackknglmgkpgeoggfdkkjoemhojnp) в совместимом браузере и установите расширение. Для более свежей бета-версии используйте GitHub Releases.

### Из готовых релизов GitHub (ручная установка)

Скачайте нужный архив со страницы [Releases](https://github.com/Basil-AS/krillion2ru/releases) и при желании проверьте контрольную сумму:

```bash
sha256sum -c SHA256SUMS.txt
```

#### Chrome / Chromium / Brave / Opera / Edge

1. Распакуйте `krillion2ru-*-chrome.zip` в постоянную папку.
2. Откройте страницу расширений (`chrome://extensions/`, `opera://extensions/` или `edge://extensions/`).
3. Включите **«Режим разработчика»** (Developer mode).
4. Нажмите **«Загрузить распакованное расширение»** и выберите распакованную папку.
5. Откройте или перезагрузите `https://krillion.io/`.

#### Firefox Desktop 140+ / Zen Browser

1. Откройте `about:debugging#/runtime/this-firefox`.
2. Нажмите **«Загрузить временное дополнение»** и выберите `krillion2ru-*-firefox.zip` (или `manifest.json` из распакованной папки).
3. Постоянная установка без переустановки при перезапуске браузера станет доступна после подписания в AMO.

#### Firefox Android 142+

1. Для локальной отладки через `adb`: `pnpm run dev:android` или `web-ext run --target=firefox-android`.
2. Для обычной установки нужен подписанный пакет AMO; публичная публикация пока не подтверждена.

### Сборка из исходников (Linux / Windows / macOS)

Требуются Node.js 24+ и `pnpm@10.34.10`:

```bash
git clone https://github.com/Basil-AS/krillion2ru.git
cd krillion2ru
pnpm install --frozen-lockfile
pnpm run zip:chrome
pnpm run zip:firefox
```

Готовые архивы появятся в `.output/`.

---

## Настройка переводчиков и офлайн-режима

- **По умолчанию (без ключей)**: работает каскад **«Авто (Google — быстрый + ключи)»** — сначала локальные шаблоны/словарь, затем Google Translate, резервом MyMemory.
- **Свои API-ключи (Yandex Cloud / DeepL / LibreTranslate)**: откройте **Popup → «Ключи и настройки»**, введите ключ и нажмите **«Сохранить ключи»**. Ключи хранятся только в `browser.storage.local` и никогда не передаются на страницу игры.
- **100% офлайн (Bergamot WASM)**: выберите в Popup переводчик **«Bergamot WASM (офлайн)»** и нажмите **«Скачать офлайн-модели (RU↔EN)»** прямо в окне расширения (файлы проверяются по SHA-256 и сохраняются в IndexedDB). Также поддерживается локальный импорт файлов в Options.
- **Проверка работы**: нажмите **«Проверить»** в Popup — расширение проверит ключи/модели и выполнит короткий тестовый перевод с замером времени отклика.

---

## Приватность и честная игра

- **Минимальные разрешения**: `storage` и доступ к `https://krillion.io/*`, а для работы онлайн-перевода из коробки — `https://translate.googleapis.com/*` и `https://api.mymemory.translated.net/*`. Хосты Yandex Cloud, DeepL, LibreTranslate и моделей Mozilla Bergamot вынесены в `optional_host_permissions` и запрашиваются только по клику пользователя.
- **Никаких читов и автоматизации**: расширение не генерирует ответы, не подсказывает редкие варианты, не читает скрытые данные, не меняет таймер и не отправляет ответы без действия пользователя.
- **Обезличенная диагностика**: локальный журнал хранит не более 50 категориальных событий без черновиков, вопросов, ключей и персональных данных.
- Подробности: [docs/PRIVACY.md](docs/PRIVACY.md), [SECURITY.md](SECURITY.md), [NOTICE.md](NOTICE.md).

---

## Устранение типовых проблем

| Проблема | Причина и решение |
|---|---|
| После обновления расширения ничего не изменилось | Замените файлы в распакованной папке, нажмите **«Обновить»** на `chrome://extensions/` и перезагрузите вкладку `krillion.io`. |
| Не видно мелкой строки оригинала под вопросом | Откройте Popup и выберите **«Отображение вопросов → Русский + мелкий оригинал (EN)»** (или нажмите «Сбросить настройки» в Options). |
| Переводчик не отвечает или показывает ошибку | Нажмите **«Проверить»** в Popup: бейдж покажет точную причину (нет ключа, не скачаны офлайн-модели, сеть). При лимитах Google/MyMemory укажите свой бесплатный ключ DeepL/Yandex или переключитесь на офлайн **Bergamot WASM**. |
| Ошибка SHA-256 при импорте модели Bergamot | Убедитесь, что выбраны файлы архитектуры `base-memory` из закреплённой ревизии Mozilla (`src/translation/bergamot-registry.ts`), соответствующие выбранной паре (`ru-en` или `en-ru`). |
| Расширение не активируется на `/faq` или `/account` | Игровые адаптеры намеренно не монтируются на неигровых страницах (локализуется только навигация). |

---

## Документация проекта

- [PROJECT.md](PROJECT.md) — цели, границы и нефункциональные требования
- [ARCHITECTURE.md](ARCHITECTURE.md) — архитектура модулей и контракты
- [DESIGN.md](DESIGN.md) — дизайн-система и доступность
- [ROADMAP.md](ROADMAP.md) — дорожная карта релизов
- [CHANGELOG.md](CHANGELOG.md) — история изменений
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) — бюджеты производительности и Firefox Android
- [docs/TESTING.md](docs/TESTING.md) — стратегия тестирования и фикстуры
- [docs/CI-CD.md](docs/CI-CD.md) — GitFlow, CI/CD и публикация релизов
- [docs/INTEGRATION-RESEARCH.md](docs/INTEGRATION-RESEARCH.md) — реестр контрактов DOM и маршрутов
- [docs/REFERENCE-PROJECTS.md](docs/REFERENCE-PROJECTS.md) — обзор референсных проектов и лицензий
- [CONTRIBUTING.md](CONTRIBUTING.md) — правила разработки и PR

## Лицензия

Исходный код Krillion2RU распространяется под лицензией [MIT](LICENSE). Сторонние компоненты (включая Mozilla Bergamot v0.6.0 под MPL-2.0) перечислены в [NOTICE.md](NOTICE.md).
