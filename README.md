# Resilix

[Explore six recorded failures and watch the 55-second walkthrough](https://writershubh.github.io/Resilix/) · [Judge evidence index](docs/codex/README.md) · [Scale measurements](evidence/scale.json)

[![Browser and container checks](https://github.com/writershubh/Resilix/actions/workflows/test.yml/badge.svg)](https://github.com/writershubh/Resilix/actions/workflows/test.yml) · [Releases](https://github.com/writershubh/Resilix/releases) · [Codex evidence pack](EVIDENCE.md) · [Design](docs/design.md)

What happens if a product API returns HTTP 200 with a null price? Resilix changes one response inside Chromium, compares the screen against a working baseline, then exports the check as a Playwright test.

![Resilix dashboard comparing normal and malformed prices](evidence/dashboard.png)

## Run the app

Use Node.js 22.13+ on the 22.x line or Node.js 24+. Download and extract the [release archive](https://github.com/writershubh/Resilix/releases) or clone this repository. From its root, run

```sh
npm ci
npx playwright install chromium
npm start
```

Open [the local dashboard](http://127.0.0.1:3000). Linux hosts may need `npx playwright install --with-deps chromium`. The first setup downloads dependencies and Chromium. No API key is required.

For Docker, run these commands from the same directory.

```sh
docker build -t resilix .
docker run --rm -p 127.0.0.1:3000:3000 resilix
```

The app is a local development tool. Keep it on loopback. Do not expose its unauthenticated browser runner to the internet.

## First visit

[Watch the 29-second demo locally](http://127.0.0.1:3000/#walkthrough) or [download the silent walkthrough](public/walkthrough.webm). It uses the synthetic catalog to show the null-price crash, repair and verification. To refresh the video and poster with Chromium installed, run `node scripts/record-demo.js`.

Open [About](http://127.0.0.1:3000/#about) from the dashboard for the product walkthrough, system design and technology guide. You can switch back without losing the current run.

Choose **Save run** to keep the full report in this browser, then reopen it under **Saved runs**. **Close run** asks what to do with an unsaved scan. JSON downloads remain independent of browser history.

Use the lower-right chat to select questions or choose **Other** to type. [Help and data handling](docs/guide.md#help-chat-and-owner-contact) explains local matching, optional AI and the simulated contact form.

## Try ContractSync

Open [ContractSync](http://127.0.0.1:3000/#sync) and open the store in another tab. Choose **Rename price and title** and **Publish revision**. Compare the raw and adapted screenshots. The store can still sell the product because the adapter supplies the original fields. Next switch INR to USD. The store pauses. Select **Roll back** to verify and restore the original revision.

[Connect a watched file or HTTP provider](docs/guide.md#what-happens-when-a-contract-changes) to try automatic updates without dashboard clicks. This integration targets the product catalog. Custom test URLs remain observation targets.

![Field mappings and raw versus adapted store](evidence/contractsync.png)

## Second application

With the default server running, use `npm run inventory` in another terminal and open [Stockroom](http://127.0.0.1:3101). It consumes the verified endpoint on a separate origin. Compare stock value and ratings while changing provider revisions. [Integration instructions](docs/guide.md#stockroom-and-nested-ratings).

## Judge walkthrough

1. In **Product catalog**, select **price is null** and **Original**. Run the scenario. The baseline renders three cards. The replay records a toFixed error and a failed purchase check.
2. Switch to **Repaired** and rerun. The contract still fails validation. The browser passes because the price fallback is visible and the purchase action is disabled.
3. Try **Checkout → Rapid double submit** with both versions. The original sends two requests while still showing a successful order. The repaired version sends one. All orders use synthetic local data.
4. Select **Run all scenarios** for the entire built-in matrix. Filter outcomes by clicking the bars. Inspect the screenshots and request evidence. Scroll to **Scan insights** to compare outcomes by journey or fault family. Select a bar and a scenario to revisit its evidence.
5. Use **JSON report** to download the current run. **Playwright test** exports the selected finding. Save the file in `exported/` and run `npm run test:export`. A spec pointing at the original defect is expected to fail. Change its demo URL from `mode=fragile` to `mode=robust` to check the repair. The spec needs Ajv and Playwright.

## What we measured

The [benchmark](evidence/benchmark.json) exercises six deliberately seeded original defects and 23 scenarios on the repaired demo. All six seeded defects were detected. Five produced no uncaught browser error. All 23 repaired cases passed in this controlled run. These results do not establish detection rates on other applications.

| Journey | Injected condition | Required behavior |
| --- | --- | --- |
| Catalog | Null, missing or mistyped fields, empty images, HTTP 500, connection loss, delay | Visible cards and safe fallbacks, or an error with retry |
| Cart | Quoted total changed to ₹1 | Display the line-item sum of ₹2,998 |
| Checkout | HTTP 500 or rapid second click | No false confirmation and only one request |
| Search | Older request finishes last | Latest query wins |

The pass rate is passed divided by passed plus failed, rounded to a whole percent. An invalid baseline, missing interception or unverified response order is inconclusive. Failed checks block the run. Unresolved scenarios prevent a complete verdict. A single passing scenario does not establish full release readiness. Price, cart, checkout and uncaught errors are critical in this demo. Other failed checks are high severity. Silent means failed without an uncaught browser error.

## Test a custom application

See [the application and API guide](docs/guide.md) for setup, schema examples, step syntax, privacy and limitations. Only use authorized synthetic environments and trusted schemas. Keep secrets out of steps and screenshots.

## Reproduce the evidence

| Command | Verification |
| --- | --- |
| `npm test` | Schema constraints, configuration and mocked explanation responses |
| `npm run test:browser` | Browser checks, hidden card regression and second-origin fixture |
| `npm run scale` | Repeated Chromium suite up to 1,000 cases plus cancellation |
| `npm run coverage:app` | Loaded Node source modules across unit, browser, UI and benchmark runs |
| `npm run lint` | Static checks for source, browser code, scripts and tests |
| `npm run coverage` | ContractSync unit, provider, Chromium and accessibility checks with coverage gates |
| `npm run verify:ai` | Optional live synthetic checks using an OpenAI key. Makes three API requests when configured and may incur charges. |
| `npm run test:ui` | Dashboard, history, report, custom scenario and mobile width |
| `npm run test:export` | Exported Playwright spec |
| `npm run benchmark` | Recreate the seeded defect matrix and custom controls |
| `npm run evidence` | Refresh original and repaired screenshots, results and local traces |

Open a trace with `npx playwright show-trace evidence/original/injected.zip`. Generated traces stay local. The [workflow](.github/workflows/test.yml) checks a fresh checkout and a Docker image, then packages matching version tags after both jobs pass.
