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
| Ship | Local runnable source and lockfile | Public repository and hosted URL have not been created. |
| Automate | GitHub Actions workflow added | Local commands passed. Hosted workflow has not been run. |

Capability used was Codex for source editing and command execution. The session identifies the model as GPT-6. See the repository history for the initial release commit.

## Artifacts

- evidence/results.json contains the measured original and repaired null-price checks.
- evidence/original/ and evidence/repaired/ contain baseline and injected screenshots. Traces are generated locally.
- evidence/dashboard.png captures the verified dashboard interaction.
