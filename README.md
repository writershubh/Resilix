# Resilix

A local frontend resilience testing prototype for the GeeksforGeeks Build with Codex challenge. ContractPulse validates API responses and generates field mutations. ChaosUI intercepts browser requests and checks the catalog under injected faults.

## Run locally

Requires Node.js 22 or newer and npm.

```sh
npm ci
npx playwright install chromium
npm start
```

Open http://127.0.0.1:3000. Select **price is null**, choose **Original implementation**, and run the test. Repeat with **Repaired implementation**. The console shows browser checks, contract status and errors. Download the generated Playwright test or request an evidence explanation. The demo catalog is available at /products.

The server binds to loopback. Set PORT to change its port. The exported test configuration defaults to port 3000.

## Verify

```sh
npm test
npm run test:browser
npm run test:export
node test/ui-smoke.js
npm run evidence
```

The browser suite uses local Chromium and checks a crash, a silent wrong-price display, repaired behavior, HTTP failure and dropped connections. The export test runs against the local demo. Evidence capture writes screenshots, Playwright traces and results under evidence/. Open a trace with `npx playwright show-trace evidence/original/injected.zip`.

## Contract validation

```sh
npm run validate -- schemas/product.json schemas/example-response.json
```

The CLI accepts JSON Schema or a JSON OpenAPI document with a schema pointer as the third argument, such as `#/components/schemas/Product`. Use a response matching the selected schema. Exit codes are 0 for valid, 1 for invalid and 2 for input or schema errors. The dashboard uses the bundled array schema. Field mutations are generated from its required properties and numeric types.

## Architecture

- public/ provides the dashboard and synthetic catalog.
- src/contracts.js uses Ajv to validate the catalog contract and generate mutations.
- src/runner.js launches Chromium, observes the baseline, intercepts the replay and evaluates DOM assertions. Missing interception or a failing baseline produces an inconclusive result.
- src/server.js serves the demo and streams run stages to the dashboard.
- src/explain.js provides a local explanation by default. With OPENAI_API_KEY set, an explicit explanation request sends only filtered synthetic check names, results and error categories to the OpenAI Responses API. RESILIX_AI_MODEL overrides the default model. The online integration has not been verified with a key.
- .github/workflows/test.yml configures CI for unit, browser and exported tests.

## Scope and limitations

This release targets one controlled catalog journey and Chromium. The original and repaired implementations are deliberately included for demonstration. The browser runner does not yet discover arbitrary applications, import full OpenAPI documents into the dashboard, support multiple concurrent journeys, persist run history in SQLite or simulate request races. The generic schema CLI validates responses independently. Browser checks are specific to the demo and should be extended for other journeys. Run the app locally. The [initial GitHub Actions run](https://github.com/writershubh/Resilix/actions/runs/51564223111) passed.

The original implementation intentionally renders an invalid string price as zero, demonstrating a silent failure. The repaired implementation guards numeric values and disables purchase when the price or stock is invalid. Empty arrays are valid under the bundled schema unless a minimum length is specified.

## Evidence

See EVIDENCE.md and evidence/results.json for measured local outcomes. Generate traces locally with `npm run evidence`.
