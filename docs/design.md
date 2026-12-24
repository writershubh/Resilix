# What breaks when a successful request contains unusable data?

A storefront developer can see HTTP 200 and a passing build while a customer sees a blank page or a free item. Our synthetic original implementation reproduces both. The proposed workflow is to capture a working page, change one response, and save the user-visible expectation as a regression test.

## Alternatives and scope

| Starting point | What it contributes | Decision for Resilix |
| --- | --- | --- |
| [Playwright](https://playwright.dev/docs/mock) | Mock or modify responses in a browser test | Use its routing and visibility checks for execution and replay |
| [Pact](https://docs.pact.io/) | Contract testing between consumers and providers | Keep provider verification separate from what customers see |
| [Schemathesis](https://schemathesis.readthedocs.io/en/stable/) | Schema-based API testing | Use the response shape to choose faults and observe the frontend |

The differentiator to test with users is whether generating the fault, comparing the screen and exporting the assertion in one session saves debugging time. No interviews or time savings are claimed. Ask a frontend engineer to reproduce a malformed price using their usual tools and then Resilix. Alternate task order across participants. Record time to a repeatable failing test, incorrect diagnoses and where setup stalls. Ask which production failure they would model next. Get consent before recording any feedback.

## Execution boundary

Dashboard → loopback Node service → fresh Chromium context per pass → application → intercepted response → visible assertions → local report and generated test.

1. A baseline must show the expected state and reach the selected endpoint. A missing observation cannot prove resilience.
2. The replay changes one input. Verify transport, response shape and visible behavior separately. Require two overlapping responses for the search case.
3. The same browser logic should run from an exported spec. Treat explanations as optional advice.
4. Benchmark each seeded defect before and after repair. Keep screenshots of custom applications out of public artifacts.
5. Publish only after the clean checkout passes. Record failures and unresolved limitations.

## Decisions

Use a stateless local service and browser-local history to avoid storing application data on a shared server. Limit custom journeys to trusted test origins and declarative steps. Use a synthetic checkout so rapid submits cannot create real orders. Start with Chromium and JSON REST responses. Additional browser engines, authenticated flows and arbitrary user scripts would require separate isolation and privacy review.
