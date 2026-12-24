const { chromium } = require("playwright");
const { createServer } = require("../src/server");
const assert = require("node:assert/strict");
const fs = require("node:fs");
delete process.env.OPENAI_API_KEY;
const server = createServer().listen(0, "127.0.0.1", async () => {
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
    });
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page.selectOption("#fault", "price-null");
    await page.click("#run");
    await page
      .getByRole("heading", { name: "PASSED", exact: true })
      .waitFor({ timeout: 30000 });
    await page.click("#explain");
    await page.getByText("local:", { exact: false }).waitFor();
    fs.mkdirSync("evidence", { recursive: true });
    await page.screenshot({ path: "evidence/dashboard.png", fullPage: true });
    assert.equal(await page.locator("#export").isVisible(), true);
    const download = page.waitForEvent("download");
    await page.click("#report");
    const report = JSON.parse(
      fs.readFileSync(await (await download).path(), "utf8"),
    );
    assert.equal(report.score, 100);
    assert.ok(report.rows[0].injected.image);
    await page.reload();
    await page.getByText("Scenario passed", { exact: true }).waitFor();
    await page.selectOption("#journey", "custom");
    await page.click("#discover");
    await page.getByText("GET /api/products", { exact: true }).waitFor();
    await page.setInputFiles("#schema", "schemas/product.json");
    await page.selectOption("#kind", "null");
    await page.fill("#after", "Price unavailable");
    await page.click("#run");
    await page.getByText("custom / custom", { exact: true }).waitFor();
    await page.getByRole("heading", { name: "PASSED", exact: true }).waitFor();
    await page.setViewportSize({ width: 390, height: 840 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.selectOption("#journey", "catalog");
    assert.equal(await page.locator("#fault option").count(), 19);
    assert.ok(await page.locator("footer").isVisible());
    const theme = await page.locator("html").getAttribute("data-theme");
    await page.click("#theme");
    await page.reload();
    await page.waitForSelector("#suite:enabled");
    assert.notEqual(
      await page.locator("html").getAttribute("data-theme"),
      theme,
    );
    const hits = {};
    server.on("request", (req) => {
      hits[req.url] = (hits[req.url] || 0) + 1;
    });
    await page.click("#suite");
    await page
      .getByText("Suite passed", { exact: true })
      .waitFor({ timeout: 90000 });
    await page.waitForSelector("#suite:enabled");
    assert.equal(await page.locator("#list button").count(), 23);
    for (const path of [
      "/api/run",
      "/api/products",
      "/api/cart",
      "/api/checkout",
      "/api/search?q=old",
      "/api/search?q=new",
    ]) {
      assert.equal(hits[path], 1, path);
    }
    console.log("Suite counts", hits);
    await page.waitForFunction(
      () =>
        document.querySelectorAll(".shots img").length === 2 &&
        [...document.querySelectorAll(".shots img")].every(
          (i) => i.complete && i.naturalWidth > 0,
        ),
    );
    await page.locator(".zoom").first().click();
    assert.ok(await page.locator("#viewer").isVisible());
    await page.keyboard.press("Escape");
    await page.screenshot({
      path: "evidence/dashboard-dark.png",
      fullPage: true,
    });
    const storePromise = page.waitForEvent("popup");
    await page.click("a[href='/products']");
    const store = await storePromise;
    await store.getByText("Add to cart").first().click();
    assert.equal(await store.locator("#total").innerText(), "Total ₹1499.00");
    await store.click('[aria-label="Increase Wireless Headphones"]');
    assert.equal(await store.locator("#total").innerText(), "Total ₹2998.00");
    await store.reload();
    await store.getByText("Cart (2)").click();
    await store.click('[aria-label="Decrease Wireless Headphones"]', {
      clickCount: 1,
    });
    await store.click('[aria-label="Decrease Wireless Headphones"]');
    assert.equal(
      await store.locator("#total").innerText(),
      "Your cart is empty",
    );
    console.log(
      "Verified report, history, discovery, schema upload, replay and mobile layout",
    );
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    server.close();
  }
});
