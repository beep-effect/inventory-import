---
type: History
title: QuickBooks Online Accounting API v3 driver implementation (Steps 1–5)
description: Pinned Intuit upstream sources at minor version 75, generated 240 operations across 76 resources, implemented full OAuth 2.0 and wire protocol, and verified 1-to-1 coverage and drift checks.
---

# QuickBooks Online driver implementation (Steps 1–5)

Records the offline implementation of `@beep/quickbooks-online` against the [plan](../PLAN.md) and [specification](../SPEC.md).

## Pinned upstream inputs and minor version

- **Minor version**: `75` (Intuit discontinued minor versions 1–74 on 2025-08-01).
- **Review date**: `2026-12-09`.
- **Pinned upstream snapshots** under `packages/drivers/quickbooks-online/spec/upstream/` (checksummed in `spec/sources.json`):
  - `QboMinorVersions.json` (`defaultMinorVersion: "75"`)
  - `TocJsonObject_v1.json` (74 Accounting API resources)
  - `EntityJsonObject_v1.json` (237 raw operation definitions)
  - `openid_sandbox_configuration.json` and `openid_configuration.json` (Intuit OAuth 2.0 discovery metadata)
- **Curations** (`spec/curations.json`): envelope key overrides (`CreditCardPayment` -> `CreditCardPaymentTxn`, `Exchangerate` -> `ExchangeRate`), `TrialBalanceFR` split, `Budget` time-only delete allowance, `RecurringTransaction` QueryResponse read handling, regional/plan/feature prerequisites, and generic `Query` GET/POST operations.
- **Provider architecture**: aligned with the Distilled Gusto Effect provider pattern (rev `1287940a8`) using fiber-resolved `QuickBooksCredentials`, injected `HttpClient`, bounded `QuickBooksRetry`, typed Intuit fault hierarchy, and lazy `Stream` pagination.

## Generated surface and CLI checks

- **Canonical inventory**: `240` operations across `76` resources (entities, transactions, supporting resources, 29 reports, generic query, batch, CDC, attachments, PDFs, XML entitlements), plus lazy `Stream` exports for every queryable entity and generic query.
- **Repository CLI** (`bun run beep quickbooks-online`):
  - `generate`: offline deterministic generator writing `spec/inventory.json`, `QuickBooksOperations.schema.ts`, `QuickBooksOperations.service.ts`, and `test/support/operationsManifest.ts`.
  - `check-coverage`: reconciles all 240 inventoried operations 1-to-1 against public exports, stream exports, and wire contract tests, failing on missing or duplicate entries.
  - `check-drift`: regenerates in memory from pinned inputs and fails on any inventory or file diff.

## Verification

- Driver suite (`packages/drivers/quickbooks-online`): 7 test files, 29 tests passing — all 240 operations verified on the wire, partial batch failures, lazy query pagination (short & empty page termination + interruption), full OAuth 2.0 lifecycle (consent, denial, state mismatch/expiry/replay, code exchange, 8-fiber concurrent singleflight refresh with atomic rotation, revoked grant reconnect error, revocation, two-tenant two-environment isolation, span & error redaction), `TestClock` bounded 429 retries, stale `SyncToken` (5010), lost write response idempotency protection, public consumer integration, schema property tests, and Encoded type drift tests.
- CLI suite (`packages/tooling/tool/cli/test/QuickBooksOnline.test.ts`): 4 tests passing for 1-to-1 coverage reconciliation, missing/duplicate refusal, and upstream drift diffing.

## Live sandbox verification

On 2026-12-10 at 01:55 UTC, the opt-in runner completed against Intuit’s sandbox at minor version 75.
The registered development callback was `http://localhost:18765/quickbooks/callback`. Authorization and
CompanyInfo succeeded. The runner created one uniquely named synthetic Customer, then verified its ID
and display name by direct read and by query. It forced a token refresh, read CompanyInfo again, and
revoked the connection. The run exited with status zero. The synthetic Customer remains in the sandbox.

At 02:03 UTC the final app CLI entry point repeated the sequence against the dedicated sandbox.
It verified a second uniquely named Customer and revoked this second connection. Both synthetic records
remain available to the sandbox company. From the repository root, repeat the scenario with
`bun run --cwd apps/inventory quickbooks:sandbox --redirect-uri http://localhost:18765/quickbooks/callback --confirm`.
