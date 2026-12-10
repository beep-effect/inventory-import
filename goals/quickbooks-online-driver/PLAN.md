---
type: Plan
title: QuickBooks Online driver implementation plan
description: Build and verify the provider from a pinned operation inventory through a live sandbox connection.
---

# Plan

The [specification](SPEC.md) defines the API surface and acceptance checks.

| # | Step | Status |
| --- | --- | --- |
| 1 | Inventory the Accounting API reference and OAuth discovery metadata. Pin sources, minor version and regional or plan prerequisites. Check them against the Distilled provider model. | todo |
| 2 | Run `bun run beep create-package quickbooks-online --family drivers`. Establish the provider protocol, generation command and drift check. Drive CompanyInfo through a fake HttpClient from a public export. | todo |
| 3 | Implement authorization, callback validation, token exchange, coordinated refresh and revocation. Test the connection store against rotation, concurrency and tenant isolation. | todo |
| 4 | Generate entity and transaction operations. Add fixtures for each supported action and a compile-time consumer test. Implement shared fault, retry and idempotency handling. | todo |
| 5 | Complete reports, paged queries, change data capture, batches, attachments and other inventoried operations. Reconcile public exports and tests against the full inventory. | todo |
| 6 | Run the sandbox scenario in the SPEC with a dedicated test connection. Record which calls succeeded and any Intuit capability restrictions. Run the repository checks. | todo |
| 7 | Merge implementation PRs, check the acceptance evidence and publish the closing note. Verify closure with `bun run beep goals done quickbooks-online-driver`. | todo |

## Current blocker

Work can start with the public reference and synthetic fixtures. Step 6 requires access to a sandbox company
and the redirect URI registered for the development app.

## Choices made

The coverage baseline is Intuit's public Accounting API v3. Each operation's source determines its supported
wire forms. The implementation records its chosen minor version in the same revision as the coverage inventory.
