---
type: Exploration
title: Package manifests and public modules
description: One policy for creating and maintaining workspace manifests, verifying public imports and helping agents find the right module.
status: parked
stage: shape
next: Hold the accepted brief until Benjamin resumes implementation.
---

# Package manifests and public modules

Can an agent add a public module in one operation and get back an import another package can actually use?
The [brief](BRIEF.md) was [accepted for exploration only](decisions/2026-12-15-brief.md). No design question blocks the first slice. Goal creation is on hold.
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
