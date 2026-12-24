const { chromium } = require("playwright");
const { configure } = require("./config");

// Keep dependencies inside this function so exports exercise exactly the same checks.
async function observe(
  page,
  config,
  inject,
  discover = false,
  recordings = new Map(),
) {
  const { fault: f, url, steps = [], schema } = config;
  const origin = new URL(url).origin;
  const validate = schema
    ? new (require("ajv"))({ strict: false, allErrors: true }).compile(schema)
    : null;
  const errors = [],
    checks = [],
    endpoints = new Set(),
    arrival = [];
  let intercepted = 0,
    observed = 0,
    contract = null,
    invalidSource = false,
    issue = "";
  const check = (name, pass) => checks.push({ name, pass });
  const custom = config.mode === "custom";
  page.setDefaultTimeout(4500);
  page.on("pageerror", (e) =>
    errors.push(custom ? "Application error" : e.message),
  );
  await page.routeWebSocket("**/*", (socket) => socket.close());
  await page.context().route("**/*", async (route) => {
    const req = route.request();
    const target = new URL(req.url());
    const path = target.pathname;
    if (
      target.origin !== origin ||
      (custom && !["GET", "HEAD"].includes(req.method()))
    )
      return route.abort();
    if (custom && req.isNavigationRequest() && req.redirectedFrom())
      return route.abort();
    const api = ["xhr", "fetch"].includes(req.resourceType());
    if (api) endpoints.add(req.method() + " " + path);
    if (
      !api ||
      discover ||
      path !== f.endpoint ||
      (custom && req.method() !== "GET")
    )
      return route.continue();
    observed++;
    try {
      if (inject && f.kind === "abort") {
        await route.abort();
        intercepted++;
        return;
      }
      if (inject && f.kind === "http") {
        await route.fulfill({ status: 500, json: { error: "Unavailable" } });
        intercepted++;
        return;
      }
      // Record synthetic responses per run. Never cache another application's traffic.
      const key = req.method() + " " + req.url();
      let response;
      if (!custom && inject) {
        response = recordings.get(key);
        if (!response) throw Error("Unrecorded request");
      } else {
        const source = await route.fetch({ maxRedirects: 0, timeout: 6000 });
        if (!source.ok()) invalidSource = true;
        if (custom) response = { response: source };
        else {
          response = {
            status: source.status(),
            contentType: "application/json",
            body: await source.text(),
          };
          recordings.set(key, response);
        }
      }
      if (inject && f.kind === "delay")
        await new Promise((r) => setTimeout(r, 3000));
      if (inject && f.kind === "double")
        await new Promise((r) => setTimeout(r, 250));
      if (f.kind === "race") {
        const term = target.searchParams.get("q");
        if ((inject && term === "old") || (!inject && term === "new"))
          await new Promise((r) => setTimeout(r, 450));
        arrival.push(term);
      }
      if (validate || f.kind === "total") {
        const json = custom
          ? await response.response.json()
          : JSON.parse(response.body);
        if (validate && !validate(json)) invalidSource = true;
        if (inject) {
          const obj = Array.isArray(json) ? json[0] : json;
          if (f.field !== undefined) {
            if (!obj || !Object.hasOwn(obj, f.field))
              issue = "Target field absent before injection";
            else {
              const old = obj[f.field];
              if (f.kind === "omit") delete obj[f.field];
              if (f.kind === "type")
                obj[f.field] = typeof old === "string" ? 42 : "invalid";
              if (f.kind === "null") obj[f.field] = null;
              if (f.kind === "empty") obj[f.field] = [];
              if (JSON.stringify(old) === JSON.stringify(obj[f.field]))
                issue = "Mutation made no change";
            }
          }
          if (f.kind === "total") json.total = 1;
        }
        if (validate)
          contract = {
            valid: validate(json),
            errors: (validate.errors || []).map((e) => ({
              path: e.instancePath,
              rule: e.keyword,
            })),
          };
        await route.fulfill(
          custom
            ? { response: response.response, json }
            : { status: response.status, json },
        );
      } else await route.fulfill(response);
      if (inject) intercepted++;
    } catch {
      issue = "Response could not be replayed";
      await route.abort().catch(() => {});
    }
  });
  const nav = await page.goto(url, {
    waitUntil: "domcontentloaded",
    timeout: 12000,
  });
  if (!nav?.ok()) issue = "Page did not load successfully";
  for (const step of steps) {
    const locator = page.locator(step.selector);
    if (step.action === "click") await locator.click();
    else await locator.fill(step.value);
  }
  if (discover) {
    await page
      .waitForLoadState("networkidle", { timeout: 3000 })
      .catch(() => {});
    return [...endpoints];
  }
  const visible = async (locator) => locator.first().isVisible();
  if (custom) {
    const expected = page
      .getByText(inject ? config.after : config.before, { exact: true })
      .first();
    await page
      .waitForFunction(() => document.readyState === "complete")
      .catch(() => {});
    await page
      .waitForLoadState("networkidle", { timeout: 5000 })
      .catch(() => {});
    await expected.waitFor({ state: "visible" }).catch(() => {});
    check("Expected text visible", await expected.isVisible());
  } else if (f.journey === "catalog") {
    await page
      .waitForFunction(
        () =>
          !document.querySelector("#catalog").textContent.includes("Loading…"),
      )
      .catch(() => {});
    const cards = page.locator("#catalog article");
    const first = cards.first();
    const text = await page.locator("#catalog").innerText();
    if (inject && ["http", "abort"].includes(f.kind)) {
      check(
        "Recovery message visible",
        await visible(page.getByText("Catalog unavailable")),
      );
      check(
        "Retry available",
        await visible(page.getByRole("button", { name: "Retry" })),
      );
    } else {
      check(
        "Catalog cards visible",
        (await page.locator("#catalog article:visible").count()) === 3,
      );
      check("No invalid output", !/NaN|undefined|₹0\.00/.test(text));
      const field = inject ? f.field : null;
      const buy = first.getByRole("button");
      const fallback = {
        title: "Product unavailable",
        price: "Price unavailable",
        images: "Image unavailable",
        rating: "Rating unavailable",
      };
      if (Object.hasOwn(fallback, field))
        check(
          "Field fallback visible",
          await visible(first.getByText(fallback[field])),
        );
      if (["price", "stock", "id"].includes(field))
        check(
          "Purchase disabled",
          (await buy.isVisible()) && (await buy.isDisabled()),
        );
      else
        check(
          "Purchase available",
          (await buy.isVisible()) && (await buy.isEnabled()),
        );
      if (field !== "price")
        check(
          "Fixture price visible",
          await visible(first.getByText("₹1499.00")),
        );
    }
  } else {
    if (f.journey === "checkout") {
      const button = page.getByRole("button");
      await button.click();
      if (inject && f.kind === "double")
        await button.evaluate((el) => el.click());
    }
    if (f.journey === "search") {
      await page.fill("input", "old");
      await page.fill("input", "new");
    }
    await page
      .locator("output[data-ready]")
      .waitFor()
      .catch(() => {});
    const output = page.locator("output");
    const text = await output.innerText();
    check("Result visible", await output.isVisible());
    if (f.journey === "cart")
      check("Cart total matches line items", text === "Total ₹2998");
    if (f.journey === "checkout") {
      check("Exactly one order request", observed === 1);
      check(
        "Order state matches response",
        text ===
          (inject && f.kind === "http"
            ? "Order failed · Retry"
            : "Order confirmed"),
      );
    }
    if (f.journey === "search") {
      if (arrival.join() !== (inject ? "new,old" : "old,new"))
        issue = "Required response order was not observed";
      check("Latest search wins", text === "New results");
    }
  }
  check("No uncaught errors", errors.length === 0);
  if (invalidSource)
    issue = "Original response violated the contract or HTTP expectation";
  if (!observed || (inject && !intercepted))
    issue = "No verified matching request";
  return {
    checks,
    errors,
    observed,
    intercepted,
    contract,
    issue,
    arrival,
    endpoints: [...endpoints],
    passed: !issue && checks.every((c) => c.pass),
  };
}

function exportTest(config) {
  const relative = config.mode !== "custom";
  const copy = { ...config };
  if (relative) copy.url = copy.url.slice(new URL(copy.url).origin.length);
  return `const {test,expect}=require('@playwright/test');
${observe.toString()}
test('Resilix regression', async ({browser,baseURL})=>{
  test.setTimeout(90000);
  const config=${JSON.stringify(copy)};
  config.url=new URL(config.url,baseURL).href;
  const recordings=new Map();
  for(const inject of [false,true]){
    const context=await browser.newContext({serviceWorkers:'block'});
    try{
      const result=await observe(await context.newPage(),config,inject,false,recordings);
      expect(result.issue).toBe('');
      expect(result.passed,JSON.stringify(result.checks)).toBe(true);
    }finally{await context.close()}
  }
});
`;
}

async function execute(
  config,
  progress = () => {},
  artifacts = null,
  discover = false,
  session = null,
) {
  const recordings = session?.recordings ?? new Map();
  const browser =
    session?.browser ??
    (await chromium.launch({ args: ["--disable-dev-shm-usage"] }));
  try {
    async function pass(inject) {
      const context = await browser.newContext({
        serviceWorkers: "block",
        viewport: { width: 880, height: 740 },
      });
      try {
        if (artifacts)
          await context.tracing.start({ screenshots: true, snapshots: true });
        const page = await context.newPage();
        const result = await observe(
          page,
          config,
          inject,
          discover,
          recordings,
        );
        if (discover) return result;
        const name = inject ? "injected" : "baseline";
        if (artifacts) {
          require("fs").mkdirSync(artifacts, { recursive: true });
          await page.screenshot({ path: artifacts + "/" + name + ".png" });
          await context.tracing.stop({ path: artifacts + "/" + name + ".zip" });
        }
        result.image = (
          await page.screenshot({
            type: "jpeg",
            quality: 90,
            fullPage: config.mode !== "custom",
            animations: "disabled",
          })
        ).toString("base64");
        return result;
      } finally {
        await context.close();
      }
    }
    const saved = session?.baselines.get(config.url);
    if (!saved) progress("Recording baseline");
    const baseline = saved ?? (await pass(false));
    session?.baselines.set(config.url, baseline);
    if (discover) return baseline;
    progress("Injecting " + config.fault.label);
    const injected = await pass(true);
    const status =
      !baseline.passed || injected.issue
        ? "inconclusive"
        : injected.passed
          ? "passed"
          : "failed";
    const failed = injected.checks.filter((c) => !c.pass).map((c) => c.name);
    const explanation =
      status === "passed"
        ? "All configured checks passed."
        : status === "inconclusive"
          ? baseline.issue || injected.issue || "Baseline assertion failed"
          : failed.join(" · ");
    const severity =
      status !== "failed"
        ? "none"
        : injected.errors.length ||
            ["checkout", "cart"].includes(config.fault.journey) ||
            config.fault.field === "price"
          ? "critical"
          : "high";
    return {
      fault: config.fault,
      mode: config.mode,
      baseline,
      injected,
      status,
      severity,
      explanation,
      silent: status === "failed" && !injected.errors.length,
      test: exportTest(config),
    };
  } finally {
    if (!session) await browser.close();
  }
}
function runScenario(base, fault, fragile = false, artifacts = null, progress) {
  return execute(
    configure({ fault: fault.id, mode: fragile ? "fragile" : "robust" }, base),
    progress,
    artifacts,
  );
}
async function runSuite(configs, emit, stopped) {
  const browser = await chromium.launch();
  const session = { browser, baselines: new Map(), recordings: new Map() };
  try {
    for (const config of configs) {
      if (stopped()) break;
      try {
        const result = await execute(
          config,
          (stage) => emit({ stage }),
          null,
          false,
          session,
        );
        emit({ result });
      } catch (error) {
        emit({
          result: {
            fault: config.fault,
            mode: config.mode,
            status: "inconclusive",
            severity: "none",
            explanation: error.message,
          },
        });
      }
    }
  } finally {
    await browser.close();
  }
}
module.exports = { execute, runScenario, exportTest, runSuite };
