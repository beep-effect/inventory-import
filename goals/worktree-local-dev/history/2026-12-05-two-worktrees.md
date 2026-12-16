---
type: History
title: Two live worktrees on one workstation
description: Browser, listener and collector checks for the named HTTPS development commands.
---

# Two live worktrees on one workstation

The runtime and proof checkouts ran the commands in the [local development guide](../../../docs/local-development.md)
against the same Portless listener on port 2443. Chrome and curl used the workstation trust store. The shared HTTP
proxy on 1355 also served an independent test route throughout the app restarts.

## Inventory

Both root `bun run dev` processes reached the Website and Model Workers with empty collector receipts. A Docker
shim returned exit 127 and recorded any invocation during this part of the test. Neither launch called it.
Chrome signed in as the seeded developer account on both hosts in one browser context. Each host had its own
host-only, Secure session cookie. The UI imported WTA-0001 in the runtime checkout and WTB-0002 in the proof
checkout. After stopping and starting the apps, the Items page in each showed its own item and excluded the other.

Two tabs opened the same messy-file draft on the runtime origin. Accepting the two suggested categories in the
first tab reduced the second tab's category review from three rows to one, without a navigation or reload.

## Routing and previews

The proof checkout kept its Inventory URL across a detached HEAD and a branch switch. In a separate Git fixture,
the production identity function gave linked checkouts named `Case-Test` and `case_test` distinct hosts,
and switching the detached checkout to a branch preserved both hosts. Starting Taxonomy twice refused the second
launcher. Assigning its upstream to an occupied port left the new route unregistered (HTTP 404). Retrying with
ordinary port discovery served the vocabulary index. The independent HTTP route answered before and after.

Chrome rendered the ERP vocabulary in Taxonomy dev and preview, the signed-in upload screen in lightweight
Inventory, and the sign-in form in the built Inventory preview. A temporary CSS change applied to the open
Taxonomy page while a value on its window survived. The test restored the source file. Stopping all four
launchers returned HTTP 404 on each of their former routes.

## Private telemetry

Each `bun run beep app telemetry up` printed a working Grafana URL and its Docker-assigned native endpoints.
The running apps switched to their collectors. For each row below, an HTTPS application request with a fresh
trace ID received HTTP 200. The table records the result of looking up that ID through each Grafana Tempo datasource.

| Request | Runtime Grafana | Proof Grafana |
| --- | --- | --- |
| Runtime before restart | 200 | 404 |
| Proof before restart | 404 | 200 |
| Proof while runtime telemetry was down | 404 on the released route | 200 |
| Runtime after restart | 200 | 404 |

The runtime OTLP/HTTP port changed from 32776 to 32782. Its application exported after restart without editing
an environment file. The old runtime trace returned 404 in the recreated store. The original proof trace still
returned 200, and the proof container kept its ID. During this cycle 68 consecutive requests each to the proof
app and proof Grafana returned 200. Repeated down and up calls succeeded, both app items survived the cycle, and
cleanup removed only the two test projects. The pre-existing shared telemetry container remained healthy.

The fresh proof checkout resolved the Portless and OAuth skill links. The agent guide led to the route listing,
the telemetry lifecycle commands and the procedure for adding another Compose service.
