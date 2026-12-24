const assert = require("node:assert/strict");
const { advise } = require("../src/sync/advice");
const { matchQuestion } = require("../src/help");
const { explain } = require("../src/explain");
async function run() {
  if (!process.env.OPENAI_API_KEY) {
    console.log("SKIPPED · OPENAI_API_KEY unavailable. No live AI calls made.");
    return;
  }
  const help = await matchQuestion(
    "Will a contract change update my frontend?",
  );
  assert.equal(help.source, "ai");
  assert.equal(help.id, "contract");
  assert.equal((await advise()).source, "ai");
  const diagnosis = await explain({
    fault: { id: "price-null" },
    status: "failed",
    injected: {
      checks: [{ name: "Price fallback", pass: false }],
      errors: ["toFixed"],
    },
  });
  assert.ok(
    diagnosis.source === "openai" &&
      diagnosis.text !== "No explanation returned.",
  );
  console.log(
    "Live synthetic checks passed",
    process.env.RESILIX_AI_MODEL || "gpt-4.1-mini",
  );
}
run().catch(() => {
  console.error(
    "Live AI checks failed. Verify credentials, model and connectivity.",
  );
  process.exitCode = 1;
});
