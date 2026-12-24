# Resilix development

Keep the demo synthetic and local. Never commit credentials or private payloads.
Use the catalog contract in schemas/product.json and keep browser expectations explicit.
Run npm test for contract changes and npm run test:browser for runner or UI changes.
Run npm run test:export when changing generated tests.
Treat baseline failure or missing interception as inconclusive.
Record measured outcomes and limitations in EVIDENCE.md.

For dashboard changes run npm run test:ui. For browser semantics run npm run benchmark.
Keep the exported observe function self-contained and regenerate the example when changing it.
Keep custom targets opt-in and use only synthetic fixtures in automated evidence.
Use a matching v-prefixed package version for releases after reviewing hosted checks.

For ContractSync run npm run lint and npm run coverage with Chromium installed.
Keep provider tests synthetic. Never use an AI response to authorize a mapping.
Run npm run verify:ai only when live synthetic requests are intended.
