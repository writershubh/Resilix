const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { createServer, products } = require("../src/server");
const { fixture } = require("../src/sync/fixtures");
const http = require("node:http");

async function listen(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return "http://127.0.0.1:" + server.address().port;
}
async function main() {
  const browser = await chromium.launch();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "resilix-sync-"));
  const file = path.join(dir, "feed.json");
  const rows = [];
  const { prepare } = require("../src/sync/plan");
  const input = fixture("renamed", products);
  const timings = Array.from({ length: 1000 }, () => {
    const start = performance.now();
    const result = prepare(input);
    const elapsed = performance.now() - start;
    assert.deepEqual(result.data, products);
    return elapsed;
  }).sort((a, b) => a - b);
  const projection = {
    iterations: timings.length,
    products: products.length,
    medianMs: timings[499],
    p95Ms: timings[949],
  };
  console.log(projection);
  try {
    for (const source of ["file", "http"]) {
      let snapshot = fixture("original", products);
      const upstream = http.createServer((req, res) => {
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(snapshot));
      });
      const url = await listen(upstream);
      const write = async (value) => {
        snapshot = value;
        await fs.writeFile(file + ".new", JSON.stringify(snapshot));
        await fs.rename(file + ".new", file);
      };
      await write(snapshot);
      const app = createServer({
        file: source === "file" ? file : null,
        url: source === "http" ? url : null,
        interval: 140,
      });
      const base = await listen(app);
      const stock = require("../scripts/inventory").inventory(base);
      const inventoryUrl = await listen(stock);
      const dashboard = await browser.newPage();
      dashboard.setDefaultTimeout(12000);
      const page = await browser.newPage();
      page.setDefaultTimeout(12000);
      try {
        await dashboard.goto(inventoryUrl);
        await dashboard.getByText("11992.00").waitFor();
        await page.goto(base + "/products");
        const card = page.locator("article").first();
        await card.waitFor();
        assert.equal(await card.getByTestId("price").innerText(), "₹1499.00");
        const value = fixture("renamed", products);
        value.data[0].unitPrice = 1549;
        value.data[0].displayName = "Updated Headphones";
        const rating = value.schema.items.properties.rating;
        rating.properties.mean = {
          ...rating.properties.average,
          "x-resilix-from": "average",
        };
        delete rating.properties.average;
        rating.required = rating.required.map((k) =>
          k === "average" ? "mean" : k,
        );
        for (const row of value.data) {
          row.rating.mean = 4.9;
          delete row.rating.average;
        }
        await write(value);
        await dashboard.getByText("12392.00").waitFor();
        assert.equal(
          await dashboard.getByText("4.9", { exact: true }).count(),
          3,
        );
        await page.getByText("Updated Headphones").waitFor();
        assert.equal(await card.getByTestId("price").innerText(), "₹1549.00");
        await card.getByRole("button").click();
        assert.equal(
          await page.locator("#total").innerText(),
          "Total ₹1549.00",
        );
        const status = async () =>
          fetch(base + "/api/sync").then((r) => r.json());
        const verified = await status();
        assert.equal(verified.active, "renamed");
        assert.equal(verified.verification.cart, "passed");
        await new Promise((resolve) => setTimeout(resolve, 450));
        assert.equal((await status()).sequence, verified.sequence);
        await write(fixture("currency", products));
        await page.getByText(/Catalog paused/).waitFor();
        await dashboard.getByText("Inventory paused").waitFor();
        assert.equal((await fetch(base + "/api/products")).status, 503);
        const rejected = await status();
        assert.equal(rejected.active, "renamed");
        assert.equal(rejected.status, "review");
        assert.ok(await page.locator("#cart").isDisabled());
        await write(fixture("original", products));
        await card
          .getByRole("heading", { name: "Wireless Headphones" })
          .waitFor();
        assert.equal((await status()).active, "original");
        await dashboard.getByText("11992.00").waitFor();
        rows.push({
          stockroom: "value, nested rating, pause and recovery passed",
          source,
          revision: verified.active,
          mapping: verified.plan.mappings,
          verifiedInMs: verified.elapsedMs,
          browserChecks: verified.verification,
          blocked: rejected.reasons,
          recovered: true,
        });
        console.log(
          source,
          "detected, adapted, blocked unsafe revision and recovered",
        );
      } finally {
        await dashboard.close();
        stock.close();
        await page.close();
        app.close();
        upstream.close();
      }
    }
    await fs.writeFile(
      "evidence/contract-sync.json",
      JSON.stringify({ projection, providers: rows }, null, 2) + "\n",
    );
  } finally {
    await browser.close();
    await fs.unlink(file).catch(() => {});
    await fs.rmdir(dir).catch(() => {});
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
