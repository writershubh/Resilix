const { chromium } = require("playwright");
const { AxeBuilder } = require("@axe-core/playwright");
const { createServer } = require("../src/server");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
async function main() {
  delete process.env.OPENAI_API_KEY;
  const browser = await chromium.launch();
  const server = createServer({ file: null, url: null });
  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = "http://127.0.0.1:" + server.address().port;
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(6500);
    const errors = [],
      checks = [];
    page.on("pageerror", (e) => errors.push(e.message));
    async function scan(name) {
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      checks.push({ name, violations: violations.length });
      for (const v of violations)
        console.log(
          name,
          v.id,
          v.nodes.slice(0, 4).map((n) => n.target),
          v.nodes[0].failureSummary,
        );
    }
    await page.goto(base);
    await scan("lab");
    await page.click("#aboutLink");
    await scan("about");
    await page.click("#syncLink");
    await page.click("#applySync");
    await page.getByText("Verified in Chromium", { exact: true }).waitFor();
    await page.locator("#syncProof").waitFor();
    await page.waitForFunction(() =>
      ["rawView", "mappedView"].every(
        (id) => document.getElementById(id).naturalWidth === 960,
      ),
    );
    assert.match(
      await page.locator("#bindings").innerText(),
      /unitPrice → price/,
    );
    await page.screenshot({
      path: "evidence/contractsync.png",
      fullPage: true,
    });
    await scan("verified");
    await page.emulateMedia({ colorScheme: "dark" });
    await scan("system dark");
    await page.setViewportSize({ width: 360, height: 740 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.selectOption("#revision", "currency");
    await page.click("#applySync");
    await page.getByText("Review required", { exact: true }).waitFor();
    await scan("review");
    await page.selectOption("#revision", "ambiguous");
    await page.click("#applySync");
    await page.click("#advise");
    await page.getByText(/Ask whether amount/).waitFor();
    assert.equal(
      (await page.request.get(base + "/api/products")).status(),
      503,
    );
    await page.click("#rollback");
    await page.getByText("Verified in Chromium", { exact: true }).waitFor();
    assert.equal(
      (await (await page.request.get(base + "/api/sync")).json()).active,
      "original",
    );
    await page.click("#home");
    await page.locator("#lab").waitFor();
    assert.deepEqual(errors, []);
    assert.ok(checks.every((c) => !c.violations));
    await fs.writeFile(
      "evidence/accessibility.json",
      JSON.stringify(checks, null, 2) + "\n",
    );
    console.log("Dashboard, comparison, rollback and axe checks passed");
  } finally {
    await browser.close();
    server.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
