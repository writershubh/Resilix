# Development evidence

## 2026-12-24

| Stage | Goal and capability | Outcome |
| --- | --- | --- |
| Understand | Codex read the two supplied PDFs | Identified the activation prompt and the separate Resilix proposal. |
| Plan | Codex translated the proposal into a focused catalog prototype | Selected local Chromium interception, Ajv validation and explicit DOM assertions. |
| Build | Codex implemented the Node server, dashboard, runner and test exporter | Source is in src/, public/ and schemas/. |
| Test | Codex ran local contract and Chromium checks | 18 contract checks passed. Browser suite passed six repaired scenarios and detected the original crash and silent failure. One exported test passed. |
| Review | Codex checked the original null-price failure against the repaired behavior | Original produced a toFixed error. Repaired displayed the fallback and disabled purchase. |
| Document | Codex recorded setup and limitations | README.md and AGENTS.md added. |
| Ship | Local runnable source and lockfile | [Public source and setup](https://github.com/writershubh/Resilix/tree/793f60697f2cfb487f250a991c8b3cfcc0d8a80a) are available for local execution. |
| Automate | GitHub Actions workflow added | [GitHub Actions run 51564223111](https://github.com/writershubh/Resilix/actions/runs/51564223111) passed on Ubuntu in 53 seconds, including contract, browser and exported regression tests. |

Capability used was Codex for source editing and command execution. The original build record identifies the GPT-6 family. Exact reasoning effort per stage was not recorded. See the repository history for the initial release commit.

## Artifacts

- evidence/results.json contains the measured original and repaired null-price checks.
- evidence/original/ and evidence/repaired/ contain baseline and injected screenshots. Traces are generated locally.
- evidence/dashboard.png captures the verified dashboard interaction.


## Publication review

Codex (gpt-6.3-astra) checked the source, reran 18 contract tests and verified the public repository and hosted workflow. The review identified a test gap in [the browser runner](src/runner.js). Counting three cards can pass when CSS hides them. A follow-up test should hide a card and require the visible-card check to fail. The hosted run also reported a runtime deprecation warning for the checkout and setup-node actions.

## 0.2 development journal · 2026-12-24

The request was to implement the recommended improvements and publish the evidence. Codex used gpt-6.3-astra for this iteration. The session does not expose a selectable effort setting to the agent. No effort levels or model switches are inferred. The optional explanation model in the app is a separate runtime dependency.

| Stage | Codex activity and reason | Verifiable output |
| --- | --- | --- |
| Understand | Read the runner and fixture to identify how a 200 can hide an incorrect price. Compare established testing tools through their documentation. | [Problem, alternatives and interview protocol](docs/design.md) |
| Plan | Map trust boundaries and decide which results can count toward a score before implementing the browser loop. | [Execution design](docs/design.md#execution-boundary) |
| Build | Codex implemented a common browser function to prevent divergence between exported and interactive checks. Added an allowlist, schema import, endpoint observation, cart, checkout and race fixtures. | [Runner](src/runner.js) and [configuration](src/config.js) |
| Test | Use deterministic Chromium assertions for the verdict. Run both versions against six seeded faults, then the full repaired matrix. | [Measured benchmark](evidence/benchmark.json) detected 6/6 original defects including five silent failures. All 23 repaired scenarios passed. Discovery, missing requests, invalid baselines and mismatched expectations were tested separately. |
| Review | Replace the card count with a visibility check, remove a duplicate price override, require one order request and record search response order. Verify the explanation adapter with simulated responses and HTTP 429. | 22 Node tests, the browser suite and the exported regression passed locally. Live AI access was unavailable. |
| Build and review | Codex exercised the dashboard in Chromium, inspected the captured layout and shortened clipped history labels. Added an explicit hidden-card test after the review of 0.1. | [Dashboard](evidence/dashboard.png) and [UI smoke test](test/ui-smoke.js). Report content, history after reload, discovery, schema upload, custom replay and 390 px layout passed. The hidden-card baseline is now inconclusive. |
| Automate | Codex configured separate clean Ubuntu and container checks and a tag-triggered release job that requires both. This allows verification without a local Docker installation. | [Workflow](.github/workflows/test.yml) builds the image, runs a host-to-container browser replay and packages a ZIP with SHA-256 checksum. |
| Test and review | Codex ran an independent second-origin quote fixture with fill and click instructions. It verified a contract violation and correct fallback. [First container run](https://github.com/writershubh/Resilix/actions/runs/51565840683) hit a reset on its initial readiness request. | Three browser tests passed locally. Changed the startup probe to retry connection resets for a bounded interval. The actual replay remains a single assertion. |
| Document | Turn the measured before-and-after result into a walkthrough. Include request formats, score semantics, privacy boundaries, setup and troubleshooting. | [Quick start](README.md#judge-walkthrough) and [application guide](docs/guide.md) |

### Commit trail

| Revision | Review focus |
| --- | --- |
| [74d342c](https://github.com/writershubh/Resilix/commit/74d342c) | Problem definition, validation plan and scope |
| [c5c1c6b](https://github.com/writershubh/Resilix/commit/c5c1c6b) | Shared assertions and measured failures |
| [89fde60](https://github.com/writershubh/Resilix/commit/89fde60) | Evidence dashboard, browser storage and visible-card regression |
| [564f172](https://github.com/writershubh/Resilix/commit/564f172) | Release gates and image build |
| [3424da0](https://github.com/writershubh/Resilix/commit/3424da0) | Independent fixture, review and Docker readiness fix |

### How Codex was used

The same session retained context across the runner, UI and workflow. The user asked for the recommended improvements, ongoing evidence updates and publication. Codex used document review and reference research for design, repository edits for implementation, command execution for repeatable checks, screenshot inspection for UI review and GitHub CLI logs for build diagnosis. No generative model assigned the benchmark verdicts. The strongest evidence is the reproducible failing fixture paired with the repaired assertion. User interview results, competition scores and live model output are not inferred from the benchmark.

### Ship

[Clean Ubuntu checkout and Docker verification](https://github.com/writershubh/Resilix/actions/runs/51566178519) both passed after the readiness fix. This included a real Chromium replay inside the non-root container, the full benchmark and dashboard checks. The release workflow repeats both gates for a matching tag. See [release artifacts](https://github.com/writershubh/Resilix/releases) and [release instructions](docs/release.md).

### Release verification · 2026-12-24

- [v0.2.0](https://github.com/writershubh/Resilix/releases/tag/v0.2.0) was built from [0b5c246](https://github.com/writershubh/Resilix/commit/0b5c246). [Tagged workflow](https://github.com/writershubh/Resilix/actions/runs/51566469214) passed browser, Docker and packaging jobs.
- Codex downloaded the published ZIP and SHA256SUMS to a fresh temporary directory. The checksum matched. After extraction, npm ci, all 22 Node tests and the dashboard smoke test passed using the installed Chromium runtime.
- The published ZIP SHA-256 is `277430e47c59ae72f8d78cb98f23d47fd6fea4ac568040e6a41ddd76ea641ee5`.
- A separate interactive Chromium check invoked Run all scenarios on the repaired implementation. All 23 passed. Failed and passed filters displayed zero and 23 entries respectively. Reloading restored the suite.
- The release run warned about the artifact uploader's deprecated action runtime. The follow-up on main moves the uploader to v6. The published archive remains unchanged.

### 0.2.1 · User-reported issues · 2026-12-24

The running process returned 19 legacy fault definitions without journey names. The dashboard expected a newer response shape. Codex inspected the actual local response, updated version handling and restarted the workspace server. Screenshots from old runs cannot be reconstructed. New images can be enlarged, and missing images show a recovery message.

[Chromium smoke checks](test/ui-smoke.js) counted one suite POST, one products GET across 19 catalog faults, one cart GET, one synthetic checkout POST and two distinct search queries across 23 scenarios. The dashboard verified image decoding, zoom, theme persistence, footer visibility, all 19 catalog options, cart quantities, totals, removal and reload. See the [light](evidence/dashboard.png) and [dark](evidence/dashboard-dark.png) captures. The benchmark still detected the six original defects and passed the 23 repaired scenarios. No thousand-scenario benchmark was run.

### 0.3.0 · First visit, explicit saving and scan analysis · 2026-12-24

The user requested project orientation, control over saving and visual explanations of scan results. Codex used the original proposal and the implemented runner to distinguish current behavior from proposed features. The [About guide](evidence/about.png) includes a happy path, component overview, response-level example, technology choices and privacy limits.

Codex replaced automatic history writes with explicit IndexedDB transactions. The browser checks cover cancellation, saving, discarding, switching to a previous run and reloading a saved report. An initial rapid cancel and reopen test timed out. Handling the form submission and Escape directly fixed the timing issue. The revised test passed locally, including navigation between About and a pending run.

The [scan charts](evidence/scan-insights.png) use measured scenario, assertion and contract data. The original full suite showed 11 failed scenarios, including nine silent failures. The repaired suite passed 23/23. This comparison covers all built-in scenarios, a broader set than the six targeted defects in the benchmark. Chromium also verified chart grouping and navigation to individual evidence, mobile layout at 390 px, and one suite request. All 22 Node tests and three browser tests passed locally.

### First-visit introduction · 2026-12-24

Added a short explanation above Resilience lab and a first action using the default null-price test. The Chromium dashboard suite passed, including placement and horizontal overflow checks at 390 and 1280 pixels. See the [updated dashboard](evidence/dashboard.png).

The revised introduction leads with the project goal and distinguishes automatic demo scenarios from user-selected custom faults and optional AI guidance. The dashboard suite passed again at mobile and desktop widths.

### Interactive landing page · 2026-12-24

Codex implemented three selectable fault previews and a shortcut to configure each scenario. The [landing page](evidence/landing.png) places the pass rate above setup and the two remaining metrics above evidence. Chromium checked column edges and equal panel heights at 800, 1024, 1280 and 1440 pixels, plus horizontal fit at 390 pixels. The UI suite also exercised the home link, setup with two incomplete history records, and saving and reopening a valid run. Incomplete entries are skipped for display without clearing the underlying history.

### Appearance and walkthrough · 2026-12-24

Codex recorded the original and repaired null-price journeys in a clean local Playwright context using [the recording script](scripts/record-demo.js). The [silent walkthrough](public/walkthrough.webm) uses on-screen instructions. Chromium verified playback at 1280 × 720 for a file duration of 29.24 seconds, seeking, and loading the example into setup.

The theme menu was checked visually and tested with emulated light and dark device preferences. Explicit choices stayed fixed and Device settings followed changes and persisted across reload. The dashboard suite, three browser tests and 22 Node tests passed.

### 0.4.0 · First-use guidance and help · 2026-12-24

Codex moved the walkthrough ahead of the lab and added sticky navigation and [multi-select help](evidence/help.png). The Chromium smoke test checked section ordering at five widths, header position after scrolling, two local answers without POST requests, a typed local match and an unmatched question. The mobile contact form displayed confirmation with no extra POST. No email integration or delivery is claimed.

The 24 Node tests included simulated model matches, unknown results, invalid model output and rate limiting. No live AI key was available. The four browser tests included a simulated rename of price to unitPrice. The original schema rejected the changed payload, and the storefront showed Price unavailable and disabled purchasing. This verifies fallback behavior. Automatic frontend synchronization is outside the current implementation. The exported Playwright regression passed.

## ContractSync development · 2026-12-24

**Request.** Implement ContractSync and improve release quality and lifecycle evidence. This iteration uses Codex model `gpt-6.3-astra`. The session exposes no reasoning-effort setting. Each entry records that as unavailable. No model switch, token count or effort level is inferred from the complexity of a task. Runtime AI features are separate from the development model.

| Stage | Model | Reasoning effort | Work and evidence |
| --- | --- | --- | --- |
| Understand | gpt-6.3-astra | Unavailable | Reviewed the user's request, the 0.4 rename regression and direct price bindings. Opened [compatibility issue 1](https://github.com/writershubh/Resilix/issues/1) and [quality issue 2](https://github.com/writershubh/Resilix/issues/2). |
| Plan | gpt-6.3-astra | Unavailable | [ADR 001](docs/adr/001-contract-sync.md) defines the trust boundary, rejected alternatives, conditions for an automatic change and browser gate. |
| Build | gpt-6.3-astra before interruption, GPT-6 family on resume | Unavailable | Implemented [schema comparison](src/sync/plan.js), the [watcher](src/sync/service.js), Chromium gating and [dashboard](evidence/contractsync.png). Resume instruction was “resume it”. |
| Test | GPT-6 family | Unavailable | 43 Node tests and four browser tests passed. The [provider test](test/sync-browser.js) exercised file and HTTP feeds. An already open store displayed the renamed title and ₹1549.00 instead of ₹1499.00. The cart total matched, USD paused shopping and restoring the original recovered the page. |
| Review | GPT-6 family | Unavailable | Self-review found a recovery assertion matching both the cart and catalog. Scoped it to the product heading. Restricted AI guidance to fixed synthetic input, checked that advice leaves HTTP 503 in place and tested malformed feed recovery. No independent review claimed. |
| Document | GPT-6 family | Unavailable | Added a [two-terminal reproduction](docs/guide.md#what-happens-when-a-contract-changes), [release notes](docs/release.md), limitations and [changelog](CHANGELOG.md). |
| Ship | GPT-6 family | Unavailable | Prepared package 0.5.0 and lockfile with a runnable local demo. Hosted results and release verification are recorded separately below. |
| Automate | GPT-6 family | Unavailable | Added lint, Chromium integration, axe and coverage thresholds to the [CI workflow](.github/workflows/test.yml). Browser evidence is uploaded for each successful run. |

### Local measurements for 0.5.0

- [Provider results](evidence/contract-sync.json) on Node 26.15.1 measured 1,000 projections of three synthetic products. Median was 0.018 ms and p95 was 0.064 ms. These are in-process transformations, not 1,000 network requests. One verification per source took 432 ms for file and 262 ms for HTTP after reading the snapshot. These include Chromium launch and exclude polling delay. They are individual samples.
- The dashboard smoke test counted one suite POST and one catalog API request across the 19 catalog scenarios. The [benchmark](evidence/benchmark.json) caught all six seeded defects and passed 23 repaired scenarios. One exported test passed. No external user trial or production detection rate is claimed.
- Node coverage for src/sync only measured 95.84% lines, 87.93% branches and 88.89% functions. CI requires at least 85% lines and 75% branches. [Axe](evidence/accessibility.json) reported zero violations across five tested states. Automated scans cover a subset of accessibility requirements.
- Live synthetic AI verification skipped because OPENAI_API_KEY was unavailable. Mocked responses tested a proposed match, uncertainty, invalid output and outage. The exact model variant and effort were not exposed after resume. The earlier model identifier is retained from the previous session record. No model switching or effort selection is claimed.

### Published release verification · 2026-12-24

Codex, GPT-6 family, exact variant and reasoning effort unavailable on resume. This entry covers Ship and Automate.

- [Main checks](https://github.com/writershubh/Resilix/actions/runs/51594505066) passed for [714580c](https://github.com/writershubh/Resilix/commit/714580c). The [tag workflow](https://github.com/writershubh/Resilix/actions/runs/51594863023) then passed the test, Docker and packaging jobs and published [v0.5.0](https://github.com/writershubh/Resilix/releases/tag/v0.5.0).
- Downloaded the published ZIP and SHA256SUMS into a fresh temporary directory. Checksum verification passed for `b91054873b8a50a172f15bd99f174022c2d90589ad96f257ed5f331bbb8a6b98`. Extracted the ZIP, ran npm ci and started the packaged server on a free loopback port. The dashboard contained ContractSync. Posting the renamed revision returned verified, three cards and a passing cart check using the installed Chromium.
- The submitted build is runnable locally. The release archive predates this verification entry. The evidence on main includes the post-release checks.
## Competition follow-up · 2026-12-24

[Judge index, five cases, model journal and traceability](docs/codex/README.md) · [Recovered turn settings](evidence/turns.csv)

This supersedes earlier missing effort fields where turn metadata exists. The current P0 request used gpt-6.3-astra with configured low effort according to the 13:47 UTC turn record. Recovered settings do not establish intentional switching. The owner selected single-session work. Independent review and a controlled model comparison remain open. Live AI verification again reported SKIPPED because the key was unavailable.

### Demonstration and participant trial

The [static showcase](https://writershubh.github.io/Resilix/) presents six recorded comparisons and a [silent Chromium walkthrough](showcase/demo.webm). Regenerate with `node scripts/record-demo.js --competition`. The Pages workflow publishes only the HTML, recording, synthetic matrix and comparison screenshot. It has no execution API. The voluntary form downloads a local JSON file. No participant data has been collected or transmitted. Use the [trial protocol](docs/design.md) before making any time-saving claim.

[Scale test](test/scale.js) repeated the same repaired price-null scenario against one recorded baseline. The [measured run](evidence/scale.json) completed 1,000 browser replays in 108.14 seconds with zero failures and one upstream product request. Maximum sampled Node RSS was 159 MiB, excluding Chromium. A separate cancellation stopped after two results. These timings exclude dashboard storage and do not represent 1,000 unique faults. The run used the pre-follow-up runner while other local work was in progress.

### Second consumer, review and verification

Same 13:47 UTC turn and settings. Self-review found that forwarding the entire rating object exposed fields outside the intended projection. The adapter now emits only average and count. [Regression](test/sync.test.js) verifies removal of an extra field and rejection of competing aliases. No independent agent was used.

[Stockroom](scripts/inventory.js) reads the stable contract from a second origin. The [integration test](test/sync-browser.js) changed the title, price and nested rating together. Both file and HTTP tests verified inventory value changing from ₹11992 to ₹12392, three ratings of 4.9, a pause for USD and recovery. The [current measurement](evidence/contract-sync.json) replaces the earlier sample in the working tree. [Original 0.5 measurement](https://github.com/writershubh/Resilix/blob/v0.5.0/evidence/contract-sync.json).

44 unit tests passed. The combined Node run completed 52 test cases or script entries, including the benchmark and browser scripts. [Loaded source coverage](evidence/server-coverage.txt) reached 96.84% lines and 89.12% branches. This excludes client scripts and unloaded utilities. [Pages deployment](https://github.com/writershubh/Resilix/actions/runs/51598688517) passed. Chromium received HTTP 200, found six choices, showed the original failure and repaired pass for search-race, read a duration of 54.68 seconds and downloaded a synthetic trial.json locally.
