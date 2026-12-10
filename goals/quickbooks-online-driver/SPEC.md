---
type: Goal
title: QuickBooks Online Accounting API driver
description: Give Effect callers a typed operation for every documented QuickBooks Online Accounting API operation and the OAuth lifecycle that authorizes it.
status: active
from: explorations/erp-ontology
---

# QuickBooks Online Accounting API driver

Benjamin requested this goal on 2026-12-09 to build a full Effect-native QuickBooks Online provider in the style of
`~/YeeBois/references/effect/distilled`. The [ERP accounting boundary](../../explorations/erp-ontology/research/09-commitment-and-event-terms.md#accounting-boundary)
describes one consumer of the driver.

## Objective

A caller supplies a company connection, invokes a typed accounting operation and handles its result or failure in
Effect. Ship `@beep/quickbooks-online` in `packages/drivers/quickbooks-online`. Full coverage means every public
operation in the pinned Intuit QuickBooks Online Accounting API v3 reference, including operations gated by region,
subscription or company configuration. Record those prerequisites alongside each affected operation.

Start with an operation inventory keyed by resource, action, method and path. Include the source URL, review date,
supported minor version, request and response encoding, public export and contract test for each entry. Reconcile
entity-specific actions such as sparse update, void, PDF and send, as well as queries, reports, batch,
change data capture and attachment upload/download. Intuit's reference defines which actions each entity supports.
A new upstream operation must produce a visible inventory diff. [Accounting API reference](https://developer.intuit.com/app/developer/qbo/docs/api/accounting/all-entities/account)

## Provider design

Use the local Distilled Gusto provider at revision `1287940a8` as the worked example. Its
`packages/gusto/src/services/gusto.ts` derives operation methods from a pinned model, `protocol.ts` implements
shared wire behavior, and `credentials.ts` resolves credentials on the calling fiber for each request. Its
`errors.ts`, `retry.ts` and `pagination.ts` keep those policies shared across operations.

Generate typed operations from the inventory and Effect Schemas. Keep Intuit-specific envelopes, credential resolution,
multipart and binary handling in the protocol. Accept Effect HttpClient and connection services through Context and
Layer. Expose typed Effects for individual calls and lazy Streams for paged queries. Put generation and drift checking
behind the repository CLI. Document the upstream inputs and any curated corrections so regeneration works offline.

## Connection and credentials

Request `com.intuit.quickbooks.accounting` at `https://appcenter.intuit.com/connect/oauth2`. Bind a one-use state
to the initiating tenant and registered redirect URI. Validate the callback, including denial, state and realm ID.
Exchange the authorization code and refresh tokens at `https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer`
with client authentication. Revoke at `https://developer.api.intuit.com/v2/oauth2/tokens/revoke`.
[Sandbox discovery document](https://developer.api.intuit.com/.well-known/openid_sandbox_configuration)

Route accounting requests under `/v3/company/{realmId}` on `https://sandbox-quickbooks.api.intuit.com` or
`https://quickbooks.api.intuit.com` according to the authorized connection. Bind token storage to environment,
tenant and realm. Inject a token-store contract with atomic replacement and coordination for concurrent refresh.
Keep the latest rotated token pair and expiry together. Surface revoked grants as a typed reconnect requirement.
[CompanyInfo wire reference](https://developer.intuit.com/docs/api/accounting/CompanyInfo)

The sandbox runner resolves the app credentials from these references at runtime. The registered redirect URI
and a sandbox company's consent supply the remaining inputs. Keep tokens redacted in memory and protect them at rest.

| Input | 1Password reference |
| --- | --- |
| SECRET | `op://BEEP_SECRETS/Intuit Quickbooks Sandbox API Credentials/credential` |
| CLIENT_ID | `op://BEEP_SECRETS/Intuit Quickbooks Sandbox API Credentials/CLIENT_ID` |

## Non-goals

Payments, Payroll, Desktop, product UI, deployment and application-level accounting sync policy are separate work.

## Constraints

Follow the repository's [driver scaffolding](../../docs/standards/new-packages.md),
[schema rules](../../docs/standards/schema-first.md) and [Effect imports](../../docs/standards/effect-imports.md).
Decode untrusted responses at the boundary. Preserve Intuit fault codes, field locations, status and transaction ID
where available. Bound throttling and transient retries, honor retry hints and replay writes only where documented
idempotency guarantees cover the operation and its request ID. Treat stale SyncToken failures as conflicts.
Keep credentials, authorization codes, query contents and accounting payloads out of logs, spans, fixtures and receipts
except for synthetic fixture data. Exercise live calls against the sandbox.

## Acceptance

- [ ] The provider's CLI coverage check reconciles every inventory row to a public operation and wire test, fails on a missing or duplicate operation, and a second generation from the pinned inputs leaves a clean diff.
- [ ] Package tests compile a consumer using public exports and injected Layers. Wire tests cover each operation's method, path, query, body, envelope and faults, including streamed bytes, partial batch failures, and query pagination that terminates on a short or empty page.
- [ ] OAuth tests cover consent, denial, state mismatch and replay, code exchange, expiry, concurrent refresh with rotation, revoke and reconnect. A two-tenant, two-environment test proves connection isolation. A captured synthetic trace and typed errors contain no seeded credential values.
- [ ] Transport tests with a test clock prove bounded retries under throttling, interruption during pagination, stale SyncToken handling, and a lost write response that cannot cause a duplicate posting.
- [ ] A repeatable opt-in sandbox command completes authorization, reads CompanyInfo, writes and reads back a uniquely named test entity, queries it, refreshes and reads again, then disconnects the test connection. Record date, operations and outcomes in goal history with sensitive fields omitted.
- [ ] `bun run check` passes, implementation pull requests land, and the closing packet records the tested minor version, operation count and sandbox evidence.

## Decisions

Benjamin's request above opens this goal under the [direct-request rule](../README.md). The
[ERP ontology decisions](../../explorations/erp-ontology/DECISIONS.md) describe accounting sync outcomes for consumers.
The driver exposes Intuit's results so each consumer can apply those decisions.
