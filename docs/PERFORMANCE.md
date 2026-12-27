# Seamless runtime, latency and Firefox Android

Targets are design/acceptance budgets, not measured promises. The goal is to make translation feel like native localization without modifying game rules or sacrificing correctness. Avoid extra interaction on the successful warm path.

## Critical path

Document start: tiny entrypoint, bundled locale and template lookup, scoped mount. Do not await settings database, heavy parser, model download, UI framework or cloud before local labels. Apply known translations when the relevant nodes exist, preserving original strings and React lifecycle; never hide the entire page while waiting. Prefer idempotent text/attribute operations and avoid observer loops; if changing React-owned content is not reliable, use a small adjacent owned element rather than replacing native containers.

Question: observe normal already-delivered question and context; use memory/catalog/cache. When authorized question text is already available in ordinary session, translate in advance with a bounded low-priority batch. Do not request hidden prompts/answers or create new polling. Pause review work while active. Display original text if a translation is late.

Input: capture user draft, revision and composition state; exact local lookup immediately. When an unambiguous verified equivalent is ready, show a compact preview. For unresolved text, adapt remote scheduling to typing/IME and deadline (initial tuneable 80-150 ms coalescing for nonlocal requests, never delay local lookup); cancel obsolete work, share identical in-flight results only across matching context and revision. No network request per keystroke. Avoid provider calls for already-English input when no resolution is needed.

Submit: for a current, visible, unambiguous equivalent, one normal user Submit/Enter action confirms it; guarded native input handoff, one native submission only, no extra click, no clipboard workflow, no independent /api/submit. Validate mode, round, draft revision, focus, composition, deadline and user gesture at handoff; ensure native React event semantics with actual browser fixtures. Keep Russian draft for rejection and native correction. If translation is pending, stale or ambiguous, do not silently send or choose; preserve the text, present status/choice and allow native English input. Do not pause, extend or manipulate the original timer. If reliable handoff is not supported on a site version, fall back to user-visible equivalent insertion and native submission, label compatibility degradation. No delayed auto-submit after an obsolete gesture.

## Scheduling and caches

| Lane | Priority | Work |
|---|---|---|
| Interactive | Highest | Current input, current question, official feedback; immediate local path; reserved capacity |
| Preparation | Medium | Translation of already available questions, local entity shard warm-up, provider capability checks outside round |
| Background | Low | Persistence, cache eviction, review translation, export and diagnostics |

Bound total requests (initial candidate: two interactive/one background, subject to provider quota and actual benchmarks), reserve interactive capacity and cancel/park background tasks at round start. Batch compatible noninteractive jobs; do not force urgent input into a batch delay. No racing paid providers by default. Fallback only if remaining budget and explicit consent allow. Respect timeout/quota, Retry-After, circuit breaker and offline state. Do not retry native submit.

L0 static reviewed UI/template catalog; L1 bounded per-tab memory and recent exact equivalents (context-qualified); L2 IndexedDB on-demand indexed reads; L3 optional external providers. Keep L0/L1 hot path synchronous. Warm only bounded relevant keys; never hydrate whole persistent DB at startup. Publish result to UI before asynchronous cache persistence. Cache includes source and target languages, normalization version, original text/constraint context, provider/model, entity type/ID and policy version. Ambiguous or failed results not cached as successful equivalents. Use capped TTL/LRU and storage quota, dedup across tabs in background when safe, no shared caches leaking drafts. Avoid cross-origin content-script IDB ownership ambiguity: extension context owns durable database. Keep lightweight, no heavy global state store.

Native Chrome Translator runs only in an eligible document context, not service worker or Web Worker; verify actual content/extension document availability before selecting path. A cold download is not a warm translation. Keep provider objects lazy/reusable; feature-detect, model warmup only with appropriate consent/user activation and mobile data policy. Gecko: bundled catalog and licensed entity shards, evaluated opt-in provider or independently packaged Bergamot/WASM if latency, memory, license, CSP and Android tests pass. No automatic download of large models or remote code. A no-account path for arbitrary new text across P0 browsers is a stable release gate; initial setup may need consent and model installation. Optional cloud quality mode and contextual entity resolver are not the only available path.

## Proposed acceptance budgets

Use p50/p95/p99, sample count, warm/cold state, fixture and build version, representative desktop and mid-range Android reference classes. Compare extension enabled/disabled in the same fixture and browser/device profile. Do not report cloud latency independent of network condition or provider readiness.

| Metric | Proposed p95 / bound |
|---|---|
| Catalog lookup / warm memory exact match | <= 5 ms, zero external calls |
| Warm indexed entity/cache lookup | <= 25 ms desktop, <= 50 ms Android |
| Resolved text to visual update | <= 50 ms desktop, <= 80 ms Android |
| Ready equivalent: added native-submit handling | <= 10 ms desktop, <= 25 ms Android; zero added network round trips |
| Known UI/ready question after native mount | within next 1-2 paint frames where practical; no full-page hide |
| Local/native warm MT for short text | <= 300 ms desktop, <= 500 ms Android as benchmark targets |
| Opt-in remote translation, warm under stated network | <= 800 ms target; explicit budget/deadline and visible fallback |
| Unknown/ambiguous/pending translation | no stale write, no automatic submission, native timer remains accurate |
| Critical content JS | <= 100 KiB gzip, stretch goal <= 50 KiB; lazy-load review/providers |
| Initial package | <= 1 MiB excluding separately justified licensed offline dictionary/model data |
| Main thread | no extension-induced >50 ms long task during active round on reference devices |
| Native game calls | zero added gameplay mutations, zero recurring endpoint polling |
| Cached user input | zero provider calls; count duplicate in-flight work and cancellations |
| Repeated rounds/navigation | stable bounded memory, no growing listeners/observers |
| Idle unsupported pages | no injection, translation traffic or periodic work |

Unknown answer network latency cannot be guaranteed to be zero. Do not add a blanket debounce to cached or ready translations. Benchmark provider choice on a curated RU/EN corpus; measure entity identity, constraints, miss rates, cold/warm latency and total requests/bytes, mobile memory/battery proxy. Deterministic CI tests gate races and network counts; reference performance runs gate releases. Record measured exceptions and regressions as issues, not invented numbers.

## Firefox Android first-class

- Same WXT Firefox MV3 package as desktop where possible. Manifest must include browser_specific_settings.gecko_android (tested strict_min_version or empty object for inherited compatibility) and stable gecko.id; check actual AMO availability for Android. Do not copy arbitrary desktop minimum version. Use mobile-specific API checks and web-ext lint, actual runtime tests.
- WXT documents development via `wxt -b firefox-android` with web-ext and adb. Build production Gecko MV3 and validate separately; use `web-ext run --target=firefox-android` on a controlled device/emulator for development. HMR is not the production test. Test actual installed build and signed release candidate through the official supported distribution path.
- Require emulator/real runtime smoke from phase 1, automated CI lane for relevant PRs as runner support is established, and physical-device acceptance before stable release. Desktop Playwright viewport is supplementary only. If infrastructure unavailable, do not claim Android support tested and block stable release.
- Cover software keyboard open/close, Cyrillic IME/composition, paste/voice input, touch submit, double taps, visualViewport and scrolling, small/large fonts, orientation, dark/light, reduced motion, offline/slow mobile network, Wi-Fi-to-mobile switch, app/tab background-resume, process restart, extension settings and consent. Never rely on desktop-only hotkeys or sidebar. Maintain state only as necessary; revalidate current round after resume.
- Use small initial bundles, lazy provider/entity data, memory caps and no idle loops/forced model download. Test cold app startup and retained settings without keeping the background alive indefinitely.

Sources: [WXT Android startup](https://wxt.dev/guide/essentials/config/browser-startup), [Firefox Android development](https://extensionworkshop.com/documentation/develop/developing-extensions-for-firefox-for-android/), [Gecko manifest settings](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings), [Chrome Translator API](https://developer.chrome.com/docs/ai/translator-api), [service worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle).

## Implemented browser-native answer provider (experimental)

The optional `NativeAnswerTranslator` detects `Translator.create` in the isolated document context without calling it. It only creates a RU→EN model after an explicit trusted activation; browser-managed language pack download may be required. No extension-owned HTTP translation client is used. A preparation may time out after 120 seconds; individual translations have an 800 ms deadline, honor cancellation and ignore late results even if a provider is defective. A 64-entry, ten-minute per-tab LRU stores only valid English outputs by exact draft and question context. The question is only a local cache discriminator, not passed to the generic translator. No persistent drafts or model preload. Reset aborts work, releases the instance and clears the cache. Browser-native support is capability-detected, not assumed for Firefox or Android. Generic machine translation is not authoritative title identity or game acceptance. Official reference: [Chrome Translator API](https://developer.chrome.com/docs/ai/translator-api), [Translator.create](https://developer.mozilla.org/en-US/docs/Web/API/Translator/create_static). Tests use a fake provider and do not establish native model availability or real-device translation latency.

## Fail-open provider policy and Firefox offline path

The Firefox built-in page/selection translator uses Bergamot/Marian NMT/WASM; it is local after language download. This does not expose a supported arbitrary-text `Translator.create()` or public privileged translation API for ordinary Gecko WebExtensions. Do not use experiments, internal browser actors, about:translations automation or private model-cache access. Support the browser's own page translation without competing writes: on an externally changed/unrecognized prompt keep its current content, and never restore text that the page or browser changed independently. Verify simultaneous browser page translation in Gecko device tests. [Firefox translation](https://support.mozilla.org/en-US/kb/website-translation), [Android availability](https://support.mozilla.org/en-US/kb/android-translation), [Bergamot source docs](https://source.firefox.dev/docs/toolkit/components/translations/resources/03_bergamot.html), [Translator API compatibility](https://web-platform-dx.github.io/web-features-explorer/features/translator/).

Gecko general translation priority: independently packaged reviewed Bergamot/WASM with explicit RU↔EN model installation, checksum, license/provenance and size/memory budget. Use [Linguist](https://github.com/translate-tools/linguist) as the implementation reference, not a dependency on its add-on or on Firefox internals. Keep worker/model preparation off the game path; no downloaded executable code, no forced model download, no remote fallback unless explicitly consented per provider. Desktop and ARM64 Firefox Android are distinct model-acceptance targets; the x86_64 CI emulator can validate extension runtime but is not evidence for the ARM64 native/model performance.

Implemented `TranslationFailover` for generic MT: capability checks, ordered explicitly configured providers, 800 ms total budget with a share reserved for each available fallback, one unfinished provider operation at a time, no automatic retry/racing, two consecutive failures open the circuit for 30 seconds; next request may probe after cooldown, cancellation does not trigger a retry. Remote providers are excluded without explicit per-provider consent. Invalid/rejected/late results are ignored. Native model work additionally keeps its slot until the actual inference settles. Existing local entity and ambiguity decisions remain terminal; a warm cache is synchronous. The production registration now contains the optional browser-native provider followed by separately consented MyMemory. Both share the deadline and circuit policy. Bergamot and additional providers remain implementation tasks. Tests use synthetic provider faults and do not claim those engines are installed.

Fail-open: on experimental adapter refresh or draft-processing exception, disable the affected adapter until the user toggles it off/on, cancel pending work, detach owned controls and restore only still-owned modifications. Never intercept native submit, timer, keyboard or network on a failure. No permanent disabled-page overlay. Unknown DOM/schema falls back to original UI. Add fixture regressions for offline, timeout, malformed output, provider unavailable, hung provider, user cancellation, React remount, native/browser translation conflict, and safe disable. Fault isolation is a requirement, not proof of no interference under every future site change.

### Documented no-account network fallback

Implement MyMemory as an opt-in RU→EN fallback through its documented GET endpoint, not an unofficial scraping endpoint. The service limits anonymous use to 5000 characters/day and each query to 500 UTF-8 bytes. The local limiter is deliberately more conservative (5000 bytes per background lifetime/day, one operation per 500 ms); it is not an authoritative cross-device quota. Never rotate IPs or accounts, contribute segments, scrape the archive, or retry quota failures. Transmit only the user's typed text, no question, IDs, personal fields or credentials; provider GET URLs necessarily carry the text and provider terms allow logging/storage and sharing with MT partners. This is not private/offline translation; warn and require explicit opt-in plus browser permission, and allow revocation. Bound response size and parse only valid successful output. See [API specification](https://mymemory.translated.net/doc/spec.php), [limits](https://mymemory.translated.net/doc/usagelimits.php), [terms and privacy](https://mymemory.translated.net/terms-and-conditions). Integration and installed-browser acceptance are separate from parser tests. Do not claim free unlimited service or measured latency.

The MyMemory integration uses a dedicated cancellation-aware runtime port per active call; the background broker verifies authorization afresh, aborts on revocation and owns network quota. Cached remote output is read only when that fallback is enabled. Native-ready fresh inference retains the 120 ms coalescing; remote-only fresh requests use 350 ms to reduce partial-word traffic. The 800 ms shared provider budget excludes the input coalescing delay. Local dictionary and cache remain immediate; failed remote requests never block the native game. Tests include broker permission denial, invalid sender, opt-out during permission check, concurrent requests, revoked late results and malformed/oversized provider responses. Real network availability/latency and physical Android still require evidence.

Recheck remote eligibility at actual provider invocation (not just when constructing the fallback candidates), since the native attempt may consume time before the network fallback begins. Visibility changes cancel active draft work without altering the input; the visible tab revalidates the adapter and current draft before resuming.

Native question translation shares the bounded native model lifecycle and in-memory LRU but uses a distinct EN→RU instance. Exact templates precede it, no model is created or downloaded on mount, and there is no remote question fallback or continuous polling. Unknown questions are translated once per visible source after user preparation; late outputs are discarded on source change/hiding/disable. Original English is retained and machine output is clearly marked. The 800 ms request bound and strict numeric-token check can reject valid but slow/reformatted output; real device memory/latency remains to be measured.

## Comparative translator benchmark

See [TRANSLATOR-BENCHMARK.md](TRANSLATOR-BENCHMARK.md) for the proposed provider-isolated benchmark, bilingual quality corpus, desktop/Android measurements, and user-facing recommendation profiles. No comparative results are claimed until the plan is executed.


## Runtime multi-provider recovery (beta.5)

For online answer translation in fallback mode, the outer cascade shares a total target deadline of 1800 ms (excluding input coalescing), and passes its allocated time to the online broker with a 100 ms messaging margin. Local-only answer translation and parallel comparison retain the 800 ms budget. The broker shares its remaining deadline across available online providers, caps individual runtime attempts at 850 ms, and aborts a failed attempt before advancing. Cache hits remain immediate; a late response cannot replace a result or the original draft. Unknown-question online translation uses the same broker with its own 1800 ms target.

The broker quarantines individual services for 15 seconds on timeout, network or invalid response, 60 seconds on HTTP 429, and 5 minutes on rejected credentials or quota; repeated failures increase the pause up to five minutes, respecting Retry-After within that cap. The next fresh request after the cooldown can use the configured primary again; network probes are not scheduled in the background. Settings/permission changes clear runtime health. Aborted drafts do not count as provider failures. No changes to the chosen provider, added permissions, or new destinations; comparison only uses its selected providers. A fallback result identifies its actual source, and the settings health display reports the reserve when known. All-provider failure leaves native gameplay usable.

These are timeout targets and synthetic fault tests, not measured provider network latency or game acceptance results. The historical design above describes the earlier dedicated MyMemory and native implementations.
