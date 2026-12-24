const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("../src/server");
const { runScenario } = require("../src/runner");
const { faults } = require("../src/contracts");
test("controlled browser scenarios", async (t) => {
  const server = createServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = "http://127.0.0.1:" + server.address().port;
  for (const id of [
    "price-null",
    "price-type",
    "title-missing",
    "stock-null",
    "http-500",
    "offline",
  ]) {
    const r = await runScenario(
      base,
      faults.find((f) => f.id === id),
    );
    assert.equal(r.status, "passed", id + ": " + JSON.stringify(r.injected));
  }
  const crash = await runScenario(
    base,
    faults.find((f) => f.id === "price-null"),
    true,
  );
  assert.equal(crash.status, "failed");
  assert.ok(crash.injected.errors.length);
  const silent = await runScenario(
    base,
    faults.find((f) => f.id === "price-type"),
    true,
  );
  assert.equal(silent.status, "failed");
  assert.equal(silent.injected.errors.length, 0);
});

test("a hidden card invalidates the baseline", async (t) => {
  const server = createServer();
  const serve = server.listeners("request")[0];
  server.removeAllListeners("request");
  server.on("request", (req, res) => {
    if (req.url === "/products.js") {
      res.setHeader("Content-Type", "application/javascript");
      res.end(
        require("node:fs").readFileSync("public/products.js", "utf8") +
          '\nconst style=document.createElement("style");style.textContent="article:last-child{display:none}";document.head.append(style);',
      );
    } else serve(req, res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => new Promise((r) => server.close(r)));
  const r = await runScenario(
    "http://127.0.0.1:" + server.address().port,
    faults.find((f) => f.id === "price-null"),
  );
  assert.equal(r.status, "inconclusive");
  assert.equal(
    r.baseline.checks.find((c) => c.name === "Catalog cards visible").pass,
    false,
  );
});

test("allowlisted external fixture replays a user-defined fill and click", async (t) => {
  const { execute } = require("../src/runner");
  const { configure } = require("../src/config");
  const fixture = require("node:http").createServer((req, res) => {
    if (req.url === "/quote") {
      res.setHeader("content-type", "application/json");
      return res.end('{"amount":42}');
    }
    res.setHeader("content-type", "text/html");
    res.end(`<input><button>Get quote</button><output></output><script>
    document.querySelector("button").onclick=async()=>{
      if(document.querySelector("input").value!=="demo")return;
      const quote=await fetch("/quote").then(r=>r.json());
      document.querySelector("output").textContent=quote.amount??"No quote";
    };
  </script>`);
  });
  await new Promise((r) => fixture.listen(0, "127.0.0.1", r));
  const previous = process.env.RESILIX_ORIGINS;
  const url = "http://127.0.0.1:" + fixture.address().port;
  process.env.RESILIX_ORIGINS = url;
  t.after(() => {
    if (previous === undefined) delete process.env.RESILIX_ORIGINS;
    else process.env.RESILIX_ORIGINS = previous;
    fixture.close();
  });
  const custom = {
    url,
    steps: [
      { action: "fill", selector: "input", value: "demo" },
      { action: "click", selector: "button" },
    ],
    endpoint: "/quote",
    before: "42",
    after: "No quote",
    kind: "null",
    field: "amount",
    doc: {
      type: "object",
      properties: { amount: { type: "number" } },
      required: ["amount"],
    },
  };
  const r = await execute(configure({ custom }, "http://127.0.0.1:3000"));
  assert.equal(r.status, "passed");
  assert.equal(r.injected.contract.valid, false);
  assert.deepEqual(r.baseline.endpoints, ["GET /quote"]);
});

test("catalog falls back when the API renames price to unitPrice", async (t) => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const browser = await require("playwright").chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route("**/api/products", async (route) => {
      const source = await route.fetch();
      const data = await source.json();
      data[0].unitPrice = data[0].price;
      delete data[0].price;
      await route.fulfill({ response: source, json: data });
    });
    await page.goto("http://127.0.0.1:" + server.address().port + "/products");
    const first = page.locator("#catalog article").first();
    assert.equal(await first.getByTestId("price").innerText(), "Price unavailable");
    assert.ok(await first.getByRole("button").isDisabled());
  } finally {
    await browser.close();
  }
});
