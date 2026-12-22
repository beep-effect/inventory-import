---
type: History
title: The status command when Docker is missing
description: Six cases check the running service, Grafana and the collector without starting or stopping a stack.
---

# The status command when Docker is missing

For ops-08 I checked `bun run beep app telemetry status` at `fd11af8f56`.
The [earlier live run](2026-12-20-move-9-merged-work.md#december-21-checks-on-main)
covered startup and teardown with a second checkout running. The
[command](../../../apps/inventory/cli/src/commands/Telemetry/Telemetry.command.ts)
asks Alchemy's Docker service about this checkout's Compose project. It reads the
published ports before contacting Grafana and the collector.

The [tests](../../../apps/inventory/cli/test/Telemetry.test.ts) supply Docker and HTTP
responses and compare the ordered requests. The new case makes spawning Docker fail
with `NotFound`. Replacing the missing-executable explanation with “daemon unavailable”
made that case fail. I restored the command and ran all 12 telemetry tests successfully.

| Condition | HTTP calls | What the operator learns |
| --- | --- | --- |
| Docker executable missing | None | Docker was not found and the app runs without it |
| Daemon unavailable | None | Compose's error includes the daemon message |
| Container stopped or absent | None | This checkout's container is missing or stopped |
| Grafana returns 503 | Grafana only | Grafana failed its health check |
| Collector returns 503 | Grafana then collector | The collector failed its health check |
| Both services answer successfully | Grafana then collector | Telemetry is up |

All ten tests in the CLI's `Clients` and `Clients.property` files passed, including
the refusal when Docker has no importer. `bun run beep laws clients` found all six
outside clients imported and tested.
