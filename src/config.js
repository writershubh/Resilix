const Ajv = require("ajv");
const { faults, schema } = require("./contracts");

const journeys = [
  ...faults.map((f) => ({
    ...f,
    journey: "catalog",
    endpoint: "/api/products",
  })),
  {
    id: "cart-total",
    journey: "cart",
    label: "Incorrect server total",
    family: "Data",
    kind: "total",
    endpoint: "/api/cart",
  },
  {
    id: "checkout-error",
    journey: "checkout",
    label: "Failed order",
    family: "HTTP",
    kind: "http",
    endpoint: "/api/checkout",
  },
  {
    id: "checkout-double",
    journey: "checkout",
    label: "Rapid double submit",
    family: "Timing",
    kind: "double",
    endpoint: "/api/checkout",
  },
  {
    id: "search-race",
    journey: "search",
    label: "Reversed search results",
    family: "Timing",
    kind: "race",
    endpoint: "/api/search",
  },
];

function responseSchema(doc, endpoint) {
  if (!doc) return null;
  let node = doc.openapi
    ? doc.paths?.[endpoint]?.get?.responses?.["200"]?.content?.[
        "application/json"
      ]?.schema
    : doc;
  if (!node || typeof node !== "object")
    throw Error("Select a GET endpoint with a JSON 200 response schema.");
  let count = 0;
  function resolve(value, depth = 0) {
    if (++count > 5000 || depth > 25)
      throw Error("Schema is too large or recursive.");
    if (!value || typeof value !== "object") return value;
    if (value.$ref) {
      if (!value.$ref.startsWith("#/"))
        throw Error("Use local JSON references.");
      const target = value.$ref
        .slice(2)
        .split("/")
        .reduce((v, k) => (Object.hasOwn(v || {}, k) ? v[k] : undefined), doc);
      if (!target) throw Error("Unresolved schema reference.");
      return resolve(target, depth + 1);
    }
    if (Array.isArray(value)) return value.map((v) => resolve(v, depth + 1));
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, resolve(v, depth + 1)]),
    );
  }
  const result = resolve(node);
  new Ajv({ strict: false }).compile(result);
  return result;
}

function configure(input, base, discover = false) {
  const mode = input.mode === "fragile" ? "fragile" : "robust";
  if (!input.custom) {
    const fault = journeys.find((f) => f.id === input.fault);
    if (!fault) throw Error("Unknown scenario");
    const path = fault.journey === "catalog" ? "/products" : "/shop";
    return {
      fault,
      mode,
      url: base + path + "?mode=" + mode + "&journey=" + fault.journey,
      schema: fault.journey === "catalog" ? schema : null,
    };
  }
  const c = input.custom;
  const url = new URL(c.url, base);
  const allowed = [base, ...(process.env.RESILIX_ORIGINS || "").split(",")];
  if (
    !allowed.includes(url.origin) ||
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error(
      "Use a clean URL on an allowed origin. Configure RESILIX_ORIGINS and restart.",
    );
  if (
    !Array.isArray(c.steps) ||
    c.steps.length > 6 ||
    c.steps.some(
      (s) =>
        !["click", "fill"].includes(s.action) ||
        typeof s.selector !== "string" ||
        (s.action === "fill" && typeof s.value !== "string"),
    )
  )
    throw Error("Provide up to six click or fill steps.");
  const config = { url: url.href, steps: c.steps, mode: "custom" };
  if (discover) return config;
  if (
    !/^\/(?!\/)[^?#]*$/.test(c.endpoint) ||
    !c.before?.trim() ||
    !c.after?.trim()
  )
    throw Error("Specify the endpoint and both visible text expectations.");
  const spec = responseSchema(c.doc, c.endpoint);
  const root = spec?.type === "array" ? spec.items : spec;
  const kind = c.kind;
  if (!["null", "omit", "type", "http", "abort", "delay"].includes(kind))
    throw Error("Unknown fault");
  const data = ["null", "omit", "type"].includes(kind);
  if (data && !Object.hasOwn(root?.properties || {}, c.field))
    throw Error("Select a property from the response schema.");
  const field = data ? c.field : undefined;
  return {
    ...config,
    before: c.before,
    after: c.after,
    schema: spec,
    fault: {
      id: "custom",
      journey: "custom",
      endpoint: c.endpoint,
      field,
      kind,
      family: data
        ? "Data"
        : kind === "delay"
          ? "Timing"
          : kind === "abort"
            ? "Network"
            : "HTTP",
      label: [field, kind, c.endpoint].filter(Boolean).join(" "),
    },
  };
}
module.exports = { configure, journeys, responseSchema };
