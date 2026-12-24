const fs = require("node:fs/promises");
const { isDeepStrictEqual } = require("node:util");
const { fixture, versions } = require("./fixtures");
const { prepare } = require("./plan");
const { verify } = require("./verify");

async function readSource(file, url) {
  if (file) {
    if ((await fs.stat(file)).size > 262144) throw Error("Snapshot too large");
    return JSON.parse(await fs.readFile(file, "utf8"));
  }
  const r = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw Error("Unavailable");
  let text = "",
    bytes = 0;
  const decoder = new TextDecoder();
  for await (const chunk of r.body) {
    bytes += chunk.byteLength;
    if (bytes > 262144) throw Error("Snapshot too large");
    text += decoder.decode(chunk, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

function createSync(
  products,
  {
    file = process.env.RESILIX_PROVIDER_FILE,
    url = process.env.RESILIX_PROVIDER_URL,
    interval = 3000,
    gate = verify,
  } = {},
) {
  if (file && url)
    throw Error("Choose either RESILIX_PROVIDER_FILE or RESILIX_PROVIDER_URL");
  if (url && !["http:", "https:"].includes(new URL(url).protocol))
    throw Error("Expected HTTP provider URL");
  const source = file ? "file" : url ? "http" : "demo";
  const initial = fixture("original", products);
  let active = initial,
    previous = null,
    last = source === "demo" ? initial : null,
    busy = false,
    timer,
    closed = false,
    base,
    sequence = 0;
  const subscribers = new Set(),
    history = [];
  let state = {
    status: source === "demo" ? "ready" : "checking",
    revision: "original",
    reasons: [],
  };
  function report() {
    return {
      ...state,
      source,
      active: active.revision,
      previous: previous?.revision,
      sequence,
      history: [...history],
      versions: Object.keys(versions),
    };
  }
  function publish(next, elapsed) {
    state = next;
    sequence++;
    if (elapsed !== undefined) {
      state.elapsedMs = elapsed;
      history.unshift({
        at: new Date().toISOString(),
        status: state.status,
        revision: state.revision,
        elapsedMs: elapsed,
        reasons: state.reasons,
      });
      history.splice(10);
    }
    for (const res of subscribers)
      res.write(
        "data: " + JSON.stringify({ sequence, status: state.status }) + "\n\n",
      );
    return report();
  }
  async function stage(candidate, force = false) {
    if (
      !force &&
      state.status !== "checking" &&
      isDeepStrictEqual(candidate, last)
    )
      return report();
    const start = performance.now();
    last = candidate;
    const revision =
      typeof candidate?.revision === "string"
        ? candidate.revision.slice(0, 48)
        : "unknown";
    const finish = (value) =>
      publish({ revision, ...value }, Math.round(performance.now() - start));
    publish({ revision, status: "checking", reasons: [] });
    let result;
    try {
      result = prepare(candidate);
    } catch (e) {
      return finish({ status: "review", reasons: [e.message] });
    }
    const { plan, data } = result;
    if (plan.reasons.length)
      return finish({ status: "review", plan, reasons: plan.reasons });
    let verification;
    try {
      verification = await gate(base, candidate.data, data, source === "demo");
    } catch {
      return finish({
        status: "review",
        plan,
        reasons: [
          "Chromium verification failed. Check the storefront and browser installation.",
        ],
      });
    }
    if (closed) return report();
    if (!isDeepStrictEqual(active.snapshot ?? initial, candidate)) {
      previous = active;
      active = { revision, snapshot: candidate, data };
    }
    return finish({ status: "verified", plan, verification, reasons: [] });
  }
  async function refresh(action) {
    if (busy) throw Error("Verification in progress");
    busy = true;
    try {
      if (source !== "demo") {
        let candidate;
        try {
          candidate = await readSource(file, url);
        } catch {
          if (last === undefined) return report();
          last = undefined;
          return publish(
            {
              status: "review",
              revision: "unavailable",
              reasons: [
                "Provider unavailable or invalid JSON. Restore a valid snapshot.",
              ],
            },
            0,
          );
        }
        return await stage(candidate, action === "retry");
      }
      if (action === "rollback") {
        if (!previous) throw Error("No previous revision");
        return await stage(previous.snapshot ?? initial, true);
      }
      return await stage(fixture(action, products), true);
    } finally {
      busy = false;
    }
  }
  function attach(server) {
    server.once("listening", () => {
      base = "http://127.0.0.1:" + server.address().port;
      if (source !== "demo") {
        const tick = () => {
          if (!busy && !closed) refresh().catch(() => {});
        };
        timer = setInterval(tick, interval);
        timer.unref();
        tick();
      }
    });
    server.once("close", () => {
      closed = true;
      clearInterval(timer);
    });
  }
  function subscribe(res) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
    });
    res.write(
      "data: " + JSON.stringify({ sequence, status: state.status }) + "\n\n",
    );
    subscribers.add(res);
    res.on("close", () => subscribers.delete(res));
  }
  return {
    attach,
    refresh,
    report,
    subscribe,
    available: () => ["ready", "verified"].includes(state.status),
    catalog: () => active.data,
    raw: () => (source === "demo" ? last : null),
  };
}
module.exports = { createSync };
