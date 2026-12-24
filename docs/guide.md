# Application and API guide

## A reproducible first run

Select **Custom application**. Leave the page at `/products` and steps at `[]`. Discover requests and choose `/api/products`. Upload [product.json](../schemas/product.json), select **Null field**, and use `price`. Enter `₹1499.00` for the baseline and `Price unavailable` for the replay. Run the scenario. The expected result is a passing journey with a contract violation at the first product's price.

For another test origin, start a local server with an explicit allowlist. Substitute the actual trusted test origin, including its port.

```sh
RESILIX_ORIGINS=http://127.0.0.1:4173 npm start
```

Use comma-separated origins without trailing slashes. Use a clean application page URL without credentials, query parameters or fragments. Docker's loopback refers to the container. For another local application prefer the native setup.

The runner observes fetch and XHR requests from the page and deduplicates by method and path. It strips the query string. Custom journeys are designed for same-origin GET APIs. Browser routing blocks non-read requests in custom mode, cross-origin resources and WebSockets. This is a testing policy, not a security boundary. Use isolated, trusted applications. Do not rely on it to contain malicious pages or schemas. Cross-origin assets, authentication, redirects and background polling can interfere with results.

## Steps and expectations

Use at most six actions, each with a Playwright locator string. The separate test fixture in [browser.test.js](../test/browser.test.js) uses this sequence.

```json
[
  {"action":"fill","selector":"input","value":"demo"},
  {"action":"click","selector":"button"}
]
```

Specify exact visible baseline and replay text. Choose a distinctive element that changes with the response. A generic title can pass even if another part of the screen breaks. The runner verifies visibility and uncaught errors. It cannot infer all business rules. A three-second delay checks eventual recovery, without a separate spinner deadline assertion.

## Contracts

Upload a trusted JSON Schema or an OpenAPI JSON document up to 240 KB. OpenAPI import reads the selected literal path's GET 200 application/json schema and simple local references. Change the endpoint and select a field from the suggestions. Property mutations target a top-level object or the first object in an array. Nested pointers, path templates, external references, recursive models, YAML and the full OpenAPI dialect are outside this version. An absent field or unchanged mutation is inconclusive. JSON Schema validation uses Ajv. Optional missing fields may still be valid.

For a standalone validation run

```sh
npm run validate -- schemas/product.json schemas/example-response.json
```

A third argument such as `'#/components/schemas/Product'` selects a schema from a JSON document. Supply a matching response. Exit codes are 0 for valid, 1 for invalid and 2 for malformed input or configuration.

## Service interface

The default service is http://127.0.0.1:3000. Set PORT to change it. The bundled Playwright configuration assumes port 3000.

| Method and path | Input | Output |
| --- | --- | --- |
| GET /api/faults | None | Built-in scenario IDs and journeys |
| POST /api/discover | JSON with custom.url and custom.steps | Unique observed request names |
| POST /api/run | JSON with fault and mode, or a custom object | Newline-delimited JSON stages followed by result or error |
| POST /api/explain | Built-in fault, status and injected checks/errors | Explanation source and text |

```sh
curl -sS -H 'Content-Type: application/json' -d '{"fault":"search-race","mode":"fragile"}' http://127.0.0.1:3000/api/run
```

The custom object contains url, steps, endpoint, before, after and kind. Use http, abort, delay, null, omit or type. Data mutations also need field and doc, the parsed contract.

## Data handling and optional explanations

Runs stay in memory until you select **Save run** or **Save and close**. Saved runs live in this browser's IndexedDB for the current origin, subject to storage quota. Existing saved history remains available under **Saved runs**. Closing an unsaved run, switching runs or starting a new scan prompts you to save, discard or cancel. Refreshing or leaving the tab may show the browser's standard warning instead. The About view keeps the current run open. Clear them with **Clear local history**. Reports include screenshots and generated code containing the application URL, step values, schema and assertions. Review before sharing. Clear downloaded copies separately.

**Explain evidence** uses deterministic local guidance by default. If the server has OPENAI_API_KEY, clicking the button for a demo finding sends the built-in scenario ID, outcome, allowlisted check names and booleans, and coarse error categories to the OpenAI Responses API. RESILIX_AI_MODEL overrides the default model. Network calls may incur costs. Custom journeys have no AI button. Browser assertions always determine the verdict. The adapter was tested with simulated responses. A live model response has not been verified.

## Dashboard and suite behavior in 0.2.1

**Run all scenarios** sends one POST to /api/run with `{"suite":true,"mode":"robust"}`. It streams one result per built-in scenario. Within that request Chromium records one baseline per journey. Each fault runs in a clean browser context against a fresh copy of the recorded synthetic API body, keyed by method and full URL. Identical request attempts remain observable in the browser, including duplicate submits. The service discards recordings when the run ends. Independent runs and custom applications do not share this cache. Page loads, assertions, screenshot creation and report size still scale with scenario count.

The demo store is the synthetic catalog exercised by the runner. Add products, adjust quantities or decrease to zero to remove an item. This tab's cart survives reloads and stays separate from automated test contexts. The checkout and cart fault tests use dedicated fixtures. No payments are processed.

Open the header theme icon to select Light, Dark or Device settings. Device settings follows system changes immediately. Your choice is saved in this browser. Select a screenshot for a larger view. If a saved result predates screenshot capture, rerun the scenario to collect new evidence. After updating the source, restart the Node process and reload the dashboard together. An older server can serve new UI files while still running an outdated API.


## Read the charts

Use **View scan insights** or scroll below the browser evidence. The outcome bars show the shares and counts of passed, failed and inconclusive scenarios by journey or fault family. Select a bar and a scenario to see its screenshots.

Browser checks compares individual assertions across the baseline and replay. The denominators can differ because recovery checks depend on the fault. The contract ring excludes unchecked responses. A violation is expected for many injected faults. The important question is whether the user-facing checks still passed. The failure chart shows the critical and silent shares of failed scenarios. A single failure can count in both categories.

## Help chat and owner contact

Use the chat button in the lower-right corner. Pick one or more topics and click **Get answers**. These answers come from [the local help catalog](../public/help.json) and require no AI call. **Other** enables free text. Type up to 500 characters and click **Send**. Use **Choose more questions** to continue.

With OPENAI_API_KEY set on the server, typed questions and the public catalog go to the OpenAI Responses API for matching. RESILIX_AI_MODEL overrides the model. The service accepts only a listed topic ID or an unknown result. Without a key, or on service failure, the server uses local phrase matching. Do not enter secrets or private data. No run reports or conversation history are included in matching requests.

An unmatched question offers **Contact the owner**. This is a demo. Subject and message stay in the page. Send displays a confirmation and clears the form without sending email or storing a support ticket.

## What happens when a contract changes?

ContractSync watches a trusted synthetic catalog feed. Custom uploads in the lab still validate a single run. They never change a remote website.

### Try a live file change

From the project root, start a fresh instance in a terminal after installing Chromium. Keep the terminal open.

```sh
feed=$(mktemp -d)
echo "$feed"
node scripts/provider.js original > "$feed/catalog.json"
RESILIX_PROVIDER_FILE="$feed/catalog.json" PORT=3100 npm start
```

Open [the watched store](http://127.0.0.1:3100/products) and [the monitor](http://127.0.0.1:3100/#sync). In a second terminal in the project root, set `feed` to the printed directory. Publish each change separately. Wait for verification between changes.

```sh
publish_revision() {
  node scripts/provider.js "$1" > "$feed/next.json" && mv "$feed/next.json" "$feed/catalog.json"
}
publish_revision renamed
publish_revision currency
publish_revision original
```

Alternatively set only RESILIX_PROVIDER_URL to a fixed trusted HTTP(S) endpoint serving the same JSON. Redirects are disabled. A snapshot contains revision, schema and data together. Use the output of `node scripts/provider.js renamed` as a template. Keep snapshots below 256 KiB and use 1–100 synthetic items. The watcher polls every three seconds, skipping unchanged snapshots. Use **Check now** to retry a failed browser check.

### Compatibility policy

The adapter compares each required field to [the storefront schema](../schemas/product.json). For a rename, replace the key in both properties and required and add `"x-resilix-from": "price"` to the new field definition. Price accepts unitPrice with x-unit INR, stock accepts availableUnits with x-unit items and id accepts productId with x-unit product-id. Constraints must match. Extra fields are dropped. Validation covers the projected consumer data. The adapter does not implement arbitrary OpenAPI migrations or validate every constraint of ignored fields.

A staged Chromium page receives the proposed response through interception. It checks card visibility, titles, prices, disabled buttons and a cart total when an item is purchasable. Only then does GET /api/products serve the new mapping. The plain /products page listens to /api/sync/events. GET /api/sync returns the latest decision and ten recent attempts. These records live in memory. During verification or review the product endpoint returns 503. Correct the source or choose **Restore original** in demo mode. Demo rollback rechecks the preceding accepted snapshot. Changes affect the shared store, so use a separate instance for the fixed lab benchmarks.

**Suggest a mapping** is available on the ambiguous demo. Without credentials the guidance is local. With OPENAI_API_KEY the server sends only a fixed synthetic pair of field definitions. An accepted model suggestion selects reviewed text. It cannot approve a revision. The optional `npm run verify:ai` checks this route's model helper, help matching and synthetic fault explanation.

## Stockroom and nested ratings

With the default runner on port 3000, run `npm run inventory` in a second terminal. The separate loopback dashboard on port 3101 reads the stable product endpoint every 1.5 seconds. It calculates stock value in INR and clears the table when the catalog pauses. This second consumer shares the catalog domain. Its integration test runs outside the runtime storefront gate.

Configure mappings through the provider schema. For example, replace title with displayName, set x-resilix-from to title and update required and the data keys. To use the approved nested alias, replace rating.properties.average with mean, keeping type number, set x-resilix-from to average and replace average with mean in rating.required and every data row. Keep rating.count. Conflicting aliases are rejected. The consumer drops undeclared rating fields. See test/sync-browser.js for complete file and HTTP examples. Arbitrary nested migrations remain outside this scope.
