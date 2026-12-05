---
type: Exploration
title: Worktree local development
description: Named local app URLs and private service instances for agents working concurrently in Inventory Import.
status: graduated
stage: graduated
next: The implementation goal is seeded and ready to start.
---

# Worktree local development

Two agents should be able to start Inventory, open their own Grafana, and stop either worktree without disturbing the other. Benjamin asked for Portless as the default local entry point. The repository already uses Alchemy to start Inventory and keep its state across restarts. The [startup audit](research/01-local-startup.md) traces both paths and the Docker resources they would have to isolate.

## Decisions and goal

Benjamin chose [a stable identity per checkout](decisions/2026-12-05-worktree-identity.md). He chose [on-demand telemetry](decisions/2026-12-05-telemetry-starts-on-demand.md). He chose [trusted HTTPS](decisions/2026-12-05-trusted-local-https.md) for the browser. The [first milestone](decisions/2026-12-05-two-apps-and-telemetry.md) covers both apps, local previews and on-demand telemetry. Benjamin [approved the brief](decisions/2026-12-05-the-worktree-local-dev-brief-matches.md) and chose to seed the [implementation goal](../../goals/worktree-local-dev/SPEC.md).

List the goal and its status with `bun run beep docs links explorations/worktree-local-dev`, or search the goal specifications with `rg -l "^from: explorations/worktree-local-dev$" goals/*/SPEC.md`.

## Trail

- 2026-12-05 — Opened from [Benjamin’s request](CAPTURE.md). Checked both app launchers, the Alchemy worktree naming rule, the telemetry lifecycle and the upstream agent skills.
- 2026-12-05 — Benjamin chose a checkout-stable identity in the dialog.
- 2026-12-05 — Benjamin chose on-demand telemetry with automatic exporter wiring.
- 2026-12-05 — Benjamin chose trusted HTTPS for the default browser origin.
- 2026-12-05 — Benjamin chose both apps and telemetry. Wrote the brief for review.
- 2026-12-05 — Benjamin approved the brief. Graduated to the worktree-local-dev goal.
