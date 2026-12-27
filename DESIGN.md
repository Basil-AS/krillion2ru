# Design requirements

Native-first, restrained, compact. No full-screen dashboard inserted into the game, decorative gradients, excessive cards, large rounded tiles, redundant captions, or fixed floating panel blocking native controls.

## Game view

- Prefer translating text nodes in place; preserve attributes, links, event handlers and accessible names. Keep original strings in a reversible mapping; do not replace whole React-owned containers.
- Question: Russian wording in the original typography. Optional original English under it or via a small reveal action. Retain all numbers, qualifiers, quotation marks, exclusions and wordplay. Word/suffix questions show the original requirement explicitly.
- Input: retain native control and timer. Russian draft and one compact equivalent English preview, below or beside the native field only when space permits. A subtle icon/text for local, cached, translating, ambiguous, failed. No animation that consumes gameplay time. For a resolved unambiguous translation, native Submit or Enter confirms it in one action; no extra confirmation dialog. For ambiguity provide a short explicit choice; never submit a stale/pending result or hijack Tab/IME composition. Preserve user-configured shortcuts and equivalent touch controls.
- Ambiguous entities: at most a short list of distinct matches, year/type/source where available, preserve input if no reliable match. Avoid showing unrelated suggestions. User can always enter English directly.
- Accepted/rejected/correction: preserve original badge, score and timing; translate only the explanatory text. Never disguise rejection or convert a proposed correction into accepted status.
- Party: translate visible relevant content with privacy settings; no player-name rewriting, no automated turns, no list of recommended answers.
- Results: inline language toggle, native filtering and scrolling preserved, lazy translation only of visible rows, original canonical name accessible, manual export after completion.

## Browser UI

Popup: compact status, enabled switch, original/translated/bilingual display choice, provider status, link to settings. Target width approximately 300–340 CSS px, adapts down to narrow viewports. Settings: simple sections for language, translation providers, entity sources, privacy, cache/export, keyboard, compatibility. No marketing screen or login requirement. Settings are keyboard navigable and sync only non-sensitive preferences if the user opts in.

## Firefox Android

Design for the actual mobile browser from the beginning. Keep the question, native timer, input, translation status and Submit visible and usable with the software keyboard open; use visualViewport when supported with a safe fallback, never force-scroll while typing, avoid hover-only controls and desktop shortcuts as prerequisites. Respect safe areas, orientation changes, font scaling, 320 CSS px minimum viewport and reduced motion. Provide a mobile-friendly settings page if the popup is constrained. Preserve native keyboard composition, suggestions, voice input, selection and touch. Resuming the app or tab must re-read the current authorized game state and discard stale translations. No mandatory extra taps for a ready, unambiguous translation. Test with actual Firefox for Android, not just device emulation in a desktop browser.

## Visual system

- Localized site-menu labels use a reversible Cyrillic-capable system font, tighter letter spacing, comfortable line height and wrapping while retaining native color, font size, controls, icons and layout. Compound card headings and descriptions are translated only on the static menu surface; unrelated text retains its native styles.

Use native system font, inherited game styles and CSS custom properties with conservative fallback. Support light/dark and prefers-color-scheme, high contrast, reduced motion, browser zoom 80–200%, 320 px viewport. Icons use a consistent 16–18 px stroke system and accessible labels. Focus rings visible; 44 px touch target where space allows, compact desktop spacing. Contrast meets WCAG 2.2 AA for extension-owned UI. Use semantic buttons, aria-live for translation state (not every keystroke), no color-only meaning. Russian text expansion must not clip or overlap timer. No layout shifts caused by asynchronously inserting controls.

## States and failure

Loading should be unobtrusive. Provider timeout, offline, unsupported mode, permission denied, unavailable native model, stale round and ambiguous translation are distinct states. Original page remains usable, with no unhandled errors. Disabling restores owned changes and removes listeners. Native game behavior takes precedence over extension appearance.

## Verification

Visual fixtures for all supported states; screenshot baselines from synthetic fixtures, no personal game histories in public artifacts. Test light/dark, keyboard, high zoom, Cyrillic input, mobile viewport, focus, and theme changes. See [docs/TESTING.md](docs/TESTING.md).
