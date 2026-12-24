const { test } = require("node:test");
const assert = require("node:assert/strict");
const { configure, responseSchema } = require("../src/config");
const { explain } = require("../src/explain");
const base = "http://127.0.0.1:3000";
test("OpenAPI resolves local response and item references", () => {
  const schema = {
    type: "array",
    items: { $ref: "#/components/schemas/Entry" },
  };
  const Entry = { type: "object", properties: { price: { type: "number" } } };
  const doc = {
    openapi: "3.0.3",
    components: { schemas: { Entry } },
    paths: {
      "/items": {
        get: {
          responses: { 200: { content: { "application/json": { schema } } } },
        },
      },
    },
  };
  assert.deepEqual(responseSchema(doc, "/items"), {
    type: "array",
    items: Entry,
  });
  assert.throws(() => responseSchema(doc, "/other"));
});
test("reject external and recursive schema references", () => {
  assert.throws(() => responseSchema({ $ref: "https://example.org" }));
  assert.throws(() =>
    responseSchema({ $ref: "#/loop", loop: { $ref: "#/loop" } }),
  );
});
test("restrict custom destinations and actions", () => {
  for (const url of [
    "https://example.invalid/",
    "/products?token=abc",
    "http://user@127.0.0.1:3000/",
  ])
    assert.throws(() => configure({ custom: { url, steps: [] } }, base, true));
  assert.throws(() =>
    configure(
      { custom: { url: "/products", steps: [{ action: "script" }] } },
      base,
      true,
    ),
  );
});
test("explanation adapter handles structured response and rejects failures", async (t) => {
  const result = {
    fault: { id: "price-null" },
    status: "failed",
    injected: { checks: [], errors: ["toFixed secret"] },
    explanation: "fallback",
  };
  const prior = process.env.OPENAI_API_KEY;
  t.after(() => {
    if (prior) process.env.OPENAI_API_KEY = prior;
    else delete process.env.OPENAI_API_KEY;
  });
  delete process.env.OPENAI_API_KEY;
  assert.equal((await explain(result)).source, "local");
  process.env.OPENAI_API_KEY = "test-only";
  const mock = t.mock.method(global, "fetch", async (url, opts) => {
    assert.ok(!opts.body.includes("secret"));
    return Response.json({
      output: [{ content: [{ type: "output_text", text: "Guard price" }] }],
    });
  });
  assert.equal((await explain(result)).text, "Guard price");
  mock.mock.mockImplementation(async () => new Response("", { status: 429 }));
  await assert.rejects(() => explain(result), /429/);
});

test("help uses local fallback, validates AI topic IDs and handles unknown questions", async (t) => {
  const { matchQuestion } = require("../src/help");
  const prior = process.env.OPENAI_API_KEY;
  t.after(() => {
    if (prior) process.env.OPENAI_API_KEY = prior;
    else delete process.env.OPENAI_API_KEY;
  });
  delete process.env.OPENAI_API_KEY;
  assert.deepEqual(await matchQuestion("Can I export my report?"), {
    id: "save",
    source: "local",
  });
  assert.equal((await matchQuestion("Where do I find a receipt?")).id, null);
  process.env.OPENAI_API_KEY = "test-only";
  const answer = (text) =>
    Response.json({ output: [{ content: [{ type: "output_text", text }] }] });
  const mock = t.mock.method(global, "fetch", async () => answer("results"));
  assert.deepEqual(await matchQuestion("What does this number mean?"), {
    id: "results",
    source: "ai",
  });
  mock.mock.mockImplementation(async () => answer("unknown"));
  assert.equal((await matchQuestion("unknown topic")).id, null);
  mock.mock.mockImplementation(async () => answer("unlisted answer"));
  assert.equal((await matchQuestion("unknown topic")).id, null);
  mock.mock.mockImplementation(async () => new Response("", { status: 429 }));
  assert.deepEqual(await matchQuestion("How do I start testing?"), {
    id: "start",
    source: "local",
  });
});

test("renaming price breaks the existing contract and does not remap frontend fields", () => {
  const { inspect } = require("../src/contracts");
  const data = structuredClone(require("../src/server").products);
  for (const product of data) {
    product.unitPrice = product.price;
    delete product.price;
  }
  const result = inspect(data);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.params.missingProperty === "price"));
  assert.equal(data[0].price, undefined);
});
