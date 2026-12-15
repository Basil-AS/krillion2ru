# Test and performance acceptance

Targets below are proposed engineering budgets, not measured results. Record hardware/browser, build hash, fixture size, sample count, warm/cold state and p50/p95 before claiming performance. Do not publish private diagnostics. Synthetic tests and consented local smoke tests are separate.

| Metric | Initial target |
|---|---|
| Local UI catalog lookup | p95 <= 5 ms after load |
| Warm cached/entity lookup | p95 <= 25 ms |
| Question DOM update from resolved translation | p95 <= 50 ms |
| Extension-induced main-thread tasks | No >50 ms long task during normal active round on reference machine |
| Local/native translation (warm) | p95 <= 300 ms target on reference hardware, report actual availability |
| Cloud translation | p95 <= 800 ms target under reference network; strict per-request deadline and graceful fallback, never block game |
| Stale results / wrong-round writes | 0 in deterministic race test suite |
| Active-game content entry JS | <= 100 KiB gzip target (measure before exceptions) |
| Initial extension archive | <= 1 MiB target excluding justified, lazy-loaded licensed dictionaries |
| Idle on unsupported page | No injected UI, no translation requests, no recurring polling |
| Offline failure | Native game remains usable; no hidden retry loop |

Additional end-to-end mobile/desktop budgets, lane isolation, cache/network count gates and one-action input regression are defined in [PERFORMANCE.md](PERFORMANCE.md). The measured baseline is the native game and, where legally available, the previous translator, using the same synthetic fixtures and device/network conditions. CI must separate deterministic regressions from environment-sensitive measurements; attach quantitative reports and gate stable releases on a recorded reference-device run.

## Test layers

Unit: Unicode/yo/accent/punctuation and script handling; preserved wordplay restrictions; locale interpolation; entity ambiguity and official movie-title mappings; request deadlines and cancellation; cache keys/migrations; round reducer; response schemas; export count checks; redaction. Include adversarial strings, XSS-like literal text, enormous/malformed payloads, and incorrect provider outputs.

Contract: synthetic daily question, accepted/rejected/correction/timeout, changed or absent fields, extra fields, stale correlation, party turn/disconnect and completion review. Use recorded public contract shapes with fake values; no accounts or raw user logs. Validate failure mode when API changes.

Integration: mock providers including native availability/download, rate limit, quota, 5xx, timeout, malformed results, permission denied, offline, interrupted service worker. Verify only user-confirmed text reaches native input; ready unambiguous answers use one native action without an extra confirmation or network round-trip; never send stale draft or invoke extra gameplay validation. Verify IME composition, touch, paste, immediate Enter, edit during translation, submit during pending, double tap and native correction. Test cloud opt-in, revocation and no network in local-only mode.

Browser: WXT production packages, actual MV3 extension in Chromium via persistent-context Playwright; actual Gecko extension via web-ext/driver, not merely a Playwright Firefox page. Test install/update, restart, background suspension, settings migration, switching tabs, navigation/unmount, enable/disable, mode changes, native focus and IME. Test Firefox current/ESR, Chrome stable and Firefox Android current stable plus the declared supported minimum; Zen manual smoke and Edge separately. Use the actual Gecko Android app via ADB/web-ext on a controlled emulator or device. A desktop mobile viewport is supplementary, never substitutes for an Android extension runtime. Require Android-compatible manifests/lint on each build and actual-runtime smoke on bootstrap, relevant PRs and releases; stable releases require physical-device acceptance evidence. Use synthetic fixture site and mock providers for CI. Live smoke on supported modes only through normal player actions; no automation that solves or submits answers.

Localization regression corpus: at least 150 reviewed bilingual cases before beta, stratified across film/book/music titles, animals/geography/languages, ordinary phrases, spelling, and English-specific constraints. Target >= 95% correct entity identity on curated unambiguous cases; 100% preservation of explicit negations, numbers, constraints and no silent resolution of ambiguous cases. Evaluate original translator vs new pipeline on same cases, without sending game submissions. Record provider/model and fail cases, not just aggregate. Corpus uses original synthetic prompts and licensed/factual examples, never full proprietary answer banks.

Privacy: test no third-party network when cloud off; only allowed origin after opt-in; settings revoke permissions; keys not in content/MAIN world, cache, exports or logs. Test spoofed message rejection, maximum payloads and safe text rendering. No remote code/eval. Validate package doesn't include secrets, raw traces, unused broad permissions.

Release gates: all P0 regression cases pass, required CI checks green, no known critical/high untriaged findings, manifest/package validation, actual browser smoke evidence, changelog, privacy/store disclosures reviewed. Document supported modes and known limits. If target budgets are missed, issue a measured exception with rationale; do not call performance proven.

## Android emulator fixture

The Android CI job provisions an isolated API 35 x86_64 emulator and installs a fixed official Firefox build. The installed production extension is tested against the same local synthetic fixture via ADB and geckodriver, not mobile viewport simulation. It verifies install, exact localization, native controls, remount and settings if the complete test succeeds. No physical-device, keyboard/IME lifecycle, live game or AMO availability claim follows from this smoke test. Use a disposable emulator only; a separately authorized physical-device acceptance session is still needed before stable release. Do not clear or modify a personal browser profile for automated testing.

## Experimental Daily fixture

The independently authored tests/fixtures/daily.html is exercised by installed Chromium and Gecko tests. It checks opt-in, full template translation with the numeric qualifier, explicit user insertion without native submission, preservation of unknown restrictions and original drafts, and opt-out. Chromium additionally tests original-text access, ambiguity, IME, same-node re-render, synthetic click rejection, native submit count, unchanged timer and absence of additional game requests. Unit tests cover normalization collisions, category/year and unknown input. These are fixture acceptance checks, not live Krillion or full React submission compatibility.

Native translator tests use an injected fake browser API: feature detection without activation, one concurrent setup, abort/timeout even for a noncooperative provider, late instance destruction, invalid output rejection, cache context, eviction/TTL and clearing on reset. Existing installed browser fixtures continue to exercise the exact local path and trusted insertion. Actual native model availability, quality and latency require an authorized real-device test; fake-provider success is not a native model benchmark.

Optional provider tests: tests/unit/mymemory.test.ts exercises the exact fixed GET URL, byte/quota limits, error/HTML-entity parsing, response cap, cancellation and synthetic fetch responses. tests/unit/remote-broker.test.ts exercises sender validation, fresh consent, permission removal during auth, in-flight isolation, cancellation and auth failure without a network call. The production manifest checks require only the exact optional MyMemory host and optional Gecko websiteContent. Actual permission UI and real provider acceptance remain release checks; fixture tests must not transmit real game data or invoke the live provider.

The installed Chromium remote integration fixture uses a disposable copy with the exact optional host pre-granted solely to simulate approval; the real production package retains optional permission and is independently validated. Its service worker fetch is replaced with a fixed synthetic response and provider DNS is blocked, preventing accidental live traffic. The fixture checks default-off behavior, synthetic input rejection, a trusted draft reaching the actual background broker, unchanged native input until explicit insertion, cache reuse, revocation and unchanged timer/submission. This does not certify the actual browser permission dialog, live translation quality, Gecko or Android remote runtime.

Android runtime provisioning uses the pinned Android Emulator Runner action. The existing CI test script accepts only the runner-selected emulator with completed boot and available Package Manager, verifies the fixed official Firefox APK and runs the same actual Gecko installed-extension test. No physical device or personal browser profile is used.

The first successful Android emulator boot/install reached both native navigation and Daily question localization, but WebDriver's element click on the translation button failed to scroll it into view (run 49642683914). Add an actual mobile viewport to the fixture, bound extension panel/button width and apply 44px coarse-pointer targets. The Android test now waits for a visible hit-testable button after scroll and uses W3C touch pointer actions; it still rejects script-generated clicks and verifies actual insertion without submission. On failure log only fixture geometry/visibility. Desktop retains standard WebDriver element click. Full Android acceptance requires the new run to pass.

The opt-in native handoff fixture uses an installed Chromium package at a 320px touch viewport, checks the 44px touch target and absence of horizontal overflow, verifies the default-off behavior and exact one-click substitution, and rejects synthetic clicks, ambiguous/stale titles and programmatic prefill. The native fixture counts actions to detect duplicate submission, checks the unchanged timer and verifies disable. This is fixture evidence only; real React/native button and keyboard contracts and Android actual-device acceptance are separate gates.
