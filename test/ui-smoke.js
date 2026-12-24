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
    page.on("pageerror", (e) => console.error("Page error", e));
    page.setDefaultTimeout(10000);
    await page.goto("http://127.0.0.1:" + server.address().port);
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const intro = await page.locator(".lab-intro").boundingBox();
      const lab = await page.locator("#lab h1").boundingBox();
      assert.ok(intro && intro.y + intro.height <= lab.y);
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    }
    await page.click("#aboutLink");
    await page.locator("#about .pipeline").waitFor();
    await page.screenshot({ path: "evidence/about.png", fullPage: true });
    await page.setViewportSize({ width: 390, height: 840 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Mobile guide overflow",
    );
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.click("#about .cta");
    await page.selectOption("#fault", "price-null");
    await page.click("#run");
    await page
      .getByRole("heading", { name: "PASSED", exact: true })
      .waitFor({ timeout: 30000 });
    await page.locator("#saveRun:enabled").waitFor();
    assert.equal(await page.locator("#history option").count(), 1);
    await page.click("#closeRun");
    await page.click('#confirmRun [value="cancel"]');
    assert.ok(await page.isVisible("#insights"));
    await page.click("#aboutLink");
    await page.click("#aboutLink");
    await page.click("#saveRun");
    await page.getByText("Saved in this browser", { exact: true }).waitFor();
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
    await page.waitForSelector("#history:enabled");
    await page.selectOption("#history", { index: 1 });
    await page.getByText("Scenario passed", { exact: true }).waitFor();
    await page.selectOption("#journey", "custom");
    await page.click("#discover");
    await page
      .locator("#progress")
      .filter({ hasText: "GET /api/products" })
      .waitFor();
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
    await page.click("#closeRun");
    await page.click('#confirmRun [value="discard"]');
    await page.waitForSelector("#insights", { state: "hidden" });
    assert.equal(await page.locator("#history option").count(), 2);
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
    assert.equal(await page.locator("#outcomes .stack").count(), 4);
    await page.selectOption("#group", "family");
    await page.locator("#outcomes button").first().click();
    await page.locator("#members button").first().click();
    await page.click("#run");
    await page.waitForSelector("#confirmRun[open]");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#list button").count(), 23);
    await page.click("#closeRun");
    await page.click("#saveClose");
    await page.waitForSelector("#insights", { state: "hidden" });
    assert.equal(await page.locator("#history option").count(), 3);
    await page.selectOption("#mode", "fragile");
    await page.click("#suite");
    await page.waitForSelector("#saveRun:enabled", { timeout: 90000 });
    assert.equal(await page.locator("#decision").innerText(), "Blocked");
    assert.ok(
      (await page.locator("#breakdown").innerText()).includes(
        "Silent failures",
      ),
    );
    assert.ok(await page.locator("#outcomes .failed").count());
    await page
      .locator("#insights")
      .screenshot({ path: "evidence/scan-insights.png" });
    await page.selectOption("#history", { index: 1 });
    await page.click('#confirmRun [value="cancel"]');
    assert.equal(await page.locator("#decision").innerText(), "Blocked");
    await page.selectOption("#history", { index: 1 });
    await page.click('#confirmRun [value="discard"]');
    console.log(
      "After restore",
      await page.locator("#decision").innerText(),
      await page.locator("#history option").allTextContents(),
    );
    await page.getByText("Suite passed", { exact: true }).waitFor();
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
