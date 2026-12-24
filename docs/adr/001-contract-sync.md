# ADR 001 · Keep the storefront contract stable

Accepted on 2026-12-24. [Issue 1](https://github.com/writershubh/Resilix/issues/1)

## Failure and user need

The original user reported a maintenance problem. When a provider changes its contract, developers must find and update every frontend binding. In 0.4, a simulated rename from price to unitPrice produced “Price unavailable” and disabled purchase. This is useful failure handling, but the item is still unavailable.

## Decision

Put a compatibility adapter at the read boundary. A provider publishes a versioned JSON envelope with the response schema and synthetic catalog together. Watch a configured file or fixed provider URL, or use local revisions for a repeatable demonstration. Compare against the consumer schema, validate every item and project only reviewed fields. The stable GET /api/products interface is the integration point.

Only accept a declared rename when the source and destination definitions match. Sensitive fields require a known alias and explicit unit. The same numeric type cannot establish the currency. Allow extra fields without sending them to the consumer. Stop on conflicts, removed requirements, changes to constraints or invalid records. AI suggestions can inform a reviewer but never change the decision.

Stage a candidate in a fresh Chromium session. Verify every visible price, title and purchase state and check cart behavior before publishing. Failed candidates leave the last verified snapshot intact. Show a warning and suspend live checkout during unresolved changes. Never silently substitute stale prices for an order. Reverting the demo provider is a new, checked revision.

## Alternatives and boundaries

Rewriting application source at runtime would require write access and framework knowledge. Relying on similar field names could reinterpret a discount as a price. Keeping the old contract at the boundary avoids both risks. The first supported consumer is the synthetic product catalog. Applications must integrate with a compatible endpoint. The adapter does not edit arbitrary applications, infer business semantics or process real payments.

## Acceptance tests

- Detect a new provider revision without editing the storefront. Verify that the customer still sees the correct price and can add an item.
- Observe an unsafe change, block it, show why and recover after a verified revision.
- Repeated identical snapshots must not relaunch a browser. Separate transport failure, rejected data and a failed browser gate.
- Measure verification time and preserve the actual test outputs.
