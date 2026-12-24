Start with About for the guided demo and two levels of system design. Scroll below a completed run for interactive outcome bars, assertion comparisons, contract validation and failure analysis. Save runs explicitly or choose whether to keep them when closing. Existing browser history stays available on the same origin.

Test a catalog, cart, checkout or search journey under controlled API failures. Compare both browser screenshots, inspect failed assertions and download a Playwright regression test.

Download Resilix.zip and extract it. In the Resilix directory, use Node.js 22 or newer.

```sh
npm ci
npx playwright install chromium
npm start
```

Open http://127.0.0.1:3000 and select **Run all scenarios**. Switch to **Original** to see seeded defects. The archive includes source, a lockfile, Dockerfile and synthetic evidence. Dependencies and Chromium download separately. No AI key is required.
