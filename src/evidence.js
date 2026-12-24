const { createServer } = require("./server");
const { runScenario } = require("./runner");
const { faults } = require("./contracts");
const fs = require("node:fs");
const server = createServer().listen(0, "127.0.0.1", async () => {
  try {
    const base = "http://127.0.0.1:" + server.address().port;
    const results = [];
    for (const mode of [true, false]) {
      const dir = "evidence/" + (mode ? "original" : "repaired");
      const r = await runScenario(
        base,
        faults.find((f) => f.id === "price-null"),
        mode,
        dir,
      );
      delete r.test;
      delete r.baseline.image;
      delete r.injected.image;
      results.push(r);
    }
    fs.writeFileSync(
      "evidence/results.json",
      JSON.stringify({ date: new Date().toISOString(), results }, null, 2),
    );
    console.log(results.map((r) => r.mode + ": " + r.status).join("\n"));
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
