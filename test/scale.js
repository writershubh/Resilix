const { createServer } = require("../src/server");
const { configure } = require("../src/config");
const { runSuite } = require("../src/runner");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const server = createServer({ file: null, url: null });
let requests = 0;
server.on("request", (req) => {
  if (req.url === "/api/products") requests++;
});
server.listen(0, "127.0.0.1", async () => {
  try {
    const base = "http://127.0.0.1:" + server.address().port;
    const config = configure({ fault: "price-null", mode: "robust" }, base);
    const rows = [];
    for (const limit of [10, 50, 100, 500, 1000]) {
      requests = 0;
      let completed = 0,
        failed = 0,
        peak = 0;
      const start = performance.now();
      await runSuite(
        Array(limit).fill(config),
        ({ result }) => {
          if (!result) return;
          completed++;
          if (result.status !== "passed") failed++;
          peak = Math.max(peak, process.memoryUsage.rss());
        },
        () => false,
      );
      const row = {
        limit,
        completed,
        failed,
        requests,
        nodeRssSampleMaxMiB: Math.round(peak / 1048576),
        seconds: +((performance.now() - start) / 1000).toFixed(2),
      };
      console.log(row);
      rows.push(row);
      assert.equal(completed, limit);
      assert.equal(failed, 0);
      assert.equal(requests, 1);
    }
    let stopped = 0;
    await runSuite(
      Array(10).fill(config),
      ({ result }) => {
        if (result) stopped++;
      },
      () => stopped >= 2,
    );
    assert.equal(stopped, 2);
    fs.writeFileSync(
      "evidence/scale.json",
      JSON.stringify(
        { fault: "price-null", rows, cancelledAfter: stopped },
        null,
        2,
      ) + "\n",
    );
  } finally {
    server.close();
  }
});
