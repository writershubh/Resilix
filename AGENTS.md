# Resilix development

Keep the demo synthetic and local. Never commit credentials or private payloads.
Use the catalog contract in schemas/product.json and keep browser expectations explicit.
Run npm test for contract changes and npm run test:browser for runner or UI changes.
Run npm run test:export when changing generated tests.
Treat baseline failure or missing interception as inconclusive.
Record measured outcomes and limitations in EVIDENCE.md.
