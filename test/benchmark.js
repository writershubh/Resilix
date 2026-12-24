const assert = require("node:assert/strict");
const { createServer } = require("../src/server");
const { execute } = require("../src/runner");
const { configure, journeys } = require("../src/config");
const server = createServer().listen(0, "127.0.0.1", async () => {
  const base = "http://127.0.0.1:" + server.address().port;
  const rows = [];
  try {
    for (const mode of ["fragile", "robust"]) {
      const ids = [
        "price-null",
        "price-type",
        "cart-total",
        "checkout-error",
        "checkout-double",
        "search-race",
      ];
      for (const { id } of journeys.filter(
        (f) => mode === "robust" || ids.includes(f.id),
      )) {
        const r = await execute(configure({ fault: id, mode }, base));
        console.log(id, mode, r.status, r.explanation);
        rows.push({
          id,
          mode,
          status: r.status,
          checks: r.injected.checks,
          order: r.injected.arrival,
          requests: r.injected.observed,
          silent: r.silent,
        });
        assert.equal(r.status, mode === "robust" ? "passed" : "failed");
        if (mode === "fragile") assert.equal(r.silent, id !== "price-null");
      }
    }
    const custom = {
      url: "/products",
      steps: [],
      endpoint: "/api/products",
      kind: "null",
      field: "price",
      doc: require("../schemas/product.json"),
      before: "₹1499.00",
      after: "Price unavailable",
    };
    assert.deepEqual(
      await execute(configure({ custom }, base, true), undefined, null, true),
      ["GET /api/products"],
    );
    for (const [patch, status] of [
      [{}, "passed"],
      [{ before: "absent" }, "inconclusive"],
      [{ endpoint: "/missing" }, "inconclusive"],
      [{ after: "wrong" }, "failed"],
    ]) {
      const r = await execute(
        configure({ custom: { ...custom, ...patch } }, base),
      );
      assert.equal(r.status, status);
    }
    require("fs").writeFileSync(
      "evidence/benchmark.json",
      JSON.stringify(rows, null, 2) + "\n",
    );
    console.log("Benchmark and custom journey checks passed");
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
