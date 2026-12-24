const { schema } = require("../contracts");
const versions = {
  original: {},
  renamed: { price: ["unitPrice", "INR"], title: ["displayName"] },
  ambiguous: { price: ["amount", "INR"] },
  currency: { price: ["unitPrice", "USD"] },
  missing: { price: ["unitPrice", "INR"] },
  additive: {},
};
function fixture(revision, products) {
  if (!Object.hasOwn(versions, revision)) throw Error("Unknown demo version");
  const contract = structuredClone(schema),
    data = structuredClone(products);
  const { properties, required } = contract.items;
  for (const [old, [key, unit]] of Object.entries(versions[revision])) {
    const def = properties[old];
    if (revision !== "ambiguous") def["x-resilix-from"] = old;
    if (unit) def["x-unit"] = unit;
    properties[key] = def;
    delete properties[old];
    required[required.indexOf(old)] = key;
    for (const row of data) {
      row[key] = row[old];
      delete row[old];
    }
  }
  if (revision === "missing") delete data[0].unitPrice;
  if (revision === "additive") {
    properties.badge = { type: "string" };
    for (const row of data) row.badge = "New";
  }
  return { revision, schema: contract, data };
}
module.exports = { fixture, versions };
