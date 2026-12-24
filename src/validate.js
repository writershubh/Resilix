// Validate a JSON response against a JSON Schema or an OpenAPI component.
const fs = require("node:fs");
const Ajv = require("ajv");
const [schemaFile, dataFile, pointer] = process.argv.slice(2);
if (!schemaFile || !dataFile) {
  console.error(
    "Usage: node src/validate.js schema.json response.json [#/components/schemas/Product]",
  );
  process.exit(2);
}
try {
  const doc = JSON.parse(fs.readFileSync(schemaFile, "utf8"));
  const data = JSON.parse(fs.readFileSync(dataFile, "utf8"));
  const ajv = new Ajv({ allErrors: true, strict: false });
  const root = "urn:resilix:import";
  ajv.addSchema(doc, root);
  const validate = ajv.compile({ $ref: root + (pointer || "") });
  const valid = validate(data);
  console.log(
    JSON.stringify({ valid, errors: validate.errors || [] }, null, 2),
  );
  if (!valid) process.exitCode = 1;
} catch (e) {
  console.error(e.message);
  process.exitCode = 2;
}
