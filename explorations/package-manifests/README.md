---
type: Exploration
title: Package manifests and public modules
description: One policy for creating and maintaining workspace manifests, verifying public imports and helping agents find the right module.
status: graduated
stage: graduated
next: Start with goals/package-manifests and use its consumer and parity evidence to unblock the other two goals.
---

# Package manifests and public modules

Can an agent add a public module in one operation and get back an import another package can actually use?
Benjamin [accepted the brief](decisions/2026-12-15-brief.md) on 2026-12-15 and requested graduation on 2026-12-16.
The [brief](BRIEF.md) maps to three goals.

## Goals

1. [Create or adopt a public module](../../goals/package-manifests/SPEC.md) proves both families first.
2. [Keep owned manifests consistent](../../goals/manifest-enforcement/SPEC.md) starts after creator parity.
3. [Find a public import](../../goals/package-lookup/SPEC.md) starts after consumer resolution is verified.

Run `bun run beep docs links explorations/package-manifests` for current statuses.

## Evidence

- [Effect and Inventory manifests](research/01-manifests.md)
- [Version writers and future Changesets configuration](research/02-release.md)
- [Agent lookup and measurement](research/03-agent-lookup.md)

## Decisions

Keep [direct paths](decisions/2026-12-15-direct-paths.md) and [one public module command](decisions/2026-12-15-public-module.md).
Share [field ownership](decisions/2026-12-15-field-ownership.md), enforce [metadata](decisions/2026-12-15-metadata.md)
and preserve [version ownership](decisions/2026-12-15-version-owners.md).
Measure [agent lookup](decisions/2026-12-15-lookup.md) and [migrate in batches](decisions/2026-12-15-enforcement.md).

## Trail

- 2026-12-15 — Compared Effect with 84 workspaces, sampled the documentation model and recorded seven dialog decisions.
- 2026-12-15 — Drafted the brief for review. No implementation goal has opened.
- 2026-12-15 — Benjamin accepted the brief and kept implementation on hold.
- 2026-12-16 — Graduated the accepted scope into three goals at Benjamin’s request. Changesets stays deferred until publication.
