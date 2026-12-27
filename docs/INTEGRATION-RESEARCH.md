# Native Krillion integration research

Goal: integrate as deeply as necessary into ordinary authorized game operation while preserving its rules, performance and native interface. Prefer an evidenced protocol contract to speculative selectors. This is a required engineering workstream, not a completed full reverse-engineering report. See [KRILLION-RESEARCH.md](KRILLION-RESEARCH.md) and [REFERENCE-PROJECTS.md](REFERENCE-PROJECTS.md).

## Current evidence

| Surface | Known | Required follow-up |
|---|---|---|
| Page/bootstrap | Next.js React/RSC, app routes and SPA navigation observed; public menu confirms modes | Map current public client asset graph, route transitions, mount/hydration, semantic UI, theme, input lifecycle, stable events; record build fingerprint and selectors without retaining proprietary bundles |
| Daily prompt | Historical ordinary traffic and Krillion Bench show /api/today with date/dayNumber/resetsAt/prompts | Refresh authorized fixture, methods/optional fields/cache/error status; identify when the already-delivered prompt becomes available for localization |
| Native submission | /api/submit known; third-party DTO distinguishes accepted, correction and rejected | Observe normal user submission and correction UI; validate ordering, timeout, retries, focus, native handler behavior; no extra submissions, no replay |
| Completion | /api/today/complete observed in earlier normal traffic | Observe native completion event, ownership of progress/timer, duplicate-event handling; never trigger independently |
| Counts/popularity/calibration | answer-count, answer-popularity, calibration in normal traffic | Record actual methods, shape, semantics and loading timing; separate counts from score; no active-round recommendations |
| Review | completed-round Server Actions, text/x-component, answer props observed; legacy /api/reveal source changed | Validate current response framing and expected counts after normal reveal; parser with byte/record limits and provenance, lazy decoding; no unstable action-ID replay, no hidden reveal access |
| Party | public FAQ, third-party WebSocket observer and visible UI | Authorized session capture: event names/types, current prompt, turn, official feedback, disconnect/reconnect, stale ordering, session boundaries; no extra socket or message injection |
| Unlimited, Archive, Themed Packs, My Krillion, Friends, Settings | Present in public UI | Separate route contracts, entitlement boundaries, visible labels, mode-specific timer/feedback/state; no locked content access |
| PlayDaily | Separate site/implementation | Separate adapter and independent evidence only after primary platforms |
| Backend matching | FAQ confirms alias-based autocorrection, curated answer sets | Treat actual native verdict as authoritative; exact server internals and fuzzy thresholds are unknown |

The original site public menu/FAQ were reachable in the research environment. A direct fresh GET of the daily endpoint was not available via the browsing tool. No new authenticated sessions, live POST requests or raw WebSocket capture were run for this blueprint. Thus current contracts require verification rather than being assumed complete.

## Investigation procedure per mode (blocking before declaring support)

1. Identify public route, client build fingerprint, loaded assets and semantic UI anchors using normal browser DevTools. Record Next.js layout/hydration/SPA navigation and visible state transitions. Study only normally delivered client resources, not secrets, server internals or restricted content.
2. With authorized normal gameplay, inspect the existing Network panel (fetch/XHR, document, RSC, WS) and performance trace. Map path, method, direction, initiator, content type, request/response field shapes, optional/null fields, event order, sizes and timing; do not export session tokens, cookies, personal IDs or raw answers into public docs. Keep any raw local captures private and out of Git. Avoid additional traffic merely to discover answers.
3. Build a capability matrix: source available before render, after render, after submit or after completion; reliability, support per browser, authorization boundary, read-only usage, fallback and reason to use it. Prefer documented/stable events and data the site already delivered; choose semantic DOM when a reliable network observation is unavailable. No hidden game answer access.
4. Implement a versioned adapter with small runtime-validated DTOs, isolated page integration, narrow optional MAIN-world observer only for explicitly required already-delivered non-sensitive events, and no global interception by default. Ensure observer failure never changes native traffic, Request/Response semantics or WebSocket ordering; avoid cloning large bodies on the active game path. Treat page messages as untrusted; no credentials or privileged actions in MAIN world. Network observations are not authoritative permission to perform actions.
5. Establish synthetic fixtures for each verified state, malformed/unknown schemas, extra/missing fields, navigation, remount/hydration, stale/reordered/duplicate events, official correction and timeout. Mock the normal site path in CI. Record test evidence and link issue/PR. Manual normal-use smoke tests validate actual contracts on supported platforms.
6. Measure adapter overhead against unmodified fixture/site under comparable conditions, verify native input and timer. Disable only the affected capability on schema/selector change, keep native game usable; report a local redacted diagnostic with contract version and mismatch category. No hidden polling/retry loop; user can restore original view.

## Mode coverage and parity gates

| Mode | Required observations | Essential acceptance |
|---|---|---|
| Daily Dive | question/date/reset, native submit, correction, accept/reject, time expiry, completion | one-action ready translation, correct original question, stale guard, no extra native submissions |
| Unlimited | session/mode identity, repeated starts and transitions | reset state per game, no cross-session translation |
| Archive | date and prompt identity, access state, results | do not confuse today's date/IDs, preserve access restrictions |
| Themed packs | pack and mode identity, authorized questions | separate context and entitlement boundaries |
| Puffer Party | authorized visible prompt, turn/feedback/reconnect/room change | no wrong-turn writes, no automatic answer or timer manipulation |
| Results/The Catch | normal reveal, official canonical name/aliases/tier, count, filter and scroll | lazy local review translation, explicit export, completeness and provenance |
| Account/Settings/Friends | visible labels, preferences, route state | no auth/identity interception; native interactions preserved |

Each supported mode needs a checked-in synthetic fixture and a redacted evidence entry (date, public build/version fingerprint, platform, mode, source category, schema revision, observation, status confirmed/third-party/unverified, tests and safe fallback). Never publish player-specific traces, private endpoints, real infrastructure paths, credentials or copyrighted answer dumps. Use small invented data with the observed schema. Keep evidence status separate from implementation status.

## Runtime integration priorities

Tier 0: deterministic bundled UI locale and exact phrase templates at document_start or earliest safe mount; no network.
Tier 1: authorized normal question/state events, narrow content script, scoped MutationObserver only for changed roots; cache translated question by text + context; prepare text only when already available in ordinary session. No hidden preloading of answers or upcoming gated prompts.
Tier 2: current user-input translation and official native feedback; revision-aware resolver, one-action native submission when ready, no direct POST, no background auto-submit.
Tier 3: completed review data, heavy parsing, optional export; separate task lane, never compete with active-round input.

Use an independent protocol capability registry (not a hardcoded list of action IDs or minified React internals). Browser-specific differences (isolated/MAIN world, CSP, background lifecycle, Android permissions) must be feature-detected and tested. See [MDN content scripts](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/content_scripts), [native FAQ](https://krillion.io/faq) and [PERFORMANCE.md](PERFORMANCE.md).

## Candidate implementation evidence

- Public menu labels inspected on 2026-12-15 include Daily dive, Archive, Themed packs and other navigation entries. The browser observation did not establish the exact DOM root or active-game selector contract. Exact semantic navigation controls are tested with invented fixtures, not claimed as live-site verified.
- The current public [third-party Daily contract](https://github.com/imomadjid/krillion-bench/blob/main/src/krillion/client.ts) supports candidate parsing of date, day number, reset and seven prompt records, plus accepted/correction/rejection. The implementation in src/adapters/krillion/contracts.ts deliberately preserves absent score/canonical answer as null, never derives official scores and makes no requests. Fresh direct /api/today access was unavailable; live shape remains unverified.
- Public third-party UI references describe .prompt, .ds-card and #answer-input; these are investigation leads, not verified current selectors. No live game mutation or network bridge enabled. src/core/game-state.ts is an independent ordered-observation and cancellation engine. Its sequence must be assigned by a future adapter after validating source ordering; it cannot infer server ordering by itself. Synthetic tests cover repeated events, stale rounds/requests, input edits, IME, end/reset and malformed contract data.

## Local translation baseline

The first independently authored template catalog accepts only a complete known phrase or supported numeric IMDb vote qualifier. Unknown restrictions remain untranslated. The local entity seed holds factual regional/English labels, category, year and public source, not game answers or scores. [Disney Brave](https://movies.disney.com/brave), [Russian title verification](https://www.kinopoisk.ru/film/409118/), [Wikidata data licensing](https://www.wikidata.org/wiki/Wikidata:Licensing). Exact context lookup never returns a suggestion for a partial/unknown title. Collisions remain ambiguous; a supplied year is preserved. These modules are not a general translation service and do not determine whether an answer qualifies for a question.

## Experimental Daily DOM adapter

The public landing page and menu remain accessible; a fresh direct daily JSON response was not available via the research browser. The candidate .ds-card/.prompt/input.ds-input/button.ds-dive-btn shape comes from previous independent extension inspection, not a certified current live selector contract. The adapter is off by default, activates only on the daily root route with one visible compatible card and a plain-text prompt, and connects to the in-memory state engine with locally generated observation sequence/round identity. It makes no native API requests. Full reviewed templates are reversible and unknown restrictions or rich markup remain original. For a known exact user-entered entity the explicit insert control updates native input and dispatches input, never a click or submission. This is the safe fallback, not the target one-action native handoff. Current live React/DOM/network contract verification remains required. No party/other-mode adapter is enabled. Synthetic tests include ambiguous titles, same-node question changes, IME, explicit insertion, enable/disable, original access and no additional gameplay requests.

The experimental Daily adapter now has an optional browser-native RU→EN fallback. The exact local entity lookup wins, and an ambiguous title never falls through to generic machine translation. Preparation requires the user's direct click; unsupported browser contexts retain the existing local catalog. Fresh inference is coalesced by 120 ms and tied to the same draft/round ticket, with no delayed submission. Machine output is visibly labeled and can only be inserted by a separate trusted user action; the site's normal submit remains untouched. Generic model support in the installed production content-script context and live game acceptance still require verification. Unknown English questions continue to appear in their original form.

The existing Daily adapter now registers a second generic provider, MyMemory, behind independent opt-in and optional browser permission. Only user-entered unknown text is sent; local exact/ambiguous results remain terminal, native/cache first, no gameplay requests. The remote broker validates the sender and can only call a fixed public translation endpoint. This does not establish additional live Krillion contracts, unrestricted question translation or the target one-action submission.

### Exact native click handoff prototype

An independent default-off setting allows the existing native Dive button to receive an already-ready, exact local entity equivalent during the user's trusted unmodified primary click. The capture listener rechecks visible route, one compatible card, current source, exact input identity, trusted draft, composition, enabled button and exact result. It synchronously updates the native input through its setter and input event; the original click is never prevented, replayed, delayed or synthesized. Machine, ambiguous, unknown, stale and programmatically prefilled drafts are never substituted. Native button activation via a browser-generated trusted click can be covered; custom Enter handlers and live React state propagation remain unverified. Keep disabled by default until the current Krillion contract is established. This is not a claim of full one-action compatibility with the actual game.

Unknown visible English questions can now receive a separate native-browser EN→RU preview. The exact local templates win, and the original question remains in the native DOM for generic machine output. An explicit trusted model-preparation click is required, after which new unknown questions are translated with one bounded model instance and cancellation on round changes, visibility, navigation or opt-out. Require Russian output and unchanged ordered numeric tokens; this is only a conservative guard, not a proof of semantic correctness. The preview is labeled machine translation and never determines answer eligibility. This adds no remote question transfer, game requests or new permissions. Browsers without a public Translator API keep the template-only behavior; independent Bergamot is still needed for Firefox.

## Live Krillion DOM verification (2026-12-25)

- **Scope**: Public unauthenticated Daily (`/`), Unlimited (`/unlimited/classic`), and Puffer Party lobby (`/party`) inspected in Chromium with the production MV3 build loaded; no automated server submissions performed.
- **Observed layout**: Root `.ds-root[data-phase="intro|preview|answering"]` (and `.ds-root.pf-root` on `/party`). Active gameplay uses a split layout: `.ds-card` inside `.ds-stage > .ds-world` contains `.rnd`, `.prompt` (plain text node), and `.hint`, while `input.ds-input` and `button.ds-dive-btn` live in a sibling `<form class="ds-dock">`.
- **Overlay alignment contract**: The outer `.ds-dock` and its `.ds-dock-inner` wrapper may span the viewport. The extension-owned fixed panel aligns horizontally to the actual visible input/submit row and adjacent native controls, with viewport clipping and resize observation; it must not inherit the full form width. Validate centered and narrow-width synthetic layouts without changing native geometry.
- **Phase lifecycle**: Clicking `.ds-begin-btn` enters `data-phase="preview"` (~2 s, `.ds-card .prompt` visible, `form.ds-dock` not mounted yet) before transitioning to `data-phase="answering"` (`form.ds-dock` mounted).
- **Hydration & React safety**: Running DOM localization before Next.js hydration completes triggers React error `#418`. Deferring initial localization until `window.load` + hydration settle and mounting the live-site `[data-kr2-daily]` panel onto `document.body` (`position: fixed`) eliminates hydration errors (`pageerror: []`) and prevents reconciler conflicts inside React-managed `form.ds-dock`.
- **Puffer Party boundary**: `.pf-door` lobby inputs (nickname `maxlength="16"`, room code `maxlength="4"`) are explicitly excluded from `DailyLocalizer`; active round `.ds-card` + `form.ds-dock` reuse the same gameplay adapter contract. The Party text walker excludes the extension-owned `[data-kr2-prompt-orig]` in addition to the native active prompt; the English original must not be retranslated. Synthetic regression coverage added in `tests/e2e/live-layout.spec.ts`.



### Party room settings and chat chrome (2026-12-27)

- Source category: user-visible screenshot evidence of the official room settings and chat panels, not a live DOM capture. Only static UI semantics are recorded; no private room information, player identifiers, chat content, image or raw data is retained.
- Visible room controls: Room settings, lives, minimum turn time, seats, heart cap, points per heart, room visibility, wake/start, auto-join and invite. Numeric values and controls belong to the site; translate exact text labels only, not values or actions.
- Visible chat controls: Chat, Players, Turn chat off/on, Send and the message input placeholder. Localize exact chrome text and known placeholder/accessible labels reversibly; never read, replace, send or store message values.
- System notices in the chat log are not yet structurally distinguished from player messages in verified DOM evidence. Keep the entire chat log excluded until an authorized DOM inspection confirms a safe semantic discriminator. Do not infer system status from arbitrary message text. No private room navigation or join performed.
- Status: visible wording confirmed by supplied images; exact DOM structure not independently verified. Synthetic Party fixtures cover reversible static label/attribute translation, untouched user-generated chat, input values, code, names, time and numeric controls. Native behavior and actual room rendering still require manual acceptance.

### Themed-pack active forms (2026-12-27)

- Opened public Lexicon, Movies, Sports and Geography from the packs catalog, started the unauthenticated individual entry flow and waited for the native answer field. No answers were entered or submitted; no challenge content or identifiers are retained.
- Each active form exposes exactly one `.ds-card`, `.prompt`, `form.ds-dock`, `input.ds-input[aria-label="Your answer"]`, and `button.ds-dive-btn`. The catalog links redirect to root routes with a game query parameter. Classify the four root routes explicitly; require the same visible compatible form contract before attaching.
- This confirms the live DOM contract, not production-extension rendering or real provider acceptance. The new installed-extension checks use synthetic fixtures. The Party active round and Archive game remain separate manual acceptance gates.


## Runtime translation failure integration

The same verified active-question/input contract is retained: no new page selectors, game API calls or submission hooks. The installed Chromium synthetic fixture exercises a stalled online service, cancellation of its fetch, reserve preview, a second draft bypassing the stalled service, and untouched original input/native submit. Unit tests cover rate limit, credentials, quota, cancellation, late response and recovery. No claims of live provider reliability or physical-device performance.
