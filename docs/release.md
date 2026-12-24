## New in 0.6.0

[Explore the recorded demo](https://writershubh.github.io/Resilix/). After starting the local app, run `npm run inventory` in another terminal. Open http://127.0.0.1:3101 to compare the stock dashboard with the storefront during a ContractSync change. See docs/guide.md for the nested rating mapping.

## Run ContractSync

Open **ContractSync** and publish **Rename price and title**. Compare raw and adapted browser screenshots, try a currency change and roll back. A configured file or HTTP feed drives this flow automatically. Only compatible, declared catalog changes pass the browser checks. Other applications need to integrate the adapter. See docs/guide.md for a working example.

Watch the walkthrough directly above the lab. Open the lower-right chat to select help topics or ask a question. Typed questions use local matching by default and support optional AI matching with a server key. Owner contact is a simulation that sends no email.

Test a catalog, cart, checkout or search journey under controlled API failures. Compare both browser screenshots, inspect failed assertions and download a Playwright regression test.

Download Resilix.zip and extract it. In the Resilix directory, use Node.js 22.13+ on the 22.x line or Node.js 24+.

```sh
npm ci
npx playwright install chromium
npm start
```

Open http://127.0.0.1:3000 and select **Run all scenarios**. Switch to **Original** to see seeded defects. The archive includes source, a lockfile, Dockerfile and synthetic evidence. Dependencies and Chromium download separately. No AI key is required.
