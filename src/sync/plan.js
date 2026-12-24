const { isDeepStrictEqual: equal } = require("node:util");
const { schema, inspect } = require("../contracts");
const known = {
  price: { alias: "unitPrice", unit: "INR" },
  stock: { alias: "availableUnits", unit: "items" },
  id: { alias: "productId", unit: "product-id" },
};
const fields = schema.items.properties;
const safeKey = (name) =>
  /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name) &&
  !Object.hasOwn(Object.prototype, name);
const strip = (object, keys) =>
  Object.fromEntries(Object.entries(object).filter(([k]) => !keys.includes(k)));

function compare(incoming) {
  const reasons = [],
    mappings = [],
    added = [],
    removed = [];
  const item = incoming?.items;
  const props = item?.properties;
  if (
    !props ||
    typeof props !== "object" ||
    Array.isArray(props) ||
    !Array.isArray(item.required)
  )
    throw Error(
      "Expected an array schema with item properties and required fields.",
    );
  if (
    !equal(strip(incoming, ["items"]), strip(schema, ["items"])) ||
    !equal(
      strip(item, ["properties", "required"]),
      strip(schema.items, ["properties", "required"]),
    )
  )
    reasons.push("Container constraints changed.");
  const keys = Object.keys(props);
  if (keys.length > 64 || !keys.every(safeKey))
    throw Error("Unsupported property name or count.");
  if (
    item.required.some(
      (k) => typeof k !== "string" || !Object.hasOwn(props, k),
    ) ||
    new Set(item.required).size !== item.required.length
  )
    reasons.push("Invalid required fields.");
  for (const key of keys) {
    const definition = props[key];
    if (
      !definition ||
      typeof definition !== "object" ||
      Array.isArray(definition)
    )
      throw Error("Invalid field definition.");
    if (!Object.hasOwn(fields, key)) added.push(key);
    if (
      Object.hasOwn(definition, "x-resilix-from") &&
      (typeof definition["x-resilix-from"] !== "string" ||
        !Object.hasOwn(fields, definition["x-resilix-from"]))
    )
      reasons.push("Unrecognized rename declaration.");
  }
  for (const [target, expected] of Object.entries(fields)) {
    if (!keys.includes(target)) removed.push(target);
    const matches = keys.filter(
      (k) => k === target || props[k]["x-resilix-from"] === target,
    );
    if (matches.length !== 1) {
      reasons.push(
        matches.length
          ? "Conflicting sources for " + target
          : "No declared replacement for " + target,
      );
      continue;
    }
    const from = matches[0],
      definition = props[from],
      sensitive = known[target];
    if (!item.required.includes(from))
      reasons.push(from + " must be required.");
    if (from === target && Object.hasOwn(definition, "x-resilix-from"))
      reasons.push("Conflicting binding for " + target);
    if (from !== target && sensitive && from !== sensitive.alias)
      reasons.push("Unapproved alias for " + target);
    if (
      sensitive &&
      (from !== target || Object.hasOwn(definition, "x-unit")) &&
      definition["x-unit"] !== sensitive.unit
    )
      reasons.push(target + " requires unit " + sensitive.unit + ".");
    if (
      !equal(
        strip(
          definition,
          sensitive ? ["x-resilix-from", "x-unit"] : ["x-resilix-from"],
        ),
        expected,
      )
    )
      reasons.push("Type or constraints changed for " + target);
    mappings.push({ from, to: target });
  }
  return { added, removed, mappings, reasons };
}

function prepare(snapshot) {
  if (
    !snapshot ||
    typeof snapshot.revision !== "string" ||
    !/^[a-zA-Z0-9._-]{1,48}$/.test(snapshot.revision)
  )
    throw Error("Invalid revision label.");
  // Normalize only the approved nested rating alias. Never infer other paths.
  let incoming = snapshot.schema;
  const rating = incoming?.items?.properties?.rating;
  const nested = rating?.properties?.mean?.["x-resilix-from"] === "average";
  if (nested) {
    if (
      Object.hasOwn(rating.properties, "average") ||
      !Array.isArray(rating.required) ||
      !rating.required.includes("mean") ||
      rating.required.includes("average")
    )
      throw Error("Conflicting rating alias.");
    incoming = structuredClone(incoming);
    const target = incoming.items.properties.rating;
    target.properties.average = strip(target.properties.mean, [
      "x-resilix-from",
    ]);
    delete target.properties.mean;
    target.required = target.required.map((k) =>
      k === "mean" ? "average" : k,
    );
  }
  const plan = compare(incoming);
  if (nested) {
    plan.added.push("rating.mean");
    plan.removed.push("rating.average");
  }
  if (plan.reasons.length) return { plan };
  const rows = snapshot.data;
  if (!Array.isArray(rows) || !rows.length || rows.length > 100)
    throw Error("Supply 1–100 synthetic products.");
  const ids = new Set();
  const data = rows.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw Error("Invalid catalog row.");
    for (const k of snapshot.schema.items.required)
      if (!Object.hasOwn(item, k))
        throw Error("Missing required field at row " + index);
    for (const k of plan.removed)
      if (Object.hasOwn(item, k))
        throw Error("Conflicting old value at row " + index);
    const row = Object.fromEntries(
      plan.mappings.map(({ from, to }) => [to, item[from]]),
    );
    if (nested && row.rating && Object.hasOwn(row.rating, "average"))
      throw Error("Conflicting rating data.");
    if (
      row.rating &&
      typeof row.rating === "object" &&
      !Array.isArray(row.rating)
    ) {
      row.rating = {
        average: row.rating[nested ? "mean" : "average"],
        count: row.rating.count,
      };
    }
    return row;
  });
  if (!inspect(data).valid)
    throw Error("Projected data violates the storefront contract.");
  for (const row of data) {
    if (
      ids.has(row.id) ||
      !Number.isSafeInteger(row.id) ||
      !Number.isSafeInteger(row.stock) ||
      !row.title.trim() ||
      row.price > 1e9 ||
      Math.abs(row.price * 100 - Math.round(row.price * 100)) > 0.0001
    )
      throw Error("Unsafe or duplicate product values.");
    ids.add(row.id);
  }
  return { plan, data };
}
module.exports = { compare, prepare };
