const Ajv = require("ajv");
const ajv = new Ajv({ allErrors: true });
const schema = require("../schemas/product.json");
const validate = ajv.compile(schema);
function inspect(value) {
  const valid = validate(value);
  return { valid, errors: structuredClone(validate.errors || []) };
}
// Generate invalid values from required properties and declared types.
function mutations(s = schema) {
  const out = [];
  const item = s.items;
  for (const field of item.required || []) {
    const prop = item.properties[field];
    out.push({
      id: field + "-null",
      label: field + " is null",
      family: "Data",
      field,
      kind: "null",
    });
    out.push({
      id: field + "-missing",
      label: field + " is missing",
      family: "Contract",
      field,
      kind: "omit",
    });
    if (prop.type === "number" || prop.type === "integer")
      out.push({
        id: field + "-type",
        label: field + " has wrong type",
        family: "Data",
        field,
        kind: "type",
      });
  }
  return out;
}
const faults = [
  ...mutations(),
  {
    id: "images-empty",
    label: "Empty image list",
    family: "Data",
    field: "images",
    kind: "empty",
  },
  { id: "http-500", label: "HTTP 500", family: "HTTP", kind: "http" },
  {
    id: "offline",
    label: "Connection dropped",
    family: "Network",
    kind: "abort",
  },
  {
    id: "delay",
    label: "Delayed response (3 s)",
    family: "Timing",
    kind: "delay",
  },
];
function mutate(data, fault) {
  const copy = structuredClone(data);
  if (!copy[0]) return copy;
  if (fault.kind === "null") copy[0][fault.field] = null;
  if (fault.kind === "omit") delete copy[0][fault.field];
  if (fault.kind === "type") copy[0][fault.field] = "invalid";
  if (fault.kind === "empty") copy[0][fault.field] = [];
  return copy;
}
module.exports = { schema, inspect, mutations, faults, mutate };
