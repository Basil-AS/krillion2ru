# Architecture

## 1. Decisions

Single TypeScript codebase, WXT + Vite, strict TS, MV3 browser-specific packaging, pnpm and lockfile, Node 26 LTS with compatibility check on Node 24 LTS. Use the latest compatible stable releases at the bootstrap PR, pin versions, and update by reviewed PR rather than floating dependencies. WXT defaults to MV2 for desktop Firefox: explicitly build with firefox + mv3. Generate manifests; keep a stable Firefox add-on ID once chosen. Chromium worker and Gecko event-page lifecycle differ: listeners register synchronously and durable state lives in extension storage, not worker memory.

Game integration: dependency-light TypeScript and DOM APIs, scoped CSS, Shadow DOM only for extension-owned widgets. Preact for popup/options if it materially simplifies them; no UI runtime in hot game content script. Lucide icons as selected local assets. Zod schemas at trust boundaries, typed messaging, IndexedDB (small typed repository layer; add a wrapper only when justified), WebExtensions storage for preferences. Vitest, Biome, Playwright Chromium and separate real Firefox/web-ext or WebDriver. No application server in MVP; optional user-configured translation endpoints are separate provider adapters.

## 2. Proposed tree

    entrypoints/
      background.ts
      krillion.content.ts
      playdaily.content.ts
      popup/
      options/
    src/
      core/               # state machine, contracts, locale policy
      adapters/
        krillion/         # mode detection, DOM and read-only event observations
        playdaily/        # independent platform contracts
      i18n/               # RU/EN catalogs, templates, constrained questions
      translation/        # scheduler, providers, cache, deadlines
      entities/           # canonical names, sources, disambiguation
      ui/                 # accessible inline widgets, shared design tokens
      storage/            # migrations, settings, IndexedDB, quota
      review/             # completed results, parsers, export
      diagnostics/        # redacted opt-in local logs
    public/
      _locales/
      icons/
    tests/
      unit/
      contracts/
      fixtures/           # synthetic or explicitly redistributable
      e2e/
    scripts/
    docs/

Only add modules with an actual use case. Avoid premature monorepo or global store framework.

## 3. State and integration

Adapter owns detection, lifecycle and DOM writes. Core reducer owns immutable events and state. Translation and entity resolution are cancellable pure requests. UI renders state; no business logic in components. Separate sessionKey (site, mode, date/game ID, tab), questionKey (session + prompt ID/text/version), roundGeneration and draftRevision. Never treat p1-p7 as global IDs.

Events: PageReady, ModeChanged, RoundChanged, DraftChanged, TranslationRequested, TranslationResolved, CorrectionOffered, VerdictObserved, RoundEnded, SessionEnded, AdapterUnavailable. Every asynchronous response has a correlation ID and the original questionKey/draftRevision; stale messages are ignored. Per-tab cleanup via AbortController, observer disconnect and handler disposal. No persistent requestAnimationFrame loop, full-page polling, artificial keystrokes or synthetic automatic submission.

Prefer validated, normally exposed site state and stable semantic/ARIA hooks. Scoped MutationObserver with batching and own-mutation filtering, SPA route changes, idempotent mounting. A narrow optional MAIN-world bridge is considered only when required to observe already delivered, authorized, non-secret events; keep privileged APIs/keys in extension context. Do not patch site authentication, protections, scoring, network requests or timers. Treat all page messages as untrusted: validate schema, sender, size, mode, nonce/correlation and origin; page data never authorizes privileged actions. If the bridge is unavailable, degrade to DOM adapter. No broad interception of every request; no additional active validation calls behind the user's back.

## 4. Translation pipeline

1. Known UI phrase or question template: local catalog.
2. Context classification (film title, animal, language, ordinary phrase, wordplay, etc.). Preserve English-specific constraints and source text.
3. Local entity index and verified user corrections, then licensed reference APIs when enabled. Query only the user's own intended entity. Candidate = canonical label, localized label, external ID, year/type, source, confidence. Ambiguous choices are never silently resolved.
4. Generic translation: native browser Translator API when actually available in the chosen extension context and models ready; otherwise configured provider. Feature-detect in Chromium, prewarm after explicit user action, handle model download and quotas; do not assume Firefox page translation has an exposed WebExtension API. Optional local/self-hosted provider for Gecko.
5. Cloud fallback is explicit opt-in, per-provider permissions/consent. Official DeepL, Google Cloud Translation v3, Yandex Cloud Translate and LibreTranslate considered; MyMemory or nonofficial Google/Lingva only explicitly marked optional compatibility adapters after policy and reliability review. A contextual LLM is optional and receives a transformation-only prompt, never a request to solve the game.
6. Present equivalent output; user confirmation; native site submits normally. On failure retain raw input and let the user act.

Provider interface exposes capabilities, availability, translate(request, signal), normalized errors (timeout, rateLimit, quota, unavailable, invalidResponse), privacy model and model/version. Pass context only when supported and necessary. Use budgeted deadlines, deduplication, bounded concurrency, cancellation on edits/round change, retries only safe reads with capped jitter and respect Retry-After. No retries for native gameplay actions. Circuit breaker and fallback per provider. Avoid racing paid calls by default. Preserve offline behavior.

Cache key = provider+model/version+language pair+normalized source+context hash+entity policy version. Bounded LRU/TTL, no plaintext API key in cache or logs, schema migrations, purge. Static catalogs and independent, licensed entity aliases may be packaged; live game answer dictionaries remain outside gameplay lookup.

## 5. Data and results

Separate settings, verified entity cache, optional translated review cache and locally saved completed sessions. Store raw canonical/alias data only when normally revealed to the user, necessary and explicitly exported/saved. Keep original strings, score, tier, provenance (official vs derived), expected and observed counts, export timestamp and mode. Never expose a completed-session dictionary as a live-answer recommender. No bulk collection or republication by default. IndexedDB operations are batched and off the UI critical path; parsing large exports on demand in a packaged Web Worker if beneficial. Streaming/size limits, validation and cancellation; no eval of Flight data.

## 6. Public references

- [WXT](https://wxt.dev/guide/essentials/entrypoints)
- [Cross-browser WebExtensions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Build_a_cross_browser_extension)
- [Chrome Translator API](https://developer.chrome.com/docs/ai/translator-api)
- [WebExtension background lifecycle](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background)
- [Krillion research](docs/KRILLION-RESEARCH.md)
