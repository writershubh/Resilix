const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { journeys: faults, configure } = require("./config");
const products = [
  {
    id: 1,
    title: "Wireless Headphones",
    price: 1499,
    stock: 8,
    images: ["headphones"],
    rating: { average: 4.6, count: 128 },
  },
  {
    id: 2,
    title: "Mechanical Keyboard",
    price: 2499,
    stock: 12,
    images: ["keyboard"],
    rating: { average: 4.8, count: 84 },
  },
  {
    id: 3,
    title: "Portable Speaker",
    price: 1899,
    stock: 5,
    images: ["speaker"],
    rating: { average: 4.4, count: 61 },
  },
];
function createServer(options = {}) {
  const sync = require("./sync/service").createSync(products, options);
  const server = http.createServer(async (req, res) => {
    let url;
    try {
      url = new URL(req.url, "http://localhost");
    } catch {
      res.writeHead(400);
      return res.end();
    }
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Frame-Options", "DENY");
    const send = (status, type, body) => {
      res.writeHead(status, { "content-type": type });
      res.end(body);
    };
    const base = "http://127.0.0.1:" + req.socket.localPort;
    if (!["127.0.0.1", "localhost"].includes(req.headers.host?.split(":")[0]))
      return send(403, "text/plain", "Local host required");
    if (
      req.method === "POST" &&
      ((req.headers.origin &&
        req.headers.origin !== "http://" + req.headers.host) ||
        req.headers["sec-fetch-site"] === "cross-site")
    )
      return send(403, "text/plain", "Origin mismatch");
    const json = (status, value) =>
      send(status, "application/json", JSON.stringify(value));
    if (url.pathname === "/api/sync") return json(200, sync.report());
    if (url.pathname === "/api/sync/events") return sync.subscribe(res);
    if (url.pathname === "/api/sync/provider")
      return sync.raw()
        ? json(200, sync.raw())
        : json(404, { error: "External snapshots are private" });
    if (url.pathname === "/api/sync/advice" && req.method === "POST") {
      const current = sync.report();
      if (
        current.source !== "demo" ||
        current.revision !== "ambiguous" ||
        current.status !== "review"
      )
        return json(409, { error: "Select the ambiguous demo first." });
      return json(200, await require("./sync/advice").advise());
    }
    if (url.pathname === "/api/sync/apply" && req.method === "POST") {
      if (!req.headers["content-type"]?.startsWith("application/json"))
        return json(415, { error: "Use JSON" });
      let body = "";
      try {
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 512) return json(413, { error: "Too large" });
        }
        const { revision } = JSON.parse(body);
        if (typeof revision !== "string")
          return json(400, { error: "Select a revision" });
        return json(200, await sync.refresh(revision));
      } catch (e) {
        return json(409, { error: e.message });
      }
    }
    if (url.pathname === "/api/help" && req.method === "POST") {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 4096)
          return send(413, "text/plain", "Question too long");
      }
      let question;
      try {
        question = JSON.parse(body)?.question?.trim();
      } catch {}
      if (!question || question.length > 500)
        return send(
          400,
          "text/plain",
          "Enter a question of up to 500 characters.",
        );
      const match = await require("./help").matchQuestion(question);
      return send(200, "application/json", JSON.stringify(match));
    }
    if (url.pathname === "/api/cart")
      return send(
        200,
        "application/json",
        JSON.stringify({ items: [{ qty: 2, price: 1499 }], total: 2998 }),
      );
    if (url.pathname === "/api/search")
      return send(
        200,
        "application/json",
        JSON.stringify({
          name:
            url.searchParams.get("q") === "old" ? "Old results" : "New results",
        }),
      );
    if (url.pathname === "/api/checkout")
      return send(200, "application/json", '{"ok":true}');
    if (url.pathname === "/api/products")
      return sync.available()
        ? json(200, sync.catalog())
        : json(503, {
            error: "ContractSync is checking this catalog or requires review",
          });
    if (url.pathname === "/api/faults")
      return send(200, "application/json", JSON.stringify(faults));
    if (url.pathname === "/api/explain" && req.method === "POST") {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 20000) return send(413, "text/plain", "Too large");
      }
      try {
        const input = JSON.parse(body);
        const fault = faults.find((f) => f.id === input.fault?.id);
        if (
          !fault ||
          !Array.isArray(input.injected?.checks) ||
          !Array.isArray(input.injected?.errors)
        )
          return send(400, "application/json", '{"error":"Invalid evidence"}');
        // Restrict outbound fields to known check names and fixed error categories.
        const names = new Set([
          "Catalog cards visible",
          "No invalid output",
          "Price fallback visible",
          "Purchase disabled",
          "Title fallback visible",
          "Field fallback visible",
          "Cart total matches line items",
          "Order state matches response",
          "Exactly one order request",
          "Latest search wins",
          "Fixture price visible",
          "Purchase available",
          "Result visible",
          "No uncaught errors",
          "Recovery message visible",
          "Retry available",
        ]);
        const safe = {
          fault,
          status: ["passed", "failed", "inconclusive"].includes(input.status)
            ? input.status
            : "inconclusive",
          injected: {
            checks: input.injected.checks
              .filter((c) => names.has(c.name))
              .map((c) => ({ name: c.name, pass: c.pass === true })),
            errors: input.injected.errors
              .slice(0, 10)
              .map((e) =>
                String(e).includes("toFixed") ? "toFixed" : "error",
              ),
          },
          explanation: "Check the browser evidence.",
        };
        return send(
          200,
          "application/json",
          JSON.stringify(await require("./explain").explain(safe)),
        );
      } catch (e) {
        return send(
          500,
          "application/json",
          JSON.stringify({ error: e.message }),
        );
      }
    }
    if (
      ["/api/run", "/api/discover"].includes(url.pathname) &&
      req.method === "POST"
    ) {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 262144) return send(413, "text/plain", "Too large");
      }
      try {
        const discover = url.pathname === "/api/discover";
        const input = JSON.parse(body);
        const suite = !discover && input.suite === true;
        const config = suite ? null : configure(input, base, discover);
        const { execute } = require("./runner");
        if (discover)
          return send(
            200,
            "application/json",
            JSON.stringify(await execute(config, undefined, null, true)),
          );
        res.writeHead(200, {
          "content-type": "application/x-ndjson",
          "cache-control": "no-store",
        });
        const emit = (x) => res.write(JSON.stringify(x) + "\n");
        try {
          if (suite) {
            const configs = faults.map((f) =>
              configure({ fault: f.id, mode: input.mode }, base),
            );
            await require("./runner").runSuite(
              configs,
              emit,
              () => res.destroyed,
            );
          } else {
            const result = await execute(config, (stage) => emit({ stage }));
            emit({ result });
          }
        } catch (e) {
          emit({ error: e.message });
        }
        return res.end();
      } catch (e) {
        return send(
          500,
          "application/json",
          JSON.stringify({ error: e.message }),
        );
      }
    }
    if (
      url.pathname === "/walkthrough.webm" ||
      url.pathname === "/walkthrough.jpg"
    ) {
      const video = url.pathname.endsWith(".webm");
      const file = path.join(
        __dirname,
        "../public",
        video ? "walkthrough.webm" : "walkthrough.jpg",
      );
      const size = fs.statSync(file, { throwIfNoEntry: false })?.size;
      if (!size) return send(404, "text/plain", "Recording unavailable");
      let start = 0,
        end = size - 1;
      res.setHeader("Accept-Ranges", "bytes");
      if (req.headers.range) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
        start = match ? Number(match[1]) : size;
        if (match?.[2]) end = Math.min(end, Number(match[2]));
        if (start > end) {
          res.setHeader("Content-Range", "bytes */" + size);
          return send(416, "text/plain", "Invalid byte range");
        }
        res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
      }
      res.writeHead(req.headers.range ? 206 : 200, {
        "Content-Type": video ? "video/webm" : "image/jpeg",
        "Content-Length": end - start + 1,
      });
      if (req.method === "HEAD") return res.end();
      const stream = fs.createReadStream(file, { start, end });
      stream.on("error", () => res.destroy());
      res.on("close", () => stream.destroy());
      return stream.pipe(res);
    }
    const files = {
      "/shop": "shop.html",
      "/shop.js": "shop.js",
      "/": "index.html",
      "/products": "products.html",
      "/style.css": "style.css",
      "/app.js": "app.js",
      "/sync.js": "sync.js",
      "/help.js": "help.js",
      "/help.json": "help.json",
      "/products.js": "products.js",
    };
    const file = Object.hasOwn(files, url.pathname) && files[url.pathname];
    if (!file) return send(404, "text/plain", "Not found");
    const type = file.endsWith(".json")
      ? "application/json"
      : file.endsWith(".css")
        ? "text/css"
        : file.endsWith(".js")
          ? "text/javascript"
          : "text/html";
    send(200, type, fs.readFileSync(path.join(__dirname, "../public", file)));
  });
  sync.attach(server);
  return server;
}
if (require.main === module)
  createServer().listen(
    Number(process.env.PORT || 3000),
    process.env.RESILIX_CONTAINER === "1" ? "0.0.0.0" : "127.0.0.1",
    function () {
      console.log("Resilix http://127.0.0.1:" + this.address().port);
    },
  );
module.exports = { createServer, products };
