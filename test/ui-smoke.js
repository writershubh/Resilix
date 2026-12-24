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
    await page.waitForSelector("#tryExample:enabled");
    await page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const open = indexedDB.open("resilix", 1);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      await new Promise((resolve, reject) => {
        const tx = db.transaction("sessions", "readwrite");
        tx.objectStore("sessions").put(
          [
            { date: "legacy", rows: [] },
            { date: "broken", rows: [{}] },
          ],
          "recent",
        );
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
      db.close();
    });
    await page.reload();
    await page.waitForSelector("#tryExample:enabled");
    assert.equal(
      await page.locator("#progress").innerText(),
      "Each test runs a baseline and a replay.",
    );
    async function checkGrid() {
      const [rate, outcomes, history, setup, evidence] = await Promise.all(
        [
          ".metrics .score",
          ".metrics .outcomes",
          ".metrics .history",
          ".workspace .config",
          ".workspace .evidence",
        ].map((s) => page.locator(s).boundingBox()),
      );
      assert.equal(rate.x, setup.x);
      assert.equal(rate.width, setup.width);
      assert.equal(outcomes.x, evidence.x);
      assert.equal(history.x + history.width, evidence.x + evidence.width);
      assert.equal(setup.y, evidence.y);
      assert.equal(setup.height, evidence.height);
    }
    for (const width of [390, 800, 1024, 1440, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      if (width >= 800) await checkGrid();
      const intro = await page.locator(".lab-intro").boundingBox();
      const lab = await page.locator("#lab h1").boundingBox();
      const walkthrough = await page.locator("#walkthrough").boundingBox();
      assert.ok(
        intro.y + intro.height <= walkthrough.y &&
          walkthrough.y + walkthrough.height <= lab.y,
      );
      assert.ok(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
    }
    await page.screenshot({ path: "evidence/landing.png", fullPage: true });
    await page.click("#watch");
    await page.waitForURL("**/#walkthrough");
    const header = await page.locator("header").boundingBox();
    assert.equal(header.y, 0);
    assert.ok(
      (await page.locator("#walkthrough").boundingBox()).y >= header.height,
    );
    const posts = [];
    page.on("request", (r) => {
      if (r.method() === "POST") posts.push(r.url());
    });
    await page.click("#helpToggle");
    await page.locator("#topics button").first().click();
    await page.locator("#topics button").nth(1).click();
    await page.screenshot({ path: "evidence/help.png" });
    await page.click("#answerHelp");
    assert.equal(await page.locator("#conversation .answer").count(), 2);
    assert.equal(posts.length, 0);
    await page.setViewportSize({ width: 390, height: 760 });
    await page.click("#moreTopics");
    await page.locator("#topics button").last().click();
    await page.fill("#question", "How do I export a report?");
    await page.press("#question", "Enter");
    await page.getByText("LOCAL MATCH", { exact: true }).waitFor();
    await page.click("#moreTopics");
    await page.locator("#topics button").last().click();
    await page.fill("#question", "Can I request a receipt?");
    await page.click("#answerHelp");
    await page.click(".contactLink");
    await page.fill("#subject", "Test only");
    await page.fill("#message", "Synthetic feedback");
    await page.click("#sendContact");
    await page.locator("#thanks").waitFor();
    assert.equal(posts.length, 2);
    assert.ok(posts.every((url) => url.endsWith("/api/help")));
    await page.click("#doneContact");
    await page.click("#closeHelp");
    await page.setViewportSize({ width: 1280, height: 900 });
    const video = page.locator("#demoVideo");
    assert.ok(await video.isVisible());
    await video.evaluate((v) => v.play());
    await page.waitForFunction(
      () => document.querySelector("video").currentTime > 0.15,
    );
    const duration = await video.evaluate((v) => {
      v.pause();
      v.currentTime = 10;
      return v.duration;
    });
    console.log("Walkthrough duration", duration);
    assert.ok(duration > 20 && Number.isFinite(duration));
    await page.waitForFunction(() => !document.querySelector("video").seeking);
    await page.click("#tryVideo");
    assert.equal(await page.inputValue("#mode"), "fragile");
    assert.equal(await page.inputValue("#fault"), "price-null");
    await page.selectOption("#mode", "robust");
    for (const id of ["checkout-error", "search-race", "price-null"]) {
      await page.click('[data-id="' + id + '"]');
      await page.click("#tryExample");
      assert.equal(await page.inputValue("#fault"), id);
    }
    await page.click("#aboutLink");
    await page.click("#home");
    await page.locator("#lab").waitFor();
    assert.equal(await page.evaluate(() => scrollY), 0);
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
    await checkGrid();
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
    const theme = () => page.locator("html").getAttribute("data-theme");
    await page.click("#theme");
    assert.deepEqual(
      await page
        .locator("#themeOptions button")
        .allTextContents()
        .then((values) => values.map((v) => v.trim())),
      ["Light", "Dark", "Device settings"],
    );
    await page.keyboard.press("Escape");
    assert.ok(await page.isHidden("#themeOptions"));
    for (const choice of ["dark", "light", "device"]) {
      await page.click("#theme");
      await page.click('[data-choice="' + choice + '"]');
      for (const colorScheme of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme });
        await page.waitForFunction(
          (expected) => document.documentElement.dataset.theme === expected,
          choice === "device" ? colorScheme : choice,
        );
      }
    }
    await page.reload();
    await page.waitForSelector("#suite:enabled");
    assert.equal(await theme(), "dark");
    await page.click("#theme");
    assert.equal(
      await page.getAttribute('[data-choice="device"]', "aria-pressed"),
      "true",
    );
    await page.click("#labTitle");
    assert.ok(await page.isHidden("#themeOptions"));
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
