// Emit one synthetic envelope. Write outside the repository.
const { products } = require("../src/server");
const { fixture } = require("../src/sync/fixtures");
console.log(
  JSON.stringify(fixture(process.argv[2] || "original", products), null, 2),
);
