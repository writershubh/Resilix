// Record the local, synthetic catalog only. No credentials or external sites.
const { chromium } = require("playwright");
const { createServer } = require("../src/server");
const assert = require("node:assert/strict");
const os = require("node:os");
const server = createServer().listen(0, "127.0.0.1", async () => {
  let browser;
  try {
    browser = await chromium.launch();
    const size = { width: 1280, height: 720 };
    const context = await browser.newContext({
      viewport: size,
      recordVideo: { dir: os.tmpdir(), size },
      colorScheme: "light",
    });
    const page = await context.newPage();
    const video = page.video();
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page.waitForSelector("#tryExample:enabled");
    await page.addStyleTag({
      content: `
      #walkthrough,footer{display:none}
      body{padding-bottom:650px}
      #callout{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:1000;
        font:600 21px system-ui;background:#09232ef7;color:white;white-space:nowrap;
        box-shadow:0 5px 20px #001c2640;border:1px solid #55d6b7;border-radius:14px;
        padding:15px 24px;pointer-events:none}
      #callout b{color:#78ebcc;margin-right:16px}
      .spot{outline:4px solid #ef9759!important;outline-offset:4px}
    `,
    });
    const wait = (ms) => page.waitForTimeout(ms);
    async function scene(step, text, selector, top) {
      await page.evaluate(
        ({ step, text, selector, top }) => {
          let caption = document.getElementById("callout");
          if (!caption) {
            caption = document.createElement("div");
            caption.id = "callout";
            document.body.append(caption);
          }
          const b = document.createElement("b");
          b.textContent = step;
          caption.replaceChildren(b, text);
          document.querySelector(".spot")?.classList.remove("spot");
          if (selector) document.querySelector(selector).classList.add("spot");
          if (top)
            window.scrollTo({
              top:
                document.querySelector(top).getBoundingClientRect().top +
                scrollY -
                30,
              behavior: "smooth",
            });
        },
        { step, text, selector, top },
      );
      await wait(450);
    }
    await scene(
      "RESILIX",
      "What happens when a product has no price?",
      "#examples",
    );
    await wait(2000);
    await page.selectOption("#mode", "fragile");
    await scene(
      "01 / SETUP",
      "Choose a null price and the original implementation.",
      "#demo",
      ".config",
    );
    await wait(2400);
    await scene(
      "02 / RUN",
      "Run the same catalog with and without the fault.",
      "#run",
    );
    await wait(1000);
    await page.click("#run");
    await page.waitForSelector("#saveRun:enabled");
    assert.equal(await page.innerText("#decision"), "Blocked");
    await scene(
      "03 / FAILURE",
      "The original catalog is blank when the price is null.",
      ".shots",
      ".evidence",
    );
    await wait(3400);
    await scene(
      "04 / DIAGNOSE",
      "The price formatter tried to call toFixed on null.",
      "#results pre",
      "#results .check",
    );
    await wait(3100);
    await scene(
      "05 / RETEST",
      "Switch to the repaired catalog and repeat the test.",
      "#mode",
      ".config",
    );
    await page.selectOption("#mode", "robust");
    await wait(1800);
    await page.click("#run");
    await page.click("#saveClose");
    await page.waitForSelector("#saveRun:enabled");
    assert.equal(await page.innerText("#decision"), "Scenario passed");
    await scene(
      "06 / VERIFIED",
      "The catalog stays visible and the invalid purchase is blocked.",
      ".shots",
      ".evidence",
    );
    await wait(700);
    await page.screenshot({ path: "public/walkthrough.jpg", quality: 90 });
    await wait(2700);
    await scene(
      "07 / EVIDENCE",
      "Export the Playwright test to verify future changes.",
      "#export",
      "#results .check",
    );
    await wait(2600);
    await scene(
      "08 / INSIGHTS",
      "The API contract failed, but the browser checks passed.",
      "#contractChart",
      "#insights",
    );
    await wait(3400);
    await context.close();
    await video.saveAs("public/walkthrough.webm");
    await video.delete();
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.close();
  }
});
