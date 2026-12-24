const js = require("@eslint/js");
const globals = require("globals");
module.exports = [
  { ignores: ["test/activation*.js"] },
  {
    files: ["src/**/*.js", "test/**/*.js", "scripts/*.js"],
    languageOptions: { globals: globals.node, sourceType: "commonjs" },
    rules: {
      ...js.configs.recommended.rules,
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
  {
    files: [
      "src/runner.js",
      "scripts/record-demo.js",
      "test/ui-smoke.js",
      "test/quality.js",
    ],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["public/*.js"],
    languageOptions: { globals: globals.browser, sourceType: "script" },
    rules: {
      ...js.configs.recommended.rules,
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
];
