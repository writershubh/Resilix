const { chromium } = require("playwright");
const assert = require("node:assert/strict");

// Never send a candidate to the public catalog route before the gate passes.
async function verify(base, raw, adapted, capture) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 960, height: 620 },
      serviceWorkers: "block",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    let payload = raw,
      requests = 0;
    await page.route("**/api/products", (route) => {
      requests++;
      return route.fulfill({ json: payload });
    });
    page.setDefaultTimeout(4500);
    const url = base + "/products?mode=robust&gate=1";
    const images = {};
    const cards = page.locator("#catalog article");
    if (capture) {
      await page.goto(url);
      await cards.first().waitFor();
      images.before = (
        await page.screenshot({ type: "jpeg", quality: 80 })
      ).toString("base64");
      errors.length = 0;
    }
    payload = adapted;
    requests = 0;
    await page.goto(url);
    await cards.last().waitFor();
    assert.equal(requests, 1);
    assert.equal(await cards.count(), adapted.length);
    const actual = await cards.evaluateAll((nodes) =>
      nodes.map((node) => {
        const title = node.querySelector("h2"),
          price = node.querySelector('[data-testid="price"]'),
          buy = node.querySelector("button");
        return {
          title: title.textContent,
          price: price.textContent,
          disabled: buy.disabled,
          visible: [node, title, price, buy].every(
            (el) =>
              el.checkVisibility({
                visibilityProperty: true,
                opacityProperty: true,
              }) &&
              el.offsetWidth > 0 &&
              el.offsetHeight > 0,
          ),
        };
      }),
    );
    assert.deepEqual(
      actual,
      adapted.map((p) => ({
        title: p.title,
        price: "₹" + p.price.toFixed(2),
        disabled: p.stock === 0,
        visible: true,
      })),
    );
    if (capture)
      images.after = (
        await page.screenshot({ type: "jpeg", quality: 80 })
      ).toString("base64");
    const i = adapted.findIndex((p) => p.stock > 0);
    if (i !== -1) {
      await cards.nth(i).getByRole("button").click();
      assert.equal(
        await page.locator("#total").innerText(),
        "Total ₹" + adapted[i].price.toFixed(2),
      );
    }
    assert.equal(errors.length, 0);
    return {
      cards: actual.length,
      cart: i === -1 ? "no purchasable items" : "passed",
      images,
    };
  } finally {
    await browser.close();
  }
}
module.exports = { verify };
