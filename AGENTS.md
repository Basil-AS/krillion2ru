# Repository instructions for contributors and coding agents

Read PROJECT.md, ARCHITECTURE.md, DESIGN.md, ROADMAP.md and docs/CI-CD.md before changing code. Work on a feature/fix branch from develop; use issue-linked PRs, never direct code pushes to stable branches. Do not merge or publish if checks fail or required approval is missing.

Implement smallest maintainable vertical slice; TypeScript strict, typed validated boundaries, no unnecessary dependency or runtime framework in the game page. Preserve original game controls, score, timing, access restrictions, corrections and user's draft. No automated answer generation/submission, competitive optimization, or unrevealed data access. Use only visible authorized state; degrade safely if contracts change.

Add unit/contract/browser tests for every new behavior; use synthetic anonymized fixtures. Report exact commands and pass/fail, not unverified claims. Inspect diff for secrets, personal details, identifiers, private paths, raw logs, unauthorized data and permission changes. Keep local network settings and API keys out of repository. Dependencies/actions pinned, lockfile checked, no remote executable code. Maintain documented architecture and changelog. Keep user's commit authorship and cryptographic signing configuration; add standard co-author trailer when appropriate. Do not assert signatures are valid without verification.

Store publishing only from reviewed protected stable tags and approved environments; no secrets on PR, no automatic stable publication until first listing and release gates are validated. Never mark upload as store approval. If blocked by tool access, disclose accurately.

## Mandatory GitHub lifecycle

For every change follow the issue-to-release lifecycle in docs/CI-CD.md. Reuse existing issues and active PRs for the same scope. Record real verification commands, CI run links and artifacts; never merge with non-passing required checks. Close issues only when their acceptance criteria are met. After merge remove the temporary branch when safe, verify deletion and retain only master/develop as permanent branches. Release/hotfix work must be synchronized back to develop. Do not multiply branches or create duplicate issues. If a connector cannot modify repository settings, merge, or delete refs, disclose the exact blocker rather than claiming completion.

## Non-negotiable P0 requirements

Firefox Android is a primary platform from bootstrap, not a future port. Keep one Gecko codebase and test the actual runtime; see docs/PERFORMANCE.md. Prioritize minimal perceived latency and native one-action submission of ready, unambiguous translations. Do not require a separate confirmation or copy/paste for that case. Before implementing or changing mode adapters, update the evidence registry per docs/INTEGRATION-RESEARCH.md and add synthetic contract fixtures. Prefer normal site data and validated events over duplicate requests, and native scoped DOM over brittle selectors. Review upstream reference files in docs/REFERENCE-PROJECTS.md, independently implement patterns, and verify licenses before any reuse. Never mark research coverage, mobile compatibility or performance goals as achieved without evidence.

## Fault isolation and provider fallback

Native gameplay must remain usable with every translator unavailable or the experimental adapter disabled. Preserve original DOM/inputs, never block native actions on translation, bound total latency/concurrency and quarantine failing providers. Exact entities and ambiguity precede generic translation. Never send text to a new remote provider without explicit consent; implement provider-specific deadlines and cancellation through the shared failover contract. Prefer public browser capabilities; on Firefox evaluate bundled Bergamot/WASM rather than private privileged APIs. Never publish account-specific configuration or use deployment credentials on PR runs. See docs/PERFORMANCE.md and docs/CI-CD.md.
