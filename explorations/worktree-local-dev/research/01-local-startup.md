---
type: Research
title: Local startup and what collides across worktrees
description: Inventory Import at 4f2dcefc4, the workstation’s Portless CLI, and the Compose resources shared by two checkouts.
---

# Local startup and what collides across worktrees

| Surface | What runs today | Consequence |
| --- | --- | --- |
| Inventory from the root | `bun run dev` migrates the database and runs Alchemy’s local stack. The site and model Workers already receive names derived from the linked checkout, and local data survives a restart. | Preserve both Workers, their live updates and persistent state when adding a public dev URL. [Root scripts](../../../package.json) · [Local stack](../../../packages/infra/src/InventoryLocal.stack.ts) · [Benjamin’s ruling](../../ideal-architecture/decisions/2026-11-30-bun-run-dev-starts-alchemys-stack-and-keeps-its-data.md) |
| Inventory from the app package | `dev` starts Vite. The opt-in `dev:portless` migrates and runs Vite under the explicit name `inventory`. Root `start` uses the app preview. | Making the optional script the root default would lose the Alchemy runtime. Check dev, the lighter Vite path and preview separately. [Inventory scripts](../../../apps/inventory/package.json) |
| Taxonomy | Its own `dev` generates the public terms index before starting Vite. | Keep index generation and route the actual listener. [Taxonomy scripts](../../../apps/taxonomy/package.json) |
| Telemetry | Compose fixes both project and container name to `inventory-telemetry` and binds three loopback ports. The command probes Grafana and OTLP/HTTP, prints addresses and asks for the collector endpoint in the app’s dev vars. | Moving ports leaves the container name contested and another checkout’s `down` can target the same project. Scope start, readiness, logs, exporter configuration and teardown together. [Compose](../../../apps/inventory/telemetry/compose.yaml) · [Telemetry command](../../../apps/inventory/cli/src/commands/Telemetry/Telemetry.command.ts) |
| Skills | The repo tracks the Portless skill and links it into Codex and Claude. The workstation CLI reported 0.15.8. Upstream also ships a local OAuth callback skill, missing from the audited revision. | The packet branch adds the missing skill and its licence. The checkout’s auth rules still govern allowed origins. [Repo skill inventory](../../../.agents/skills/README.md) · [Upstream skill tree](https://github.com/vercel-labs/portless/tree/2eea0bb766b477ecafe6217c93dc526a6c279493/skills) · [Auth rules](../../../docs/auth.md) |

## Candidate to prove

Use a single local Portless proxy for browser-facing HTTP endpoints. Its installed CLI supports branch-prefixed names with `portless run` and static aliases for listeners started elsewhere. Alchemy picks its own listener, so verify discovery or explicit port propagation before registering the route. Exercise sign-in, exact origins, HMR and updates between two tabs through that route. Check detached HEADs and branch names that normalize to the same label. [Portless commands](https://portless.sh/commands) · [Passkey host ruling](../../better-auth/decisions/2026-12-05-a-passkey-is-bound-to-its-stages-exact-host.md)

Give each worktree an explicit Compose project, let Compose name its containers and project-local networks and volumes, and have Docker allocate any published loopback ports. Resolve each mapping from the owning project. Grafana can use an HTTP alias. OTLP/gRPC and future database clients can use their discovered native endpoints. Trace how each checkout’s exporter gets its collector on restart. Record resource lifetimes per service, including today’s disposable telemetry data and persistent Inventory data. [Compose project names](https://docs.docker.com/compose/how-tos/project-name/) · [Discover a published port](https://docs.docker.com/reference/cli/docker/compose/port/)

For acceptance, run two checkouts at once, write a distinct item and trace in each, verify each appears only in its owner, then stop and restart one while the other continues serving. Check repeated start, partial startup failure and detached checkout cleanup against the same ownership rule. The audit inspected commands and configuration. This two-worktree exercise is still pending.
