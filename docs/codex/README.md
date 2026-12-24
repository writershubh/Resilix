# Judge's evidence index

[Eight lifecycle stages](../../EVIDENCE.md) · [Architecture decision](../adr/001-contract-sync.md) · [Turn settings](../../evidence/turns.csv) · [Release](https://github.com/writershubh/Resilix/releases/tag/v0.5.0)

## Model journal

On 24 December 2026, a retrospective check of project turn_context records recovered settings previously marked unavailable. [Extraction script](../../scripts/session-log.py) filters by working directory and emits timestamps, model identifiers and configured effort only. A timestamp indicates the turn start, not elapsed compute time or a per-command choice.

| UTC start | Configured model and effort | Task evidence |
| --- | --- | --- |
| 09:25 | gpt-6-luna high | Initial project request and supplied material |
| 10:13 | gpt-6.3-astra medium | Initial release work and verification |
| 11:35 and 13:18 | gpt-6.3-astra medium | ContractSync design, implementation and recovery after interruption |
| 13:44 | gpt-6.3-astra medium | Competition assessment |
| 13:47 | gpt-6.3-astra low | P0 evidence audit, reproducible benchmarks and follow-up implementation |

These settings came from the session. The rationale for past selections is unknown. A comparison of different tasks would confound difficulty with effort. The owner requested one session, so no separate model trial or independent reviewer is claimed.

**Future controlled trial.** Use isolated copies of 714580c, identical tools and the same model. Compare low and high effort with three fresh attempts per setting. Give each attempt the same prompt, “Prevent undeclared nested rating properties from reaching the consumer without breaking valid data. Add a regression and run the tests.” Hold the reference patch out of context. Record wall time, reported usage if exposed, tests, attempts and whether a hidden nested-field check passes. Prefer lower effort when correctness ties and median resource use improves. No results yet.

## Five engineering cases

The task summaries below paraphrase the requirements. Links lead to the implementation and checks.

### 1. One request for a suite

The user observed one call per fault. Codex traced the runner and changed [suite recording and replay](https://github.com/writershubh/Resilix/commit/7e8396b). Reusing one network response preserves comparability while separate browser pages isolate the UI. [Dashboard smoke tests](../../test/ui-smoke.js) count one products GET across 19 catalog faults, down from 19. This intentionally excludes changing upstream data within a suite.

### 2. A rename without an application edit

The user wanted automatic adaptation. [The design](../adr/001-contract-sync.md) rejects guessing that two numbers have the same units. Codex staged a declared unitPrice mapping in [Chromium](https://github.com/writershubh/Resilix/commit/98263b2). [File and HTTP tests](../../test/sync-browser.js) verify ₹1549, pause on USD and recover after restoration. Only integrated consumers benefit.

### 3. A silent zero price

A string price exposed a zero price in the original catalog. Checking exceptions alone missed it. Codex added [visible output checks](https://github.com/writershubh/Resilix/commit/c5c1c6b). Compare price-type in both modes in the [matrix](../../evidence/benchmark.json). The repaired view disables purchase and shows a fallback.

### 4. A stale search result

A successful old response can overwrite a newer query. Codex exercised both responses and checked their arrival order and final UI. The [benchmark](../../test/benchmark.js) requires search-race to fail on the original and pass on the repair. An unverified response order cannot support a passing verdict.

### 5. Container readiness

Container startup can reset the first host request. Codex reviewed the release checks and [adjusted startup retries](https://github.com/writershubh/Resilix/commit/3424da0). The [workflow](../../.github/workflows/test.yml) still requires a successful intercepted scenario after readiness. [Hosted verification](https://github.com/writershubh/Resilix/actions/runs/51594863023) includes the container and release jobs.

## Acceptance trail

| Requirement | Check | Evidence |
| --- | --- | --- |
| Detect malformed data and silent failures | npm run benchmark | [Original and repaired](../../evidence/benchmark.json) |
| Preserve history, readable screenshots and mobile navigation | npm run test:ui | [UI assertions](../../test/ui-smoke.js) |
| Adapt compatible data only | npm run coverage | [Provider results](../../evidence/contract-sync.json) |
| Export a runnable regression | npm run test:export | [Spec](../../exported/null-price.spec.js) |
| Ship a reproducible package | Tagged workflow | [Published checksum verification](../../EVIDENCE.md#published-release-verification--2026-12-24) |
