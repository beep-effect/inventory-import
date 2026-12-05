---
type: Goal
title: Worktree local development
description: Make named HTTPS the default local entry point for both apps and previews and prove two concurrent worktrees can each run private telemetry.
status: active
from: explorations/worktree-local-dev
---

# Worktree local development

## Objective

An agent starts Inventory or Taxonomy through the normal dev command, opens the URL it reports, and can turn on private observability for its checkout. The [approved brief](../../explorations/worktree-local-dev/BRIEF.md) maps the implementation to existing code.

## Non-goals

Hosted deployment, shared telemetry storage and a general-purpose Docker service framework are outside the goal.

## Constraints

Keep Alchemy’s local site and model Workers, persistent app data, the lightweight Vite path, and Taxonomy’s generated index. Use checkout-stable local names and loopback bindings. One worktree owns its service project and may only release its own routes and resources. Preserve unrelated workstation routes and use the established privilege wrappers for any one-time trust setup.

## Acceptance

- [ ] Start the ordinary Inventory dev command concurrently in two worktrees without Docker. Open both named HTTPS origins in a trusted browser, sign in, verify cookie isolation and exercise a live update between two tabs of one origin. Distinct items stay with their worktree across restarts.
- [ ] Exercise branch switches, detached HEADs and worktree names that normalize alike. Check route stability, distinct origins, repeated start and recovery from a partial start. Verify another existing Portless route continues serving.
- [ ] Run the on-demand telemetry command in each checkout. Verify its reported Grafana origin, collector health, automatic exporter wiring and a unique application trace in that checkout alone. Read actual published ports for native clients.
- [ ] Stop and restart one telemetry project while the other continues to ingest. Verify resource ownership, cleanup of stale aliases, disposable telemetry state, and exporter discovery after the restart.
- [ ] Run the Taxonomy and local preview commands, open each reported HTTPS URL, verify the rendered index and preview content, and exercise dev hot reload. Verify the lighter Inventory app entry point still works.
- [ ] Verify the repo’s agent guide and skill links from a fresh checkout, and use the guide to find a URL, start and stop telemetry and identify the steps for adding a Docker service.

## Decisions

The [exploration](../../explorations/worktree-local-dev/README.md) links the identity, telemetry, HTTPS and delivery-scope decisions. Benjamin [approved the brief](../../explorations/worktree-local-dev/decisions/2026-12-05-the-worktree-local-dev-brief-matches.md).
