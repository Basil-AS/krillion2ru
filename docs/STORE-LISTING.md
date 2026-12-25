# Подготовка первичной публикации в магазины (Chrome Web Store, Firefox AMO, Opera, Edge)

Этот документ содержит готовые тексты, обоснования разрешений и инструкции для ревьюеров при создании первой карточки расширения. После создания первичных карточек все последующие обновления публикуются автоматически через workflow [`.github/workflows/store-publish.yml`](../.github/workflows/store-publish.yml).

---

## 1. Названия и описания (RU + EN)

- **Название (Name)**: `Krillion2RU — Русский перевод для Krillion` (EN: `Krillion2RU — Russian Localization for Krillion`)
- **Краткое описание (Summary, ≤ 132 символа)**:
  - **RU**: `Независимый перевод интерфейса, вопросов и русских ответов на krillion.io (Daily, Unlimited, Archive, Packs, Puffer Party).`
  - **EN**: `Independent Russian localization of prompts, UI, and Russian-to-English answer translation for krillion.io.`

### Полное описание (RU)

```text
Krillion2RU — независимое расширение с открытым исходным кодом для комфортной игры на https://krillion.io/ на русском языке.

Возможности:
• Перевод меню, экранов интро, подсказок, кнопок и лобби Puffer Party с мгновенным отключением.
• Перевод вопросов уже на экране предпросмотра + мелкая строка оригинала (EN) прямо под вопросом для сохранения контекста.
• Защита английских букв и окончаний (-ing, -ed, «starting with Q» и т.д.) — правила игры не искажаются.
• Ввод ответов на русском языке: словарь сущностей + быстрый перевод (Google Translate, MyMemory, а также Yandex Cloud, DeepL, LibreTranslate по вашим ключам, Chrome Native и встроенный офлайн-движок Mozilla Bergamot WASM v0.6.0).
• Подстановка готового ответа в одно действие по клику / Enter / кнопке «НЫРНУТЬ» без автоматической отправки на сервер.
• Работает в Daily, Unlimited, Archive, Themed Packs и Puffer Party (имена игроков, чат и поля комнаты не затрагиваются).
• Разбор завершённых раундов и экспорт в JSON / CSV.

Честная игра и приватность:
• Без рекламы, телеметрии, трекинга и сбора персональных данных.
• Без генерации ответов и без автоматической отправки ходов.
• Независимый проект, не аффилированный с Krillion.
```

---

## 2. Обоснование разрешений (Chrome Web Store Privacy Practices)

- **Single purpose**: *Russian localization of visible game UI/prompts and user-entered answer translation exclusively on `https://krillion.io/`.*
- **`storage`**: *Stores user preferences (language display mode, selected translation provider, optional user-supplied API keys) strictly locally in `browser.storage.local`.*
- **`host_permissions`**:
  - `https://krillion.io/*` — *Injects the isolated content script exclusively on `krillion.io` to localize visible UI/prompts and assist with Russian-to-English answer input.*
  - `https://translate.googleapis.com/*` and `https://api.mymemory.translated.net/*` — *Used from the background service worker to translate unknown visible prompts (EN→RU) and user-typed Russian answer drafts (RU→EN) when online auto-translation is enabled. Can be disabled in Popup/Options for 100% offline operation.*
- **`optional_host_permissions`**:
  - `https://translate.api.cloud.yandex.net/*`, `https://api-free.deepl.com/*`, `https://api.deepl.com/*`, `https://libretranslate.com/*` — *Requested only when the user explicitly enters their own API key / endpoint in Options.*
  - `https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/*` — *Requested only when the user clicks to download Mozilla Bergamot offline translation models (verified by pinned SHA-256).*
- **Remote code**: **No** (all JS and Bergamot WASM v0.6.0 engine are bundled inside the extension package; downloaded Bergamot files are pure binary model weights verified by SHA-256).
- **Data collection disclosures**: No personal info, no health/financial/auth/location/browsing history collection; no selling/transferring data for ads or creditworthiness. Privacy policy URL: `https://github.com/Basil-AS/krillion2ru/blob/master/docs/PRIVACY.md`.

---

## 3. Инструкция для ревьюера Mozilla AMO (Notes to Reviewer)

```text
Reproducible build instructions from the attached sources ZIP:

Environment:
- OS: Linux (Ubuntu 24.04) / macOS / Windows
- Node.js: 24.x LTS
- Package manager: pnpm@10.34.10 (declared in package.json "packageManager")

Steps:
1. Extract krillion2ru-<version>-sources.zip and cd into the extracted directory.
2. Run: pnpm install --frozen-lockfile
3. Run: pnpm run zip:firefox
4. The built extension directory is `.output/firefox-mv3/` and archive is `.output/krillion2ru-<version>-firefox.zip`.

Notes:
- Bundled WASM binary `public/bergamot/bergamot-translator.wasm` is Mozilla's official Bergamot Translator v0.6.0 (MPL-2.0) fetched from Mozilla Remote Settings (`translations-wasm-v2` v4.0) and pinned by SHA-256 in `vendor/bergamot/engine.lock.json`.
- Optional offline translation weights are downloaded only on explicit user click after granting optional host permission, and verified against pinned SHA-256 digests in `src/translation/bergamot-registry.ts`.
- Full test suite: `pnpm test && pnpm run lint && pnpm run typecheck && pnpm run lint:firefox`.
```

---

## 4. Чеклист включения автопубликации (`store-publish.yml`)

1. В GitHub **Settings → Branches / Rulesets** включите защиту ветки `master` (чтобы `github.ref_protected == true`).
2. В GitHub **Settings → Environments** создайте окружения `chrome-production` и `firefox-production` (при желании добавьте Required Reviewers).
3. В **Chrome Web Store Developer Dashboard** загрузите первый раз `krillion2ru-*-chrome.zip`, заполните карточку, скопируйте 32-символьный **Item ID** и добавьте его в GitHub Variable `CWS_EXTENSION_ID`.
4. В **Firefox AMO Developer Hub** загрузите первый раз `krillion2ru-*-firefox.zip` + `krillion2ru-*-sources.zip`, отметьте совместимость **Firefox Desktop + Firefox Android**, и добавьте ID дополнения в GitHub Variable `AMO_ADDON_ID`.
5. Проверьте ключи через **Actions → Store authorization preflight → Run workflow (`master`)**.
6. Для всех следующих релизов запускайте **Actions → Publish to Chrome Web Store & Firefox AMO** с нужным тегом (сначала с `dry_run: true`, затем `dry_run: false`).
