---
type: Plan
title: QuickBooks Online driver implementation plan
description: Build and verify the provider from a pinned operation inventory through a live sandbox connection.
---

# Plan

The [specification](SPEC.md) defines the API surface and acceptance checks.

| # | Step | Status |
| --- | --- | --- |
| 1 | Inventory the Accounting API reference and OAuth discovery metadata. Pin sources, minor version and regional or plan prerequisites. Check them against the Distilled provider model. | done |
| 2 | Run `bun run beep create-package quickbooks-online --family drivers`. Establish the provider protocol, generation command and drift check. Drive CompanyInfo through a fake HttpClient from a public export. | done |
| 3 | Implement authorization, callback validation, token exchange, coordinated refresh and revocation. Test the connection store against rotation, concurrency and tenant isolation. | done |
| 4 | Generate entity and transaction operations. Add fixtures for each supported action and a compile-time consumer test. Implement shared fault, retry and idempotency handling. | done |
| 5 | Complete reports, paged queries, change data capture, batches, attachments and other inventoried operations. Reconcile public exports and tests against the full inventory. | done |
| 6 | Run the sandbox scenario in the SPEC with a dedicated test connection. Record which calls succeeded and any Intuit capability restrictions. Run the repository checks. | done |
| 7 | Merge implementation PRs, check the acceptance evidence and publish the closing note. Verify closure with `bun run beep goals done quickbooks-online-driver`. | done |

## Choices made

The coverage baseline is Intuit's public Accounting API v3. Each operation's source determines its supported
wire forms. The implementation records its chosen minor version in the same revision as the coverage inventory.

## Closing note

[Implementation PR #1552](https://github.com/beep-effect/inventory-import/pull/1552) landed on main in
[batch PR #1594](https://github.com/beep-effect/inventory-import/pull/1594) at `243c19a9dc`.
The batch passed all 35 hosted checks. The driver inventory covers 240 operations across 76 resources
at Accounting API v3 minor version 75. The wire suite exercises each public operation with a successful
response and an Intuit validation fault.

Two sandbox runs on December 10 authorized a connection, read CompanyInfo, created a synthetic Customer,
verified it by ID and query, refreshed the token, read CompanyInfo again, and revoked the connection.
The [implementation history](history/2026-12-09-driver-implementation.md) records the operations,
the sandbox command and the two synthetic Customers left in the test company.
