---
type: History
title: "Move 9 work on main through #2177"
description: "Six merged changes to the operator tools and the checks still to make on the assistant and its callers."
---

# Move 9 work on main through #2177

The row was still marked todo. The first-parent history through `235680fd21` includes the Docker client (#2151),
outside-client law (#2154), operator CLI (#2156), admin document (#2159), analytics (#2160) and preview comment
(#2161). Those merges establish work on ops-08, tests-38, ops-04, ops-05, ops-09 and host-33. They do not by
themselves establish every inventory check.

For ops-06, ops-07 and web-42, check the read tools, MCP route and one request id per press together against the
[viewer cap](../../../explorations/alchemy-domain/decisions/2026-12-17-the-assistants-tools-read-at-the-agents-viewer-cap.md),
[external caller](../../../explorations/alchemy-domain/decisions/2026-12-17-outside-callers-use-the-mcp-oauth-bearer.md)
and [one call per request](../../../explorations/alchemy-domain/decisions/2026-12-17-an-assistant-request-takes-one-call-however-many-tool-steps.md)
decisions. For usage-11, follow the [decision to keep the model check removed](../../../explorations/alchemy-domain/decisions/2026-12-17-the-model-check-stays-removed.md).
Move 10 depends on this row.

The [table assistant reads](2026-12-20-assistant-reads.md) cover ops-06 and the read-only case of web-42.

## December 21 checks on main

At `deea905a68`, 171 tests passed in these groups.

| Items | Tests | Count |
| --- | --- | --- |
| ops-04, ops-05, ops-08 | Inventory's Admin, Telemetry, Security and ModelRoute | 41 |
| ops-04, ops-05 | Access host's SessionLookup | 26 |
| tests-38, host-33 | The repository CLI's Clients, Clients.property and DeployWorkflow | 21 |
| host-33 | Infra's GitHubResources, StackDeclarations and Stage.property | 75 |
| ops-09 | The Cloudflare analytics driver's three test files | 8 |

The [command](../../../explorations/alchemy-domain/decisions/2026-12-17-the-operator-command-posts-to-the-existing-founding-route.md)
and [document](../../../explorations/alchemy-domain/decisions/2026-12-17-the-operator-document-describes-the-site-founding-route.md)
use the site's founding route. The [analytics decision](../../../explorations/alchemy-domain/decisions/2026-12-17-worker-analytics-are-the-operators-alone.md)
keeps account totals on the operator's command line. The driver tests replay responses. A live analytics read and
the preview comment on a deployed pull request still need separate evidence. The telemetry suite covers startup
and teardown. Its results alone do not establish every status case in ops-08.

For usage-11, searching TypeScript and TSX under `apps` and `packages` found neither `checkAi` nor `ai-check`.
This matches the decision to keep the endpoint removed.

For ops-09 and tests-38, the outside-client check passed a fixture after the analytics driver lost its GraphQL
import. Adding the driver to the list caught the missing import. A type-only import still passed, so the rule now
requires a runtime import in a caller. The ten Clients and Clients.property tests pass with the change, including
the missing import, type-only import and re-export cases. `bun run beep laws clients` found all six clients.

On December 21 at `dc8fb7e47e`, the ten Clients and Clients.property tests and the eleven Telemetry tests
passed. The clients law found all six clients. With a real Portless proxy, both telemetry up and down failed
before Docker changed anything. The proxy answered the health probe with a JSON 404 for an unregistered
route. The command expected the HTML message.

For ops-08 the route probe now requests HTML. The regression assertion failed before the change and all eleven
Telemetry tests passed after it. On the same base with the fix, `bun run beep app telemetry status` reported
the checkout's stack absent, then up after `bun run beep app telemetry up`, then absent after
`bun run beep app telemetry down`. The other checkout's container stayed healthy.

## Founding command and document on fd11af8f56

On December 21 the [Admin tests](../../../apps/inventory/cli/test/Admin.test.ts) checked
the help output and the full list of registered commands. Adding a second command
made the list assertion fail. After restoration all four tests passed. With an empty
test environment the command returned the missing-token message before sending an HTTP
request. The recording client also checked the two request bodies and the retry key.

The [Security tests](../../../apps/inventory/test/server/Security.test.ts) read the
generated document at `/api/model/openapi.json`. It exposes only
`POST /api/model/access/admin` and describes the session cookie and bearer.
The [route tests](../../../apps/inventory/test/server/ModelRoute.test.ts) saw a 404
for a non-operator and a 403 for a cross-site request, with no founding in either
case. All 36 tests across these three files passed. No live organization was created.
