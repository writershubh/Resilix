const { test } = require("node:test");
const assert = require("node:assert/strict");
const { products } = require("../src/server");
const { prepare } = require("../src/sync/plan");
const { fixture } = require("../src/sync/fixtures");
const { createSync } = require("../src/sync/service");
const candidate = (version = "renamed") => fixture(version, products);

for (const version of ["original", "renamed", "additive"]) {
  test("projects " + version + " without modifying the producer", () => {
    const input = candidate(version),
      copy = structuredClone(input);
    const result = prepare(input);
    assert.deepEqual(result.data, products);
    assert.deepEqual(input, copy);
  });
}
for (const version of ["ambiguous", "currency"]) {
  test("blocks " + version, () =>
    assert.equal(prepare(candidate(version)).data, undefined),
  );
}
for (const [label, change] of [
  ["missing units", (s) => delete s.properties.unitPrice["x-unit"]],
  [
    "conflicting names",
    (s) => (s.properties.price = { type: "number", minimum: 0 }),
  ],
  ["different price type", (s) => (s.properties.unitPrice.type = "integer")],
  ["weaker constraint", (s) => delete s.properties.unitPrice.minimum],
  [
    "optional title",
    (s) => (s.required = s.required.filter((f) => f !== "displayName")),
  ],
  [
    "different nested field",
    (s) => (s.properties.rating.properties.count.type = "string"),
  ],
  [
    "unknown price alias",
    (s) => {
      s.properties.amount = s.properties.unitPrice;
      delete s.properties.unitPrice;
    },
  ],
  ["duplicate alias", (s) => (s.properties.other = s.properties.displayName)],
  ["extra required name", (s) => s.required.push("invalid")],
  ["reserved key", (s) => (s.properties.constructor = { type: "string" })],
]) {
  test("rejects " + label, () => {
    const input = candidate();
    change(input.schema.items);
    assert.throws(() => {
      const r = prepare(input);
      if (!r.data) throw Error("review");
    });
  });
}
test("rejects inconsistent payloads and collisions", () => {
  assert.throws(() => prepare(candidate("missing")), /Missing required/);
  for (const patch of [
    { price: 19 },
    { unitPrice: -1 },
    { unitPrice: 0.001 },
    { id: 2 },
    { unitPrice: "19" },
  ]) {
    const input = candidate();
    Object.assign(input.data[0], patch);
    assert.throws(() => prepare(input));
  }
});
test("failed verification blocks reads, preserves last good revision and prevents concurrent updates", async () => {
  let fail = false;
  const sync = createSync(products, {
    gate: async () => {
      if (fail) throw Error("injected failure");
      return { cards: 3 };
    },
  });
  const request = sync.refresh("renamed");
  await assert.rejects(sync.refresh("additive"), /progress/);
  assert.equal((await request).active, "renamed");
  fail = true;
  assert.equal((await sync.refresh("additive")).status, "review");
  assert.equal(sync.report().active, "renamed");
  assert.equal(sync.available(), false);
  fail = false;
  assert.equal((await sync.refresh("rollback")).active, "original");
  assert.equal(sync.available(), true);
});
test("mapping guidance accepts only the reviewed vocabulary and falls back offline", async () => {
  const { advise } = require("../src/sync/advice");
  for (const [text, source] of [
    ["amount:price", "ai"],
    ["unknown", "ai"],
    ["apply immediately", "local"],
  ]) {
    const result = await advise({
      key: "mock",
      request: async () => ({
        ok: true,
        json: async () => ({
          output: [{ content: [{ type: "output_text", text }] }],
        }),
      }),
    });
    assert.equal(result.source, source);
    assert.doesNotMatch(result.message, /apply immediately/);
  }
  assert.equal(
    (
      await advise({
        key: "mock",
        request: async () => {
          throw Error();
        },
      })
    ).source,
    "local",
  );
});
test("a broken provider pauses reads until a valid snapshot returns", async (t) => {
  const fs = require("node:fs/promises");
  const path = require("node:path");
  const dir = await fs.mkdtemp(
    path.join(require("node:os").tmpdir(), "resilix-feed-"),
  );
  const file = path.join(dir, "provider.json");
  t.after(async () => {
    await fs.unlink(file);
    await fs.rmdir(dir);
  });
  let calls = 0;
  const sync = createSync(products, {
    file,
    url: null,
    gate: async () => {
      calls++;
      return { cards: 3 };
    },
  });
  await fs.writeFile(file, "{");
  const failure = await sync.refresh();
  assert.equal(failure.revision, "unavailable");
  assert.equal(sync.available(), false);
  assert.equal((await sync.refresh()).sequence, failure.sequence);
  await fs.writeFile(file, JSON.stringify(candidate()));
  assert.equal((await sync.refresh()).status, "verified");
  await sync.refresh();
  assert.equal(calls, 1);
  await sync.refresh("retry");
  assert.equal(calls, 2);
});
test("consumer drops extra nested keys and blocks competing rating aliases", () => {
  const input = candidate();
  input.data[0].rating.internal = "synthetic";
  assert.deepEqual(prepare(input).data, products);
  input.schema.items.properties.rating.properties.mean = {
    type: "number",
    "x-resilix-from": "average",
  };
  assert.throws(() => prepare(input), /Conflicting rating/);
});
